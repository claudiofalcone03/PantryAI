# Handoff Report — Explorer 1: Codebase Architecture & Tech Stack

## 1. Observation

- **Root Directory & Project Manifest**:
  - `package.json:1-43`:
    - Name: `"pantry-ai-pwa"`, version: `"1.1.0-beta"`.
    - Next.js: `"next": "16.2.6"`, React: `"react": "19.2.4"`, React DOM: `"react-dom": "19.2.4"`.
    - Tailwind CSS: `"tailwindcss": "^4"`, `"@tailwindcss/postcss": "^4"`.
    - AI & LLM: `"genkit": "^1.39.0"`, `"@genkit-ai/google-genai": "^1.39.0"`, `"zod": "^3.24.2"`.
    - MCP: `"@modelcontextprotocol/sdk": "^1.29.0"`.
    - PWA: `"@serwist/next": "^9.5.11"`, `"serwist": "^9.5.11"`.
    - Firebase: `"firebase": "^12.13.0"`, `"firebase-admin": "^14.1.0"`.
    - Hardware/Sensors: `"html5-qrcode": "^2.3.8"`, `"lucide-react": "^1.16.0"`.
    - Scripts: `dev` (`next dev --webpack -H 0.0.0.0`), `dev:https` (`next dev --webpack --experimental-https -H 0.0.0.0`), `dev:turbo` (`next dev --turbo -H 0.0.0.0`), `build` (`next build --webpack`), `lint` (`eslint`), `typecheck` (`tsc --noEmit`), `genkit` (`node scripts/start-genkit.mjs`), `genkit:ui` (`node scripts/start-genkit-ui.mjs`), `genkit:test` (`tsx scripts/test-genkit-flows.mjs`).

- **Architecture Rules (`AGENTS.md:1-5`)**:
  - Highlights: *"This is NOT the Next.js you know. This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in node_modules/next/dist/docs/ before writing any code."*

- **Next & Bundling Configuration (`next.config.ts:1-72`)**:
  - Wrapped with Serwist: `const withSerwist = withSerwistInit({ swSrc: "app/sw.ts", swDest: "public/sw.js", disable: process.env.NODE_ENV === "development" })`.
  - `serverExternalPackages: ["genkit", "@genkit-ai/core", "@genkit-ai/google-genai", "@genkit-ai/ai"]`.
  - `allowedDevOrigins` dynamically reads local host IPv4 interfaces.
  - Redirects `/genkit` and `/architettura` to `/profilo/sviluppo/genkit`.

- **TypeScript Config (`tsconfig.json:1-34`)**:
  - `paths: { "@/*": ["./*"] }`.
  - `moduleResolution: "bundler"`, `strict: true`.
  - Typecheck execution result: `npm run typecheck` (`tsc --noEmit`) exited with code 0.

- **Routing Hierarchy (`app/`)**:
  - App Router:
    - Root `app/page.tsx:1-5` redirects unconditionally to `/inventario`.
    - Root `app/layout.tsx:1-53` mounts `WebVitalTracker`, global CSS, and viewport meta.
    - App shell layout `app/(app)/layout.tsx:1-19` wraps routes in `<AppGuard>` -> `<LiveChefProvider>` -> `<AssistantProvider>` -> `<AppLayoutShell>`.
    - Protected domain routes: `/inventario`, `/lista-della-spesa`, `/piano-settimanale`, `/ricettario`, `/ricette-ai`, `/spreco`, `/dispense/[pantryId]/impostazioni`, `/profilo`, `/profilo/memoria`, `/profilo/sviluppo`, `/profilo/sviluppo/genkit`.
    - Auth routes: `app/(auth)/login/page.tsx`, `app/(auth)/access-to-pantry/page.tsx`.
    - API endpoints: `/api/mcp` (HTTP JSON-RPC 2.0 / SSE server), `/api/cron/check-expirations`, `/api/log-performance`, `/api/notifications/test`.

- **Subsystems in `lib/`**:
  - Genkit server actions & flows: `lib/genkit/genkit.ts`, `lib/genkit/flows.ts` (12 structured flows), `lib/genkit/manifest.ts`.
  - Live Audio streaming: `lib/audio/geminiLiveClient.ts` (WebSocket full duplex audio to Google AI Studio).
  - MCP: `lib/mcp/tools.ts` (28 MCP tools covering all pantry operations), `lib/mcp/auth.ts`, `scripts/mcp-server.mjs` (stdio server).
  - Offline & PWA: `app/sw.ts`, `lib/offline/indexedDb.ts` (`PantryAIOfflineDB`), `lib/offline/syncManager.ts`.
  - Database: `lib/firebase.ts` (client with `persistentMultipleTabManager`), `lib/firebase-admin.ts` (server singleton).

---

## 2. Logic Chain

1. **Framework & Compatibility Verification**:
   - `package.json` specifies Next.js `16.2.6` and React `19.2.4`.
   - `AGENTS.md` cautions that Next 16 includes breaking changes compared to earlier versions.
   - `next.config.ts` configures `serverExternalPackages` for `@genkit-ai/*` packages and wraps the configuration with `@serwist/next`. Because Serwist relies on Webpack compilation plugins (`swSrc` -> `public/sw.js`), `npm run build` and `npm run dev` explicitly use `--webpack`.
   - Running `npm run typecheck` (`tsc --noEmit`) passes cleanly with exit code 0, confirming that the current codebase is fully type-safe and aligned with Next.js 16 and React 19 typings.

2. **Routing and Navigation Structure**:
   - The root URL `/` redirects to `/inventario`.
   - The route group `(app)` represents the main authenticated experience. Any access is gated by `AppGuard.tsx`, which validates the Firebase auth state, creates or synchronizes the user profile if missing, confirms the user has at least one active pantry, and sets the active pantry in Firestore.
   - The `AppLayoutShell.tsx` dynamically provides two parallel UI modes:
     - Desktop (>= 768px): Persistent left navigation (`DesktopSidebar`), docked split view right column (`AssistantChatModal mode="docked"`), and centered content.
     - Mobile (< 768px): Bottom bar (`DownNavbar`), floating action button (`GlobalVoiceFab`), and overlay modal (`AssistantChatModal mode="modal"`).

3. **AI & MCP System Integration**:
   - Genkit flows are isolated on the server using `"use server"` declarations in `lib/genkit/genkit.ts`, preventing client bundle pollution.
   - MCP integration is dual-surface: an HTTP/SSE API route (`/api/mcp`) for remote agents (such as Antigravity) with Bearer token authentication, and a stdio executable (`scripts/mcp-server.mjs`) for local agent CLI connections.
   - Live conversational voice uses a dedicated WebSocket connection directly to Google AI Studio (`lib/audio/geminiLiveClient.ts`) rather than standard HTTP streaming, enabling sub-second full-duplex voice interactions.

---

## 3. Caveats

- **No Caveats on Core Tech Stack**: The directory structure, dependencies, configurations, and scripts were inspected directly from the filesystem and verified with `tsc`.
- **Note on Environment Variables**: Local development and runtime features (such as Genkit flows, Gemini Live, and Firebase Admin) depend on `.env.local` containing `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_KEY` (or `FIREBASE_PRIVATE_KEY` / `FIREBASE_CLIENT_EMAIL`), and `NEXT_PUBLIC_FIREBASE_*`. Dummy keys in `lib/firebase.ts` ensure static build succeeds even without live credentials.

---

## 4. Conclusion

PantryAI has a clean, well-architected Next.js 16 App Router codebase. Its modules are distinctly separated into:
- `app/`: Routing, guards, layouts, and API endpoints.
- `components/`: Pure and stateful UI components organized by domain (`assistant`, `items`, `layout`, `meal-plan`, `memory`, `popups`, `recipes`, `voice`).
- `lib/`: Domain business logic, database connectors, AI flows, MCP tools, and offline synchronizers.
- `context/`: Lightweight global React context providers (`AssistantContext`, `LiveChefContext`).
- `types/`: Strict TypeScript definitions mirroring Firestore documents and AI schemas.

The detailed survey report has been generated at:
`/Users/claudio/Documents/GitHub/PantryAI/.agents/teamwork/explorer_survey_1/analysis.md`

Future agents can safely refer to `analysis.md` to navigate and modify any feature without scanning the full repository.

---

## 5. Verification Method

To independently verify the observations and conclusions:
1. Run TypeScript typecheck:
   ```bash
   npm run typecheck
   ```
   *Expected outcome*: Exits with code 0, no errors.
2. Inspect package versions:
   ```bash
   node -e "const p = require('./package.json'); console.log({ next: p.dependencies.next, react: p.dependencies.react, tailwind: p.devDependencies.tailwindcss, genkit: p.dependencies.genkit });"
   ```
   *Expected outcome*: `{ next: '16.2.6', react: '19.2.4', tailwind: '^4', genkit: '^1.39.0' }`.
3. Inspect route files:
   ```bash
   ls app/\(app\) app/\(auth\) app/api
   ```
4. Read the generated analysis:
   ```bash
   cat .agents/teamwork/explorer_survey_1/analysis.md
   ```
