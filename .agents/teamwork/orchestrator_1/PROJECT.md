# Project: PantryAI Agent Context Documentation Architecture

## Architecture
PantryAI is a Next.js 16.2.6 (App Router) + React 19.2.4 PWA for intelligent pantry management, expiration tracking, anti-waste meal planning, recipe generation via Genkit, live audio via Gemini Live WebSockets, and omni-channel agent control via Model Context Protocol (MCP).

To allow future AI agents to inspect, reason about, and modify PantryAI without repeatedly rescanning the entire repository, a dedicated, modular agent context documentation system is established in `docs/ai/`, backed by a persistent chronological modification log `docs/ai/HISTORY.md` and a root-level agent workflow guide in `AGENTS.md`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Dedicated Agent Context Directory (`docs/ai/`) | Modular context files (`INDEX.md`, `ARCHITECTURE.md`, `TECH_STACK.md`, `DATA_MODELS.md`, `CONVENTIONS.md`, `WORKFLOWS.md`, `TESTING_AND_QUALITY.md`, `QUICK_REFERENCE.md`) | M1 | Survey (Explorers 1, 2, 3) |
| 2 | Chronological Modification History (`docs/ai/HISTORY.md`) | Persistent session log recording modifications, decisions, rationale, and explicit continuation guidelines for future agents | M1 | Survey (Explorer 3) |
| 3 | Root Agent Workflow Pointer (`AGENTS.md`) | Update root pointer directing agents to `docs/ai/INDEX.md` and `docs/ai/HISTORY.md`, with zero-full-rescan rules and preserving Next.js rules | M1 | Survey (Explorer 3) |
| 4 | Genkit Manifest Test Sync (`scripts/test-genkit-flows.mjs`) | Sync 10-flow count in test script to ensure passing test suite | M1 | Survey (Explorer 3) |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Agent Context Documentation & Workflow Setup | Create `docs/ai/*`, `docs/ai/HISTORY.md`, update `AGENTS.md`, sync `test-genkit-flows.mjs` | Survey Complete | DONE |

## Interface Contracts & File Layout
### Files Created / Owned by Worker:
- `docs/ai/INDEX.md`: Entry point and directory router for AI agents
- `docs/ai/ARCHITECTURE.md`: High-level system structure, components, data flows, MCP server, offline sync
- `docs/ai/TECH_STACK.md`: Exact versions, dependencies, Next.js 16 breaking changes, Tailwind v4
- `docs/ai/DATA_MODELS.md`: Firestore schemas, collections, subcollections, IndexedDB stores, TypeScript types
- `docs/ai/CONVENTIONS.md`: Coding standards, App Router conventions, client vs server directives, commit formats
- `docs/ai/WORKFLOWS.md`: Step-by-step developer and agent guides for adding flows, tools, routes, components
- `docs/ai/TESTING_AND_QUALITY.md`: Verification commands, typecheck, lint, genkit tests, quality gates
- `docs/ai/QUICK_REFERENCE.md`: Cheat sheet of key file paths, commands, schemas, and common tasks
- `docs/ai/HISTORY.md`: Chronological session log across chats with explicit continuation instructions
- `AGENTS.md`: Root pointer preserving Next.js rules and routing future agents
- `scripts/test-genkit-flows.mjs`: Synchronize flow count for `detectMemoryPrinciplesFlow`
