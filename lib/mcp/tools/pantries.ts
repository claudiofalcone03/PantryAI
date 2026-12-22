import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import type { ResolvedMcpUser } from "../auth";
import { resolvePantryId, type McpToolDefinition } from "./helpers";

export const PANTRY_MGMT_TOOLS: McpToolDefinition[] = [
  {
    name: "pantry_list_pantries",
    description: "Elenca tutte le dispense accessibili all'utente del token.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pantry_switch_current",
    description: "Imposta la dispensa attiva nel profilo utente.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
      },
      required: ["pantry_id"],
    },
  },
  {
    name: "pantry_manage_categories",
    description: "Legge, aggiunge o rimuove categorie personalizzate dalla dispensa.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        action: { type: "string", enum: ["list", "add", "remove"] },
        category_name: { type: "string" },
      },
      required: ["action"],
    },
  },
];

export async function handlePantryMgmtTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  switch (toolName) {
    case "pantry_list_pantries": {
      if (user.pantryIds.length === 0) {
        return { text: JSON.stringify({ pantries: [] }, null, 2) };
      }

      const snaps = await Promise.all(
        user.pantryIds.map((pid) => adminDb.collection("pantries").doc(pid).get())
      );

      const list = snaps
        .filter((s) => s.exists)
        .map((pSnap) => {
          const pData = pSnap.data() || {};
          const myMember = (pData.pantryMembers || []).find((m: any) => m.memberId === user.userId);
          return {
            pantryId: pSnap.id,
            name: pData.pantryName,
            isCurrent: pSnap.id === user.currentPantryId,
            myRole: myMember?.memberRole || "editor",
            inviteCode: pData.pantryInviteCode,
            membersCount: (pData.pantryMembers || []).length,
          };
        });

      return { text: JSON.stringify({ pantries: list }, null, 2) };
    }

    case "pantry_switch_current": {
      const targetPantryId = resolvePantryId(user, args.pantry_id);
      await adminDb.collection("users").doc(user.userId).update({
        userProfileCurrentPantryId: targetPantryId,
      });
      user.currentPantryId = targetPantryId;
      return { text: `Dispensa attiva aggiornata a '${targetPantryId}'.` };
    }

    case "pantry_manage_categories": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const action = args.action as "list" | "add" | "remove";
      const pantryRef = adminDb.collection("pantries").doc(pantryId);
      const pSnap = await pantryRef.get();
      if (!pSnap.exists) throw new Error("Dispensa non trovata.");
      const currentCats: string[] = pSnap.data()?.pantryCategories || [];

      if (action === "list") {
        return { text: JSON.stringify({ pantryId, categories: currentCats }, null, 2) };
      }

      const catName = String(args.category_name || "").trim();
      if (!catName) throw new Error("Nome categoria mancante.");

      if (action === "add") {
        if (currentCats.includes(catName)) {
          return { text: `La categoria '${catName}' esiste già.` };
        }
        await pantryRef.update({
          pantryCategories: FieldValue.arrayUnion(catName),
          pantryUpdatedAt: FieldValue.serverTimestamp(),
        });
        return { text: `Categoria '${catName}' aggiunta con successo.` };
      }

      if (action === "remove") {
        await pantryRef.update({
          pantryCategories: FieldValue.arrayRemove(catName),
          pantryUpdatedAt: FieldValue.serverTimestamp(),
        });
        return { text: `Categoria '${catName}' rimossa dalla dispensa.` };
      }

      throw new Error(`Azione sconosciuta: ${String(action)}`);
    }

    default:
      return null;
  }
}
