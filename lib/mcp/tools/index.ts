import type { ResolvedMcpUser } from "../auth";
import type { McpToolDefinition, McpToolExecutionResult } from "./helpers";
import { INVENTORY_TOOLS, handleInventoryTool } from "./inventory";
import { SHOPPING_TOOLS, handleShoppingTool } from "./shopping";
import { RECIPE_TOOLS, handleRecipeTool } from "./recipes";
import { MEAL_PLAN_TOOLS, handleMealPlanTool } from "./mealPlan";
import { HISTORY_TOOLS, handleHistoryTool } from "./history";
import { PANTRY_MGMT_TOOLS, handlePantryMgmtTool } from "./pantries";

export type { McpToolDefinition, McpToolExecutionResult };

export const MCP_TOOLS: McpToolDefinition[] = [
  ...INVENTORY_TOOLS,
  ...SHOPPING_TOOLS,
  ...RECIPE_TOOLS,
  ...MEAL_PLAN_TOOLS,
  ...HISTORY_TOOLS,
  ...PANTRY_MGMT_TOOLS,
];

const HANDLERS = [
  handleInventoryTool,
  handleShoppingTool,
  handleRecipeTool,
  handleMealPlanTool,
  handleHistoryTool,
  handlePantryMgmtTool,
];

/**
 * Router canonico per tutti i tool MCP con wrapping uniforme degli errori in `isError: true`.
 */
export async function executeMcpTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<McpToolExecutionResult> {
  try {
    for (const handler of HANDLERS) {
      const result = await handler(toolName, args || {}, user);
      if (result !== null) {
        return result;
      }
    }
    return {
      isError: true,
      text: `Tool sconosciuto: ${toolName}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      text: `Errore esecuzione tool '${toolName}': ${message}`,
    };
  }
}
