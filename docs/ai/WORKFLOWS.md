# 📋 PantryAI — Agent Task Playbooks & Workflows

This document contains actionable, step-by-step workflows for common development tasks in PantryAI.

---

## 1. Feature Implementation Playbook

Follow this standard procedure for any feature or bug fix:

1. **Consult Context**:
   - Read [`INDEX.md`](./INDEX.md) and the relevant modular documents.
   - Read the latest session entries in [`HISTORY.md`](./HISTORY.md).
2. **Verify Baseline State**:
   - Run `npm run typecheck` to confirm 0 compilation errors.
   - Run `npm run lint` to verify linting state.
3. **Execute Minimal Edit**:
   - Re-read target files before editing.
   - Follow conventions in [`CONVENTIONS.md`](./CONVENTIONS.md).
4. **Verify Implementation**:
   - Run `npm run typecheck`.
   - Run `npm run lint`.
   - If AI flows were touched, run `npm run genkit:test`.
5. **Document Session**:
   - Append an entry to [`HISTORY.md`](./HISTORY.md).
   - If user-facing, update root `CHANGELOG.md`.

---

## 2. Playbook: Adding a New Genkit AI Flow

To introduce a new AI capability into PantryAI:

### Step 1: Define Flow in `lib/genkit/flows.ts`
1. Define input and output Zod schemas:
   ```typescript
   export const MyNewFlowInputSchema = z.object({ ... });
   export const MyNewFlowOutputSchema = z.object({ ... });
   ```
2. Define the flow using `ai.defineFlow`:
   ```typescript
   export const myNewFlow = ai.defineFlow(
     {
       name: "myNewFlow",
       inputSchema: MyNewFlowInputSchema,
       outputSchema: MyNewFlowOutputSchema,
     },
     async (input) => {
       // 1. Guard against empty inputs
       if (!input.field || input.field.trim() === "") {
         return { ...defaultEmpty };
       }
       // 2. Execute safe generation
       const { text } = await safeAiGenerate({ messages, config: { responseMimeType: "application/json" } });
       // 3. Robust JSON parse
       return extractJsonFromResponse(text);
     }
   );
   ```

### Step 2: Register Flow in `lib/genkit/manifest.ts`
Add metadata to `GENKIT_FLOWS_MANIFEST`:
```typescript
{
  id: "myNewFlow",
  name: "Titolo Descrittivo del Flusso",
  category: "Chat" | "Recipes" | "Vision" | "Voice" | "Planning",
  description: "Cosa fa il flusso...",
  primaryModel: "gemini-3.1-flash-lite",
  clientSurfaces: {
    mobile: ["FAB", "Copilot"],
    desktop: ["Sidebar", "Copilot"],
  },
}
```

### Step 3: Expose Server Action in `lib/genkit/genkit.ts`
Wrap flow execution in a `"use server"` action:
```typescript
export async function runMyNewFlowAction(params: MyNewFlowInput) {
  return await myNewFlow(params);
}
```

### Step 4: Update and Run Test Suite (`scripts/test-genkit-flows.mjs`)
1. Import `myNewFlow` from `../lib/genkit/flows.ts`.
2. Add `myNewFlow` to the `flows` array in Test 1.
3. Update expected flow count assertion (`flows.length === N`).
4. Update expected manifest count assertion in Test 2 (`GENKIT_FLOWS_MANIFEST.length === N`).
5. Add an empty-input edge case test in Test 4.
6. Verify with `npm run genkit:test`.

---

## 3. Playbook: Adding a New Model Context Protocol (MCP) Tool

To expose a new capability to external agents:

### Step 1: Define Tool Schema & Handler in `lib/mcp/tools.ts`
1. Define the tool specification in `ALL_PANTRY_TOOLS`:
   ```typescript
   {
     name: "pantry_my_tool",
     description: "Descrizione dettagliata dell'azione...",
     inputSchema: {
       type: "object",
       properties: {
         pantry_id: { type: "string", description: "ID dispensa opzionale" },
         custom_param: { type: "string" },
       },
       required: ["custom_param"],
     },
   }
   ```
2. Implement the executor in the `executeToolCall` switch-case:
   ```typescript
   case "pantry_my_tool": {
     const pantryId = args.pantry_id || user.userProfileCurrentPantryId;
     // Execute business logic with Firebase Admin SDK
     return {
       content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
     };
   }
   ```

### Step 2: Test Tool
- Test remote execution via `POST /api/mcp` with Bearer token.
- Test local execution via `scripts/mcp-server.mjs`.

---

## 4. Playbook: Adding a New Page / Route

To add a new view inside the authenticated application shell:

1. Create page directory under `app/(app)/<route-slug>/page.tsx`.
2. Include `"use client"` if using interactive state:
   ```typescript
   "use client";
   import { useAuth } from "@/context/AuthContext";
   
   export default function MyNewRoutePage() {
     // Content is automatically rendered within AppLayoutShell
     return <div className="space-y-6">...</div>;
   }
   ```
3. To add the route as an optional bottom tab or sidebar link, update navigation options in `components/navigation/NavCustomizationPopup.tsx` and `types/firestore/userProfileType.ts`.

---

## 5. Playbook: Updating Inventory Mutations & Offline Sync

When modifying product inventory actions:

1. Update the Firestore operation in `lib/firestore/products.ts`:
   - Compute expiration via `getEffectiveExpiryDate`.
   - Update `originalExpiryDateBeforeFreeze`, `isFrozen`, or `productOpenedExpiryAt` accordingly.
2. Ensure offline support in `lib/offline/syncManager.ts`:
   - Register mutation type in `SyncMutationType`.
   - Add replay handler in `replayMutation`.
3. Dispatch custom window event:
   ```typescript
   if (typeof window !== "undefined") {
     window.dispatchEvent(new CustomEvent("inventory-updated"));
   }
   ```
