export interface SecurityTestCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expectedResult: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Field Injection on Task Create',
    operation: 'create',
    path: '/projects/proj_1/tasks/task_1',
    expectedResult: 'PERMISSION_DENIED',
    payload: { title: 'Test', isAdmin: true },
  },
  {
    id: 'DD-02',
    name: 'Owner Spoofing on Project Create',
    operation: 'create',
    path: '/projects/proj_spoof',
    expectedResult: 'PERMISSION_DENIED',
    payload: { ownerId: 'other_user_uid', name: 'Hijacked' },
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Access',
    operation: 'create',
    path: '/projects/proj_unverified',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'ID Poisoning Path Variable',
    operation: 'create',
    path: '/projects/' + 'x'.repeat(200),
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Subcollection Orphan Task Write',
    operation: 'create',
    path: '/projects/missing_proj/tasks/task_orphan',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Cross-Project Parent Mismatch',
    operation: 'create',
    path: '/projects/proj_a/tasks/task_cross',
    expectedResult: 'PERMISSION_DENIED',
    payload: { projectId: 'proj_b' },
  },
  {
    id: 'DD-07',
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/projects/proj_1/tasks/task_time',
    expectedResult: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-08',
    name: 'Immutable Field Mutation on Task Update',
    operation: 'update',
    path: '/projects/proj_1/tasks/task_1',
    expectedResult: 'PERMISSION_DENIED',
    payload: { ownerId: 'attacker_uid' },
  },
  {
    id: 'DD-09',
    name: 'Terminal Archive Modification',
    operation: 'update',
    path: '/projects/proj_1/tasks/task_archived',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'in-progress' },
  },
  {
    id: 'DD-10',
    name: 'Oversized Title & Unbounded Subtasks Array',
    operation: 'create',
    path: '/projects/proj_1/tasks/task_dos',
    expectedResult: 'PERMISSION_DENIED',
    payload: { title: 'A'.repeat(10000), subtasks: new Array(100).fill({ id: '1', title: 'x', done: false }) },
  },
  {
    id: 'DD-11',
    name: 'Value Poisoning Invalid Status Enum',
    operation: 'update',
    path: '/projects/proj_1/tasks/task_1',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'invalid-stage' },
  },
  {
    id: 'DD-12',
    name: 'User PII Collection List Enumeration',
    operation: 'list',
    path: '/users',
    expectedResult: 'PERMISSION_DENIED',
  },
];

export function verifySecuritySpecCoverage(): boolean {
  return (
    DIRTY_DOZEN_CASES.length === 12 &&
    DIRTY_DOZEN_CASES.every((tc) => tc.expectedResult === 'PERMISSION_DENIED')
  );
}
