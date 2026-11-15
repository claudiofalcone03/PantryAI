# Explorer 3 Analysis: Conventions, Testing, and Agent Workflow Architecture

**Date**: 2026-11-10  
**Target Project**: PantryAI (`pantry-ai-pwa` v1.1.0-beta)  
**Author**: Explorer 3 (Conventions, Testing & Agent Workflow Explorer)  
**State Folder**: `.agents/teamwork/explorer_survey_3/`  
**Parent Orchestrator ID**: `6e684281-ed83-457f-8459-041046d81eee`  

---

## 1. Executive Summary

This report delivers an exhaustive investigation of PantryAI's developer workflows, quality assurance toolchain, coding conventions, version control history, and existing AI documentation. Based on these findings, it provides a comprehensive design specification satisfying requirements **R1** (Dedicated Agent Context Directory), **R2** (Chronological Modification History Log), and **R3** (Agent Workflow and Root Reference Pointer in `AGENTS.md`), preventing future AI agents from needing to rescan or re-read the entire codebase across chat sessions.

### Key Discoveries & Immediate Takeaways:
1. **Testing Setup Reality**: There is **no unit test runner** (Jest, Vitest, Playwright, Cypress) installed in `package.json`. Verification relies on `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`eslint`), and a custom Node/TypeScript test suite `npm run genkit:test` (`tsx scripts/test-genkit-flows.mjs`).
2. **Existing Test Discrepancy**: `npm run genkit:test` currently **fails** with assertion `10 !== 9` in Test 2 because flow `detectMemoryPrinciplesFlow` was recently introduced into `lib/genkit/manifest.ts` (bringing total flows to 10), but `scripts/test-genkit-flows.mjs` was hardcoded to expect 9 flows.
3. **The `.gitignore` Context Trap**: Line 38 of `.gitignore` contains `*context.md`. Any file ending in `context.md` (e.g., `agent-context.md`, `context.md`) is **automatically ignored by Git**! All agent documentation files must be named intentionally (e.g., `INDEX.md`, `ARCHITECTURE.md`, `HISTORY.md`) or `.gitignore` must be adjusted.
4. **Agent File Ingestion Mechanism**: Antigravity loads `AGENTS.md` at project root as an always-on user rule. Claude Code links to it via `CLAUDE.md` (`@AGENTS.md`). Updating `AGENTS.md` provides universal steering across all modern agent environments.
5. **Recommended Context Directory**: We recommend **`docs/ai/`** (or alternatively `.agents/context/`). `docs/ai/` provides immediate visibility alongside `docs/architecture/`, avoids collision with `.agents/teamwork/` metadata, and survives cleanups of hidden directories.

---

## 2. Existing Testing, Quality & CI/CD Toolchain Analysis

### 2.1 Package Scripts & Verification Commands
Inspection of `/Users/claudio/Documents/GitHub/PantryAI/package.json` reveals the available verification scripts:

| Script | Command | Purpose | Verification Status |
|---|---|---|---|
| `typecheck` | `tsc --noEmit` | Full static type check across TypeScript files | **PASS** (0 errors) |
| `lint` | `eslint` | Flat-config ESLint with Next.js Core Web Vitals | **PASS** (0 errors, 43 warnings) |
| `genkit:test` | `tsx scripts/test-genkit-flows.mjs` | Genkit AI flow schema, SSRF defense & edge case test | **FAIL** (`10 !== 9` manifest mismatch) |
| `build` | `next build --webpack` | Production Webpack build with Serwist Service Worker | Dependent on env vars & Firebase setup |
| `dev` | `next dev --webpack -H 0.0.0.0` | Development server on Webpack | Active development command |
| `dev:turbo` | `next dev --turbo -H 0.0.0.0` | Turbopack dev server | Alternative dev command |

### 2.2 Deep Dive: `npm run genkit:test` Regression
- **Command executed**: `npm run genkit:test` (`tsx scripts/test-genkit-flows.mjs`).
- **Verbatim Error**:
  ```
  ❌ [FAIL] 2. Manifest GENKIT_FLOWS_MANIFEST contiene tutti i metadati
     Errore: Expected values to be strictly equal:
  10 !== 9
  ```
- **Root Cause**:
  In `scripts/test-genkit-flows.mjs` (lines 68 and 76), the test suite hardcodes:
  ```javascript
  assert.equal(flows.length, 9, "Devono essere presenti esattamente 9 flussi");
  assert.equal(GENKIT_FLOWS_MANIFEST.length, 9);
  ```
  However, in commit `e5884ed` ("feat: ai memory assistant, transparent error handling, shopping list decouple & fuzzy matcher fix"), a 10th flow was added to `lib/genkit/manifest.ts`:
  1. `analyzeImageProductsFlow`
  2. `voiceDictationParserFlow`
  3. `pantryCopilotFlow`
  4. `recipeChatbotFlow`
  5. `recipeExpirationFlow`
  6. `recipeFromIngredientsFlow`
  7. `antiWasteWeeklyPlanFlow`
  8. `singleMealSuggestionFlow`
  9. `extractStructuredRecipeFlow`
  10. `detectMemoryPrinciplesFlow`
  Because `detectMemoryPrinciplesFlow` was omitted from `flows` in `test-genkit-flows.mjs` and the manifest count was not updated from 9 to 10, the test fails.
- **Remediation**: The implementer must import `detectMemoryPrinciplesFlow` in `scripts/test-genkit-flows.mjs`, append it to the test array, and update the expected manifest count to 10.

### 2.3 ESLint Configuration (`eslint.config.mjs`)
- Configured using ESLint v9 Flat Config (`defineConfig`, `globalIgnores`).
- Inherits `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
- Disabled rules:
  - `@typescript-eslint/no-explicit-any`: `"off"` (allows flexibility, but agents should practice type safety where possible).
  - `@typescript-eslint/no-require-imports`: `"off"`.
- Warning rule:
  - `react-hooks/set-state-in-effect`: `"warn"`.
- Ignored paths: `.next/**`, `out/**`, `build/**`, `next-env.d.ts`, `scripts/**`, `public/**`.
- Output on run: 0 errors, 43 warnings (mostly React 19 `set-state-in-effect` and unused imports).

### 2.4 CI/CD Infrastructure
- Directory `.github/workflows` does **not** exist in the repository.
- There are no automated GitHub Actions pipelines currently executing on push or pull request.
- Verification is performed locally by developers or agents before committing.

---

## 3. Git History, Branching & Commit Conventions

### 3.1 Branching Strategy
- **`dev`** (current active branch): Main feature development branch where all new features, refactors, and AI integrations land.
- **`main`**: Production-ready code. Merged periodically from `dev`.
- **`Tesi`**: Historical frozen academic release branch tagged with `v1.0.0-tesi` (2026-10-02).

### 3.2 Commit Message Standard
The repository strictly adheres to **Conventional Commits** in Italian and English:
- `feat(<scope>): <description>` (e.g., `feat(shopping-list): aggiunta gestione note per prodotti nella lista della spesa`, `feat(meal-plan): add interactive meal cards`)
- `fix(<scope>): <description>` (e.g., `fix(shopping-list): keep checked items in place, remove checkout banner`)
- `refactor(<scope>): <description>` (e.g., `refactor(ui): remove redundant pantry fetch in desktop sidebar`)
- `docs: <description>` (e.g., `docs: crea ROADMAP.md con visione architetturale e piano di sviluppo per dev`)
- `merge: <description>`

### 3.3 Changelog Tracking Convention
- Root `CHANGELOG.md` adheres to [Keep a Changelog 1.1.0](https://keepachangelog.com/it/1.1.0/) and Conventional Commits.
- Contains high-level sections: `## [Unreleased] - In Sviluppo (Ramo dev)` and historical releases (`## [1.0.0-tesi] - 2026-10-02`).
- Subcategories: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`, `Planned`.

---

## 4. Existing Agent Rules & Documentation Analysis

### 4.1 Root `AGENTS.md`
Current contents (exact verbatim):
```markdown
<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->
```
- **Crucial Rule**: Antigravity ingests `AGENTS.md` as an always-on rule `<RULE[/Users/claudio/Documents/GitHub/PantryAI/AGENTS.md]>`.
- The Next.js warning block MUST remain intact.
- Appending structured agent navigation rules and workflow instructions directly below this block will ensure every AI session immediately knows how to find modular documentation without rescanning the codebase.

### 4.2 `CLAUDE.md`
Current contents:
```markdown
@AGENTS.md
```
- Imports `AGENTS.md` directly. Any improvements to `AGENTS.md` automatically propagate to Claude Code sessions.

### 4.3 Gitignore Trap (`*context.md`)
Lines 37-39 of `.gitignore`:
```gitignore
# Context files
*context.md
```
- **Danger**: If any context documentation file is named `context.md`, `agent_context.md`, or `ai-context.md`, Git will ignore it!
- **Solution**:
  - Name files with uppercase functional titles: `INDEX.md`, `ARCHITECTURE.md`, `TECH_STACK.md`, `DATA_MODELS.md`, `CONVENTIONS.md`, `WORKFLOWS.md`, `HISTORY.md`, `QUICK_REFERENCE.md`.
  - Or add an unignore exception in `.gitignore`: `!docs/ai/*.md` or `!.agents/context/*.md`.

---

## 5. Location and Structure for Dedicated Agent Context Files (R1)

### 5.1 Comparative Location Analysis

| Criteria | Option A: `docs/ai/` | Option B: `.agents/context/` |
|---|---|---|
| **Visibility in IDE/GitHub** | High (first-class visible documentation tree) | Low (hidden dot-directory on Unix/macOS) |
| **Colocation with Architecture** | Excellent (sits alongside `docs/architecture/`) | Separated from existing project documentation |
| **Tooling & Linter Safety** | Completely unaffected by dotfile rules | Some tools ignore dotfiles by default |
| **Isolation from Teamwork State** | Complete isolation from `.agents/teamwork/` | Risk of accidental deletion during `.agents/` cleanup |
| **Git Tracking Reliability** | 100% standard repository files | Requires ensuring `.agents/` is committed cleanly |

**Recommendation**: **`docs/ai/`** is the primary recommended location for persistent, committed context files. If the project prefers all agent configuration under `.agents/`, `.agents/context/` is also viable, but `docs/ai/` offers superior ergonomics, visibility, and zero risk of confusion with temporary teamwork run directories.

### 5.2 Proposed Directory Layout

```
docs/ai/
├── INDEX.md                     # Hub & entry point: reading guide, module map, quick links
├── ARCHITECTURE.md              # System topology, App Router, PWA, Firebase, Genkit, MCP
├── TECH_STACK.md                # Exact runtime/dependency versions, scripts, env vars, quirks
├── DATA_MODELS.md               # Firestore NoSQL schemas, subcollections, TypeScript types
├── CONVENTIONS.md               # Code style, React 19/Next 16 rules, Tailwind v4, commits
├── WORKFLOWS.md                 # Recipes for common tasks (new feature, Genkit flow, MCP tool)
├── TESTING_AND_QUALITY.md       # Typecheck, lint, Genkit test suite, manual test procedures
├── QUICK_REFERENCE.md           # Instant cheat sheet (paths, commands, key exports, status)
└── HISTORY.md                   # Single chronological agent modification & context log (R2)
```

---

## 6. Specification for Modular Context Files

### 6.1 `INDEX.md` (Master Agent Entry Point)
- **Role**: The mandatory first file read by any AI agent.
- **Key Sections**:
  1. *Welcome & Orientation*: 2-paragraph overview of PantryAI (Next.js 16 PWA with Serwist, Firebase, Google Genkit, MCP).
  2. *Agent Rules of Engagement*: How to inspect, verify, make changes, and update the log.
  3. *Context Map*: Quick navigation table pointing to each modular file with an explanation of when to read it.
  4. *Current System Health & Status*: Active branch (`dev`), release tag (`v1.1.0-beta`), known test quirks.

### 6.2 `ARCHITECTURE.md` (System Topology & Runtime Architecture)
- **Role**: Eliminates the need to traverse directories to understand system boundaries.
- **Key Sections**:
  1. *Runtime Overview*: Client PWA (`app/sw.ts`, Serwist) ↔ Next.js 16 App Router (`app/(app)`) ↔ Cloud Services.
  2. *Frontend Architecture*:
     - Route groups: `app/(app)` (authenticated core), `app/(auth)` (login/signup), `app/(test)` (diagnostics).
     - Component hierarchy: `components/layout/` (DesktopSidebar vs DownNavbar, AppLayoutShell split-view), `components/popups/`, `components/items/`, `components/voice/`, `components/recipes/`, `components/meal-plan/`.
     - Global contexts: `context/AuthContext.tsx`, `context/AssistantContext.tsx`, `context/LiveChefContext.tsx`.
  3. *Backend & Serverless Layer*:
     - Server Actions (`lib/genkit/genkit.ts`).
     - Route Handlers (`app/api/mcp/route.ts`, `app/api/cron/check-expirations/route.ts`).
  4. *AI & Multimodal Architecture*:
     - Google Genkit 1.39 (`lib/genkit/flows.ts`, `manifest.ts`).
     - Gemini Multimodal Live API WebSocket Client (`lib/audio/geminiLiveClient.ts`).
  5. *Model Context Protocol (MCP) Server*:
     - Dual-mode server: HTTP Streamable endpoint (`/api/mcp`) and stdio script (`scripts/mcp-server.cjs`).
     - Tool registry (`lib/mcp/tools.ts`, `lib/mcp/auth.ts`).
  6. *Offline-First Architecture*:
     - IndexedDB storage (`lib/offline/indexedDb.ts`) + Sync Manager (`lib/offline/syncManager.ts`).

### 6.3 `TECH_STACK.md` (Exact Specifications & Quirks)
- **Role**: Prevents hallucinations regarding library versions and build flags.
- **Key Sections**:
  1. *Core Framework*: Next.js 16.2.6 (Turbopack + Webpack), React 19.2.4, Node.js 20+.
  2. *Next.js 16 Breaking Quirks*: `next dev --webpack` is used for stability; asynchronous request handling; `serverExternalPackages` configured for `genkit`.
  3. *Styling*: Tailwind CSS v4 (`@tailwindcss/postcss: ^4`, `@import "tailwindcss";` in `globals.css`).
  4. *Service Worker / PWA*: `@serwist/next: ^9.5.11`, `app/sw.ts` compiling to `public/sw.js`. Disabled in dev by default.
  5. *Firebase SDKs*: Dual setup — Client SDK (`firebase: ^12.13.0`) for client UI & realtime listeners; Admin SDK (`firebase-admin: ^14.1.0`) for MCP server and Cron routes.
  6. *Environment Variables*: Matrix of required `.env.local` keys (Firebase config, Google AI Studio key, Admin service account).

### 6.4 `DATA_MODELS.md` (Firestore Schemas & State Contracts)
- **Role**: Provides authoritative schemas without scanning TypeScript type definitions.
- **Key Sections**:
  1. *Collection Hierarchy*:
     - `/users/{userId}`: User profile, active pantry pointer, FCM tokens, MCP token, nav tabs preferences.
     - `/pantries/{pantryId}`: Pantry metadata, members list (`pantryMembers`), custom categories.
     - `/pantries/{pantryId}/products/{productId}`: Inventory item (quantity, unit, dates, shelf-life, freezer fields, icon).
     - `/pantries/{pantryId}/shoppingList/{itemId}`: Collaborative shopping list item (checked status, notes, addedBy).
     - `/users/{userId}/mealPlans/{weekId}`: 7-day meal plan with 4 slots/day.
     - `/users/{userId}/savedRecipes/{recipeId}`: Saved & generated anti-waste recipes.
     - `/pantries/{pantryId}/history/{logId}`: Audit log of consumed, expired, and wasted products with CO2 footprint.
     - `/users/{userId}/userMemory/{memoryId}`: Dietary principles & user preferences inferred by AI.
  2. *Key Type Mappings*: Exact fields and enums from `types/firestore/*.ts`.
  3. *Freezer & Shelf-Life Lifecycle*: Rules for `isOpened`, `productOpenedExpiryAt`, `isFrozen`, `productFrozenExpiryAt`, and automatic expiry nullification when quantity reaches 0.

### 6.5 `CONVENTIONS.md` (Coding Standards & Best Practices)
- **Role**: Enforces consistent code quality across agent sessions.
- **Key Sections**:
  1. *TypeScript Standards*: Strict typing, no implicit any, use `@/*` alias for imports.
  2. *React 19 & Next 16 Rules*:
     - Explicit `"use client"` directives for interactive components.
     - Avoid `setState` directly inside `useEffect` without external subscriptions (addressing ESLint warning).
     - Mobile-first responsive design (`md:` for desktop split-view and sidebar).
  3. *Firestore Mutation Protocol*:
     - Always use transactional or batch updates for related operations.
     - Integrate with IndexedDB queue (`lib/offline/syncManager.ts`) for offline resilience.
     - Nullify expiry dates when quantity drops to 0.
  4. *Git & Commits*: Conventional Commits format (`feat(...)`, `fix(...)`, `refactor(...)`).

### 6.6 `WORKFLOWS.md` (Task Execution Blueprints)
- **Role**: Step-by-step playbooks for common development tasks.
- **Key Sections**:
  1. *Feature Development Playbook*: Step 1: Read modular doc → Step 2: Implement → Step 3: Typecheck & Lint → Step 4: Test → Step 5: Update `HISTORY.md`.
  2. *Adding a New Genkit AI Flow*: How to declare in `lib/genkit/flows.ts`, register in `lib/genkit/manifest.ts`, export in `lib/genkit/genkit.ts`, and update `scripts/test-genkit-flows.mjs`.
  3. *Adding a New MCP Tool*: How to implement in `lib/mcp/tools.ts`, register tool schema, test with `scripts/test-cli.cjs`.
  4. *Extending Firestore Collections*: Updating `types/firestore/`, security rules in `firestoreCLI/firestore.rules`, and helper methods in `lib/firestore/`.

### 6.7 `TESTING_AND_QUALITY.md` (Verification Guide)
- **Role**: Detailed guide on how to test without breaking Next.js 16.
- **Key Sections**:
  1. *Static Verification*: Running `npm run typecheck` and `npm run lint`.
  2. *AI Flow Verification*: Running `npm run genkit:test` and maintaining manifest synchronization.
  3. *Local Dev Server*: How to launch `npm run dev` with `-H 0.0.0.0` and handle Serwist service worker caching.
  4. *Security Audit*: Testing Firestore rules using `firebase emulators` or `firestoreCLI`.

### 6.8 `QUICK_REFERENCE.md` (Agent Cheat Sheet)
- **Role**: 1-page condensed reference for fast lookup during active coding.
- **Key Sections**:
  - Top 10 file paths (auth, products, shopping list, genkit, mcp, layout).
  - Common CLI commands.
  - Active feature flags / environment variables.
  - Emergency troubleshooting steps.

---

## 7. Specification for Chronological Modification History Log (R2)

### 7.1 Location: `docs/ai/HISTORY.md`
To maintain a clear separation between **user-facing release notes** (tracked in root `CHANGELOG.md`) and **deep architectural/agent session state**, we specify a single chronological log file: **`docs/ai/HISTORY.md`**.

### 7.2 Format & Structure Specification
Every entry must use the following standard schema (appended chronologically at the top under `## Recent Modifications` or at the bottom; top-first reverse-chronological is recommended for instant reading of recent changes):

```markdown
### [YYYY-MM-DD HH:MM UTC] — <Short Title / Goal>
- **Session / Task**: <Brief description of what was requested>
- **Agent / Author**: <Agent archetype, tool, or engineer name>
- **Files Modified / Created**:
  - `path/to/file1.ts`: <What changed>
  - `path/to/file2.tsx`: <What changed>
- **Architectural & Design Decisions**:
  - <Key decision 1 and reason>
  - <Key decision 2 and reason>
- **Verification Performed**:
  - `npm run typecheck`: Passed (0 errors)
  - `npm run lint`: Passed (0 errors)
  - `npm run genkit:test`: Passed (10/10 flows)
- **Outstanding Notes & Next Steps**:
  - <Any remaining work or caveats for subsequent sessions>
```

### 7.3 Mandatory Instructions for Future Agents (Continuation Protocol)
Future agents must follow this 3-step lifecycle:
1. **At Session Start**:
   - Read the latest 1-2 entries in `docs/ai/HISTORY.md` to establish context on what the previous agent accomplished, what files were touched, and what was left pending.
2. **During the Session**:
   - Record significant decisions and modified files as you work.
3. **At Session Completion**:
   - Append a new structured entry to `docs/ai/HISTORY.md` following the template above.
   - Run verification commands (`typecheck`, `lint`) and record the verbatim status.
   - If user-facing features were added or changed, also update the `[Unreleased]` section of root `CHANGELOG.md`.

---

## 8. Root-Level Pointer in `AGENTS.md` (R3)

### 8.1 Strategy for `AGENTS.md`
`AGENTS.md` is loaded as an active rule in Antigravity and imported by `CLAUDE.md`. It must:
1. Retain the existing Next.js 16 breaking changes warning intact.
2. Provide direct, prominent pointers to `docs/ai/` and `docs/ai/HISTORY.md`.
3. Provide explicit workflow rules instructing agents **NOT** to scan the entire repository.

### 8.2 Proposed Content for `AGENTS.md`

```markdown
<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

# 🤖 PantryAI AI Agent Navigation & Workflow Guide

> **MANDATORY INSTRUCTION FOR ALL AI AGENTS**:  
> **DO NOT** perform a full-repository scan or rescan the entire codebase. PantryAI maintains comprehensive, modular context files designed to provide immediate technical context.

## 🧭 Step 1: Start at the Agent Hub
Before inspecting source code, read the modular documentation hub:
👉 **[`docs/ai/INDEX.md`](./docs/ai/INDEX.md)**

## 📚 Modular Context Directory (`docs/ai/`)
Depending on your specific task, consult the targeted context file:
- **Architecture & Topologies**: [`docs/ai/ARCHITECTURE.md`](./docs/ai/ARCHITECTURE.md) (App Router, Serwist PWA, Genkit AI, MCP, layout)
- **Tech Stack & Versions**: [`docs/ai/TECH_STACK.md`](./docs/ai/TECH_STACK.md) (Next 16, React 19, Tailwind v4, Firebase SDKs)
- **Data Models & Schemas**: [`docs/ai/DATA_MODELS.md`](./docs/ai/DATA_MODELS.md) (Firestore collections, subcollections, TypeScript types)
- **Coding Conventions**: [`docs/ai/CONVENTIONS.md`](./docs/ai/CONVENTIONS.md) (TypeScript strictness, styling, component design, commit format)
- **Task Playbooks**: [`docs/ai/WORKFLOWS.md`](./docs/ai/WORKFLOWS.md) (How to add features, Genkit flows, MCP tools)
- **Testing & Verification**: [`docs/ai/TESTING_AND_QUALITY.md`](./docs/ai/TESTING_AND_QUALITY.md) (Typecheck, ESLint, test scripts)
- **Quick Cheat Sheet**: [`docs/ai/QUICK_REFERENCE.md`](./docs/ai/QUICK_REFERENCE.md) (Key paths, exports, commands)

## 📜 Step 2: Read Recent History
To understand recent changes, active decisions, and unfinished tasks across chat sessions, read:
👉 **[`docs/ai/HISTORY.md`](./docs/ai/HISTORY.md)**

## 🔄 Step 3: Follow the Agent Workflow Lifecycle
When executing any task in this repository:
1. **Consult Context**: Read `docs/ai/INDEX.md` and the relevant modular file.
2. **Targeted Inspection**: Inspect only the specific files relevant to your task.
3. **Implement**: Adhere to conventions in `CONVENTIONS.md`.
4. **Verify**:
   - Run `npm run typecheck` (`tsc --noEmit`)
   - Run `npm run lint` (`eslint`)
   - Run `npm run genkit:test` (`tsx scripts/test-genkit-flows.mjs`) if touching AI flows.
5. **Record History**: Append your session summary, decisions, and verification results to [`docs/ai/HISTORY.md`](./docs/ai/HISTORY.md). If user-facing changes occurred, also update `CHANGELOG.md`.
```

---

## 9. Implementation Roadmap & Next Steps

When the orchestrator transitions to the implementation phase, the following concrete steps should be executed:
1. **Fix Existing Test Discrepancy**: Update `scripts/test-genkit-flows.mjs` to include `detectMemoryPrinciplesFlow` and set the expected manifest count to 10. Verify `npm run genkit:test` passes.
2. **Scaffold `docs/ai/`**: Create the 8 modular context files (`INDEX.md`, `ARCHITECTURE.md`, `TECH_STACK.md`, `DATA_MODELS.md`, `CONVENTIONS.md`, `WORKFLOWS.md`, `TESTING_AND_QUALITY.md`, `QUICK_REFERENCE.md`) and initialize `HISTORY.md`.
3. **Populate Modular Docs**: Synthesize findings from Explorer 1 (Architecture/Stack), Explorer 2 (Backend/Models/APIs/MCP), and Explorer 3 (Conventions/Testing/History) into the respective files.
4. **Update Root `AGENTS.md`**: Append the agent navigation guide and workflow instructions below the Next.js rule block.
5. **Verify Unignore in `.gitignore`**: Verify that `docs/ai/` files are tracked properly and not trapped by `*context.md`.
6. **Log Initial History Entry**: Add the inaugural entry in `docs/ai/HISTORY.md` documenting the creation of the agent context system.
