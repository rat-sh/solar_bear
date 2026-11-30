# Solar Bear Engineering & PR Decision Log

Every feature ported or engineered in **Solar Bear** is tracked with what was built, the problem it solves, and the architectural rationale behind it.

---

## PR #3 — `04-convex-schema-and-backend`
**Milestone:** M1 — IDE Foundation (Data & Auth Layer)

### What Was Built
- **`convex/schema.ts`**: Replaced the single prototype `project` table with the normalized 4-table Solar Bear IDE schema:
  - `projects` (`name`, `ownerId`, `updatedAt`, `importStatus`, `exportStatus`, `exportRepoUrl`, `settings`) indexed `by_owner`
  - `files` (`projectId`, `parentId`, `name`, `type`, `content`, `storageId`, `updatedAt`) indexed `by_project`, `by_parent`, `by_project_parent`
  - `conversations` (`projectId`, `title`, `updatedAt`) indexed `by_project`
  - `messages` (`conversationId`, `projectId`, `role`, `content`, `status`) indexed `by_conversation`, `by_project_status`
- **`convex/auth.ts`**: Added `verifyAuth` and `authorizeProjectAccess` helpers.
- **`convex/projects.ts`**: Added `create`, `get`, `getPartial`, `getById`, `rename`, and `updateSettings`.
- **`convex/files.ts`**: Added `getFiles`, `getFile`, `getFilePath`, `getFolderContents`, `createFile`, `createFolder`, `renameFile`, `deleteFile` (recursive directory & `_storage` cleanup), and `updateFile`.
- **`convex/conversations.ts`**: Added `create`, `getById`, `getByProject`, and `getMessages`.
- Removed legacy `convex/project.ts` and updated `src/app/page.tsx` reference so `main` stays type-safe.

### Problem Solved
- The initial prototype `project` table had no file hierarchy, no conversation/message persistence, no updated timestamps for recency sorting, and duplicated auth checks inside each handler.

### Why / Architectural Rationale
- **Composite `(projectId, parentId)` index** enables O(k) lazy folder expansion in the File Explorer without loading an entire repository tree upfront.
- **Centralized `authorizeProjectAccess(ctx, projectId)`** eliminates 13+ copies of identical auth + project-ownership boilerplate and enforces fail-closed authorization across projects, files, and conversations.
- **Recursive `deleteFile` with `_storage` cleanup** prevents orphaned child files or dangling binary storage blobs when deleting folders.
- **`updatedAt` propagation** on file mutations keeps project dashboard sorting ("Last updated") accurate in real time via Convex subscriptions.
