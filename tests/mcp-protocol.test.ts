import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { ResolvedMcpUser } from "../lib/mcp/auth";
import { MCP_TOOLS, executeMcpTool } from "../lib/mcp/tools/index";
import { parseIsoDateSafe, resolvePantryId } from "../lib/mcp/tools/helpers";
import { listMcpResources, readMcpResource } from "../lib/mcp/resources";
import { getMcpPrompt, listMcpPrompts } from "../lib/mcp/prompts";

const SAMPLE_USER: ResolvedMcpUser = {
  userId: "user-test-1",
  userName: "Test User",
  userEmail: "test@example.com",
  currentPantryId: "pantry-alpha",
  pantryIds: ["pantry-alpha", "pantry-beta"],
};

describe("MCP protocol & tools", () => {
  it("espone esattamente 31 tool unici con inputSchema valido", () => {
    assert.equal(MCP_TOOLS.length, 31);
    const names = new Set<string>();
    for (const tool of MCP_TOOLS) {
      assert.ok(tool.name && typeof tool.name === "string");
      assert.equal(names.has(tool.name), false, `Tool duplicato: ${tool.name}`);
      names.add(tool.name);
      assert.ok(tool.description && typeof tool.description === "string");
      assert.ok(tool.inputSchema && typeof tool.inputSchema === "object");
      assert.equal(tool.inputSchema.type, "object");
    }
  });

  it("listMcpResources e listMcpPrompts restituiscono le risorse e i prompt canonici", () => {
    const res = listMcpResources();
    assert.deepEqual(
      res.resources.map((r) => r.uri),
      ["pantry://current/inventory", "pantry://current/shopping-list"]
    );

    const prompts = listMcpPrompts();
    assert.deepEqual(
      prompts.prompts.map((p) => p.name),
      ["pantry_audit", "meal_plan_from_pantry"]
    );
  });

  it("parseIsoDateSafe accetta date YYYY-MM-DD valide e rifiuta formati/date errate", () => {
    const d = parseIsoDateSafe("2026-08-19");
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 7);
    assert.equal(d.getDate(), 19);
    assert.equal(d.getHours(), 12);

    assert.throws(() => parseIsoDateSafe("19-08-2026"));
    assert.throws(() => parseIsoDateSafe("2026-02-30"));
    assert.throws(() => parseIsoDateSafe("non-una-data"));
  });

  it("resolvePantryId verifica ownership su user.pantryIds", () => {
    assert.equal(resolvePantryId(SAMPLE_USER), "pantry-alpha");
    assert.equal(resolvePantryId(SAMPLE_USER, "pantry-beta"), "pantry-beta");
    assert.throws(() => resolvePantryId(SAMPLE_USER, "pantry-forbidden"));
    assert.throws(() =>
      resolvePantryId({ ...SAMPLE_USER, currentPantryId: "" })
    );
  });

  it("executeMcpTool restituisce isError: true per tool sconosciuto o pantry non autorizzata", async () => {
    const unknown = await executeMcpTool("tool_inesistente", {}, SAMPLE_USER);
    assert.equal(unknown.isError, true);
    assert.ok(unknown.text.includes("Tool sconosciuto"));

    const forbidden = await executeMcpTool(
      "pantry_get_summary",
      { pantry_id: "pantry-other-user" },
      SAMPLE_USER
    );
    assert.equal(forbidden.isError, true);
    assert.ok(forbidden.text.includes("Non hai accesso alla dispensa"));
  });

  it("readMcpResource e getMcpPrompt rifiutano URI o prompt sconosciuti", async () => {
    await assert.rejects(
      () => readMcpResource("pantry://current/unknown", SAMPLE_USER),
      /Risorsa MCP non trovata/
    );
    await assert.rejects(
      () => getMcpPrompt("prompt_inesistente", undefined, SAMPLE_USER),
      /Prompt MCP non trovato/
    );
  });
});
