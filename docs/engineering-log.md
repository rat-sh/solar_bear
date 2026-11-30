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

---

## PR #4 — `05-projects-dashboard`
**Milestone:** M1 — IDE Foundation (Dashboard, Branding & Auth Shell)

### What Was Built
- **Solar Bear Branding**: Added `public/logo.svg`, updated `src/app/layout.tsx` metadata (`Solar Bear`), and wired `sonner` toast notifications via `src/components/ui/sonner.tsx`.
- **Auth & Theme Shell (`src/components/providers.tsx`)**: Removed floating `<UserButton />` from `Providers`, cleaned unused Clerk imports, added `<TooltipProvider>`, and pinned `defaultTheme="dark"` so light OS mode does not clash with dark IDE tokens.
- **Projects Hooks (`src/features/projects/hooks/use-projects.ts`)**: Added `useProject`, `useProjects`, `useProjectsPartial`, `useCreateProject`, `useRenameProject`, and `useUpdateProjectSettings` with Convex optimistic updates.
- **Projects Dashboard UI**:
  - `src/features/projects/components/navbar.tsx` (dashboard + IDE header modes with `<UserButton />`, inline project rename, and sync status tooltip)
  - `src/features/projects/components/new-project-dialog.tsx` (`⌘J` project creation dialog)
  - `src/features/projects/components/projects-command-dialog.tsx` (`⌘K` fuzzy project switcher)
  - `src/features/projects/components/projects-list.tsx` (continue card, responsive project grid, empty state)
  - `src/features/projects/components/project-icon.tsx` (shared status icon mapper)
  - `src/features/projects/components/projects-view.tsx` and routes `src/app/page.tsx`, `src/app/projects/page.tsx`.
- **`src/components/ui/button.tsx`**: Added `highlight` variant for IDE toolbar buttons.

### Problem Solved
- `<UserButton />` rendered above the viewport inside `Providers`, `app/page.tsx` was a single test button, there was no dashboard or project navigation, and `@base-ui/react` triggers failed if given Radix `asChild` props.

### Why / Architectural Rationale
- **Base UI `render` prop composition**: `solar_bear` uses `@base-ui/react`, so `BreadcrumbLink`, `TooltipTrigger`, and `Link` wrappers use `render` / `buttonVariants` rather than Radix `asChild`, avoiding nested interactive DOM nodes.
- **Standalone project creation dialog (`api.projects.create`)**: Decouples M1 project creation from M3 AI prompt bootstrap (`/api/projects/create-with-prompt`) so M1 is immediately functional and testable end-to-end.
- **Shared `ProjectIcon` component**: Keeps grid cards and `⌘K` command search consistent without duplicating status icon logic.

