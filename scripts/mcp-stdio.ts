#!/usr/bin/env tsx
// Carica variabili d'ambiente locali se presenti
if (typeof process !== "undefined" && typeof (process as any).loadEnvFile === "function") {
  try {
    (process as any).loadEnvFile(".env.local");
  } catch {
    try {
      (process as any).loadEnvFile(".env");
    } catch {
      // Ignora se assenti
    }
  }
}

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { authenticateMcpToken } from "@/lib/mcp/auth";
import { MCP_TOOLS, executeMcpTool } from "@/lib/mcp/tools";
import { listMcpResources, readMcpResource } from "@/lib/mcp/resources";
import { getMcpPrompt, listMcpPrompts } from "@/lib/mcp/prompts";

async function main() {
  const rawToken = (process.env.PANTRY_MCP_TOKEN || process.env.MCP_TOKEN || "").trim();
  if (!rawToken) {
    console.error(
      "[PantryAI MCP] ERRORE: PANTRY_MCP_TOKEN mancante. Configura il token personale generato da /profilo/sviluppo."
    );
    process.exit(1);
  }

  const user = await authenticateMcpToken(rawToken);
  if (!user) {
    console.error(
      "[PantryAI MCP] ERRORE: PANTRY_MCP_TOKEN non valido o revocato. Accesso negato."
    );
    process.exit(1);
  }

  const server = new Server(
    {
      name: "pantry-ai-mcp",
      version: "2.0.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: MCP_TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const output = await executeMcpTool(name, (args || {}) as Record<string, any>, user);
    return {
      ...(output.isError ? { isError: true } : {}),
      content: [{ type: "text", text: output.text }],
    };
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => listMcpResources());

  server.setRequestHandler(ReadResourceRequestSchema, async (request) =>
    readMcpResource(request.params.uri, user)
  );

  server.setRequestHandler(ListPromptsRequestSchema, async () => listMcpPrompts());

  server.setRequestHandler(GetPromptRequestSchema, async (request) =>
    getMcpPrompt(request.params.name, request.params.arguments as Record<string, string> | undefined, user)
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[PantryAI MCP] Errore fatale avvio stdio:", err);
  process.exit(1);
});
