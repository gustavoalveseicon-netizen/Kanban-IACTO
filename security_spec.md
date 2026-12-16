# Security Specification — Kanban Iacto

## 1. Data Invariants
1. **User PII Isolation**: `/users/{userId}` documents contain user email addresses and may only be read (`get`), created, or updated by the authenticated user whose `uid` matches `userId` and whose email is verified. Collection `list` on `/users` is strictly forbidden.
2. **Project Ownership**: Every `/projects/{projectId}` document must belong to `request.auth.uid` (`ownerId == request.auth.uid`). `ownerId` and `createdAt` are immutable after creation.
3. **Master Gate Relational Integrity**: Every `/projects/{projectId}/tasks/{taskId}` and `/projects/{projectId}/events/{eventId}` document must verify parent project existence and ownership via `get(/databases/$(database)/documents/projects/$(projectId)).data.ownerId == request.auth.uid`, and `projectId` in the document must match the path parameter `{projectId}`.
4. **Immutable Audit Trail**: `/projects/{projectId}/events/{eventId}` documents are append-only (`create` and `read` only; `update` and `delete` are forbidden except project teardown via parent).
5. **Terminal State Locking**: Once a task has `isArchived == true`, no further updates are permitted on that task document.
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
7. **Strict Schema & Array Bounds**: Every entity is validated with `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` per action branch on update, regex guards on IDs (`^[a-zA-Z0-9_\-]+$`), string length limits, numeric range limits, and bounded `subtasks` array (`size() <= 20`) with element shape checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Task Create**: Adding `isAdmin: true` or `shadowRole: "superuser"` alongside valid Task fields -> **REJECTED** (`keys().hasOnly(...)`).
2. **Owner Spoofing on Project Create**: Creating `/projects/p1` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"` -> **REJECTED** (`data.ownerId == request.auth.uid`).
3. **Unverified Email Bypass**: Attempting any read/write when `request.auth.token.email_verified == false` -> **REJECTED** (`isVerified()`).
4. **ID Poisoning Path Variable**: Creating `/projects/AAAA...(200 chars)/tasks/t1` -> **REJECTED** (`isValidId(projectId)`).
5. **Subcollection Orphan Write**: Creating a task under `/projects/nonexistent_id/tasks/t1` -> **REJECTED** (Master Gate `exists()`/`get()` fails).
6. **Cross-Project Parent Mismatch**: Creating `/projects/projA/tasks/t1` with payload `projectId: "projB"` -> **REJECTED** (`data.projectId == projectId`).
7. **Timestamp Forgery**: Submitting `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> **REJECTED** (`data.createdAt == request.time`).
8. **Immutable Field Mutation**: Updating `ownerId`, `projectId`, `code`, or `createdAt` on an existing task -> **REJECTED** (action `affectedKeys().hasOnly(...)` + immutability check).
9. **Terminal Archive Modification**: Updating `title` or `status` of a task where `existing().isArchived == true` -> **REJECTED** (`!existing().isArchived`).
10. **Denial-of-Wallet Oversized String / Array**: Sending a 50KB `title` or 500 `subtasks` items -> **REJECTED** (`title.size() <= 140`, `subtasks.size() <= 20`).
11. **Invalid Enum / Value Poisoning**: Updating `status` to `"hacked"` or `points` to `999` -> **REJECTED** (`isValidTask(incoming())` validates enum & bounds).
12. **User PII Enumeration**: Attempting a `list` query on `/users` -> **REJECTED** (`allow list: if false` / no list rule).
