import { NextRequest, NextResponse } from "next/server";
import { authenticateMcpRequest } from "@/lib/mcp/auth";
import { MCP_TOOLS, executeMcpTool } from "@/lib/mcp/tools";
import { listMcpResources, readMcpResource } from "@/lib/mcp/resources";
import { getMcpPrompt, listMcpPrompts } from "@/lib/mcp/prompts";

export const dynamic = "force-dynamic";

function mcpCorsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: mcpCorsHeaders(),
  });
}

export async function GET(req: NextRequest) {
  const user = await authenticateMcpRequest(req.headers.get("authorization"));
  if (!user) {
    return NextResponse.json(
      {
        error:
          "Non autorizzato. Includi l'header 'Authorization: Bearer <token-mcp>' generato dalla pagina Strumenti Sviluppatore.",
      },
      { status: 401, headers: mcpCorsHeaders() }
    );
  }

  return NextResponse.json(
    {
      name: "pantry-ai-mcp",
      version: "2.0.0",
      protocolVersion: "2024-11-05",
      description: "Server MCP remoto canonico di PantryAI",
      user: {
        email: user.userEmail,
        name: user.userName,
        currentPantryId: user.currentPantryId,
        pantriesCount: user.pantryIds.length,
      },
      toolsCount: MCP_TOOLS.length,
    },
    { headers: mcpCorsHeaders() }
  );
}

export async function POST(req: NextRequest) {
  const user = await authenticateMcpRequest(req.headers.get("authorization"));
  if (!user) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Autenticazione fallita. Token Personale MCP non valido o revocato.",
        },
        id: null,
      },
      { status: 401, headers: mcpCorsHeaders() }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32700, message: "Parse error: JSON non valido" },
        id: null,
      },
      { status: 400, headers: mcpCorsHeaders() }
    );
  }

  const { id, method, params } = body || {};

  // Tutte le notifiche JSON-RPC senza id ricevono 204
  if (id === undefined && typeof method === "string" && method.startsWith("notifications/")) {
    return new NextResponse(null, { status: 204, headers: mcpCorsHeaders() });
  }

  const sendResult = (result: unknown) =>
    NextResponse.json(
      { jsonrpc: "2.0", id: id ?? null, result },
      { headers: mcpCorsHeaders() }
    );

  const sendError = (code: number, message: string) =>
    NextResponse.json(
      { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
      { headers: mcpCorsHeaders() }
    );

  try {
    switch (method) {
      case "initialize":
        return sendResult({
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {},
            resources: {},
            prompts: {},
          },
          serverInfo: {
            name: "pantry-ai-mcp",
            version: "2.0.0",
          },
          instructions:
            `Benvenuto nel server MCP di PantryAI per ${user.userName || user.userEmail}. ` +
            `Dispensa attiva corrente: ${user.currentPantryId}.`,
        });

      case "ping":
        return sendResult({});

      case "tools/list":
        return sendResult({ tools: MCP_TOOLS });

      case "tools/call": {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        if (!toolName || typeof toolName !== "string") {
          return sendError(-32602, "Parametro 'name' del tool obbligatorio");
        }

        const output = await executeMcpTool(toolName, toolArgs, user);
        return sendResult({
          ...(output.isError ? { isError: true } : {}),
          content: [{ type: "text", text: output.text }],
        });
      }

      case "resources/list":
        return sendResult(listMcpResources());

      case "resources/read": {
        const uri = params?.uri;
        if (!uri || typeof uri !== "string") {
          return sendError(-32602, "Parametro 'uri' obbligatorio");
        }
        const resource = await readMcpResource(uri, user);
        return sendResult(resource);
      }

      case "prompts/list":
        return sendResult(listMcpPrompts());

      case "prompts/get": {
        const name = params?.name;
        if (!name || typeof name !== "string") {
          return sendError(-32602, "Parametro 'name' obbligatorio");
        }
        const prompt = await getMcpPrompt(name, params?.arguments, user);
        return sendResult(prompt);
      }

      default:
        return sendError(-32601, `Metodo '${String(method)}' non supportato`);
    }
  } catch (error: unknown) {
    console.error(`[MCP Error] Metodo ${String(method)} fallito:`, error);
    return sendError(
      -32000,
      error instanceof Error ? error.message : "Errore interno durante l'esecuzione MCP"
    );
  }
}
