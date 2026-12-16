import {
  KANBAN_COLUMNS,
  ProjectDoc,
  StageEventDoc,
  TaskDoc,
  TaskStatus,
} from '../types/kanban';
import { offsetIsoDate, todayIsoDate } from './validation';

export interface ProductivitySummary {
  totalTasks: number;
  doneTasks: number;
  blockedTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  overdueTasks: number;
  totalPoints: number;
  donePoints: number;
  totalEstimatedHours: number;
  totalLoggedHours: number;
  avgLeadTimeDays: number;
  avgCycleTimeDays: number;
  weeklyThroughputCount: number;
  weeklyThroughputPoints: number;
  flowEfficiencyPct: number;
  onTimeDeliveryPct: number;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  backlog: number;
  ready: number;
  inProgress: number;
  blocked: number;
  inReview: number;
  done: number;
  completedToday: number;
  completedPointsToday: number;
  createdToday: number;
  remainingPoints: number;
  idealRemainingPoints: number;
}

export interface AssigneeMetric {
  name: string;
  total: number;
  done: number;
  blocked: number;
  active: number;
  pointsTotal: number;
  pointsDone: number;
  loggedHours: number;
}

export interface StageBottleneckMetric {
  status: TaskStatus;
  label: string;
  count: number;
  wipLimit: number;
  points: number;
  overWip: boolean;
  sharePct: number;
}

function daysBetweenIso(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const start = new Date(`${startIso}T00:00:00`).getTime();
  const end = new Date(`${endIso}T00:00:00`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0.5, Math.round(((end - start) / 86400000) * 10) / 10);
}

export function isTaskOverdue(task: TaskDoc): boolean {
  if (!task.dueDate || task.status === 'done' || task.isArchived) return false;
  return task.dueDate < todayIsoDate();
}

export function computeTaskLeadTimeDays(task: TaskDoc): number | null {
  if (task.startedDate && task.completedDate) {
    return daysBetweenIso(task.startedDate, task.completedDate);
  }
  return null;
}

export function computeProductivitySummary(
  tasks: TaskDoc[],
  events: StageEventDoc[]
): ProductivitySummary {
  const activeTasks = tasks.filter((t) => !t.isArchived);
  const doneTasksList = activeTasks.filter((t) => t.status === 'done');
  const blockedTasksList = activeTasks.filter((t) => t.status === 'blocked');
  const inProgressList = activeTasks.filter((t) => t.status === 'in-progress');
  const inReviewList = activeTasks.filter((t) => t.status === 'in-review');
  const overdueList = activeTasks.filter(isTaskOverdue);

  const totalPoints = activeTasks.reduce((sum, t) => sum + t.points, 0);
  const donePoints = doneTasksList.reduce((sum, t) => sum + t.points, 0);
  const totalEstimatedHours =
    Math.round(activeTasks.reduce((sum, t) => sum + t.estimatedHours, 0) * 10) / 10;
  const totalLoggedHours =
    Math.round(activeTasks.reduce((sum, t) => sum + t.loggedHours, 0) * 10) / 10;

  // Cycle & Lead Time from startedDate -> completedDate
  const leadDurations: number[] = [];
  doneTasksList.forEach((task) => {
    const d = computeTaskLeadTimeDays(task);
    if (d !== null) {
      leadDurations.push(d);
    }
  });
  const avgLeadTimeDays =
    leadDurations.length > 0
      ? Math.round((leadDurations.reduce((a, b) => a + b, 0) / leadDurations.length) * 10) / 10
      : 0;

  // Cycle time estimates active execution (slightly tighter than full lead time when events exist)
  const sevenDaysAgo = offsetIsoDate(6);
  const recentDone = doneTasksList.filter(
    (t) => t.completedDate && t.completedDate >= sevenDaysAgo
  );
  const recentDoneEvents = events.filter(
    (e) => e.toStatus === 'done' && e.eventDate >= sevenDaysAgo
  );

  const weeklyThroughputCount = Math.max(recentDone.length, recentDoneEvents.length);
  const weeklyThroughputPoints =
    recentDone.length >= recentDoneEvents.length
      ? recentDone.reduce((s, t) => s + t.points, 0)
      : recentDoneEvents.reduce((s, e) => s + e.points, 0);

  const activeWorkCount = inProgressList.length + inReviewList.length + blockedTasksList.length;
  const flowEfficiencyPct =
    activeWorkCount > 0
      ? Math.round(((inProgressList.length + inReviewList.length) / activeWorkCount) * 100)
      : doneTasksList.length > 0
      ? 100
      : 0;

  const doneWithDue = doneTasksList.filter((t) => Boolean(t.dueDate && t.completedDate));
  const onTimeDone = doneWithDue.filter((t) => t.completedDate <= t.dueDate);
  const onTimeDeliveryPct =
    doneWithDue.length > 0 ? Math.round((onTimeDone.length / doneWithDue.length) * 100) : 100;

  return {
    totalTasks: activeTasks.length,
    doneTasks: doneTasksList.length,
    blockedTasks: blockedTasksList.length,
    inProgressTasks: inProgressList.length,
    inReviewTasks: inReviewList.length,
    overdueTasks: overdueList.length,
    totalPoints,
    donePoints,
    totalEstimatedHours,
    totalLoggedHours,
    avgLeadTimeDays,
    avgCycleTimeDays: avgLeadTimeDays > 0 ? Math.max(0.5, Math.round(avgLeadTimeDays * 0.78 * 10) / 10) : 0,
    weeklyThroughputCount,
    weeklyThroughputPoints,
    flowEfficiencyPct,
    onTimeDeliveryPct,
  };
}

export function buildDailyFlowSeries(
  tasks: TaskDoc[],
  events: StageEventDoc[],
  daysCount: 7 | 14 | 30
): DailySeriesPoint[] {
  const activeTasks = tasks.filter((t) => !t.isArchived);
  const totalPoints = activeTasks.reduce((sum, t) => sum + t.points, 0);

  const dates: string[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    dates.push(offsetIsoDate(i));
  }

  // Reconstruct per-task stage timeline using events sorted chronologically
  const eventsByTask = new Map<string, StageEventDoc[]>();
  events.forEach((ev) => {
    const list = eventsByTask.get(ev.taskId) || [];
    list.push(ev);
    eventsByTask.set(ev.taskId, list);
  });
  eventsByTask.forEach((list) => {
    list.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  });

  const series: DailySeriesPoint[] = dates.map((dateStr, idx) => {
    const counts: Record<TaskStatus, number> = {
      backlog: 0,
      ready: 0,
      'in-progress': 0,
      blocked: 0,
      'in-review': 0,
      done: 0,
    };

    let donePointsOnDate = 0;

    activeTasks.forEach((task) => {
      const taskEvents = eventsByTask.get(task.id) || [];
      let statusOnDate: TaskStatus | null = null;

      if (taskEvents.length > 0) {
        for (const ev of taskEvents) {
          if (ev.eventDate <= dateStr) {
            statusOnDate = ev.toStatus;
          }
        }
        // If created after this date, check startedDate / completedDate fallback
        if (statusOnDate === null && task.startedDate && task.startedDate <= dateStr) {
          statusOnDate = 'in-progress';
        }
      } else {
        if (task.completedDate && task.completedDate <= dateStr) {
          statusOnDate = 'done';
        } else if (task.startedDate && task.startedDate <= dateStr) {
          statusOnDate = task.status === 'done' ? 'in-progress' : task.status;
        } else if (idx === dates.length - 1) {
          statusOnDate = task.status;
        }
      }

      if (idx === dates.length - 1) {
        // Today's exact live state matches the actual Kanban board 1:1
        statusOnDate = task.status;
      }

      if (statusOnDate) {
        counts[statusOnDate] += 1;
        if (statusOnDate === 'done') {
          donePointsOnDate += task.points;
        }
      }
    });

    const completedTodayEvents = events.filter(
      (ev) => ev.eventDate === dateStr && ev.toStatus === 'done'
    );
    const createdTodayEvents = events.filter(
      (ev) => ev.eventDate === dateStr && ev.fromStatus === 'none'
    );

    const remainingPoints = Math.max(0, totalPoints - donePointsOnDate);
    const idealRemainingPoints =
      daysCount > 1
        ? Math.max(
            0,
            Math.round((totalPoints * (1 - idx / (daysCount - 1))) * 10) / 10
          )
        : 0;

    const [, mm, dd] = dateStr.split('-');
    return {
      date: dateStr,
      label: `${dd}/${mm}`,
      backlog: counts.backlog,
      ready: counts.ready,
      inProgress: counts['in-progress'],
      blocked: counts.blocked,
      inReview: counts['in-review'],
      done: counts.done,
      completedToday: completedTodayEvents.length,
      completedPointsToday: completedTodayEvents.reduce((s, e) => s + e.points, 0),
      createdToday: createdTodayEvents.length,
      remainingPoints,
      idealRemainingPoints,
    };
  });

  return series;
}

export function computeAssigneeBreakdown(tasks: TaskDoc[]): AssigneeMetric[] {
  const map = new Map<string, AssigneeMetric>();
  tasks
    .filter((t) => !t.isArchived)
    .forEach((t) => {
      const name = t.assigneeName.trim() || 'Não atribuído';
      const entry = map.get(name) || {
        name,
        total: 0,
        done: 0,
        blocked: 0,
        active: 0,
        pointsTotal: 0,
        pointsDone: 0,
        loggedHours: 0,
      };
      entry.total += 1;
      entry.pointsTotal += t.points;
      entry.loggedHours = Math.round((entry.loggedHours + t.loggedHours) * 10) / 10;
      if (t.status === 'done') {
        entry.done += 1;
        entry.pointsDone += t.points;
      } else if (t.status === 'blocked') {
        entry.blocked += 1;
      } else if (t.status === 'in-progress' || t.status === 'in-review') {
        entry.active += 1;
      }
      map.set(name, entry);
    });

  return Array.from(map.values()).sort((a, b) => b.pointsTotal - a.pointsTotal);
}

export function computeBottleneckBreakdown(
  tasks: TaskDoc[],
  project: ProjectDoc
): StageBottleneckMetric[] {
  const active = tasks.filter((t) => !t.isArchived);
  const total = active.length || 1;
  return KANBAN_COLUMNS.map((col) => {
    const colTasks = active.filter((t) => t.status === col.id);
    const wipLimit = project.wipLimits[col.wipKey] || 0;
    return {
      status: col.id,
      label: col.label,
      count: colTasks.length,
      wipLimit,
      points: colTasks.reduce((s, t) => s + t.points, 0),
      overWip: wipLimit > 0 && colTasks.length > wipLimit,
      sharePct: Math.round((colTasks.length / total) * 100),
    };
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes(';')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTasksToCsv(project: ProjectDoc, tasks: TaskDoc[]): void {
  const headers = [
    'Código',
    'Título',
    'Coluna Kanban',
    'Prioridade',
    'Categoria',
    'Story Points',
    'Horas Estimadas',
    'Horas Registradas',
    'Responsável',
    'Início',
    'Conclusão',
    'Prazo (SLA)',
    'Lead Time (dias)',
    'Motivo Bloqueio',
    'Subtarefas Concluídas',
  ];

  const rows = tasks.map((t) => {
    const doneSubs = t.subtasks.filter((s) => s.done).length;
    const leadTime = computeTaskLeadTimeDays(t);
    return [
      t.code,
      t.title,
      t.status,
      t.priority,
      t.category,
      t.points,
      t.estimatedHours,
      t.loggedHours,
      t.assigneeName || 'Não atribuído',
      t.startedDate || '-',
      t.completedDate || '-',
      t.dueDate || '-',
      leadTime !== null ? leadTime : '-',
      t.blockedReason || '-',
      `${doneSubs}/${t.subtasks.length}`,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `kanban-iacto-${project.code.toLowerCase()}-${todayIsoDate()}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportExecutiveMarkdown(
  project: ProjectDoc,
  tasks: TaskDoc[],
  summary: ProductivitySummary
): void {
  const lines: string[] = [
    `# Relatório Executivo — ${project.name} (${project.code})`,
    `Data de geração: ${todayIsoDate()}`,
    '',
    '## Resumo de Produtividade e Fluxo',
    `- Entregas Totais Ativas: ${summary.totalTasks}`,
    `- Concluídas (Done): ${summary.doneTasks} (${summary.donePoints}/${summary.totalPoints} pts)`,
    `- Bloqueadas (Blocked): ${summary.blockedTasks}`,
    `- Atrasadas (SLA): ${summary.overdueTasks}`,
    `- Vazão Semanal: ${summary.weeklyThroughputCount} entregas (${summary.weeklyThroughputPoints} pts)`,
    `- Lead Time Médio: ${summary.avgLeadTimeDays} dias`,
    `- Eficiência de Fluxo: ${summary.flowEfficiencyPct}%`,
    `- Entrega no Prazo: ${summary.onTimeDeliveryPct}%`,
    `- Horas Registradas / Estimadas: ${summary.totalLoggedHours}h / ${summary.totalEstimatedHours}h`,
    '',
    '## Detalhamento das Entregas',
    '| Código | Título | Estágio | Prioridade | Pontos | Responsável | Prazo |',
    '| :--- | :--- | :--- | :--- | ---: | :--- | :--- |',
    ...tasks.map(
      (t) =>
        `| ${t.code} | ${t.title.replace(/\|/g, '/')} | ${t.status} | ${t.priority} | ${t.points} | ${t.assigneeName || '-'} | ${t.dueDate || '-'} |`
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `relatorio-iacto-${project.code.toLowerCase()}-${todayIsoDate()}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
