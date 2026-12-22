# 🧠 PantryAI — AI Agent Context Index & Navigation Hub

Welcome to **PantryAI** (`pantry-ai-pwa` v1.1.0-beta). This document is the primary entry point and routing guide for AI coding agents (Claude, Antigravity, Cursor, Copilot, Codex, etc.).

> **🚨 MANDATORY AGENT RULE OF ENGAGEMENT**:  
> **DO NOT perform recursive or full-repository file scans.**  
> PantryAI contains a comprehensive, pre-indexed modular context directory under `docs/ai/`. Always consult this directory first to obtain exact architectural boundaries, schemas, conventions, and workflows before inspecting code.

---

## 1. System Overview at a Glance

| Dimension | Specification |
|---|---|
| **App Name & Version** | `pantry-ai-pwa` v1.1.0-beta |
| **Active Git Branch** | `dev-v2` (backend refactor & hardening) |
| **Framework & Engine** | Next.js 16.5.3 (App Router, Webpack bundling) + React 19.2.4 |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/postcss`) with CSS-first `@theme` |
| **Database & Auth** | Cloud Firestore + Firebase Auth (Client v12.13.0, Admin v14.1.0) |
| **Offline Architecture** | Single-layer Firestore Native `persistentLocalCache` + Serwist PWA Service Worker (`app/sw.ts`) |
| **AI Framework** | Google Genkit v1.39.0 with 12 typed flows (`lib/genkit/flows/*`) |
| **Multimodal Real-Time Audio** | Gemini Live Multimodal WebSocket client via Ephemeral Tokens (`lib/audio/geminiLiveClient.ts`) |
| **Model Context Protocol** | Canonical modular MCP server (`lib/mcp/`): HTTP JSON-RPC 2.0 (`/api/mcp`) + stdio CLI (`scripts/mcp-stdio.ts`) |

---

## 2. Agent Documentation Router

Instead of browsing source directories, jump directly to the relevant modular documentation file for your task:

| Need / Topic | Document Link | Description |
|---|---|---|
| **System Topology & Architecture** | [`ARCHITECTURE.md`](./ARCHITECTURE.md) | High-level topology, App Router layout shell, guards, Firebase integration, 12 Genkit flows, Gemini Live Ephemeral Tokens audio engine, modular MCP server, single-layer Firestore offline cache. |
| **REST API v1 Contract** | [`API_CONTRACT.md`](./API_CONTRACT.md) | Canonical `/api/v1/*` contract, Bearer auth, uniform `{ ok, data | error }` envelope, Swift `Codable` mapping, error codes, and canonical Firestore v2 schemas. |
| **Tech Stack & Exact Versions** | [`TECH_STACK.md`](./TECH_STACK.md) | Exact runtime and library versions, Next.js 16 breaking change rules, bundler settings (`--webpack`), PostCSS / Tailwind v4 pipeline, required env vars. |
| **Data Models & Firestore Schemas** | [`DATA_MODELS.md`](./DATA_MODELS.md) | Firestore collections (`/users`, `/pantries`, `/products`, `/shoppingListItems`), subcollections, TypeScript types, effective expiry computation, frozen logic, IndexedDB schema. |
| **Coding Conventions & Best Practices** | [`CONVENTIONS.md`](./CONVENTIONS.md) | App Router conventions, client vs server components, server action flows, React 19 effect rules, Tailwind v4 usage, Conventional Commits standard. |
| **Agent Workflows & Playbooks** | [`WORKFLOWS.md`](./WORKFLOWS.md) | Step-by-step guides for common tasks: implementing features, adding Genkit flows, creating MCP tools, adding pages, updating inventory mutations. |
| **Testing & Quality Assurance** | [`TESTING_AND_QUALITY.md`](./TESTING_AND_QUALITY.md) | Static typecheck, ESLint rules, Genkit test suite details (`scripts/test-genkit-flows.mjs`), verification commands, quality gates. |
| **Quick Reference Cheat Sheet** | [`QUICK_REFERENCE.md`](./QUICK_REFERENCE.md) | Condensed cheat sheet of top file paths, exports, schemas, CLI commands, and quick troubleshooting steps. |
| **Session History & Continuation** | [`HISTORY.md`](./HISTORY.md) | Chronological modification log across chat sessions. Template and continuation protocol for future agents to append session updates. |

---

## 3. Quick Start & Verification Commands

All agents must verify their work using the project's standard verification toolchain:

```bash
# 1. Typecheck: Validate strict TypeScript types across the entire project
npm run typecheck

# 2. Lint: Validate Next.js core web vitals and ESLint rules
npm run lint

# 3. Unit Tests: Validate pure domain, server helpers, and MCP protocol
npm test

# 4. AI Test Suite: Validate all 12 Genkit flows, SSRF/MIME/DoS defenses, and safeAiGenerate
npm run genkit:test

# 5. Dev Server: Run local server (binds to 0.0.0.0 for mobile LAN testing)
npm run dev

# 6. Dev Server with HTTPS (Required for camera and microphone testing on LAN)
npm run dev:https
```

---

## 4. Agent Continuation Protocol

Future agents working on PantryAI must adhere to this 3-step lifecycle:

1. **Before modifying code**:
   - Check [`HISTORY.md`](./HISTORY.md) to read the most recent session entries.
   - Read the relevant modular document from the table above.
   - Run `npm run typecheck` to confirm the baseline repository state is green.
2. **During modification**:
   - Make minimal, targeted edits adhering to [`CONVENTIONS.md`](./CONVENTIONS.md).
   - Never use facade or dummy implementations; preserve all genuine business logic.
3. **Before ending the session**:
   - Run `npm run typecheck`, `npm run lint`, and `npm run genkit:test`.
   - Append a structured entry to [`HISTORY.md`](./HISTORY.md) documenting changes, architectural decisions, and verification outputs.
   - If user-facing features or fixes were made, update the `[Unreleased]` section of the root `CHANGELOG.md`.
