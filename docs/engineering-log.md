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

---

## PR #5 — `06-ide-layout-and-file-explorer`
**Milestone:** M1 — IDE Foundation (3-Panel IDE Shell & File Explorer)

### What Was Built
- **File Tree Hooks (`src/features/projects/hooks/use-files.ts`)**: Added `useFiles`, `useFile`, `useFilePath`, `useUpdateFile`, `useCreateFile`, `useCreateFolder`, `useRenameFile`, `useDeleteFile`, and `useFolderContents` with optimistic folder-first alphabetical sorting.
- **File Explorer (`src/features/projects/components/file-explorer/`)**:
  - `constants.ts`: Depth-based indentation helper (`getItemPadding`)
  - `loading-row.tsx`: Folder expansion skeleton spinner
  - `create-input.tsx`: Inline file/folder creation row with live `@react-symbols/icons` previews
  - `rename-input.tsx`: Inline rename row selecting filename stem before extension
  - `tree-item-wrapper.tsx`: Right-click Base UI context menu (`New File`, `New Folder`, `Rename`, `Delete Permanently`)
  - `tree.tsx` & `index.tsx`: Recursive lazy-loading tree, collapse-all key, toast error handling
- **3-Panel Resizable IDE Shell**:
  - `src/features/projects/components/project-id-layout.tsx` & `src/features/projects/components/project-id-view.tsx` using `react-resizable-panels` v4 (`FileExplorer | Editor Stage | Agent Chat & Swarm`) plus `Code / Canvas / Preview` workspace tabs
  - Routes `src/app/projects/[projectId]/layout.tsx`, `page.tsx`, and `error.tsx`.

### Problem Solved
- There was no IDE workspace route or file tree UI, and Radix-based `asChild` context menus / `allotment` layout imports were incompatible with `solar_bear`'s Base UI and `react-resizable-panels` v4 stack.

### Why / Architectural Rationale
- **Reused installed `react-resizable-panels` v4** (`ResizablePanelGroup` with pixel constraints) instead of adding `allotment`, keeping the dependency footprint lean and consistent with `src/components/ui/resizable.tsx`.
- **Callback-driven `selectedFileId` in M1**: Decouples `FileExplorer` from M2's CodeMirror tab store (`useEditor`) so users can already create, rename, delete, and inspect files + breadcrumbs before M2 starts.
- **Base UI `ContextMenuTrigger` `render` prop + `error.tsx` boundary**: Ensures valid DOM semantics and graceful recovery when opening deleted or unauthorized project IDs.


---

## PR #6 — `07-editor-store-and-codemirror`
**Milestone:** M2 — Code Editor + Tabs (State Store & CodeMirror 6 Core)

### What Was Built
- **Zustand Editor Store (`src/features/editor/store/use-editor-store.ts`) & Hook (`src/features/editor/hooks/use-editor.ts`)**: Per-project tab management (`openTabs`, `activeTabId`, `previewTabId`, `dirtyTabIds`) supporting VSCode-style preview vs pinned tabs, auto-promotion of preview tabs upon editing, and dirty state tracking.
- **CodeMirror 6 Extensions (`src/features/editor/extensions/`)**:
  - `custom-setup.ts`: Line numbers, fold gutter, history, bracket matching, close brackets, search, multi-cursor selection, autocompletion
  - `language-extension.ts`: JS, JSX, TS, TSX, Python, HTML, CSS, JSON/JSONC, Markdown/MDX syntax highlighting
  - `minimap.ts`: Code minimap via `@replit/codemirror-minimap`
  - `theme.ts`: Transparent background + `--font-plex-mono` typography + slim scrollbars paired with One Dark
- **CodeEditor Component (`src/features/editor/components/code-editor.tsx`)**: Mounts CodeMirror 6 with `@replit/codemirror-indentation-markers`, `Tab` indentation, and `Mod-s` (`Cmd/Ctrl+S`) immediate save hook.

### Problem Solved
- Selecting a file in Milestone 1 only displayed a static read-only `<pre>` placeholder with no multi-tab state, dirty tracking, language highlighting, minimap, or editable CodeMirror surface.

### Why / Architectural Rationale
- **Callback refs inside `CodeEditor`**: Holding `onChange` and `onSave` in refs guarantees parent re-renders (e.g., dirty indicator updates) never destroy and recreate `EditorView` or reset cursor position.
- **Auto-pin on dirty**: Calling `markDirty(projectId, fileId, true)` clears `previewTabId` if that tab was a preview tab, matching standard IDE ergonomics so unsaved edits aren't overwritten by single-clicking another file.
- **Explicit `@codemirror/*` packages**: Installing core CodeMirror packages explicitly avoids implicit peer resolution issues across TypeScript and Next.js Turbopack.

---

## PR #7 — `08-editor-tabs-breadcrumbs-and-autosave`
**Milestone:** M2 — Code Editor + Tabs (Tab Strip, Breadcrumbs, Auto-Save & IDE Wiring)

### What Was Built
- **`TopNavigation` (`src/features/editor/components/top-navigation.tsx`)**: Horizontal scrollable tab bar displaying VSCode file icons, preview tab italics, dirty indicator dots, close buttons, and double-click to pin.
- **`FileBreadcrumbs` (`src/features/editor/components/file-breadcrumbs.tsx`)**: Hierarchical path trail (`src > components > ...`) with leaf file icon and live `"Unsaved changes..."` / `"Synced"` status indicator.
- **`EditorView` (`src/features/editor/components/editor-view.tsx`)**: Connects `useEditor`, `useFile`, `useUpdateFile`, and `CodeEditor` with 1200ms debounced auto-save, `Ctrl/Cmd+S` immediate flush, pending-edit flush on tab switch/unmount, binary file notice, and Solar Bear empty state.
- **IDE Wiring**: Updated `FileExplorer`, `Tree`, and `ProjectIdView` to drive `useEditor(projectId)` directly and mount `<EditorView />` inside the center resizable panel while preserving CodeMirror state across `Code / Canvas / Preview` tab switches.

### Problem Solved
- Switching tabs quickly during a debounce window could lose pending keystrokes, and `FileExplorer` was temporarily coupled via M1 callback props (`selectedFileId`) to a read-only placeholder.

### Why / Architectural Rationale
- **Flush-on-switch (`pendingEditRef`)**: Guarantees debounced edits are persisted to Convex even if the user immediately clicks another tab or closes the panel before 1200ms elapses.
- **Visibility toggle (`visible` / `invisible`) on `editor` tab**: Matches Polaris so switching to Canvas or Preview preserves open editor scroll/cursor position instead of unmounting CodeMirror.
- **Store-coupled `FileExplorer` + `Tree`**: Removes prop drilling and automatically opens newly created files in pinned tabs and closes tabs when deleted.

---

## PR #8 — `09-ai-providers-system-and-inngest`
**Milestone:** M3 — AI Chat + Inline Intelligence (Providers, Convex System Bridge & Inngest Orchestration)

### What Was Built
- **Multi-Provider AI Registry (`src/lib/ai-models.ts`) & Store (`src/features/ai/store/use-ai-settings-store.ts`)**: Unified catalog supporting Google Gemini (`gemini-2.5-flash`, `gemini-2.5-pro`) and Anthropic Claude (`claude-sonnet-4-20250514`, `claude-3-5-haiku-20241022`) for both Vercel AI SDK and `@inngest/agent-kit`, plus Zustand store for selected model, Prompt Refiner toggle, and attached editor snippet.
- **Internal Convex System API (`convex/system.ts`) & HTTP Client (`src/lib/convex-client.ts`)**: Authenticated server-only queries/mutations (`SOLAR_BEAR_INTERNAL_KEY` with fallback) for conversation messages, processing status, title updates, and agent project file CRUD.
- **Inngest v4 Agent Pipeline**:
  - `src/inngest/client.ts` & `src/app/api/inngest/route.ts`
  - `src/features/conversations/inngest/tools/*` (7 workspace file tools backed by shared `validateParentFolder` and `requireExistingItem` helpers)
  - `src/features/conversations/inngest/process-message.ts` (durable multi-turn agent loop with auto-titling and cancellation).

### Problem Solved
- Polaris hardcoded Anthropic Claude models and duplicated folder/file lookup logic across every Inngest tool file, while its Inngest v3 3-argument `createFunction` signature would fail typechecking under `inngest@4`.

### Why / Architectural Rationale
- **Provider-agnostic resolver (`resolveAiSdkModel` / `resolveAgentKitModel`)**: Supports Gemini free-tier defaults and Claude flagship coding models seamlessly from a single model selector, with deterministic fallback when only one key is configured.
- **Shared `tool-helpers.ts`**: Eliminates duplicated `getFileById` folder/file checks across `createFiles`, `createFolder`, `updateFile`, `renameFile`, and `deleteFiles`.
- **Inngest v4 `triggers` config**: Uses the v4 `createFunction({ triggers: ... }, handler)` contract verified against installed SDK definitions.

---

## PR #9 — `10-inline-ai-and-quick-edit`
**Milestone:** M3 — AI Chat + Inline Intelligence (Ghost Text, Cmd+K Quick Edit & Selection Actions)

### What Was Built
- **Inline AI Endpoints**:
  - `src/app/api/suggestion/route.ts`: Authenticated (`Clerk`) ghost-text completion endpoint supporting the active provider/model via `resolveAiSdkModel`. Returns empty suggestion cleanly when no API key is configured.
  - `src/app/api/quick-edit/route.ts`: Authenticated `Cmd+K` code transformation endpoint using `ai@7` `Output.object` structured generation.
- **CodeMirror 6 Inline Extensions (`src/features/editor/extensions/`)**:
  - `suggestion/fetcher.ts` & `suggestion/index.ts`: Debounced (`450ms`) ghost-text decoration plugin with `Tab` accept and `Escape` dismiss.
  - `quick-edit/fetcher.ts` & `quick-edit/index.ts`: `Mod-k` (`Cmd/Ctrl+K`) inline selection editor supporting pre-populated presets and `AbortController` cleanup.
  - `selection-tooltip.ts`: Floating selection action bar (`Add to Chat`, `Explain`, `Refactor`, `Fix`, `Quick Edit ⌘K`) wired to `useAiSettingsStore`.
- **Editor Integration (`src/features/editor/components/code-editor.tsx`)**: Mounted `suggestion`, `quickEdit`, and `selectionTooltip` extensions.

### Problem Solved
- Polaris held `debounceTimer`, `isWaitingForSuggestion`, and `editorView` in module-level globals (causing cross-tab races and leaked listeners), left `"Add to Chat"` unwired, and returned 500s without graceful key checks.

### Why / Architectural Rationale
- **Instance-scoped `ViewPlugin` state & `Tooltip.create(view)`**: Eliminates global mutable `EditorView` references and isolates abort controllers per editor lifecycle.
- **Active `useAiSettingsStore` bridge**: Allows the selection toolbar (`Add to Chat`, `Explain`) and inline endpoints to respect the user's selected model immediately.
- **Zero-noise suggestion fallback**: Returning `{ suggestion: "" }` when no AI provider key is set keeps keystrokes responsive without flooding error toasts.

---

## PR #10 — `11-ai-chat-and-prompt-refiner`
**Milestone:** M3 — AI Chat + Inline Intelligence (Conversation Sidebar, Model Selector & Prompt Refiner v1)

### What Was Built
- **Server Dispatch & Cancellation Routes**:
  - `src/app/api/messages/route.ts` & `src/app/api/messages/cancel/route.ts`: Clerk-authenticated endpoints verifying `project.ownerId === userId` via `api.system.getProjectById`, cancelling overlapping runs, persisting Convex messages, and dispatching Inngest `message/sent` events with `modelId`.
  - `src/app/api/refine-prompt/route.ts`: **Prompt Refiner v1** analyzing raw prompts + workspace files + attached snippets via `ai@7` `Output.object` (with deterministic heuristic fallback when no LLM API key is configured).
- **Conversation Hooks & UI (`src/features/conversations/`)**:
  - `hooks/use-conversations.ts` (`useConversation`, `useMessages`, `useConversations`, `useCreateConversation`)
  - `components/model-selector.tsx` (switch Gemini 2.5 Flash / Gemini 2.5 Pro / Claude Sonnet 4 / Claude 3.5 Haiku)
  - `components/prompt-refiner-card.tsx` (interactive *"Is this what you mean?"* spec card with scope targets, clickable clarifying options, editable spec, Confirm & Run / Run Original)
  - `components/past-conversations-dialog.tsx` & `components/conversation-sidebar.tsx` (Markdown rendering, processing/cancelled states, copy button, attached editor snippet chip, `Refine` switch).
- **IDE Integration (`src/features/projects/components/project-id-view.tsx`)**: Replaced placeholder right panel with `<ConversationSidebar projectId={projectId} />`.

### Problem Solved
- Polaris did not verify `project.ownerId === userId` in `/api/messages` or `/api/messages/cancel`, had no model selector, and sent ambiguous raw prompts directly to an expensive coding model without pre-flight clarification.

### Why / Architectural Rationale
- **Pre-flight Prompt Refiner (`Refine` toggle on by default)**: Catches vague requests before triggering multi-turn agent tool loops, saving tokens while remaining one-click skippable (`Run Original` or toggle off).
- **Heuristic fallback in `/api/refine-prompt`**: Keeps Prompt Refiner testable offline or before API keys are configured in `.env.local`.
- **Server-side ownership verification (`api.system.getProjectById`)**: Enforces multi-tenant isolation on all message dispatch and cancellation endpoints.
- **Client/Server AI Boundary (`src/lib/ai-catalog.ts` + `next.config.ts` `serverExternalPackages`)**: Split pure UI model metadata away from `@inngest/agent-kit` and marked `@inngest/agent-kit` and `@modelcontextprotocol/sdk` as server external packages so Turbopack never bundles Node `fs`/`child_process` into browser bundles or App Routes.

---

## PR #11 — `12-canvas-schema-and-sync-engine`
**Milestone:** M4 — Visual Canvas (Convex Persistence & Two-Way Code Sync Engine)

### What Was Built
- **Convex Persistence (`convex/schema.ts`, `convex/canvases.ts`)**: Added the `canvases` table (`architecture`, `erd`, `api-flow`, `user-flow`, `component-tree`) indexed by `by_project` and `by_project_kind`, with `getByProject`, `getOrCreate`, and `save` mutations guarded by `authorizeProjectAccess`.
- **Two-Way Sync Engine (`src/features/canvas/lib/`)**:
  - `types.ts`: Typed canvas graph model (`CanvasNode`, `CanvasEdge`, `ErdColumn`, 14 shape variants)
  - `code-generators.ts`: Canvas -> Code (`generateSqlMigration`, `generateApiRoutesCode`, `generateComponentTreeCode`, `generateArchitectureSpec`)
  - `code-parsers.ts`: Code -> Canvas (`parseSqlToCanvas`, `parseApiFilesToCanvas`, `parseReactComponentsToCanvas`)
  - `mermaid-codec.ts`: Bidirectional Mermaid `erDiagram` and `flowchart TD` import/export
  - `__tests__/sync-engine.test.ts`: Unit tests covering SQL round-trip, API route & React tree extraction, and Mermaid import/export.

### Problem Solved
- Traditional AI IDEs force developers to write brittle Mermaid text for diagrams with zero connection to actual SQL schemas, API endpoints, or component trees.

### Why / Architectural Rationale
- **Typed structured node metadata**: Storing `columns`, `method`, and `path` cleanly inside `CanvasNodeData` enables deterministic two-way sync without brittle regex hacks over visual shapes.
- **Pure dependency-free `src/features/canvas/lib/*`**: Allows instant server/client execution and fast `bun test` verification independent of React Flow DOM mounting.

---

## PR #12 — `13-visual-canvas-ui-and-libraries`
**Milestone:** M4 — Visual Canvas (React Flow UI, Custom Shape Libraries & Import/Export)

### What Was Built
- **Convex Canvas Hooks (`src/features/canvas/hooks/use-canvases.ts`)**: Real-time `useCanvases`, `useGetOrCreateCanvas`, and `useSaveCanvas`.
- **Shape Libraries & Templates (`src/features/canvas/lib/palette-catalog.ts`)**: 14 shapes across System Architecture, Database ERD, API Flow, User Flow, and Component Tree, with starter diagrams per mode.
- **Custom Interactive Nodes**:
  - `src/features/canvas/components/nodes/erd-table-node.tsx`: Editable table name, PK toggle, inline column add/remove, typed columns.
  - `src/features/canvas/components/nodes/diagram-shape-node.tsx`: Category-badged architecture/API/UX/component cards with double-click inline rename and 4-way connection handles.
- **Canvas Workspace (`src/features/canvas/components/`)**:
  - `shape-palette.tsx`: Drag-and-drop and click-to-insert shape sidebar
  - `mermaid-dialog.tsx`: Interactive Mermaid import/export modal
  - `export-image.ts` & `visual-canvas.tsx`: React Flow canvas with dark grid, minimap, controls, debounced Convex persistence, `Sync From Code`, `Sync To Code`, SVG, PNG, and Mermaid actions.

### Problem Solved
- Provided a native draw.io-style visual modeling environment inside the IDE without requiring manual Mermaid authoring, while keeping PNG/SVG/Mermaid exports available.

### Why / Architectural Rationale
- **`@xyflow/react` v13**: Chosen for typed interactive nodes (`ErdTableNode`, `DiagramShapeNode`) that map 1:1 to SQL migrations, API routes, and React components.
- **Pure vector SVG builder + Canvas PNG rasterizer (`export-image.ts`)**: Avoids DOM CSS `oklch`/CORS failures common with DOM-screenshot libraries (`html-to-image`).

---

## PR #13 — `14-canvas-ide-integration`
**Milestone:** M4 — Visual Canvas (IDE Workspace Integration & Verification)

### What Was Built
- **`ProjectIdView` (`src/features/projects/components/project-id-view.tsx`)**: Replaced the Milestone 4 Visual Canvas placeholder with live `<VisualCanvas projectId={projectId} />` in the `Canvas` workspace tab.

### Problem Solved
- Connected the interactive React Flow Visual Canvas and two-way Convex file sync directly into the main IDE navigation bar alongside `Code` and `Preview`.

### Why / Architectural Rationale
- **Seamless workspace tab switching**: Developers can draw tables/routes in `Canvas`, click `Sync To Code`, and switch back to `Code` to see generated SQL/TSX files immediately in File Explorer and CodeMirror without losing editor state.

---

## PR #14 — `15-engine-fastapi-sqlalchemy-auth`
**Milestone:** M5 — Code Intelligence Engine (Python 3.12 + FastAPI + SQLAlchemy 2.0 + Auth)

### What Was Built
- **`solar_bear_engine/`** standalone Python 3.12 + FastAPI microservice inside `solar_bear/`:
  - `pyproject.toml`, `.python-version`, `.env.example`, `README.md`
  - SQLAlchemy 2.0 `Mapped` models (`GraphSnapshot`, `GraphNodeModel`, `GraphEdgeModel`, `FileExtractionCache`, `ApiToken`) in `src/solar_bear_engine/db/models.py`
  - Initial Alembic migration `alembic/versions/0001_initial_graph_schema.py`
  - Constant-time SHA-256 Bearer token verification (`src/solar_bear_engine/auth.py`)
  - Liveness/readiness probes `/healthz` & `/readyz` (`src/solar_bear_engine/api/routes_health.py`)
  - Integration tests (`tests/test_health_and_auth.py`).

### Problem Solved
- Established the isolated Python 3.12 code intelligence backend with hashed API token auth, database schema migrations, and readiness probing before layering in AST/tree-sitter graph indexing.

### Why / Architectural Rationale
- **Standalone Python service inside `solar_bear/solar_bear_engine/`**: Keeps Python dependencies, `.venv`, and Docker infrastructure cleanly isolated from Next.js while recording all Milestone 5 PRs in the single `rat-sh/solar_bear` Git graph.
- **SQLAlchemy 2.0 + SQLite/PostgreSQL dual support**: Uses PostgreSQL 16 in Docker/production and zero-infra SQLite in fast unit/CI runs.

---

## PR #15 — `16-engine-indexer-and-graph-api`
**Milestone:** M5 — Code Intelligence Engine (Python AST + tree-sitter Indexer & Graph Query API)

### What Was Built
- **Code Extraction**:
  - `src/solar_bear_engine/indexer/extractor_python.py`: Python `ast` scanner extracting qualified symbols (`Class.method`), imports (`sys.stdlib_module_names`), aliases, inheritance, and calls.
  - `src/solar_bear_engine/indexer/extractor_js.py`: `tree-sitter` JS/JSX/TS/TSX extractor handling ESM/CommonJS imports, bindings, functions, classes, interfaces, types, enums, and call sites.
  - `src/solar_bear_engine/indexer/resolver.py`: Python relative/package import resolver, JS relative + `tsconfig.json`/`jsconfig.json` path alias (`@/*`) resolver, runtime/package/unresolved classification.
- **Global Graph Assembly & Incremental Cache (`src/solar_bear_engine/indexer/graph_builder.py`)**:
  - Supports both disk workspaces (`index_workspace_path`) and Convex/cloud file snapshots (`index_snapshot_files`)
  - Language-isolated 3-tier call resolution (`proven`, `ambiguous` up to 8 candidates, `unresolved` counted)
  - Incremental `FileExtractionCache` by stat stamp / content hash while re-resolving cross-file edges globally.
- **Graph Queries & FastAPI Endpoints (`src/solar_bear_engine/query/graph_queries.py`, `api/routes_graph.py`)**:
  - `POST /v1/index/snapshot`, `POST /v1/index/workspace`
  - `GET /v1/impact`, `/v1/callers`, `/v1/callees`, `/v1/search`, `/v1/defines`, `/v1/scope`, `/v1/path`
- **Tests (`tests/test_indexer.py`, `tests/test_graph_api.py`)**.

### Problem Solved
- Translated Genesis Kit's graph indexing and BFS query semantics into a clean, type-safe Python FastAPI service with true `tree-sitter` AST JS/TS parsing and HTTP snapshot support for Convex workspaces.

### Why / Architectural Rationale
- **Both `index_snapshot_files` and `index_workspace_path`**: Allows Solar Bear IDE's Convex-backed cloud files to be indexed instantaneously alongside local disk repositories.
- **3-tier confidence resolution (`proven` / `ambiguous` / `unresolved`)**: Prevents agents from acting on guessed symbol matches when multiple functions share a name.

---

## PR #16 — `17-engine-docker-nginx-ci`
**Milestone:** M5 — Code Intelligence Engine (Docker Compose + Nginx Reverse Proxy + GitHub Actions CI)

### What Was Built
- **Containerization (`solar_bear_engine/`)**:
  - `.dockerignore`: Excludes local virtual environments, caches, SQLite DBs, and tests from Docker build context.
  - `Dockerfile`: Python 3.12-slim multi-stage `uv` dependency install running under a dedicated non-root `solarbear` user with `/healthz` healthcheck and automatic `alembic upgrade head` on startup.
  - `nginx/nginx.conf`: Reverse proxy upstreaming to `api:8000` with `limit_req_zone` (`30r/s`, burst `60`, HTTP `429`), 16 MB snapshot body support, and hardening headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
  - `docker-compose.yml`: Full production-shaped stack (`postgres:16-alpine`, `valkey/valkey:8-alpine`, `api`, `nginx:1.27-alpine`) with service healthchecks and persistent volumes.
- **CI Pipeline (`.github/workflows/engine-ci.yml`)**:
  - Runs `ruff check .`, `mypy src`, `pytest -v`, `bandit -r src -q`, `docker compose config -q`, and `docker/build-push-action` image validation on pushes/PRs touching `solar_bear_engine/**`.

### Problem Solved
- Packaged the Python Code Intelligence Engine into a reproducible multi-container stack with PostgreSQL 16, Valkey 8, rate-limited Nginx proxy, automatic schema migrations, and automated CI quality/security gates.

### Why / Architectural Rationale
- **Non-root `solarbear` user + frozen `uv.lock`**: Minimizes container attack surface while guaranteeing deterministic dependency versions across local development and CI.
- **Nginx reverse proxy layer**: Enforces request rate limits, body caps, and security headers before traffic reaches FastAPI workers.

---

## PR #17 — `18-ide-blast-radius-panel`
**Milestone:** M5 — Code Intelligence Engine (IDE Blast Radius Panel & `/api/intelligence` Proxy)

### What Was Built
- **Workspace Graph & Fallback Engine (`src/features/intelligence/lib/fallback-graph.ts`)**:
  - `buildWorkspacePathIndex`: Reconstructs POSIX project paths from Convex hierarchical `parentId` file/folder documents.
  - `analyzeLocalBlastRadius` & `searchLocalSymbols`: Pure TypeScript reverse-dependency BFS, TS/JS (`@/*` + relative) and Python (`from ..mod`) import resolution, symbol extraction, and caller tiering (`proven` vs `ambiguous`) verified by `bun test` (`src/features/intelligence/lib/__tests__/fallback-graph.test.ts`).
- **Next.js Proxy Route (`src/app/api/intelligence/route.ts`)**:
  - Clerk-authenticated `POST /api/intelligence` endpoint forwarding Convex workspace snapshots to `SOLAR_BEAR_ENGINE_URL` (`/v1/index/snapshot`, `/v1/impact`, `/v1/defines`, `/v1/callers`, `/v1/search`) using `SOLAR_BEAR_ENGINE_TOKEN`, with automatic fallback to `local-ts-fallback` when offline.
- **IDE Inspector UI (`src/features/intelligence/components/blast-radius-panel.tsx`, `src/features/projects/components/project-id-view.tsx`)**:
  - Docked `Blast Radius` tab next to `Agent Chat` displaying engine mode badge (`Python Engine` / `Local Graph`), impact metrics, configurable hop depth (`2`–`10`), color-coded hop badges (`1 hop`, `2 hops`, `3+ hops`), symbol callers, workspace symbol search, and click-to-open navigation in CodeMirror.

### Problem Solved
- Brought Genesis Kit / `solar_bear_engine` dependency impact visibility directly into the IDE so developers can inspect transitive blast radius and caller confidence before editing shared modules.

### Why / Architectural Rationale
- **Seamless online/offline hybrid proxy**: Uses the full Python AST + `tree-sitter` backend when `SOLAR_BEAR_ENGINE_URL` is running while guaranteeing instant zero-setup UX via the pure TypeScript fallback graph.
- **Mounted `ConversationSidebar` across tab switches**: Preserves active chat and Prompt Refiner state while developers inspect Blast Radius in the right sidebar.

---

## PR #18 — `19-engine-sandbox-and-receipts`
**Milestone:** M6 — Sandbox Verification + Preview (Docker Sandbox Runner, Immutable Receipts & Idempotency)

### What Was Built
- **Database Schema (`solar_bear_engine/src/solar_bear_engine/db/models.py`, `alembic/versions/0002_verification_receipts.py`)**:
  - Added `VerificationReceipt` with composite unique `(project_id, idempotency_key)` constraint, deterministic SHA-256 `workspace_hash` + `file_hashes_json`, `isolation_spec_json`, exit code, stdout/stderr, duration, and completion timestamp.
- **Ephemeral Docker Sandbox Runner (`src/solar_bear_engine/sandbox/runner.py`)**:
  - Enforces `--network=none` for verification (`bridge` optional for preview), read-only `/workspace:ro` bind mounts with path-traversal rejection, `cap_drop=["ALL"]`, `no-new-privileges:true`, CPU (`1.0 vCPU`), RAM (`512m`), PID (`64`) limits, timeout termination (`container.kill()`), and unconditional cleanup (`container.remove(force=True)`).
- **Idempotent Service & API (`src/solar_bear_engine/sandbox/service.py`, `api/routes_sandbox.py`)**:
  - `POST /v1/sandbox/verify` supporting `Idempotency-Key` header deduplication across concurrent workers (`IntegrityError` race recovery + immutable terminal receipts).
  - `GET /v1/sandbox/receipts/{receipt_id}` and `GET /v1/sandbox/receipts?project_id=...`.
- **Tests (`tests/test_sandbox.py`)**: Verified container isolation arguments, path traversal guard, timeout cleanup, concurrent `ThreadPoolExecutor` idempotency, and authenticated API receipts.

### Problem Solved
- Provides isolated, reproducible code verification with tamper-evident SHA-256 receipts and safe retry semantics via `Idempotency-Key`.

### Why / Architectural Rationale
- **Composite `(project_id, idempotency_key)` DB uniqueness + `IntegrityError` handling**: Prevents duplicate container spawns even under simultaneous parallel requests without external lock brokers.
- **Explicit capability drops & read-only root/workspace mounts**: Prevents untrusted project scripts from modifying workspace files or reaching external networks during verification.

---

## PR #19 — `20-webcontainer-preview-and-sandbox-ui`
**Milestone:** M6 — Sandbox Verification + Preview (WebContainer Live Preview & Verification Badge UI)

### What Was Built
- **Cross-Origin Isolation (`next.config.ts`)**: Added `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin` headers required for `SharedArrayBuffer` / WebContainer runtime.
- **WebContainer Preview (`src/features/preview/`)**:
  - `utils/file-tree.ts`: Converts flat Convex `parentId` files into nested `@webcontainer/api` `FileSystemTree` with unit test coverage (`utils/__tests__/file-tree.test.ts`).
  - `hooks/use-webcontainer.ts`: Boots `@webcontainer/api`, mounts workspace, runs project install/dev commands, hot-reloads file edits, and guards `window.crossOriginIsolated`.
  - `components/{preview-terminal.tsx,preview-settings-popover.tsx,preview-view.tsx}`: XTerm 6 terminal output, install/dev command settings persisted to Convex `projects.settings`, and `ResizablePanelGroup` vertical layout.
- **Verification Status Badge & Proxy (`src/app/api/sandbox/route.ts`, `src/features/sandbox/components/verification-badge.tsx`, `src/features/projects/components/project-id-view.tsx`)**:
  - Clerk-authenticated `POST /api/sandbox` forwarding `Idempotency-Key` and workspace snapshot to `SOLAR_BEAR_ENGINE_URL/v1/sandbox/verify` (with deterministic local SHA-256 verification receipt fallback when offline).
  - IDE top-bar `VerificationBadge` tracking `idle -> queued -> running -> passed | failed` states with an immutable receipt inspector dialog.

### Problem Solved
- Completed interactive browser-based preview (`WebContainer`) and one-click sandbox verification status/receipt visibility directly inside the Solar Bear workspace bar.

### Why / Architectural Rationale
- **Lazy mount (`previewMounted` state) with preserved visibility**: Defers heavy WebContainer boot until the user clicks `Preview`, then keeps the dev server alive when toggling back to `Code` or `Canvas`.
- **Base UI + `react-resizable-panels` consistency**: Migrated Polaris's Allotment/Radix preview layout onto Solar Bear's unified panel and Base UI primitives without adding duplicate UI dependencies.

---

## PR #20 — `21-github-import-export`
**Milestone:** M6 — Sandbox Verification + Preview (GitHub Repository Import & Export)

### What Was Built
- **Convex System Helpers (`convex/system.ts`)**: Added `createProject`, `cleanup`, `generateUploadUrl`, `createFile`, `createBinaryFile`, `updateImportStatus`, `updateExportStatus`, and `getProjectFilesWithUrls` guarded by `SOLAR_BEAR_INTERNAL_KEY`.
- **Inngest Background Pipelines (`src/features/projects/inngest/`, `src/app/api/inngest/route.ts`)**:
  - `importGithubRepo`: Resolves repository `default_branch` dynamically, sorts folders shallowest-first, and imports both UTF-8 text files and binary assets (`isbinaryfile` -> Convex storage).
  - `exportToGithub`: Creates repositories via Octokit, builds blobs/trees/commits with cycle-safe path construction, updates the target default branch ref, and supports `github/export.cancel`.
- **Authenticated GitHub APIs (`src/app/api/github/`)**:
  - Shared `requireGithubAuth` + `authorizeProjectOwner` (`src/app/api/github/_lib.ts`) enforcing `project.ownerId === userId` across `/api/github/export`, `/api/github/export/cancel`, `/api/github/export/reset`, and `/api/github/import`.
- **IDE UI & Tests**:
  - `ImportGithubDialog` (`projects-view.tsx`, `⌘I` shortcut), `ExportPopover` (`project-id-view.tsx`), `github-utils.ts` + unit tests (`github-utils.test.ts`).

### Problem Solved
- Completed full two-way GitHub repository import and export while fixing Polaris's hardcoded `main`/`master` branch assumption and missing `ownerId` checks on export/cancel/reset routes.

### Why / Architectural Rationale
- **Shared `_lib.ts` auth & ownership guard**: Eliminates duplicated OAuth token extraction and ensures every export mutation validates `project.ownerId === userId` server-side.
- **Dynamic `default_branch` resolution**: Supports GitHub repositories using arbitrary default branches (`main`, `master`, `trunk`, `develop`) without fallback failures.

---

## PR #21 — `22-engine-dsa-sql-runners`
**Milestone:** Pre-M7 IDE Hardening — Multi-Language & SQL Sandbox Runtime Profiles

### What Was Built
- **Predefined Language & SQL Profiles (`solar_bear_engine/src/solar_bear_engine/sandbox/profiles.py`)**:
  - Added deterministic isolated build/run profiles (`python`, `cpp`, `c`, `java`, `javascript`, `typescript`, `postgres`, `mysql`, `sqlite`) with `shlex.quote` escaping, `Java` public/main class resolution, ephemeral UNIX-socket PostgreSQL/MariaDB execution, and in-memory SQLite formatting.
- **Sandbox Runner & Service Upgrades (`runner.py`, `service.py`, `routes_sandbox.py`)**:
  - Added read-only `/run_in/stdin.txt:ro` input staging (`stdin`) for DSA competitive programming runs.
  - Added `allow_exec_scratch` flag on `SandboxIsolationSpec` (permitting `/tmp` binary execution only for compiled/DB profiles while keeping `/workspace:ro`, `--network=none`, and `cap_drop=["ALL"]`).
  - Added `GET /v1/sandbox/profiles` and `POST /v1/sandbox/run` endpoints.
- **Tests (`tests/test_runner_profiles.py`)**: Verified profile auto-detection, compiled scratch mounts, stdin bind mounts, SQL commands, and API endpoints.

### Problem Solved
- Enables single-click DSA (C, C++, Java, Python, JS/TS) and SQL (PostgreSQL, MySQL/MariaDB, SQLite) execution inside isolated Docker sandboxes without requiring users to type manual compile/DB startup commands or enable AI.

### Why / Architectural Rationale
- **Separate `/run_in/stdin.txt:ro` mount**: Passes arbitrary DSA test inputs without shell interpolation or mutating `/workspace`.
- **Per-profile `pids_limit` (128 for JVM/DB, 64 otherwise) & conditional `/tmp` exec**: Prevents JVM thread creation failures and `noexec` binary blocks while maintaining strict network/capability isolation.

---

## PR #22 — `23-ide-astronvim-dsa-runner`
**Milestone:** Pre-M7 IDE Hardening — AstroNvim Vim Mode, Command Palette, DSA & SQL Workbench

### What Was Built
- **Multi-Language & SQL Highlighting (`src/features/editor/extensions/language-extension.ts`)**: Added `@codemirror/lang-cpp` (C/C++), `@codemirror/lang-java` (Java), and `@codemirror/lang-sql` with live PostgreSQL, MySQL, and SQLite dialect switching.
- **AstroNvim Modal Editing & Status Bar (`src/features/editor/`)**:
  - `store/use-editor-preferences.ts`: Zustand IDE preferences (`vimMode`, `vimStatusText`, `cursorPosition`, `sqlDialect`, `commandPaletteOpen`, `terminalOpen`).
  - `components/code-editor.tsx`: Live `@replit/codemirror-vim` `Compartment` toggle (preserving unsaved buffers/history), `:w` Ex command hooked to Convex save, `F5`/`Mod-Enter` quick run, and cursor position tracking.
  - `components/editor-status-bar.tsx`: Bottom statusline with `VIM:NORMAL/INSERT/VISUAL` vs `STD` toggle, cursor position, active runtime/SQL dialect switcher, palette trigger, and console toggle.
- **Predefined DSA & SQL Code Runner (`src/features/runner/`, `src/app/api/runner/route.ts`, `top-navigation.tsx`, `editor-view.tsx`)**:
  - `useCodeRunner`, `runtime-profiles.ts` (+ `bun test`), `RunnerConsole` (Output terminal with red compiler/runtime diagnostics, `Input (stdin)` tab for DSA test cases, and session Run History), and `POST /api/runner` forwarding runs to `solar_bear_engine` `/v1/sandbox/run`.
- **Command Palette (`src/features/projects/components/ide-command-palette.tsx`)**: `Ctrl+Shift+P` / `F1` / `Ctrl+P` fuzzy file jump + IDE/SQL/Vim/Run actions without AI.

### Problem Solved
- Made Solar Bear a fully self-sufficient AstroNvim-style IDE and DSA/SQL workbench (C, C++, Java, Python, JS/TS, PostgreSQL, MySQL, SQLite) with zero AI or manual CLI command dependency.

### Why / Architectural Rationale
- **CodeMirror `Compartment` reconfiguration for Vim & SQL dialects**: Lets users toggle AstroNvim Vim keybindings or switch SQL highlighting live without dropping unsaved buffers or undo stacks.
- **Predefined `/api/runner` + `stdin` console**: Runs competitive-programming solutions and SQL scripts in one click (`F5`) and routes compiler/runtime/engine failures straight into the terminal pane.

---

## PR #23 — `24-astronvim-ui-vscode-keys-local-runner`
**Milestone:** Pre-M7 IDE Hardening — AstroNvim Visual UX + VS Code Keybindings + Host JDK/Python/SQL Toolchain Runner

### What Was Built
- **Host Toolchain Resolver & Fallback Runner (`src/features/runner/lib/local-toolchain.ts`, `src/app/api/runner/route.ts`)**:
  - Automatically detects real local binaries (`JAVA_HOME` / `Program Files\Java` `javac` & `java`, `uv` / `.venv` / system `python` skipping Windows Store stubs, `gcc`/`g++`, `node`, `psql`/`mysql`, plus zero-install Python `sqlite3`).
  - `GET /api/runner` exposes resolved executable paths; `POST /api/runner` falls back cleanly to local toolchain execution in development when Docker Sandbox is offline and reports the exact `resolvedPath` in the Output terminal.
- **AstroDark UI & Alpha Start Screen (`src/app/globals.css`, `src/features/editor/components/solar-bear-welcome.tsx`)**:
  - Tuned `.dark` palette to AstroDark (`#16181d` / `#13151a` / `#50b4c8` cyan-teal) and replaced empty editor state with an AstroNvim-inspired `SOLAR BEAR` welcome launcher using VS Code shortcuts (`Ctrl+N`, `Ctrl+P`, `Ctrl+E`, `Ctrl+Shift+F`, `Ctrl+Shift+P`, ``Ctrl+` ``).
- **VS Code Key Format Default + Explorer Tabs + Heirline Statusbar**:
  - Switched `useEditorPreferences` default to `vimMode: false` (`VSCODE` keys active immediately, optional Vim toggle preserved).
  - Upgraded `FileExplorer` with `Files` | `Bufs` | `Outline` tabs (`outline-utils.ts` + tests), `IdeCommandPalette` with `Ctrl+P` / `Ctrl+E` / `Ctrl+Shift+F` workspace word search / `Ctrl+Shift+P` / `Ctrl+N`, and `EditorStatusBar` with live resolved toolchain path popover.

### Problem Solved
- Delivered AstroNvim's visual UX and Heirline/Alpha clarity with familiar VS Code keyboard shortcuts while allowing pre-installed local JDK and Python runtimes to compile and run immediately without needing Docker Desktop running.

### Why / Architectural Rationale
- **Windows Store stub filtering + `JAVA_HOME`/AppData discovery**: Guarantees local `python` and `javac`/`java` execute real interpreters/compilers cleanly even when `PATH` puts Windows Store aliases first.
- **Keep right sidebar docked for Solar Bear AI Chat / Blast Radius**: Matches Cursor/VS Code ergonomics while moving symbol outline into the left AstroNvim explorer tabs.
