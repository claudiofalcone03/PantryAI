import { adminDb } from "@/lib/firebase-admin";
import type { ResolvedMcpUser } from "../auth";
import { formatAdminTimestamp, resolvePantryId, type McpToolDefinition } from "./helpers";

export const HISTORY_TOOLS: McpToolDefinition[] = [
  {
    name: "history_get_logs",
    description: "Estrae il registro storico cronologico degli eventi di consumo/recupero/spreco.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        limit: { type: "number" },
        resolution: { type: "string", enum: ["consumed", "rescued", "wasted", "all"] },
      },
    },
  },
  {
    name: "history_get_summary",
    description: "Restituisce metriche aggregate: totale cibo consumato, salvato e sprecato.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
];

export async function handleHistoryTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  if (toolName !== "history_get_logs" && toolName !== "history_get_summary") {
    return null;
  }

  const pantryId = resolvePantryId(user, args.pantry_id);
  const limitCount =
    typeof args.limit === "number" && args.limit > 0
      ? Math.min(200, Math.floor(args.limit))
      : toolName === "history_get_logs"
      ? 50
      : 100;

  const snap = await adminDb
    .collection("pantries")
    .doc(pantryId)
    .collection("history")
    .orderBy("resolvedAt", "desc")
    .limit(limitCount)
    .get();

  const resFilter =
    args.resolution === "consumed" || args.resolution === "rescued" || args.resolution === "wasted"
      ? args.resolution
      : null;

  const events = snap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        logId: docSnap.id,
        product: d.productName,
        category: d.productCategory || null,
        quantity: d.quantityHistory ?? 1,
        resolution: d.resolution,
        carbonFootprint: d.carbonFootprint ?? null,
        date: formatAdminTimestamp(d.resolvedAt),
      };
    })
    .filter((ev) => !resFilter || ev.resolution === resFilter);

  if (toolName === "history_get_logs") {
    return { text: JSON.stringify({ pantryId, count: events.length, events }, null, 2) };
  }

  let consumedCount = 0;
  let rescuedCount = 0;
  let wastedCount = 0;
  for (const ev of events) {
    if (ev.resolution === "consumed") consumedCount += Number(ev.quantity) || 1;
    else if (ev.resolution === "rescued") rescuedCount += Number(ev.quantity) || 1;
    else if (ev.resolution === "wasted") wastedCount += Number(ev.quantity) || 1;
  }

  return {
    text: JSON.stringify(
      {
        pantryId,
        totaleCiboConsumato: consumedCount,
        totaleCiboSalvatoInExtremis: rescuedCount,
        totaleCiboSprecato: wastedCount,
        recentEvents: events.slice(0, 20),
      },
      null,
      2
    ),
  };
}
