import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_WIP_LIMITS,
  ProjectDoc,
  StageEventDoc,
  SubtaskItem,
  TaskCategory,
  TaskDoc,
  TaskPriority,
  TaskStatus,
  WipLimits,
} from '../types/kanban';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  clampHours,
  clampPoints,
  offsetIsoDate,
  sanitizeDateString,
  sanitizeProjectCode,
  sanitizeSubtasks,
  sanitizeWipLimits,
  todayIsoDate,
} from './validation';

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Usuário Iacto')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    const email = (user.email || '').trim().slice(0, BLUEPRINT_LIMITS.EMAIL_MAX);
    const photoURL = (user.photoURL || '').trim().slice(0, BLUEPRINT_LIMITS.PHOTO_URL_MAX);

    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateProjectInput {
  name: string;
  code: string;
  description: string;
  wipLimits?: WipLimits;
}

export async function createProject(ownerId: string, input: CreateProjectInput): Promise<string> {
  const projectsCol = collection(db, 'projects');
  const projectRef = doc(projectsCol);
  const path = `projects/${projectRef.id}`;
  try {
    await setDoc(projectRef, {
      ownerId,
      name: input.name.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX) || 'Novo Projeto',
      code: sanitizeProjectCode(input.code || 'IAC'),
      description: input.description.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_DESC_MAX),
      taskCounter: 0,
      wipLimits: sanitizeWipLimits(input.wipLimits || DEFAULT_WIP_LIMITS),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return projectRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectSettings(
  projectId: string,
  input: CreateProjectInput
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      name: input.name.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX) || 'Projeto',
      code: sanitizeProjectCode(input.code || 'IAC'),
      description: input.description.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_DESC_MAX),
      wipLimits: sanitizeWipLimits(input.wipLimits || DEFAULT_WIP_LIMITS),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectCascade(projectId: string, ownerId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const tasksSnap = await getDocs(
      query(
        collection(db, 'projects', projectId, 'tasks'),
        where('ownerId', '==', ownerId),
        limit(200)
      )
    );
    const eventsSnap = await getDocs(
      query(
        collection(db, 'projects', projectId, 'events'),
        where('ownerId', '==', ownerId),
        limit(300)
      )
    );

    const batch = writeBatch(db);
    tasksSnap.docs.forEach((d) => batch.delete(d.ref));
    eventsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'projects', projectId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateTaskInput {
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
  order: number;
}

export async function createTask(
  project: ProjectDoc,
  ownerId: string,
  input: CreateTaskInput
): Promise<string> {
  const path = `projects/${project.id}/tasks`;
  try {
    const nextCounter = Math.min(BLUEPRINT_LIMITS.TASK_COUNTER_MAX, project.taskCounter + 1);
    const taskCode = `${project.code}-${nextCounter}`.slice(0, BLUEPRINT_LIMITS.TASK_CODE_MAX);
    const taskRef = doc(collection(db, 'projects', project.id, 'tasks'));
    const eventRef = doc(collection(db, 'projects', project.id, 'events'));
    const today = todayIsoDate();
    const title = input.title.trim().slice(0, BLUEPRINT_LIMITS.TASK_TITLE_MAX) || 'Nova entrega';
    const points = clampPoints(input.points);

    const startedDate =
      input.status === 'in-progress' || input.status === 'in-review' || input.status === 'done'
        ? today
        : '';
    const completedDate = input.status === 'done' ? today : '';

    const batch = writeBatch(db);
    batch.update(doc(db, 'projects', project.id), {
      taskCounter: nextCounter,
      updatedAt: serverTimestamp(),
    });

    batch.set(taskRef, {
      projectId: project.id,
      ownerId,
      code: taskCode,
      title,
      description: input.description.trim().slice(0, BLUEPRINT_LIMITS.TASK_DESC_MAX),
      status: input.status,
      priority: input.priority,
      category: input.category,
      points,
      estimatedHours: clampHours(input.estimatedHours, BLUEPRINT_LIMITS.ESTIMATED_HOURS_MAX),
      loggedHours: clampHours(input.loggedHours, BLUEPRINT_LIMITS.LOGGED_HOURS_MAX),
      assigneeName: input.assigneeName.trim().slice(0, BLUEPRINT_LIMITS.ASSIGNEE_MAX),
      dueDate: sanitizeDateString(input.dueDate),
      startedDate,
      completedDate,
      blockedReason:
        input.status === 'blocked'
          ? input.blockedReason.trim().slice(0, BLUEPRINT_LIMITS.BLOCKED_REASON_MAX)
          : '',
      order: Math.max(0, Math.min(1000000, Math.round(input.order))),
      isArchived: false,
      subtasks: sanitizeSubtasks(input.subtasks),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(eventRef, {
      projectId: project.id,
      ownerId,
      taskId: taskRef.id,
      taskCode,
      taskTitle: title,
      fromStatus: 'none',
      toStatus: input.status,
      points,
      eventDate: today,
      note:
        input.status === 'blocked' && input.blockedReason.trim()
          ? input.blockedReason.trim().slice(0, BLUEPRINT_LIMITS.EVENT_NOTE_MAX)
          : `Entrega criada em ${input.status}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return taskRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moveTaskStage(
  projectId: string,
  ownerId: string,
  task: TaskDoc,
  toStatus: TaskStatus,
  newOrder: number,
  blockedNote = ''
): Promise<void> {
  const path = `projects/${projectId}/tasks/${task.id}`;
  try {
    const today = todayIsoDate();
    let startedDate = task.startedDate;
    if (!startedDate && (toStatus === 'in-progress' || toStatus === 'in-review' || toStatus === 'done')) {
      startedDate = today;
    }

    let completedDate = task.completedDate;
    if (toStatus === 'done') {
      completedDate = task.completedDate || today;
    } else if (task.status === 'done') {
      completedDate = '';
    }

    const blockedReason =
      toStatus === 'blocked'
        ? (blockedNote || task.blockedReason || 'Aguardando desbloqueio').trim().slice(0, BLUEPRINT_LIMITS.BLOCKED_REASON_MAX)
        : '';

    const batch = writeBatch(db);
    batch.update(doc(db, 'projects', projectId, 'tasks', task.id), {
      status: toStatus,
      order: Math.max(0, Math.min(1000000, Math.round(newOrder))),
      startedDate: sanitizeDateString(startedDate),
      completedDate: sanitizeDateString(completedDate),
      blockedReason,
      updatedAt: serverTimestamp(),
    });

    if (task.status !== toStatus) {
      const eventRef = doc(collection(db, 'projects', projectId, 'events'));
      batch.set(eventRef, {
        projectId,
        ownerId,
        taskId: task.id,
        taskCode: task.code,
        taskTitle: task.title,
        fromStatus: task.status,
        toStatus,
        points: clampPoints(task.points),
        eventDate: today,
        note:
          toStatus === 'blocked' && blockedReason
            ? blockedReason.slice(0, BLUEPRINT_LIMITS.EVENT_NOTE_MAX)
            : `Movido de ${task.status} para ${toStatus}`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskDetails(
  projectId: string,
  ownerId: string,
  existingTask: TaskDoc,
  updates: {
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
  }
): Promise<void> {
  const path = `projects/${projectId}/tasks/${existingTask.id}`;
  try {
    const today = todayIsoDate();
    const title = updates.title.trim().slice(0, BLUEPRINT_LIMITS.TASK_TITLE_MAX) || existingTask.title;
    const points = clampPoints(updates.points);

    let startedDate = sanitizeDateString(updates.startedDate);
    if (!startedDate && (updates.status === 'in-progress' || updates.status === 'in-review' || updates.status === 'done')) {
      startedDate = today;
    }

    let completedDate = sanitizeDateString(updates.completedDate);
    if (updates.status === 'done' && !completedDate) {
      completedDate = today;
    } else if (updates.status !== 'done') {
      completedDate = '';
    }

    const blockedReason =
      updates.status === 'blocked'
        ? updates.blockedReason.trim().slice(0, BLUEPRINT_LIMITS.BLOCKED_REASON_MAX)
        : '';

    const batch = writeBatch(db);
    batch.update(doc(db, 'projects', projectId, 'tasks', existingTask.id), {
      title,
      description: updates.description.trim().slice(0, BLUEPRINT_LIMITS.TASK_DESC_MAX),
      status: updates.status,
      priority: updates.priority,
      category: updates.category,
      points,
      estimatedHours: clampHours(updates.estimatedHours, BLUEPRINT_LIMITS.ESTIMATED_HOURS_MAX),
      loggedHours: clampHours(updates.loggedHours, BLUEPRINT_LIMITS.LOGGED_HOURS_MAX),
      assigneeName: updates.assigneeName.trim().slice(0, BLUEPRINT_LIMITS.ASSIGNEE_MAX),
      dueDate: sanitizeDateString(updates.dueDate),
      startedDate,
      completedDate,
      blockedReason,
      order: existingTask.order,
      subtasks: sanitizeSubtasks(updates.subtasks),
      updatedAt: serverTimestamp(),
    });

    if (existingTask.status !== updates.status) {
      const eventRef = doc(collection(db, 'projects', projectId, 'events'));
      batch.set(eventRef, {
        projectId,
        ownerId,
        taskId: existingTask.id,
        taskCode: existingTask.code,
        taskTitle: title,
        fromStatus: existingTask.status,
        toStatus: updates.status,
        points,
        eventDate: today,
        note:
          updates.status === 'blocked' && blockedReason
            ? blockedReason.slice(0, BLUEPRINT_LIMITS.EVENT_NOTE_MAX)
            : `Atualizado de ${existingTask.status} para ${updates.status}`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskSubtasksAndHours(
  projectId: string,
  taskId: string,
  subtasks: SubtaskItem[],
  loggedHours: number
): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
      subtasks: sanitizeSubtasks(subtasks),
      loggedHours: clampHours(loggedHours, BLUEPRINT_LIMITS.LOGGED_HOURS_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveTask(projectId: string, taskId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
      isArchived: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoProject(ownerId: string, userName: string): Promise<string> {
  const projectRef = doc(collection(db, 'projects'));
  const path = `projects/${projectRef.id}`;
  const assigneeLead = userName.trim().slice(0, 60) || 'Gustavo Alves';

  try {
    const batch = writeBatch(db);
    batch.set(projectRef, {
      ownerId,
      name: 'Plataforma Iacto Core',
      code: 'IAC',
      description:
        'Pipeline de entregas de engenharia, arquitetura de APIs, observabilidade e módulo financeiro Q4.',
      taskCounter: 12,
      wipLimits: DEFAULT_WIP_LIMITS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    interface SeedTaskSpec {
      num: number;
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      category: TaskCategory;
      points: number;
      estimatedHours: number;
      loggedHours: number;
      assigneeName: string;
      dueOffset: number;
      startOffset: number | null;
      doneOffset: number | null;
      blockedReason: string;
      subtasks: SubtaskItem[];
    }

    const demoTasks: SeedTaskSpec[] = [
      {
        num: 1,
        title: 'Autenticação federada OAuth2 com auditoria de sessão',
        description: 'Implementar refresh tokens rotativos e trilha de auditoria para sessões corporativas.',
        status: 'done',
        priority: 'critical',
        category: 'compliance',
        points: 8,
        estimatedHours: 16,
        loggedHours: 14.5,
        assigneeName: assigneeLead,
        dueOffset: -8,
        startOffset: 13,
        doneOffset: 10,
        blockedReason: '',
        subtasks: [
          { id: 's1a', title: 'Configurar provedor OAuth2', done: true },
          { id: 's1b', title: 'Validar assinatura JWT no gateway', done: true },
          { id: 's1c', title: 'Testes automatizados de expiração', done: true },
        ],
      },
      {
        num: 2,
        title: 'Motor de cálculo de métricas de fluxo em tempo real',
        description: 'Agregação diária de lead time, cycle time e throughput para painéis executivos.',
        status: 'done',
        priority: 'high',
        category: 'feature',
        points: 5,
        estimatedHours: 12,
        loggedHours: 11,
        assigneeName: 'Marina Costa',
        dueOffset: -5,
        startOffset: 11,
        doneOffset: 7,
        blockedReason: '',
        subtasks: [
          { id: 's2a', title: 'Série temporal de fluxo cumulativo', done: true },
          { id: 's2b', title: 'Exportação CSV UTF-8 BOM', done: true },
        ],
      },
      {
        num: 3,
        title: 'Migração do cluster PostgreSQL para réplicas multi-zona',
        description: 'Failover automático entre zonas com latência de replicação abaixo de 15ms.',
        status: 'done',
        priority: 'high',
        category: 'infra',
        points: 8,
        estimatedHours: 20,
        loggedHours: 22,
        assigneeName: 'Rafael Mendes',
        dueOffset: -3,
        startOffset: 9,
        doneOffset: 4,
        blockedReason: '',
        subtasks: [
          { id: 's3a', title: 'Provisionar réplica de leitura', done: true },
          { id: 's3b', title: 'Teste de failover controlado', done: true },
        ],
      },
      {
        num: 4,
        title: 'Corrigir race condition na fila de webhooks de pagamento',
        description: 'Garantir idempotência com chave única e backoff exponencial em retentativas.',
        status: 'done',
        priority: 'critical',
        category: 'bug',
        points: 3,
        estimatedHours: 6,
        loggedHours: 5.5,
        assigneeName: assigneeLead,
        dueOffset: -1,
        startOffset: 4,
        doneOffset: 2,
        blockedReason: '',
        subtasks: [
          { id: 's4a', title: 'Adicionar lock distribuído por transação', done: true },
          { id: 's4b', title: 'Cobrir cenários de duplicidade', done: true },
        ],
      },
      {
        num: 5,
        title: 'Novo fluxo de conciliação bancária automatizada',
        description: 'Importação OFX/CNAB com pareamento automático de lançamentos pendentes.',
        status: 'in-review',
        priority: 'high',
        category: 'feature',
        points: 8,
        estimatedHours: 18,
        loggedHours: 16,
        assigneeName: 'Marina Costa',
        dueOffset: 2,
        startOffset: 6,
        doneOffset: null,
        blockedReason: '',
        subtasks: [
          { id: 's5a', title: 'Parser CNAB 240 e OFX', done: true },
          { id: 's5b', title: 'Algoritmo de matching por valor e data', done: true },
          { id: 's5c', title: 'Revisão de código e aprovação QA', done: false },
        ],
      },
      {
        num: 6,
        title: 'Padronização de tokens visuais e contraste WCAG AA',
        description: 'Revisão tipográfica tabular e contraste nos módulos de relatórios.',
        status: 'in-review',
        priority: 'medium',
        category: 'design',
        points: 3,
        estimatedHours: 8,
        loggedHours: 7.5,
        assigneeName: 'Beatriz Lins',
        dueOffset: 3,
        startOffset: 5,
        doneOffset: null,
        blockedReason: '',
        subtasks: [
          { id: 's6a', title: 'Auditoria de contraste Light/Dark', done: true },
          { id: 's6b', title: 'Homologação de design', done: false },
        ],
      },
      {
        num: 7,
        title: 'Integração com gateway fiscal NF-e v4.0 assíncrono',
        description: 'Transmissão em lote com assinatura digital A1 e retorno de protocolo.',
        status: 'blocked',
        priority: 'critical',
        category: 'compliance',
        points: 13,
        estimatedHours: 28,
        loggedHours: 12,
        assigneeName: 'Rafael Mendes',
        dueOffset: -1,
        startOffset: 8,
        doneOffset: null,
        blockedReason: 'Aguardando liberação do certificado homologado pela SEFAZ estadual.',
        subtasks: [
          { id: 's7a', title: 'Montagem do XML assinado', done: true },
          { id: 's7b', title: 'Envio no ambiente de homologação', done: false },
        ],
      },
      {
        num: 8,
        title: 'Cache distribuído Redis para consultas de permissões RBAC',
        description: 'Reduzir p99 de validação de escopo de 42ms para menos de 5ms.',
        status: 'in-progress',
        priority: 'high',
        category: 'infra',
        points: 5,
        estimatedHours: 12,
        loggedHours: 6.5,
        assigneeName: assigneeLead,
        dueOffset: 4,
        startOffset: 3,
        doneOffset: null,
        blockedReason: '',
        subtasks: [
          { id: 's8a', title: 'Estratégia de invalidação por evento', done: true },
          { id: 's8b', title: 'Benchmark de carga 5k req/s', done: false },
        ],
      },
      {
        num: 9,
        title: 'Painel de SLA por squad e alertas preventivos de atraso',
        description: 'Notificação antecipada 24h antes do vencimento de entregas críticas.',
        status: 'in-progress',
        priority: 'medium',
        category: 'feature',
        points: 5,
        estimatedHours: 10,
        loggedHours: 4,
        assigneeName: 'Beatriz Lins',
        dueOffset: 5,
        startOffset: 2,
        doneOffset: null,
        blockedReason: '',
        subtasks: [
          { id: 's9a', title: 'Regra de cálculo de SLA restante', done: true },
          { id: 's9b', title: 'Tabela de auditoria ordenável', done: false },
        ],
      },
      {
        num: 10,
        title: 'API pública de exportação de entregas para BI corporativo',
        description: 'Endpoint paginado com cursor determinístico e token de leitura restrita.',
        status: 'ready',
        priority: 'medium',
        category: 'feature',
        points: 5,
        estimatedHours: 12,
        loggedHours: 0,
        assigneeName: 'Marina Costa',
        dueOffset: 8,
        startOffset: null,
        doneOffset: null,
        blockedReason: '',
        subtasks: [
          { id: 's10a', title: 'Definir contrato OpenAPI', done: true },
          { id: 's10b', title: 'Implementar cursor pagination', done: false },
        ],
      },
      {
        num: 11,
        title: 'Testes de carga e resiliência para fechamento mensal',
        description: 'Simular pico de 3x volume operacional sem degradação de throughput.',
        status: 'ready',
        priority: 'low',
        category: 'infra',
        points: 3,
        estimatedHours: 8,
        loggedHours: 0,
        assigneeName: 'Rafael Mendes',
        dueOffset: 10,
        startOffset: null,
        doneOffset: null,
        blockedReason: '',
        subtasks: [],
      },
      {
        num: 12,
        title: 'Assistente de importação em lote via planilhas XLSX',
        description: 'Mapeamento visual de colunas com pré-validação de esquema antes da gravação.',
        status: 'backlog',
        priority: 'low',
        category: 'feature',
        points: 8,
        estimatedHours: 16,
        loggedHours: 0,
        assigneeName: 'Beatriz Lins',
        dueOffset: 15,
        startOffset: null,
        doneOffset: null,
        blockedReason: '',
        subtasks: [],
      },
    ];

    const taskIdsByNum = new Map<number, string>();

    demoTasks.forEach((item, index) => {
      const taskRef = doc(collection(db, 'projects', projectRef.id, 'tasks'));
      taskIdsByNum.set(item.num, taskRef.id);
      const code = `IAC-${100 + item.num}`;
      const dueDate = offsetIsoDate(-item.dueOffset);
      const startedDate = item.startOffset !== null ? offsetIsoDate(item.startOffset) : '';
      const completedDate = item.doneOffset !== null ? offsetIsoDate(item.doneOffset) : '';

      batch.set(taskRef, {
        projectId: projectRef.id,
        ownerId,
        code,
        title: item.title,
        description: item.description,
        status: item.status,
        priority: item.priority,
        category: item.category,
        points: item.points,
        estimatedHours: item.estimatedHours,
        loggedHours: item.loggedHours,
        assigneeName: item.assigneeName,
        dueDate,
        startedDate,
        completedDate,
        blockedReason: item.blockedReason,
        order: (index + 1) * 100,
        isArchived: false,
        subtasks: item.subtasks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Log historical transition events so real-time productivity charts have rich trajectory
      const eventCreateRef = doc(collection(db, 'projects', projectRef.id, 'events'));
      batch.set(eventCreateRef, {
        projectId: projectRef.id,
        ownerId,
        taskId: taskRef.id,
        taskCode: code,
        taskTitle: item.title,
        fromStatus: 'none',
        toStatus: item.startOffset !== null ? 'ready' : item.status,
        points: item.points,
        eventDate: item.startOffset !== null ? offsetIsoDate(Math.min(13, item.startOffset + 1)) : offsetIsoDate(2),
        note: 'Planejamento inicial do ciclo',
        createdAt: serverTimestamp(),
      });

      if (item.startOffset !== null && item.status !== 'backlog' && item.status !== 'ready') {
        const startEventRef = doc(collection(db, 'projects', projectRef.id, 'events'));
        batch.set(startEventRef, {
          projectId: projectRef.id,
          ownerId,
          taskId: taskRef.id,
          taskCode: code,
          taskTitle: item.title,
          fromStatus: 'ready',
          toStatus: item.status === 'blocked' ? 'blocked' : 'in-progress',
          points: item.points,
          eventDate: offsetIsoDate(item.startOffset),
          note:
            item.status === 'blocked'
              ? item.blockedReason
              : 'Execução iniciada pela squad',
          createdAt: serverTimestamp(),
        });
      }

      if (item.doneOffset !== null && item.status === 'done') {
        const doneEventRef = doc(collection(db, 'projects', projectRef.id, 'events'));
        batch.set(doneEventRef, {
          projectId: projectRef.id,
          ownerId,
          taskId: taskRef.id,
          taskCode: code,
          taskTitle: item.title,
          fromStatus: 'in-review',
          toStatus: 'done',
          points: item.points,
          eventDate: offsetIsoDate(item.doneOffset),
          note: 'Homologado e entregue em produção',
          createdAt: serverTimestamp(),
        });
      }
    });

    await batch.commit();
    return projectRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export type { StageEventDoc };
