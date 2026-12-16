import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckSquare,
  Clock,
  Filter,
  Plus,
  Search,
} from 'lucide-react';
import {
  CATEGORY_META,
  KANBAN_COLUMNS,
  PRIORITY_META,
  ProjectDoc,
  TaskCategory,
  TaskDoc,
  TaskPriority,
  TaskStatus,
} from '../types/kanban';
import { isTaskOverdue } from '../lib/analytics';

interface KanbanBoardProps {
  project: ProjectDoc;
  tasks: TaskDoc[];
  loading: boolean;
  onOpenNewTask: (initialStatus: TaskStatus) => void;
  onOpenTask: (task: TaskDoc) => void;
  onMoveTask: (task: TaskDoc, toStatus: TaskStatus, newOrder: number, blockedNote?: string) => Promise<void>;
}

export function KanbanBoard({
  project,
  tasks,
  loading,
  onOpenNewTask,
  onOpenTask,
  onMoveTask,
}: KanbanBoardProps) {
  const [selectedStageTab, setSelectedStageTab] = useState<'all' | TaskStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // Prompt modal when moving a card into Blocked
  const [pendingBlockMove, setPendingBlockMove] = useState<{
    task: TaskDoc;
    newOrder: number;
  } | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState('');

  const activeTasks = useMemo(() => tasks.filter((t) => !t.isArchived), [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTasks.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (onlyOverdue && !isTaskOverdue(t)) return false;
      if (q) {
        const hay = `${t.code} ${t.title} ${t.assigneeName} ${t.blockedReason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTasks, searchQuery, priorityFilter, categoryFilter, onlyOverdue]);

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, TaskDoc[]> = {
      backlog: [],
      ready: [],
      'in-progress': [],
      blocked: [],
      'in-review': [],
      done: [],
    };
    filteredTasks.forEach((t) => {
      grouped[t.status].push(t);
    });
    (Object.keys(grouped) as TaskStatus[]).forEach((col) => {
      grouped[col].sort((a, b) => a.order - b.order);
    });
    return grouped;
  }, [filteredTasks]);

  const visibleColumns = useMemo(() => {
    if (selectedStageTab === 'all') return KANBAN_COLUMNS;
    return KANBAN_COLUMNS.filter((c) => c.id === selectedStageTab);
  }, [selectedStageTab]);

  async function initiateMove(task: TaskDoc, targetStatus: TaskStatus) {
    if (task.status === targetStatus) return;
    const targetList = tasksByColumn[targetStatus];
    const nextOrder =
      targetList.length > 0 ? targetList[targetList.length - 1].order + 100 : 100;

    if (targetStatus === 'blocked') {
      setBlockReasonInput(task.blockedReason || '');
      setPendingBlockMove({ task, newOrder: nextOrder });
      return;
    }

    await onMoveTask(task, targetStatus, nextOrder, '');
  }

  function handleDragStart(e: React.DragEvent, taskId: string) {
    setDraggingTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  }

  async function handleDrop(e: React.DragEvent, targetStatus: TaskStatus) {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
    setDraggingTaskId(null);
    if (!taskId) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    await initiateMove(task, targetStatus);
  }

  async function confirmBlockMove(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingBlockMove) return;
    const reason = blockReasonInput.trim() || 'Impedimento aguardando análise';
    const { task, newOrder } = pendingBlockMove;
    setPendingBlockMove(null);
    setBlockReasonInput('');
    await onMoveTask(task, 'blocked', newOrder, reason);
  }

  const stageOrder: TaskStatus[] = [
    'backlog',
    'ready',
    'in-progress',
    'blocked',
    'in-review',
    'done',
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Kanban Tabs & Filter Controls */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 space-y-3">
        {/* Stage Tabs Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Abas de estágios do Kanban"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedStageTab === 'all'}
              onClick={() => setSelectedStageTab('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedStageTab === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Todas ({activeTasks.length})
            </button>
            {KANBAN_COLUMNS.map((col) => {
              const count = activeTasks.filter((t) => t.status === col.id).length;
              const isSelected = selectedStageTab === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedStageTab(col.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${col.accentDotClass}`} aria-hidden="true" />
                  <span>{col.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <span>
              Total: <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{filteredTasks.length}</strong> entregas
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {filteredTasks.reduce((s, t) => s + t.points, 0)}
              </strong>{' '}
              pts
            </span>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código, título ou responsável..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            <select
              aria-label="Filtrar por prioridade"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-600"
            >
              <option value="all">Todas Prioridades</option>
              {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-600"
            >
              <option value="all">Todas Categorias</option>
              {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyOverdue((prev) => !prev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyOverdue
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Somente Atrasadas
            </button>

            {(searchQuery || priorityFilter !== 'all' || categoryFilter !== 'all' || onlyOverdue) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPriorityFilter('all');
                  setCategoryFilter('all');
                  setOnlyOverdue(false);
                }}
                className="px-2.5 py-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Kanban Columns Viewport */}
      {loading ? (
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {KANBAN_COLUMNS.map((col) => (
            <div
              key={col.id}
              className="h-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3 animate-pulse"
            >
              <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-24 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
              <div className="h-24 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`flex-1 overflow-x-auto kanban-scroll p-6 ${
            selectedStageTab === 'all'
              ? 'flex gap-4 items-start'
              : 'grid grid-cols-1 max-w-4xl w-full mx-auto'
          }`}
        >
          {visibleColumns.map((col) => {
            const colTasks = tasksByColumn[col.id];
            const wipLimit = project.wipLimits?.[col.wipKey] || 0;
            const overWip = wipLimit > 0 && colTasks.length > wipLimit;
            const colPoints = colTasks.reduce((sum, t) => sum + t.points, 0);
            const isDropTarget = dragOverColumn === col.id;
            const stageIdx = stageOrder.indexOf(col.id);

            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverColumn !== col.id) setDragOverColumn(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverColumn === col.id) setDragOverColumn(null);
                }}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`flex flex-col rounded-xl border transition-colors ${
                  selectedStageTab === 'all'
                    ? 'w-[310px] shrink-0 max-h-[calc(100vh-230px)]'
                    : 'w-full'
                } ${
                  isDropTarget
                    ? 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-400 dark:border-blue-600'
                    : overWip
                    ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-300 dark:border-amber-800'
                    : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Column Header */}
                <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${col.accentDotClass}`}
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {col.label}
                      </h3>
                      <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {wipLimit > 0 ? `${colTasks.length}/${wipLimit}` : colTasks.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {overWip ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Limite WIP excedido · {colPoints} pts
                        </span>
                      ) : (
                        <span>
                          {colPoints} pts · {col.shortDesc}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenNewTask(col.id)}
                    aria-label={`Adicionar entrega em ${col.label}`}
                    className="p-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-800 rounded-md transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Cards List */}
                <div
                  className={`p-3 space-y-2.5 overflow-y-auto kanban-scroll flex-1 ${
                    selectedStageTab !== 'all' ? 'grid sm:grid-cols-2 gap-3 space-y-0' : ''
                  }`}
                >
                  {colTasks.length === 0 ? (
                    <div className="py-8 px-3 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg">
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                        Nenhuma entrega em {col.label}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenNewTask(col.id)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        + Nova entrega
                      </button>
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const overdue = isTaskOverdue(task);
                      const doneSubtasks = task.subtasks.filter((s) => s.done).length;
                      const totalSubtasks = task.subtasks.length;
                      const priorityInfo = PRIORITY_META[task.priority];

                      return (
                        <article
                          key={task.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverColumn(null);
                          }}
                          className={`group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-grab active:cursor-grabbing ${
                            draggingTaskId === task.id ? 'opacity-45' : ''
                          }`}
                        >
                          {/* Top Line: Code + Priority + Points */}
                          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                {task.code}
                              </span>
                              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                                ·
                              </span>
                              <span className={`font-medium shrink-0 ${priorityInfo.colorClass}`}>
                                {priorityInfo.label}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                              {task.points} pts
                            </span>
                          </div>

                          {/* Card Title (Clickable to open Drawer/Modal) */}
                          <button
                            type="button"
                            onClick={() => onOpenTask(task)}
                            className="text-left w-full block text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 leading-snug line-clamp-2 mb-2 cursor-pointer"
                          >
                            {task.title}
                          </button>

                          {/* Unboxed Metadata Row */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2.5">
                            <span>{CATEGORY_META[task.category].label}</span>
                            {task.assigneeName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[130px]">{task.assigneeName}</span>
                              </>
                            )}
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                    overdue
                                      ? 'text-red-600 dark:text-red-400 font-semibold'
                                      : ''
                                  }`}
                                >
                                  <Calendar className="w-3 h-3 shrink-0" />
                                  {task.dueDate.slice(5).split('-').reverse().join('/')}
                                  {overdue && ' (Atraso)'}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Blocked Impediment Notice */}
                          {task.status === 'blocked' && task.blockedReason && (
                            <div className="mb-2.5 p-2 rounded-md bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/70 flex items-start gap-1.5 text-[11px] text-red-700 dark:text-red-300 leading-snug">
                              <AlertOctagon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{task.blockedReason}</span>
                            </div>
                          )}

                          {/* Bottom Progress + Quick Stage Controls */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-3 font-mono tabular-nums">
                              {totalSubtasks > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <CheckSquare className="w-3 h-3" />
                                  {doneSubtasks}/{totalSubtasks}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {task.loggedHours}h/{task.estimatedHours}h
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              {stageIdx > 0 && (
                                <button
                                  type="button"
                                  title={`Mover para ${stageOrder[stageIdx - 1]}`}
                                  aria-label={`Mover ${task.code} para estágio anterior`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    initiateMove(task, stageOrder[stageIdx - 1]);
                                  }}
                                  className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {stageIdx < stageOrder.length - 1 && (
                                <button
                                  type="button"
                                  title={`Avançar para ${stageOrder[stageIdx + 1]}`}
                                  aria-label={`Avançar ${task.code} para próximo estágio`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    initiateMove(task, stageOrder[stageIdx + 1]);
                                  }}
                                  className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Blocked Reason Prompt Modal */}
      {pendingBlockMove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form
            onSubmit={confirmBlockMove}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Registrar Motivo do Bloqueio ({pendingBlockMove.task.code})
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Documente o impedimento técnico ou dependência externa antes de mover para{' '}
              <strong>Blocked</strong>. Isso alimenta o relatório de gargalos em tempo real.
            </p>
            <input
              type="text"
              required
              autoFocus
              maxLength={300}
              value={blockReasonInput}
              onChange={(e) => setBlockReasonInput(e.target.value)}
              placeholder="Ex: Aguardando aprovação de segurança ou API externa..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPendingBlockMove(null);
                  setBlockReasonInput('');
                }}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Mover para Blocked
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
