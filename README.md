# Solar Bear — Product Vision &amp; Build Plan

> **Solar Bear is a multi-agent AI IDE where specialized agents build your project together
> like a real engineering team — not a single chatbot that tries to do everything.**

---

## The 6 Real Problems Solar Bear Solves

Every AI IDE today (Cursor, Windsurf, Copilot, Antigravity) shares the same broken pattern:
one general-purpose agent gets your messy prompt, guesses what you want, edits files blindly,
breaks things it didn't know depended on each other, burns tokens fixing its own mistakes, and
hands you code you have to review line by line like a tired senior engineer babysitting a
junior.

Solar Bear fixes this at the architecture level.

### Problem 1 — Your Prompt Is Unclear, and Nobody Tells You
> *"fix the auth"* — which auth? The login form? The JWT expiry? The middleware?
> The agent guesses, picks wrong, burns 50K tokens, and you start over.

**Solar Bear:** A **Prompt Refiner Agent** intercepts every prompt before any work starts.
It asks you exactly the right clarifying questions, restructures your intent into a clear
spec, shows you what it understood, and only proceeds after you confirm. No wasted tokens
on misunderstood instructions.

### Problem 2 — One Agent Does Everything (Badly)
> Cursor/Copilot use a single agent for frontend, backend, database, security, testing,
> deployment. It context-switches constantly and forgets what it was doing.

**Solar Bear:** A **Lead Agent** (product manager) breaks your request into a task DAG
and dispatches work to **specialized agents** that each own one domain. The Frontend Agent
only touches UI. The Database Agent only touches schemas. They work in parallel on
isolated branches and their changes are merged cleanly.

### Problem 3 — The Agent Breaks Things It Didn't Know About
> You ask Cursor to fix a utility function. It doesn't know 47 other files import it.
> It changes the signature, and your app silently breaks in 12 places.

**Solar Bear:** Before any edit, the **Code Intelligence Engine** runs blast-radius
analysis (transitive import graph). The agent sees: *"If you change this function, these
47 files are affected. 3 of them test it."* Edits that break downstream code are caught
before they're applied, not after.

### Problem 4 — You Can't Draw, You Can Only Describe
> Need a system architecture diagram? A database ERD? A user flow? You have to write
> Mermaid code or describe it in English and hope the AI gets it right.

**Solar Bear:** A built-in **Visual Canvas** (draw.io-style) where you drag and drop
flowcharts, system diagrams, ERDs, and user flows. The canvas is two-way: draw a
database schema visually → it generates the SQL migration. Write a migration → the ERD
updates. Same for API flows, component trees, and deployment topologies.

### Problem 5 — No Proof That the Code Works
> The agent says "done" but you have no idea if it actually works. You manually run
> tests, check the browser, and find 3 bugs. The agent never verified anything.

**Solar Bear:** A **Verification Agent** runs your code in a sandboxed container after
every significant change. It executes lint, typecheck, tests, and even simulates user
flows. It produces an immutable receipt: *"These 14 tests passed on this exact code at
this timestamp."* Changes can't be marked "done" without proof.

### Problem 6 — Nobody Attacks Your Code Before Production Does
> Security scanning is an afterthought. You ship, then discover XSS, SQL injection,
> or exposed secrets in production.

**Solar Bear:** A **Red Team Agent** continuously attacks your own system — tries SQL
injection on your endpoints, checks for XSS in your frontend, scans for hardcoded
secrets, tests CORS misconfigurations, and reports vulnerabilities before you deploy.
A **Blue Team Agent** then suggests and applies fixes.

---

## The Agent Swarm

Solar Bear's core innovation is a **hierarchical multi-agent swarm** where each agent is
a specialist with a defined responsibility, isolated context window, and clear handoff
protocol.

```
┌─────────────────────────────────────────────────────────────────┐
│                        YOU (the developer)                      │
│                                                                 │
│   Write a prompt → Prompt Refiner clarifies → You confirm       │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │      LEAD AGENT       │
                    │   (Product Manager)   │
                    │                       │
                    │  • Breaks task → DAG  │
                    │  • Assigns to agents  │
                    │  • Monitors progress  │
                    │  • Resolves conflicts │
                    │  • Reports to you     │
                    └───────────┬───────────┘
                                │
        ┌───────────┬───────────┼───────────┬───────────┐
        ▼           ▼           ▼           ▼           ▼
   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
   │Frontend │ │Backend  │ │Database │ │System   │ │Visual   │
   │ Agent   │ │ Agent   │ │ Agent   │ │Design   │ │Canvas   │
   │         │ │         │ │         │ │ Agent   │ │ Agent   │
   │ UI/UX   │ │ APIs    │ │ Schema  │ │ Arch    │ │Diagrams │
   │ React   │ │ Routes  │ │ Migrate │ │ Infra   │ │ ERDs    │
   │ CSS     │ │ Auth    │ │ Queries │ │ Docker  │ │ Flows   │
   └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘
        │           │           │           │           │
        └───────────┴───────────┼───────────┴───────────┘
                                │
        ┌───────────┬───────────┼───────────┬───────────┐
        ▼           ▼           ▼           ▼           ▼
   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
   │Verify   │ │Red Team │ │Blue Team│ │QA /     │ │Research │
   │ Agent   │ │ Agent   │ │ Agent   │ │Load Test│ │ Agent   │
   │         │ │         │ │         │ │ Agent   │ │         │
   │ Lint    │ │ Attack  │ │ Defend  │ │ User    │ │ What is │
   │ Test    │ │ Pentest │ │ Patch   │ │ Flows   │ │ market  │
   │ Prove   │ │ Secrets │ │ Harden  │ │ Stress  │ │ doing?  │
   └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │      PR AGENT         │
                    │   (Documentation)     │
                    │                       │
                    │  • Records decisions  │
                    │  • Writes changelogs  │
                    │  • Generates PR desc  │
                    │  • Links specs→code   │
                    └───────────────────────┘
```

### How the Swarm Works (Concrete Example)

**You say:** *"Add Stripe payment integration to the checkout page"*

1. **Prompt Refiner** asks: *Which Stripe product? (Checkout / Elements / Payment Intents)
   One-time or subscriptions? Which currencies? Do you have a Stripe account?*
   You answer. It produces a clear spec.

2. **Lead Agent** creates a task DAG:
   ```
   [System Design] → [Database] → [Backend] + [Frontend] → [Verify] → [Red Team] → [PR]
   ```

3. **System Design Agent** designs the integration architecture (webhook flow, idempotency,
   retry strategy) and writes it to the Decision Journal.

4. **Database Agent** generates migration: `payments` table, `subscriptions` table, indexes.
   The Visual Canvas auto-updates with the new ERD.

5. **Backend Agent** builds the Stripe webhook endpoint, payment intent creation, and
   signature verification. Works on an isolated branch.

6. **Frontend Agent** builds the checkout UI with Stripe Elements. Works on a separate
   isolated branch. Doesn't touch the backend files.

7. **Verify Agent** runs the full test suite + type checks in a sandbox. Reports: ✅

8. **Red Team Agent** tests: *Can I replay a webhook? Is the signing secret exposed?
   Can I manipulate the payment amount client-side?* Reports findings.

9. **Blue Team Agent** patches any findings.

10. **QA Agent** simulates a real user checkout flow end-to-end.

11. **PR Agent** generates a pull request description linking the spec, the architecture
    decision, the verification receipt, and the security scan.

12. **Lead Agent** reports to you: *"Stripe integration complete. 3 files added, 2 modified.
    All tests pass. Red team found 1 issue (webhook replay) — already patched. Here's the
    PR."*

---

## The 14 Features

### Group A — The IDE Shell (ported from Polaris, adapted)

| # | Feature | What it does |
|---|---|---|
| **F1** | **Project Dashboard** | Create, open, rename, delete projects. Real-time sync via Convex. |
| **F2** | **File Explorer** | Full tree with folders, drag-drop, rename, delete. VSCode-style icons. |
| **F3** | **Code Editor** | CodeMirror 6 with syntax highlighting (JS/TS/Python/CSS/HTML/JSON/MD), tabs, minimap, bracket matching, multi-cursor, auto-save. |
| **F4** | **AI Chat Panel** | Conversation sidebar with streaming responses, message history, model selector. |
| **F5** | **Inline AI** | Ghost-text suggestions + Cmd+K quick edit + selection tooltip actions. |
| **F6** | **Live Preview** | WebContainer-based in-browser execution with terminal (xterm.js). |
| **F7** | **GitHub Sync** | Import repos, export projects, bi-directional. |

### Group B — The Brain (Genesis engine, rewritten in Python)

| # | Feature | What it does |
|---|---|---|
| **F8** | **Code Intelligence Engine** | Python + FastAPI service. Indexes your entire codebase into a symbol/import/call graph with proven vs ambiguous confidence tiers. Answers: *"What calls this function? What breaks if I change this file? What's the shortest dependency path between A and B?"* |
| **F9** | **Blast Radius Panel** | Before any AI edit, shows a visual map of every file that depends on the edit target. Color-coded by hop distance. The agent and the developer both see it. |
| **F10** | **Sandbox Verification** | Runs lint/typecheck/tests in isolated Docker containers with resource limits. Produces immutable verification receipts. Changes need proof. |

### Group C — What Nobody Else Has

| # | Feature | What it does |
|---|---|---|
| **F11** | **Visual Canvas** | Built-in draw.io-style diagramming embedded in the IDE. Drag-and-drop flowcharts, ERDs, system architecture diagrams, user flows, and sequence diagrams. **Two-way sync:** draw a database table → SQL migration generates. Write an API route → the architecture diagram updates. No Mermaid code needed (but Mermaid import/export is supported). |
| **F12** | **Agent Swarm Orchestrator** | The multi-agent system described above. Lead Agent + specialized agents + isolated branches + task DAG + progress dashboard. You see which agent is working on what, in real time. |
| **F13** | **Prompt Refiner** | Intercepts every prompt. Asks clarifying questions. Shows you a structured spec of what it understood. Only proceeds after you confirm. Saves tokens by preventing misunderstood instructions. |
| **F14** | **Decision Journal** | Every architectural decision, every "why did we choose X over Y", every agent's reasoning — automatically logged and searchable. When you ask "why is this code like this?" six months later, the journal has the answer. |

### Group D — Security &amp; Quality Loop

| # | Feature | What it does |
|---|---|---|
| **F15** | **Red Team Agent** | Automatically attacks your own application: SQL injection, XSS, CSRF, secret scanning, CORS misconfiguration, auth bypass attempts. Reports vulnerabilities with severity and reproduction steps. |
| **F16** | **Blue Team Agent** | Takes Red Team findings and suggests/applies fixes. Verifies the fix actually closes the vulnerability. |
| **F17** | **QA Simulation Agent** | Simulates real user behavior flows (signup → login → create → edit → delete) and reports broken flows, 500 errors, or unexpected states. |
| **F18** | **Research Agent** | Monitors what competitors and the market are building. Searches GitHub trending, Hacker News, Product Hunt, and dev blogs. Reports: *"3 projects similar to yours launched this week. Here's what they do differently."* Gives you competitive context without leaving the IDE. |

---

## The 8 Milestones

### Milestone 1 — IDE Foundation
> Project dashboard + file explorer + resizable panels + Convex schema + real-time sync.

**Deliverables:**
- Convex schema: `projects`, `files`, `conversations`, `messages` tables
- Convex mutations/queries: CRUD for projects and files (create, rename, delete, update, recursive delete)
- Projects dashboard page with grid view
- New project dialog
- File explorer tree with folder support
- IDE layout: resizable 3-panel (explorer | editor | chat)
- Route: `/projects/[projectId]`

---

### Milestone 2 — Code Editor + Tabs
> Full CodeMirror 6 editor with syntax highlighting, tabs, auto-save, minimap, breadcrumbs.

**Deliverables:**
- CodeMirror 6 integration with One Dark theme
- Syntax highlighting for JS, TS, Python, HTML, CSS, JSON, Markdown
- Tab bar with open/close/switch
- File breadcrumbs (src > components > button.tsx)
- Auto-save with debounced Convex mutation
- Minimap extension
- Editor state store (open tabs, active file, dirty indicators)

---

### Milestone 3 — AI Chat + Inline Intelligence
> Conversation sidebar, ghost-text suggestions, Cmd+K quick edit, prompt refinement.

**Deliverables:**
- AI chat panel with streaming responses (Claude / Gemini)
- Message history stored in Convex
- Ghost-text code suggestions (CodeMirror extension)
- Cmd+K quick edit dialog (select code → describe change → apply diff)
- Selection tooltip (right-click → "Explain" / "Refactor" / "Fix")
- **Prompt Refiner v1:** Before processing, the system shows the user a structured
  interpretation of their prompt and asks: *"Is this what you mean?"*
- Model selector (switch between AI providers)
- Background job processing via Inngest

---

### Milestone 4 — Visual Canvas
> Built-in draw.io-style diagramming with two-way code sync.

**Deliverables:**
- Embedded diagramming canvas (using [tldraw](https://github.com/tldraw/tldraw) or
  [Excalidraw](https://github.com/excalidraw/excalidraw) as the rendering engine,
  with custom shape libraries for:
  - System architecture diagrams (services, databases, queues, load balancers)
  - Database ERDs (tables, columns, relationships, cardinality)
  - API flow diagrams (request → middleware → handler → response)
  - User flow diagrams (screen → action → screen)
  - Component trees (React component hierarchy)
- **Two-way sync engine:**
  - Draw a database table on canvas → generates SQL migration file in the editor
  - Write a new API route in code → the architecture diagram auto-adds a node
  - Modify a React component tree in code → the component diagram updates
- Export as PNG, SVG, or Mermaid
- Import from Mermaid code
- Canvas is stored per-project in Convex

---

### Milestone 5 — Code Intelligence Engine (Python Backend)
> FastAPI service: code indexer, graph queries, blast-radius analysis.

**Deliverables:**
- `solar_bear_engine/` — standalone Python 3.12 + FastAPI project
- SQLAlchemy 2.0 models + Alembic migrations (PostgreSQL 16)
- **Code Indexer:** Parses Python (ast module) + JS/TS (tree-sitter) into a symbol/import/call graph
  - File nodes, symbol nodes (function, class, variable, type)
  - Import edges (resolved to exact file), call edges (proven / ambiguous / unresolved)
  - Incremental: only re-extracts changed files, always re-resolves globally
- **Graph Query API:**
  - `GET /impact?path=...` — blast radius (transitive importers, with hop distance)
  - `GET /callers?ref=...` — what calls this symbol (with confidence tier)
  - `GET /callees?ref=...` — what this symbol calls
  - `GET /search?q=...` — symbol/file name search
  - `GET /defines?path=...` — symbols declared in a scope
  - `GET /path?from=...&to=...` — shortest dependency path
- **Blast Radius Panel** in the IDE: before any AI edit, shows affected files color-coded by distance
- Docker Compose: api + postgres + valkey + nginx
- Nginx reverse proxy with rate limiting and security headers
- `/healthz`, `/readyz` probes
- API token auth (SHA-256 hashed)
- GitHub Actions CI: ruff + mypy + pytest + bandit + Docker build
- Tests: indexer accuracy, graph query correctness, auth, API integration

---

### Milestone 6 — Sandbox Verification + Preview
> Sandboxed code execution, immutable verification receipts, live preview.

**Deliverables:**
- **Sandbox Runner:** Docker SDK creates ephemeral Linux containers with:
  - CPU/memory limits, timeout enforcement
  - Network isolation (--network=none for verification, bridge for preview)
  - Bind-mounts workspace files read-only
  - Captures stdout, stderr, exit code
- **Verification receipts:** immutable records (file hashes, test results, timestamp)
- **Idempotent job submission:** `Idempotency-Key` header prevents duplicate runs
- **WebContainer preview** (from Polaris): in-browser execution for frontend projects
- **Verification status badge** in the IDE: queued → running → ✅ passed / ❌ failed
- GitHub import/export (from Polaris)
- Tests: container isolation, timeout, concurrent idempotency

---

### Milestone 7 — Agent Swarm v1
> Multi-agent orchestrator with specialized agents working in parallel.

**Deliverables:**
- **Lead Agent** (orchestrator):
  - Receives the refined prompt spec
  - Decomposes into a task DAG (which agent does what, in what order)
  - Dispatches tasks to specialized agents
  - Monitors progress, resolves conflicts, reports to user
  - Circuit breaker: max 3 retries per sub-task before escalating to human
- **Specialized agents** (v1 — 6 agents):
  - **Frontend Agent** — UI/UX, React components, CSS, accessibility
  - **Backend Agent** — API routes, middleware, authentication, business logic
  - **Database Agent** — schema design, migrations, queries, indexes
  - **System Design Agent** — architecture decisions, infrastructure, Docker
  - **Verify Agent** — runs lint + typecheck + tests in sandbox after each change
  - **PR Agent** — records all decisions, generates PR descriptions, changelogs
- **Isolated workspaces:** each agent works on a separate Git branch; Lead Agent merges
- **Swarm Dashboard:** real-time panel in the IDE showing which agent is active, what
  it's working on, its progress, and its current output
- **Decision Journal:** every agent logs its reasoning and decisions; searchable
- **Graph-aware prompting:** before sending code to an agent, the system fetches
  callers/impact from the Code Intelligence Engine and injects as structured context

---

### Milestone 8 — Security &amp; Quality Agents
> Red Team, Blue Team, QA simulation, and competitive research.

**Deliverables:**
- **Red Team Agent:**
  - SQL injection testing on API endpoints
  - XSS scanning on frontend outputs
  - Secret scanning (API keys, passwords in code)
  - CORS misconfiguration detection
  - Auth bypass attempts (JWT manipulation, missing auth checks)
  - Generates vulnerability report with severity + reproduction steps
- **Blue Team Agent:**
  - Takes Red Team findings
  - Suggests fixes (with code diffs)
  - Applies fixes after user approval
  - Re-runs Red Team to verify fix
- **QA Simulation Agent:**
  - Simulates user flows (signup → login → CRUD → edge cases)
  - Reports broken flows, 500 errors, unexpected states
  - Load testing: simulates concurrent users, reports bottlenecks
- **Research Agent:**
  - Searches GitHub trending, HN, Product Hunt for similar projects
  - Reports: what competitors ship, what tech they use, what users complain about
  - Weekly digest or on-demand competitive intelligence
- Integrate all agent outputs into the Swarm Dashboard

---

## What Makes Solar Bear Different (Summary)

| What exists today | What Solar Bear does instead |
|---|---|
| Single agent guesses your intent | **Prompt Refiner** clarifies before any work starts |
| One agent context-switches between frontend, backend, DB | **Specialized agents** that each own one domain |
| Agent edits blindly, breaks dependencies | **Blast radius analysis** before every edit |
| Write Mermaid code for diagrams | **Visual canvas** — drag and drop, two-way sync with code |
| Agent says "done" with no proof | **Sandbox verification** with immutable receipts |
| Security is an afterthought | **Red Team + Blue Team** agents that attack and defend continuously |
| No memory of why decisions were made | **Decision Journal** — every choice logged and searchable |
| You review every line of AI output | **Lead Agent** orchestrates, verifies, and reports — you review the outcome |
| No competitive awareness | **Research Agent** monitors the market for you |

---

## Suggested Timeline

| Week | Milestone | Focus |
|---|---|---|
| **Week 1** | M1 + M2 | IDE foundation, file explorer, code editor with tabs |
| **Week 2** | M3 | AI chat, inline suggestions, Cmd+K, prompt refiner v1 |
| **Week 3** | M4 | Visual canvas with two-way code sync |
| **Week 4** | M5 | Python engine: code indexer, graph queries, blast radius |
| **Week 5** | M6 + M7 | Sandbox verification, agent swarm v1 |
| **Week 6** | M8 | Security agents, QA simulation, research agent |

> [!NOTE]
> This is an ambitious timeline. Each milestone is independently valuable — you can ship
> and demo Solar Bear after any milestone. M1–M3 gives you a working AI IDE. M4 adds the
> canvas. M5 adds code intelligence. M6–M8 add the multi-agent system. Build in order,
> don't skip ahead.

---

## Open Questions for You

1. **Canvas library:** Excalidraw (simpler, hand-drawn feel) or tldraw (more polished,
   better API for custom shapes)? Or build on react-flow for the node-based diagrams?
2. **AI provider default:** Claude (best coding) or Gemini (free tier for users)?
   Or let the user pick?
3. **Name for the agent swarm?** "The Den" (solar bear = sun bear → bear den)?
   "The Crew"? Just "Agents"?
4. **Which platforms first?** Web-only (browser IDE) or also Electron desktop?

