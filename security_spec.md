# Security Specification — Canopy GLA University Tree Tracker

## 1. Data Invariants
1. **Verified Identity:** Every read/write on operational collections requires an authenticated user with `email_verified == true`.
2. **PII Isolation:** `/users/{uid}` (which stores `email`) is readable and listable only by the owning `uid` or an admin. Public attribution uses `/members/{uid}` which stores only `name`, `role`, `department`, and `updatedAt`.
3. **Role Integrity:** Self-created user/member profiles can only be created with `role == 'volunteer'` unless the caller is a verified admin; users cannot self-promote `role` to `'gardener'`.
4. **Relational Integrity:** Every `careVisits`, `growthLogs`, `photos`, and `scheduledTasks` document must reference an existing `/trees/{treeId}` (`exists(...)`).
5. **Deceased / Removed RBAC:** Only verified admins or campus gardeners (`role == 'gardener'`) can create or update a tree with `status == 'Deceased / Removed'`.
6. **Terminal Task Locking:** Once a `scheduledTasks` document reaches `status == 'completed'` or `status == 'cancelled'`, it cannot be mutated again (except by admin correction).
7. **Atomic Task Completion:** Completing a task requires `existsAfter(/careVisits/{completion_care_visit_id})` in the same atomic batch.
8. **Temporal & Structural Integrity:** `createdAt == request.time` on create and is immutable on update; `updatedAt == request.time` on mutable updates; strict `keys().hasAll` + `keys().hasOnly` + `affectedKeys().hasOnly` enforced.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read on `/trees/tree-001`** (`auth == null`).
2. **Unverified email write** (`auth.token.email_verified == false`).
3. **Cross-user PII read on `/users/other-uid`** as volunteer.
4. **PII blanket list on `/users`** as volunteer.
5. **Role self-escalation on `/users/{uid}`** (`role: 'gardener'` during self-create or update).
6. **Shadow field injection on `/trees/{treeId}`** (`isVerified: true` ghost key).
7. **ID poisoning on `/trees/{treeId}`** (`treeId` containing `$` / spaces / >128 chars).
8. **Volunteer marking tree `Deceased / Removed`** on create or update.
9. **Identity spoofing on `/careVisits/{visitId}`** (`volunteer_id` != `request.auth.uid`).
10. **Orphaned growth log** (`tree_id: 'nonexistent-tree'` where `/trees/nonexistent-tree` does not exist).
11. **Non-atomic task completion** (updating `scheduledTasks` to `status: 'completed'` without writing linked `careVisits` doc in the same batch).
12. **Terminal state unlock** (updating a `completed` task back to `scheduled` or cancelling another user's task as a volunteer).
