import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Download,
  FileText,
  Printer,
} from 'lucide-react';
import {
  CATEGORY_META,
  KANBAN_COLUMNS,
  PRIORITY_META,
  ProjectDoc,
  StageEventDoc,
  TaskCategory,
  TaskDoc,
  TaskPriority,
  TaskStatus,
} from '../types/kanban';
import {
  computeProductivitySummary,
  computeTaskLeadTimeDays,
  exportExecutiveMarkdown,
  exportTasksToCsv,
  isTaskOverdue,
} from '../lib/analytics';

interface ReportsViewProps {
  project: ProjectDoc;
  tasks: TaskDoc[];
  events: StageEventDoc[];
  onOpenTask: (task: TaskDoc) => void;
}

type SortKey = 'code' | 'points' | 'loggedHours' | 'dueDate' | 'priority';

export function ReportsView({ project, tasks, events, onOpenTask }: ReportsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [slaFilter, setSlaFilter] = useState<'all' | 'overdue' | 'on-time'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortAsc, setSortAsc] = useState(true);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.isArchived), [tasks]);
  const summary = useMemo(
    () => computeProductivitySummary(activeTasks, events),
    [activeTasks, events]
  );

  const filteredTasks = useMemo(() => {
    const list = activeTasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      const overdue = isTaskOverdue(t);
      if (slaFilter === 'overdue' && !overdue) return false;
      if (slaFilter === 'on-time' && overdue) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'code') cmp = a.code.localeCompare(b.code);
      else if (sortKey === 'points') cmp = a.points - b.points;
      else if (sortKey === 'loggedHours') cmp = a.loggedHours - b.loggedHours;
      else if (sortKey === 'dueDate') cmp = (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      else if (sortKey === 'priority')
        cmp = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
      return sortAsc ? cmp : -cmp;
    });
  }, [activeTasks, statusFilter, priorityFilter, categoryFilter, slaFilter, sortKey, sortAsc]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc((p) => !p);
    } else {
      setSortKey(key);
      setSortAsc(key === 'code' || key === 'dueDate');
    }
  }

  const hoursVariance =
    Math.round((summary.totalLoggedHours - summary.totalEstimatedHours) * 10) / 10;
  const blockerRatio =
    summary.totalTasks > 0
      ? Math.round((summary.blockedTasks / summary.totalTasks) * 100)
      : 0;

  const statusLabel = (status: TaskStatus) =>
    KANBAN_COLUMNS.find((c) => c.id === status)?.label || status;

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Report Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Relatórios Detalhados e Auditoria
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Consolidado operacional, conformidade de SLA e trilha de transições de {project.name} ({project.code})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportTasksToCsv(project, filteredTasks)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar CSV ({filteredTasks.length})
          </button>
          <button
            type="button"
            onClick={() => exportExecutiveMarkdown(project, filteredTasks, summary)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Relatório Markdown
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Executive SLA & Capacity Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
            Conformidade de Prazo (SLA)
          </span>
          <span className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.onTimeDeliveryPct}%
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.overdueTasks} entregas ativas em atraso
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
            Desvio de Esforço (Horas)
          </span>
          <span
            className={`font-mono text-2xl font-bold tabular-nums ${
              hoursVariance > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {hoursVariance > 0 ? `+${hoursVariance}h` : `${hoursVariance}h`}
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.totalLoggedHours}h apontadas / {summary.totalEstimatedHours}h est.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
            Índice de Bloqueios
          </span>
          <span
            className={`font-mono text-2xl font-bold tabular-nums ${
              summary.blockedTasks > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {blockerRatio}%
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.blockedTasks} de {summary.totalTasks} entregas travadas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
            Transições Registradas
          </span>
          <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {events.length}
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Lead time médio: {summary.avgLeadTimeDays || '—'} d
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3 no-print">
        <select
          aria-label="Filtrar coluna"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
          className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
        >
          <option value="all">Todas Colunas</option>
          {KANBAN_COLUMNS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar prioridade"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
          className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
        >
          <option value="all">Todas Prioridades</option>
          {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar categoria"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
          className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
        >
          <option value="all">Todas Categorias</option>
          {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_META[c].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar SLA"
          value={slaFilter}
          onChange={(e) => setSlaFilter(e.target.value as 'all' | 'overdue' | 'on-time')}
          className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
        >
          <option value="all">Todo SLA</option>
          <option value="overdue">Em Atraso</option>
          <option value="on-time">No Prazo</option>
        </select>

        <span className="ml-auto text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Exibindo {filteredTasks.length} de {activeTasks.length} entregas
        </span>
      </div>

      {/* High-Density Delivery Audit Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Matriz Analítica de Entregas
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Clique em qualquer linha para abrir os detalhes
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-slate-500 dark:text-slate-400">
                <th className="px-4 py-2.5 text-left font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('code')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Código</span>
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-left font-medium">Entrega</th>
                <th className="px-4 py-2.5 text-left font-medium">Estágio</th>
                <th className="px-4 py-2.5 text-left font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('priority')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Prioridade</span>
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-left font-medium">Responsável</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('points')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer ml-auto"
                  >
                    <span>Pts</span>
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('loggedHours')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer ml-auto"
                  >
                    <span>Horas</span>
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Lead Time</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('dueDate')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer ml-auto"
                  >
                    <span>Prazo / SLA</span>
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    Nenhuma entrega encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((t) => {
                  const overdue = isTaskOverdue(t);
                  const lead = computeTaskLeadTimeDays(t);
                  const pInfo = PRIORITY_META[t.priority];

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTask(t)}
                      className="h-10 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        {t.code}
                      </td>
                      <td className="px-4 py-2 text-slate-900 dark:text-slate-100 font-medium max-w-[300px] truncate">
                        {t.title}
                      </td>
                      <td className="px-4 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {statusLabel(t.status)}
                      </td>
                      <td className={`px-4 py-2 font-medium whitespace-nowrap ${pInfo.colorClass}`}>
                        {pInfo.label}
                      </td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-400 truncate max-w-[140px]">
                        {t.assigneeName || '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {t.points}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {t.loggedHours}h / {t.estimatedHours}h
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {lead !== null ? `${lead} d` : '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {t.status === 'done' ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {t.completedDate || 'Concluído'} · Homologado
                          </span>
                        ) : overdue ? (
                          <span className="text-red-600 dark:text-red-400 font-semibold">
                            {t.dueDate} · Em Atraso
                          </span>
                        ) : t.dueDate ? (
                          <span className="text-slate-600 dark:text-slate-400">
                            {t.dueDate} · No Prazo
                          </span>
                        ) : (
                          <span className="text-slate-400">Sem prazo</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transition Event Audit Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Registro de Transições de Fluxo
          </h3>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Últimos {Math.min(25, events.length)} eventos
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {events.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma movimentação registrada ainda.
            </p>
          ) : (
            events.slice(0, 25).map((ev) => (
              <div
                key={ev.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    {ev.taskCode}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[280px]">
                    {ev.taskTitle}
                  </span>
                  <span className="text-slate-400 shrink-0" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 shrink-0">
                    {ev.fromStatus === 'none'
                      ? `Criado em ${ev.toStatus}`
                      : `${ev.fromStatus} → ${ev.toStatus}`}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 shrink-0">
                  <span className="truncate max-w-[260px]">{ev.note}</span>
                  <span className="font-mono tabular-nums">{ev.eventDate}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
