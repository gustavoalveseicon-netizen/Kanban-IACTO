import { SubtaskItem, TaskCategory, TaskPriority, TaskStatus, WipLimits } from '../types/kanban';

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  ID_MAX_LEN: 128,
  PROJECT_NAME_MAX: 80,
  PROJECT_CODE_MIN: 2,
  PROJECT_CODE_MAX: 8,
  PROJECT_CODE_PATTERN: /^[A-Z0-9]+$/,
  PROJECT_DESC_MAX: 400,
  TASK_COUNTER_MAX: 100000,
  TASK_CODE_PATTERN: /^[A-Z0-9]+-[0-9]+$/,
  TASK_CODE_MAX: 20,
  TASK_TITLE_MAX: 140,
  TASK_DESC_MAX: 2000,
  ASSIGNEE_MAX: 80,
  DATE_PATTERN: /^(|\d{4}-\d{2}-\d{2})$/,
  REQUIRED_DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  BLOCKED_REASON_MAX: 300,
  SUBTASKS_MAX: 20,
  SUBTASK_TITLE_MAX: 140,
  POINTS_MIN: 1,
  POINTS_MAX: 21,
  ESTIMATED_HOURS_MAX: 500,
  LOGGED_HOURS_MAX: 1000,
  EVENT_NOTE_MAX: 300,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 160,
  PHOTO_URL_MAX: 500,
  WIP_MAX: 500,
} as const;

export const VALID_STATUSES: TaskStatus[] = [
  'backlog',
  'ready',
  'in-progress',
  'blocked',
  'in-review',
  'done',
];

export const VALID_PRIORITIES: TaskPriority[] = ['critical', 'high', 'medium', 'low'];
export const VALID_CATEGORIES: TaskCategory[] = ['feature', 'bug', 'infra', 'design', 'compliance'];

export function sanitizeProjectCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, BLUEPRINT_LIMITS.PROJECT_CODE_MAX);
  return cleaned.length >= 2 ? cleaned : cleaned.padEnd(2, 'X');
}

export function sanitizeDateString(raw: string): string {
  const trimmed = raw.trim().slice(0, 10);
  return BLUEPRINT_LIMITS.DATE_PATTERN.test(trimmed) ? trimmed : '';
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetIsoDate(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeSubtasks(items: SubtaskItem[]): SubtaskItem[] {
  return items
    .filter((item) => item.title.trim().length > 0)
    .slice(0, BLUEPRINT_LIMITS.SUBTASKS_MAX)
    .map((item, idx) => ({
      id: BLUEPRINT_LIMITS.ID_PATTERN.test(item.id)
        ? item.id.slice(0, BLUEPRINT_LIMITS.ID_MAX_LEN)
        : `sub_${Date.now()}_${idx}`,
      title: item.title.trim().slice(0, BLUEPRINT_LIMITS.SUBTASK_TITLE_MAX),
      done: Boolean(item.done),
    }));
}

export function sanitizeWipLimits(limits: WipLimits): WipLimits {
  const clampInt = (val: number) =>
    Math.max(0, Math.min(BLUEPRINT_LIMITS.WIP_MAX, Math.round(Number.isFinite(val) ? val : 0)));
  return {
    backlog: clampInt(limits.backlog),
    ready: clampInt(limits.ready),
    inProgress: clampInt(limits.inProgress),
    blocked: clampInt(limits.blocked),
    inReview: clampInt(limits.inReview),
    done: clampInt(limits.done),
  };
}

export function clampPoints(val: number): number {
  const rounded = Math.round(Number.isFinite(val) ? val : 3);
  return Math.max(BLUEPRINT_LIMITS.POINTS_MIN, Math.min(BLUEPRINT_LIMITS.POINTS_MAX, rounded));
}

export function clampHours(val: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.round(val * 10) / 10));
}
