export type TaskStatus =
  | 'backlog'
  | 'ready'
  | 'in-progress'
  | 'blocked'
  | 'in-review'
  | 'done';

export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';

export type TaskCategory = 'feature' | 'bug' | 'infra' | 'design' | 'compliance';

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface WipLimits {
  backlog: number;
  ready: number;
  inProgress: number;
  blocked: number;
  inReview: number;
  done: number;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  updatedAt: unknown;
}

export interface ProjectDoc {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  description: string;
  taskCounter: number;
  wipLimits: WipLimits;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TaskDoc {
  id: string;
  projectId: string;
  ownerId: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: TaskCategory;
  points: number;
  estimatedHours: number;
  loggedHours: number;
  assigneeName: string;
  dueDate: string;
  startedDate: string;
  completedDate: string;
  blockedReason: string;
  order: number;
  isArchived: boolean;
  subtasks: SubtaskItem[];
  createdAt: unknown;
  updatedAt: unknown;
}

export interface StageEventDoc {
  id: string;
  projectId: string;
  ownerId: string;
  taskId: string;
  taskCode: string;
  taskTitle: string;
  fromStatus: 'none' | TaskStatus;
  toStatus: TaskStatus;
  points: number;
  eventDate: string;
  note: string;
  createdAt: unknown;
}

export interface KanbanColumnMeta {
  id: TaskStatus;
  label: string;
  shortDesc: string;
  wipKey: keyof WipLimits;
  accentDotClass: string;
  badgeTextClass: string;
}

export const KANBAN_COLUMNS: KanbanColumnMeta[] = [
  {
    id: 'backlog',
    label: 'Backlog',
    shortDesc: 'Demandas mapeadas e priorizadas',
    wipKey: 'backlog',
    accentDotClass: 'bg-slate-400',
    badgeTextClass: 'text-slate-600 dark:text-slate-400',
  },
  {
    id: 'ready',
    label: 'Ready',
    shortDesc: 'Especificadas e prontas para execução',
    wipKey: 'ready',
    accentDotClass: 'bg-sky-500',
    badgeTextClass: 'text-sky-700 dark:text-sky-400',
  },
  {
    id: 'in-progress',
    label: 'In-progress',
    shortDesc: 'Em desenvolvimento ativo',
    wipKey: 'inProgress',
    accentDotClass: 'bg-blue-600',
    badgeTextClass: 'text-blue-700 dark:text-blue-400',
  },
  {
    id: 'blocked',
    label: 'Blocked',
    shortDesc: 'Impedimentos críticos aguardando ação',
    wipKey: 'blocked',
    accentDotClass: 'bg-red-600',
    badgeTextClass: 'text-red-700 dark:text-red-400',
  },
  {
    id: 'in-review',
    label: 'In-review',
    shortDesc: 'Validação técnica, QA e revisão',
    wipKey: 'inReview',
    accentDotClass: 'bg-amber-500',
    badgeTextClass: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'done',
    label: 'Done',
    shortDesc: 'Entregas homologadas e concluídas',
    wipKey: 'done',
    accentDotClass: 'bg-emerald-600',
    badgeTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
];

export const PRIORITY_META: Record<TaskPriority, { label: string; colorClass: string; rank: number }> = {
  critical: { label: 'Crítica', colorClass: 'text-red-600 dark:text-red-400', rank: 4 },
  high: { label: 'Alta', colorClass: 'text-amber-600 dark:text-amber-400', rank: 3 },
  medium: { label: 'Média', colorClass: 'text-blue-600 dark:text-blue-400', rank: 2 },
  low: { label: 'Baixa', colorClass: 'text-slate-500 dark:text-slate-400', rank: 1 },
};

export const CATEGORY_META: Record<TaskCategory, { label: string }> = {
  feature: { label: 'Feature' },
  bug: { label: 'Correção' },
  infra: { label: 'Infraestrutura' },
  design: { label: 'Design / UX' },
  compliance: { label: 'Governança' },
};

export const DEFAULT_WIP_LIMITS: WipLimits = {
  backlog: 0,
  ready: 6,
  inProgress: 4,
  blocked: 2,
  inReview: 3,
  done: 0,
};
