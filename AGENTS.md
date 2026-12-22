<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# 🤖 PantryAI — AI Agent Navigation & Continuation Protocol

> **🚨 MANDATORY INSTRUCTION FOR ALL AI AGENTS**:  
> **DO NOT PERFORM RECURSIVE OR FULL-REPOSITORY CODE SCANS.**  
> PantryAI provides a dedicated, comprehensive, modular context library under `docs/ai/`. Inspecting the modular documentation eliminates context-window exhaustion and prevents repetitive codebase exploration across chat sessions.

---

## 🧭 Step 1: Start at the Master Agent Hub
Before reading or editing any source code, consult the central navigation guide:
👉 **[`docs/ai/INDEX.md`](./docs/ai/INDEX.md)**

---

## 📚 Step 2: Use Modular Context Files
Consult the targeted document corresponding to your assigned task:

| Domain / Question | Targeted Document |
|---|---|
| **System Topology & App Shell** | [`docs/ai/ARCHITECTURE.md`](./docs/ai/ARCHITECTURE.md) (App Router, Serwist PWA, Genkit AI, Live Audio, MCP, Offline Sync) |
| **Tech Stack & Exact Versions** | [`docs/ai/TECH_STACK.md`](./docs/ai/TECH_STACK.md) (Next 16.2.6, React 19.2.4, Tailwind v4, Genkit 1.39.0, Firebase SDKs, `--webpack`) |
| **Data Models & Database Schemas** | [`docs/ai/DATA_MODELS.md`](./docs/ai/DATA_MODELS.md) (Firestore collections, subcollections, TypeScript types, expiration rules, IndexedDB) |
| **Coding Conventions & Standards** | [`docs/ai/CONVENTIONS.md`](./docs/ai/CONVENTIONS.md) (Next 16 / React 19 rules, Server Actions, effect safety, Conventional Commits) |
| **Task Execution Playbooks** | [`docs/ai/WORKFLOWS.md`](./docs/ai/WORKFLOWS.md) (Adding Genkit flows, adding MCP tools, adding pages, updating inventory mutations) |
| **Testing & Quality Assurance** | [`docs/ai/TESTING_AND_QUALITY.md`](./docs/ai/TESTING_AND_QUALITY.md) (Typecheck, lint, Genkit test suite, HTTPS LAN mobile testing) |
| **Quick Cheat Sheet** | [`docs/ai/QUICK_REFERENCE.md`](./docs/ai/QUICK_REFERENCE.md) (Top file paths, commands, key exports, schemas) |

---

## 📜 Step 3: Check Recent History
Before starting any work, read the most recent entries in the chronological session log to understand recent changes, active decisions, and unresolved tasks:
👉 **[`docs/ai/HISTORY.md`](./docs/ai/HISTORY.md)**

---

## 🔄 Step 4: Follow the Mandatory Agent Lifecycle

Every AI agent working in this repository must follow this 4-step workflow:

1. **Verify Baseline**: Run `npm run typecheck` to confirm the repository starts in a clean state.
2. **Execute Targeted Changes**: Modify only the specific files relevant to your task adhering to [`docs/ai/CONVENTIONS.md`](./docs/ai/CONVENTIONS.md).
3. **Execute Verification**:
   - `npm run typecheck` (`tsc --noEmit`): Must pass with 0 errors.
   - `npm run lint` (`eslint`): Must pass with 0 errors.
   - `npm run genkit:test` (`tsx scripts/test-genkit-flows.mjs`): Must pass all 10 flows if touching AI or schemas.
4. **Append Session Entry to History**:
   - Copy the entry template from [`docs/ai/HISTORY.md`](./docs/ai/HISTORY.md) and append your session summary, architectural decisions, and verification outputs.
   - If user-facing features or bug fixes were made, also update root `CHANGELOG.md` under `[Unreleased]`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
