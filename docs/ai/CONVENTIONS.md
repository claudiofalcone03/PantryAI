# 📐 PantryAI — Coding Conventions & Standards

This document establishes development standards, React 19 and Next.js 16 best practices, styling conventions, error handling protocols, and version control guidelines for PantryAI.

---

## 1. Next.js 16 & React 19 Architecture Conventions

### 1.1 Server vs. Client Components
- **Server Components by Default**: All layout, page, and non-interactive components should execute on the server.
- **Client Directive (`"use client"`)**: Must be declared at the very top of files that:
  - Use React hooks (`useState`, `useEffect`, `useCallback`, `useContext`, `useMemo`, `useRef`).
  - Attach browser DOM event handlers (`onClick`, `onChange`, `onSubmit`).
  - Access browser-only globals (`window`, `document`, `navigator`, `localStorage`, `indexedDB`).
  - Render third-party client components (`html5-qrcode`, dynamic icons).

### 1.2 Server Actions (`"use server"`)
- Server Actions must be placed in dedicated action files or declared with `"use server"` at the module or function level.
- Example: `lib/genkit/genkit.ts` isolates all Genkit flow invocations behind server actions, keeping Google AI API keys strictly server-side.

### 1.3 React 19 Effect Safety (`react-hooks/set-state-in-effect`)
Next.js and ESLint 9 enforce strict effect safety. Calling `setState` synchronously within the body of an `useEffect` causes cascading re-renders and degrades performance:
```typescript
// ❌ BAD: Synchronous setState in effect triggers cascading render
useEffect(() => {
  if (isOpen) {
    setNote(initialNote || "");
  }
}, [isOpen, initialNote]);

// ✅ GOOD: Derive state during rendering or sync through event handlers:
const currentNote = isOpen ? (note ?? initialNote ?? "") : "";

// ✅ GOOD: When synchronizing with an external system (e.g. window.matchMedia):
useEffect(() => {
  const mql = window.matchMedia("(min-width: 768px)");
  const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
  mql.addEventListener("change", handler);
  return () => mql.removeEventListener("change", handler);
}, []);
```

---

## 2. TypeScript & Code Style

- **Strict Mode**: `"strict": true` is enforced in `tsconfig.json`.
- **No Implicit Any**: Explicitly type parameters, return values, and Firestore document data using types from `types/firestore/`.
- **Path Aliases**: Always use the `@/*` alias for internal imports:
  ```typescript
  import { Product } from "@/types/firestore/productType";
  import { db } from "@/lib/firebase";
  ```
- **Async Parameters**: When writing dynamic route pages in Next.js 16, always treat `params` and `searchParams` as Promises.

---

## 3. Styling & Tailwind CSS v4 Conventions

- **Mobile-First Responsive Design**: Always declare base styles for mobile screens, applying `md:` prefixes for desktop layouts:
  ```html
  <div className="w-full flex-col md:flex-row md:items-center">
  ```
- **Safe Area Insets**: For bottom sheets, floating buttons, and mobile navigation, always include safe-area utilities:
  - `.pb-safe`: Prevents content from being hidden behind iOS home swipe indicators.
  - `.pt-safe`: Accommodates dynamic island and camera notches.
- **Color Palettes**: Use Tailwind semantic color tokens:
  - Primary brand accents: `emerald-500`, `emerald-600` (sustainability / pantry theme).
  - Waste warning accents: `amber-500`, `rose-500` (expiring / urgent).
  - Surface backgrounds: `bg-slate-50`, `bg-white`, `dark:bg-slate-900`.

---

## 4. Error Handling & Defensive Programming

1. **AI Output Sanitization**:
   - Always wrap LLM parsing in `extractJsonFromResponse` (`lib/genkit/flows.ts`) to handle trailing commas, preambles, and code blocks.
   - Always validate output with Zod schemas.
2. **Defensive Input Guards**:
   - Genkit flows must never crash on empty or whitespace strings. Always return safe empty fallback structures (e.g. `{ facts: [] }` or empty strings).
3. **SSRF & DoS Defenses**:
   - Reject audio or image payloads exceeding 15MB.
   - Reject URLs with `http:`, `https:`, or `file:` schemes when base64 is expected.
4. **Offline Graceful Degradation**:
   - Wrap Firestore mutations in `SyncManager` offline queues so operations succeed optimistically even when offline.

---

## 5. Version Control & Commit Conventions

PantryAI strictly follows **Conventional Commits** (in Italian or English):

### 5.1 Format
```
<type>(<scope>): <short description in present tense>
```

### 5.2 Recognized Types
- `feat`: A new user-facing feature or AI capability.
- `fix`: A bug fix or defect correction.
- `refactor`: Code restructuring without functional changes.
- `docs`: Documentation updates or additions.
- `test`: Adding or updating test suites.
- `chore`: Dependency updates, tooling, or build configuration.

### 5.3 Common Scopes
- `inventory`: Product creation, updating, categories, sorting.
- `shopping-list`: Shopping list, restock, checkout.
- `meal-plan`: Weekly meal planner, slots, anti-waste scheduling.
- `recipes`: Recipe book, AI recipe generator, chat chef.
- `genkit`: Genkit flows, schemas, prompt tuning.
- `voice`: Audio dictation, Gemini Live WebSocket client.
- `mcp`: Model Context Protocol tools, auth, endpoints.
- `offline`: IndexedDB, SyncManager, Service Worker.
- `ui`: Shared components, layout, navbar, modals.

### 5.4 Changelog Maintenance
For all user-facing changes, append an entry to root `CHANGELOG.md` under the `## [Unreleased] - In Sviluppo (Ramo dev)` section categorized by `Added`, `Changed`, `Fixed`, or `Security`.
