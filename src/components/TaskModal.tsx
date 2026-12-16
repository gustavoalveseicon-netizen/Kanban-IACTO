import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  CheckSquare,
  Clock,
  History,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  KANBAN_COLUMNS,
  PRIORITY_META,
  StageEventDoc,
  SubtaskItem,
  TaskCategory,
  TaskDoc,
  TaskPriority,
  TaskStatus,
} from '../types/kanban';
import { BLUEPRINT_LIMITS, clampHours, clampPoints } from '../lib/validation';

interface TaskModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialStatus: TaskStatus;
  task: TaskDoc | null;
  taskEvents: StageEventDoc[];
  defaultAssignee: string;
  onClose: () => void;
  onCreate: (data: {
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
    blockedReason: string;
    subtasks: SubtaskItem[];
  }) => Promise<void>;
  onUpdate: (data: {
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
    subtasks: SubtaskItem[];
  }) => Promise<void>;
  onArchive?: () => Promise<void>;
  onDelete?: () => Promise<void>;
}

const FIBONACCI_POINTS = [1, 2, 3, 5, 8, 13, 21];

export function TaskModal({
  isOpen,
  mode,
  initialStatus,
  task,
  taskEvents,
  defaultAssignee,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
  onDelete,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('backlog');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [category, setCategory] = useState<TaskCategory>('feature');
  const [points, setPoints] = useState<number>(3);
  const [estimatedHours, setEstimatedHours] = useState<number>(8);
  const [loggedHours, setLoggedHours] = useState<number>(0);
  const [assigneeName, setAssigneeName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [startedDate, setStartedDate] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [blockedReason, setBlockedReason] = useState('');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [activeTab, setActiveTab] = useState<'details' | 'history'>('details');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('details');
    setConfirmDelete(false);
    setError(null);
    setNewSubtask('');

    if (mode === 'edit' && task) {
      setTitle(task.title);
      setDescription(task.description);
      setStatus(task.status);
      setPriority(task.priority);
      setCategory(task.category);
      setPoints(task.points);
      setEstimatedHours(task.estimatedHours);
      setLoggedHours(task.loggedHours);
      setAssigneeName(task.assigneeName);
      setDueDate(task.dueDate);
      setStartedDate(task.startedDate);
      setCompletedDate(task.completedDate);
      setBlockedReason(task.blockedReason);
      setSubtasks(task.subtasks || []);
    } else {
      setTitle('');
      setDescription('');
      setStatus(initialStatus);
      setPriority('medium');
      setCategory('feature');
      setPoints(3);
      setEstimatedHours(8);
      setLoggedHours(0);
      setAssigneeName(defaultAssignee);
      setDueDate('');
      setStartedDate('');
      setCompletedDate('');
      setBlockedReason('');
      setSubtasks([]);
    }
  }, [isOpen, mode, task, initialStatus, defaultAssignee]);

  if (!isOpen) return null;

  function handleAddSubtask() {
    const clean = newSubtask.trim().slice(0, BLUEPRINT_LIMITS.SUBTASK_TITLE_MAX);
    if (!clean || subtasks.length >= BLUEPRINT_LIMITS.SUBTASKS_MAX) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `sub_${Date.now()}_${prev.length}`, title: clean, done: false },
    ]);
    setNewSubtask('');
  }

  function handleToggleSubtask(id: string) {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  }

  function handleRemoveSubtask(id: string) {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('O título da entrega é obrigatório.');
      return;
    }
    if (status === 'blocked' && !blockedReason.trim()) {
      setError('Descreva o motivo do bloqueio para mover esta entrega para Blocked.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (mode === 'create') {
        await onCreate({
          title: cleanTitle,
          description,
          status,
          priority,
          category,
          points: clampPoints(points),
          estimatedHours: clampHours(estimatedHours, BLUEPRINT_LIMITS.ESTIMATED_HOURS_MAX),
          loggedHours: clampHours(loggedHours, BLUEPRINT_LIMITS.LOGGED_HOURS_MAX),
          assigneeName,
          dueDate,
          blockedReason,
          subtasks,
        });
      } else {
        await onUpdate({
          title: cleanTitle,
          description,
          status,
          priority,
          category,
          points: clampPoints(points),
          estimatedHours: clampHours(estimatedHours, BLUEPRINT_LIMITS.ESTIMATED_HOURS_MAX),
          loggedHours: clampHours(loggedHours, BLUEPRINT_LIMITS.LOGGED_HOURS_MAX),
          assigneeName,
          dueDate,
          startedDate,
          completedDate,
          blockedReason,
          subtasks,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a entrega.');
    } finally {
      setSaving(false);
    }
  }

  const completedSubtasksCount = subtasks.filter((s) => s.done).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            {mode === 'edit' && task && (
              <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                {task.code}
              </span>
            )}
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
              {mode === 'create' ? 'Nova Entrega no Kanban' : 'Detalhes da Entrega'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === 'edit' && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveTab('details')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'details'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Especificação
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Histórico ({taskEvents.length})</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {activeTab === 'history' && mode === 'edit' ? (
          <div className="p-6 overflow-y-auto space-y-4">
            {taskEvents.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                Nenhuma transição registrada ainda para esta entrega.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {taskEvents.map((ev) => (
                  <div key={ev.id} className="px-4 py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {ev.fromStatus === 'none'
                          ? `Criada em ${ev.toStatus}`
                          : `${ev.fromStatus} → ${ev.toStatus}`}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{ev.note}</p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {ev.eventDate}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Título da Entrega
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.TASK_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Implementar pipeline de faturamento recorrente"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Coluna Kanban
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {KANBAN_COLUMNS.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Prioridade
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_META[p].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {status === 'blocked' && (
                <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                  <label className="flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400 mb-1.5">
                    <AlertOctagon className="w-4 h-4 shrink-0" />
                    <span>Motivo do Bloqueio (Obrigatório em Blocked)</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.BLOCKED_REASON_MAX}
                    value={blockedReason}
                    onChange={(e) => setBlockedReason(e.target.value)}
                    placeholder="Ex: Dependência externa de credenciais de produção..."
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-red-200 dark:border-red-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Descrição Técnica & Critérios de Aceite
                </label>
                <textarea
                  rows={3}
                  maxLength={BLUEPRINT_LIMITS.TASK_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalhe os requisitos, dependências e critérios de homologação..."
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Story Points
                  </label>
                  <select
                    value={points}
                    onChange={(e) => setPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {FIBONACCI_POINTS.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt} pts
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Horas Estimadas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step={0.5}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(parseFloat(e.target.value || '0') || 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Horas Apontadas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={0.5}
                    value={loggedHours}
                    onChange={(e) => setLoggedHours(parseFloat(e.target.value || '0') || 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Prazo (SLA)
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Responsável
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.ASSIGNEE_MAX}
                    value={assigneeName}
                    onChange={(e) => setAssigneeName(e.target.value)}
                    placeholder="Nome do responsável"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>

                {mode === 'edit' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Início da Execução
                      </label>
                      <input
                        type="date"
                        value={startedDate}
                        onChange={(e) => setStartedDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Data de Conclusão
                      </label>
                      <input
                        type="date"
                        value={completedDate}
                        onChange={(e) => setCompletedDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Subtasks Checklist */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Checklist de Subtarefas ({completedSubtasksCount}/{subtasks.length})
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{loggedHours}h / {estimatedHours}h</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.SUBTASK_TITLE_MAX}
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Adicionar item de verificação..."
                    className="flex-1 px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    disabled={subtasks.length >= BLUEPRINT_LIMITS.SUBTASKS_MAX}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar
                  </button>
                </div>

                {subtasks.length > 0 && (
                  <div className="space-y-1.5">
                    {subtasks.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSubtask(sub.id)}
                          className="flex items-center gap-2.5 text-left text-sm flex-1 min-w-0 cursor-pointer"
                        >
                          {sub.done ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              sub.done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {sub.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSubtask(sub.id)}
                          aria-label="Remover subtarefa"
                          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              {mode === 'edit' ? (
                <div className="flex items-center gap-2">
                  {onArchive && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        setSaving(true);
                        await onArchive();
                        setSaving(false);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Arquivar
                    </button>
                  )}
                  {onDelete &&
                    (!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={async () => {
                            setSaving(true);
                            await onDelete();
                            setSaving(false);
                            onClose();
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-xs text-slate-500 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ))}
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {saving ? 'Salvando...' : mode === 'create' ? 'Criar Entrega' : 'Salvar Entrega'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
