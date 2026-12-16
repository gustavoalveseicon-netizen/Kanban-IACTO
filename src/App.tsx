import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  FileSpreadsheet,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings2,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KanbanBoard } from './components/KanbanBoard';
import { LoginScreen } from './components/LoginScreen';
import { ProductivityDashboard } from './components/ProductivityDashboard';
import { ProjectModal } from './components/ProjectModal';
import { ReportsView } from './components/ReportsView';
import { TaskModal } from './components/TaskModal';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  archiveTask,
  createProject,
  createTask,
  deleteProjectCascade,
  deleteTask,
  moveTaskStage,
  seedDemoProject,
  syncUserProfile,
  updateProjectSettings,
  updateTaskDetails,
} from './lib/firestoreService';
import { ProjectDoc, StageEventDoc, TaskDoc, TaskStatus, WipLimits } from './types/kanban';

type ActiveSection = 'kanban' | 'analytics' | 'reports';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('iacto-theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [offlineWarning, setOfflineWarning] = useState(false);

  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [tasks, setTasks] = useState<TaskDoc[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [events, setEvents] = useState<StageEventDoc[]>([]);

  const [activeSection, setActiveSection] = useState<ActiveSection>('kanban');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Modals state
  const [projectModalState, setProjectModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
  }>({ open: false, mode: 'create' });

  const [taskModalState, setTaskModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    initialStatus: TaskStatus;
    taskId: string | null;
  }>({ open: false, mode: 'create', initialStatus: 'backlog', taskId: null });

  const syncedUidRef = useRef<string | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('iacto-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [isDark]);

  // Startup connection validation
  useEffect(() => {
    testConnection().then((ok) => {
      if (!ok) setOfflineWarning(true);
    });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      setAvatarError(false);

      if (currentUser && currentUser.emailVerified && syncedUidRef.current !== currentUser.uid) {
        syncedUidRef.current = currentUser.uid;
        syncUserProfile(currentUser).catch((err) => {
          console.error('Failed to sync profile:', err);
        });
      }

      if (!currentUser) {
        syncedUidRef.current = null;
        setProjects([]);
        setTasks([]);
        setEvents([]);
        setSelectedProjectId(null);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const emailVerified = Boolean(user?.emailVerified);

  // Subscribe to user's projects
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setProjectsLoading(false);
      return;
    }

    setProjectsLoading(true);
    const projectsPath = 'projects';
    const q = query(
      collection(db, projectsPath),
      where('ownerId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: ProjectDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProjectDoc, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setProjects(list);
        setProjectsLoading(false);

        setSelectedProjectId((prev) => {
          if (prev && list.some((p) => p.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, projectsPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  // Subscribe to tasks of active project
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !selectedProjectId) {
      setTasks([]);
      setTasksLoading(false);
      return;
    }

    setTasksLoading(true);
    const tasksPath = `projects/${selectedProjectId}/tasks`;
    const q = query(
      collection(db, 'projects', selectedProjectId, 'tasks'),
      where('ownerId', '==', uid),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: TaskDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TaskDoc, 'id'>),
        }));
        list.sort((a, b) => a.order - b.order);
        setTasks(list);
        setTasksLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, tasksPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified, selectedProjectId]);

  // Subscribe to stage transition events of active project
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !selectedProjectId) {
      setEvents([]);
      return;
    }

    const eventsPath = `projects/${selectedProjectId}/events`;
    const q = query(
      collection(db, 'projects', selectedProjectId, 'events'),
      where('ownerId', '==', uid),
      limit(400)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: StageEventDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StageEventDoc, 'id'>),
        }));
        list.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
        setEvents(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, eventsPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified, selectedProjectId]);

  const editingTask = useMemo(
    () => tasks.find((t) => t.id === taskModalState.taskId) ?? null,
    [tasks, taskModalState.taskId]
  );

  const editingTaskEvents = useMemo(
    () => (editingTask ? events.filter((e) => e.taskId === editingTask.id) : []),
    [events, editingTask]
  );

  async function handleSeedDemo() {
    if (!uid || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const newId = await seedDemoProject(uid, user?.displayName || 'Gustavo Alves');
      setSelectedProjectId(newId);
    } finally {
      setSeedingDemo(false);
    }
  }

  async function handleSaveProject(data: {
    name: string;
    code: string;
    description: string;
    wipLimits: WipLimits;
  }) {
    if (!uid) return;
    if (projectModalState.mode === 'create') {
      const newId = await createProject(uid, data);
      setSelectedProjectId(newId);
    } else if (activeProject) {
      await updateProjectSettings(activeProject.id, data);
    }
  }

  async function handleDeleteActiveProject() {
    if (!uid || !activeProject) return;
    await deleteProjectCascade(activeProject.id, uid);
  }

  const sectionTitleMap: Record<ActiveSection, string> = {
    kanban: 'Quadro Kanban',
    analytics: 'Produtividade em Tempo Real',
    reports: 'Relatórios e Auditoria',
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        Inicializando Kanban Iacto...
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <LoginScreen
          isDark={isDark}
          onToggleTheme={() => setIsDark((p) => !p)}
          offlineWarning={offlineWarning}
        />
      </ErrorBoundary>
    );
  }

  if (!user.emailVerified) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Verificação de E-mail Necessária
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Para proteger seus projetos e relatórios, acesse utilizando uma conta Google com e-mail verificado.
            </p>
            <button
              type="button"
              onClick={() => signOutUser()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Trocar de Conta
            </button>
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  const userDisplayName = user.displayName || user.email?.split('@')[0] || 'Usuário';
  const userInitials = userDisplayName
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Mobile Sidebar Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar Navigation (248px) */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-50 w-[248px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 no-print ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-5 space-y-6 overflow-y-auto">
            {/* Brand Zone */}
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                Kanban Iacto
              </span>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 lg:hidden cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Project Switcher */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Projeto Ativo
                </span>
                <button
                  type="button"
                  onClick={() => setProjectModalState({ open: true, mode: 'create' })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Novo
                </button>
              </div>

              {projects.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Selecionar projeto"
                    value={selectedProjectId || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.code}] {p.name}
                      </option>
                    ))}
                  </select>
                  {activeProject && (
                    <button
                      type="button"
                      title="Configurar projeto e limites WIP"
                      aria-label="Configurar projeto"
                      onClick={() => setProjectModalState({ open: true, mode: 'edit' })}
                      className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg shrink-0 cursor-pointer"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhum projeto criado
                </p>
              )}
            </div>

            {/* Primary Navigation Links */}
            <nav className="space-y-1" aria-label="Navegação principal">
              <button
                type="button"
                onClick={() => {
                  setActiveSection('kanban');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'kanban'
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>Quadro Kanban</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('analytics');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'analytics'
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Produtividade</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('reports');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'reports'
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Relatórios</span>
              </button>
            </nav>
          </div>

          {/* User Profile & Theme Footer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL && !avatarError ? (
                <img
                  src={user.photoURL}
                  alt={userDisplayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {userDisplayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsDark((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{isDark ? 'Claro' : 'Escuro'}</span>
              </button>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header Contract */}
          <header className="h-14 px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-8 shrink-0 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Abrir menu"
                onClick={() => setMobileMenuOpen(true)}
                className="p-1.5 text-slate-600 dark:text-slate-300 lg:hidden cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className="hidden sm:inline">Projetos</span>
                {activeProject && (
                  <>
                    <span className="hidden sm:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                      {activeProject.name}
                    </span>
                  </>
                )}
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                  {sectionTitleMap[activeSection]}
                </span>
              </div>
            </div>

            {activeProject && (
              <button
                type="button"
                onClick={() =>
                  setTaskModalState({
                    open: true,
                    mode: 'create',
                    initialStatus: 'backlog',
                    taskId: null,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Entrega</span>
              </button>
            )}
          </header>

          {/* Main Content Viewport */}
          <main className="flex-1 overflow-y-auto">
            {projectsLoading ? (
              <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Carregando seus projetos...
              </div>
            ) : !activeProject ? (
              <div className="max-w-2xl mx-auto my-14 p-8 sm:p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-5">
                <FolderKanban className="w-11 h-11 text-blue-600 dark:text-blue-400 mx-auto" />
                <div className="space-y-2">
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Bem-vindo ao Kanban Iacto
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
                    Comece criando um novo projeto do zero ou carregue o projeto modelo com 12 entregas distribuídas entre Backlog, Ready, In-progress, Blocked, In-review e Done para explorar os gráficos em tempo real.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={seedingDemo}
                    onClick={handleSeedDemo}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {seedingDemo ? 'Gerando Projeto...' : 'Carregar Projeto Demonstração'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProjectModalState({ open: true, mode: 'create' })}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Criar Projeto do Zero</span>
                  </button>
                </div>
              </div>
            ) : activeSection === 'kanban' ? (
              <KanbanBoard
                project={activeProject}
                tasks={tasks}
                loading={tasksLoading}
                onOpenNewTask={(initialStatus) =>
                  setTaskModalState({
                    open: true,
                    mode: 'create',
                    initialStatus,
                    taskId: null,
                  })
                }
                onOpenTask={(task) =>
                  setTaskModalState({
                    open: true,
                    mode: 'edit',
                    initialStatus: task.status,
                    taskId: task.id,
                  })
                }
                onMoveTask={async (task, toStatus, newOrder, blockedNote) => {
                  await moveTaskStage(activeProject.id, uid!, task, toStatus, newOrder, blockedNote);
                }}
              />
            ) : activeSection === 'analytics' ? (
              <ProductivityDashboard
                project={activeProject}
                tasks={tasks}
                events={events}
                onOpenNewTask={() =>
                  setTaskModalState({
                    open: true,
                    mode: 'create',
                    initialStatus: 'backlog',
                    taskId: null,
                  })
                }
              />
            ) : (
              <ReportsView
                project={activeProject}
                tasks={tasks}
                events={events}
                onOpenTask={(task) =>
                  setTaskModalState({
                    open: true,
                    mode: 'edit',
                    initialStatus: task.status,
                    taskId: task.id,
                  })
                }
              />
            )}
          </main>
        </div>

        {/* Modals */}
        <ProjectModal
          isOpen={projectModalState.open}
          mode={projectModalState.mode}
          initialProject={activeProject}
          onClose={() => setProjectModalState((p) => ({ ...p, open: false }))}
          onSave={handleSaveProject}
          onDelete={projectModalState.mode === 'edit' ? handleDeleteActiveProject : undefined}
        />

        {activeProject && (
          <TaskModal
            isOpen={taskModalState.open}
            mode={taskModalState.mode}
            initialStatus={taskModalState.initialStatus}
            task={editingTask}
            taskEvents={editingTaskEvents}
            defaultAssignee={userDisplayName}
            onClose={() => setTaskModalState((p) => ({ ...p, open: false }))}
            onCreate={async (input) => {
              const colTasks = tasks.filter((t) => !t.isArchived && t.status === input.status);
              const nextOrder =
                colTasks.length > 0 ? colTasks[colTasks.length - 1].order + 100 : 100;
              await createTask(activeProject, uid!, {
                ...input,
                order: nextOrder,
              });
            }}
            onUpdate={async (updates) => {
              if (!editingTask) return;
              await updateTaskDetails(activeProject.id, uid!, editingTask, updates);
            }}
            onArchive={
              editingTask
                ? async () => {
                    await archiveTask(activeProject.id, editingTask.id);
                  }
                : undefined
            }
            onDelete={
              editingTask
                ? async () => {
                    await deleteTask(activeProject.id, editingTask.id);
                  }
                : undefined
            }
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
