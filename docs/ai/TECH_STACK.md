# 🛠️ PantryAI — Tech Stack & Dependency Specifications

This document defines the exact technology stack, package versions, framework constraints, Next.js 16 breaking change rules, and environment requirements for PantryAI.

---

## 1. Version Matrix

| Layer | Package / Technology | Exact Version | Purpose / Architectural Role |
|---|---|---|---|
| **Framework** | `next` | `16.5.3` | App Router, Server Components, Server Actions (`"use server"`), Route Handlers |
| **UI Runtime** | `react` / `react-dom` | `19.2.4` | React 19 concurrent features, action hooks, transitions |
| **Language** | `typescript` | `^5.0.0` | Strict type checking (`"strict": true`, `"moduleResolution": "bundler"`) |
| **Styling** | `tailwindcss` | `^4.0.0` | CSS-first configuration via `@import "tailwindcss";` |
| **PostCSS Plugin** | `@tailwindcss/postcss`| `^4.0.0` | Next.js PostCSS integration for Tailwind v4 |
| **Icons** | `lucide-react` | `^1.16.0` | System-wide SVG iconography |
| **AI Orchestration** | `genkit` | `^1.39.0` | Google Genkit framework for typed flows and tools |
| **AI Google Plugin** | `@genkit-ai/google-genai`| `^1.39.0` | Gemini model provider plugin |
| **Schema Validation**| `zod` | `^3.25.0` | Input/output schema contracts for Genkit flows, REST API v1 & MCP |
| **Client Firebase** | `firebase` | `^12.13.0` | Client Firestore with persistent multi-tab cache, Google OAuth |
| **Server Firebase** | `firebase-admin` | `^14.1.0` | Admin Firestore, FCM Web Push multicast, service account |
| **PWA Service Worker**| `@serwist/next`, `serwist`| `^9.5.11` | Workbox-based service worker generator (`app/sw.ts` -> `public/sw.js`) |
| **MCP Protocol** | `@modelcontextprotocol/sdk`| `^1.32.3` | Model Context Protocol SDK for HTTP and stdio servers |
| **Barcode Scanner** | `html5-qrcode` | `^2.3.8` | Browser camera barcode/QR scanner integration |
| **Test Runner** | `tsx` | `^4.19.2` | TypeScript execution for Node.js scripts (`scripts/test-genkit-flows.mjs`) |

---

## 2. Next.js 16 Breaking Changes & Architecture Rules

Next.js 16 introduces several breaking shifts from Next.js 14 and early 15 versions. All AI agents must heed these architectural constraints:

### 2.1 Asynchronous Route Parameters & SearchParams
In Next.js 16 App Router, dynamic route `params` and `searchParams` passed to page and layout components are **Promises** that must be awaited or handled with React `use()`:
```typescript
// ✅ Next.js 16 compliant:
interface PageProps {
  params: Promise<{ pantryId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { pantryId } = await params;
  const resolvedSearchParams = await searchParams;
  // ...
}
```

### 2.2 Bundler Settings & `--webpack` Flag
- PantryAI relies on `@serwist/next` for Service Worker compilation and caching.
- Serwist requires the **Webpack** compiler pipeline. Therefore:
  - Development must be run with: `next dev --webpack -H 0.0.0.0`
  - Production build must be run with: `next build --webpack`
  - Turbopack (`--turbo`) is supported only experimentally and will bypass Serwist compilation in development.

### 2.3 `serverExternalPackages` Configuration
Google Genkit and its sub-packages (`@genkit-ai/core`, `@genkit-ai/google-genai`, `@genkit-ai/ai`) bundle native dependencies that must not be bundled by Next.js into the client/server runtime.
In `next.config.ts`, they are explicitly declared:
```typescript
serverExternalPackages: [
  "genkit",
  "@genkit-ai/core",
  "@genkit-ai/google-genai",
  "@genkit-ai/ai"
],
```
Do **not** remove or modify this entry.

### 2.4 Allowed Development Origins (`allowedDevOrigins`)
To facilitate mobile testing across local area networks (LAN), `next.config.ts` dynamically scans network interfaces and adds active IPv4 subnets to `allowedDevOrigins`. When testing over HTTPS or LAN, the server automatically accepts cross-origin requests from device IPs.

---

## 3. Tailwind CSS v4 Styling Pipeline

PantryAI uses **Tailwind CSS v4** with the modern CSS-first approach:

- **No `tailwind.config.js`**: Configuration resides directly in `app/globals.css`.
- **Imports**: Initiated via `@import "tailwindcss";`.
- **Design Tokens**: Defined using `@theme inline { ... }` block inside `app/globals.css`.
- **PostCSS**: `postcss.config.mjs` specifies `@tailwindcss/postcss` exclusively.
- **Safe Area Insets**:
  - `.pt-safe`: `padding-top: env(safe-area-inset-top)`
  - `.pb-safe`: `padding-bottom: env(safe-area-inset-bottom)`
  - Essential for iPhone dynamic island and home navigation bar rendering.

---

## 4. Environment Variables Reference (`.env.local`)

The following environment variables configure the development and production runtimes:

| Variable | Required | Context | Description |
|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Client & Server | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Client & Server | Firebase Auth domain (e.g. `pantry-ai.firebaseapp.com`) |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Client & Server | Google Cloud / Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Client & Server | Firebase Storage bucket domain |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | Client & Server | FCM messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Client & Server | Firebase Web App ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Optional | Client | Web Push VAPID public key for FCM browser registration |
| `GEMINI_API_KEY` | Yes | Server | Google AI Studio API key for Genkit and Gemini Live |
| `GEMINI_MODEL` | Optional | Server | Primary Genkit model override (defaults to `gemini-3.1-flash-lite`) |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Optional* | Server | Full JSON string of Firebase Admin Service Account |
| `FIREBASE_CLIENT_EMAIL` | Optional* | Server | Client email for service account (alternative to JSON string) |
| `FIREBASE_PRIVATE_KEY` | Optional* | Server | Private key for service account (alternative to JSON string) |
| `CRON_SECRET` | Optional | Server | Bearer token securing `/api/cron/check-expirations` |
| `NEXT_PUBLIC_APP_URL` | Optional | Client & Server | Base URL of deployed application (defaults to `http://localhost:3000`) |
| `PANTRY_MCP_TOKEN` | Optional | CLI Script | Default token for `scripts/mcp-stdio.ts` stdio transport (required, no DB fallback) |

*\* At least one Firebase Admin authentication method is required for server routes (`/api/mcp`, `/api/cron/*`, FCM notifications).*
