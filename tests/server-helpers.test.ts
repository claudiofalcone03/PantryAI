import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";

import {
  generateMcpToken,
  generateSecureInviteCode,
  hashMcpToken,
} from "../lib/server/crypto";
import { apiError, apiOk, HttpError, parseBody } from "../lib/server/http";
import { formatPerformanceCsvRow, sanitizeCsvValue } from "../lib/performance-logger";
import { extractJsonFromResponse } from "../lib/genkit/json";

describe("lib/server/crypto", () => {
  it("genera codici invito CSPRNG sull'alfabeto da 32 caratteri senza ambiguità", () => {
    const code = generateSecureInviteCode(8);
    assert.equal(code.length, 8);
    assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  });

  it("genera token MCP ad alta entropia e calcola hash SHA-256 deterministico", () => {
    const token = generateMcpToken();
    assert.match(token, /^pantry_mcp_[0-9a-f]{64}$/);
    const hash1 = hashMcpToken(token);
    const hash2 = hashMcpToken(token);
    assert.equal(hash1, hash2);
    assert.match(hash1, /^[0-9a-f]{64}$/);
    assert.notEqual(hash1, token);
  });
});

describe("lib/server/http", () => {
  it("serializza envelope uniforme apiOk e apiError", async () => {
    const okRes = apiOk({ count: 3 }, 201);
    assert.equal(okRes.status, 201);
    assert.deepEqual(await okRes.json(), { ok: true, data: { count: 3 } });

    const errRes = apiError(403, "FORBIDDEN", "Accesso negato", { reason: "member" });
    assert.equal(errRes.status, 403);
    assert.deepEqual(await errRes.json(), {
      ok: false,
      error: {
        code: "FORBIDDEN",
        message: "Accesso negato",
        details: { reason: "member" },
      },
    });
  });

  it("parseBody valida JSON e schema Zod con errori HttpError coerenti", async () => {
    const schema = z.object({ name: z.string().min(1), qty: z.number().int().positive() });

    const validReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ name: "Pasta", qty: 2 }),
      headers: { "Content-Type": "application/json" },
    });
    assert.deepEqual(await parseBody(validReq, schema), { name: "Pasta", qty: 2 });

    const invalidJsonReq = new Request("http://localhost/test", {
      method: "POST",
      body: "{non-json",
      headers: { "Content-Type": "application/json" },
    });
    await assert.rejects(
      () => parseBody(invalidJsonReq, schema),
      (err: unknown) =>
        err instanceof HttpError && err.status === 400 && err.code === "INVALID_JSON"
    );

    const validationFailReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ name: "", qty: -1 }),
      headers: { "Content-Type": "application/json" },
    });
    await assert.rejects(
      () => parseBody(validationFailReq, schema),
      (err: unknown) =>
        err instanceof HttpError && err.status === 400 && err.code === "VALIDATION_ERROR"
    );
  });
});

describe("lib/performance-logger", () => {
  it("neutralizza formula injection, newline e virgole in sanitizeCsvValue", () => {
    assert.equal(sanitizeCsvValue("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(sanitizeCsvValue("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeCsvValue("-1+2"), "'-1+2");
    assert.equal(sanitizeCsvValue("@HYPERLINK"), "'@HYPERLINK");
    assert.equal(sanitizeCsvValue("\tsecret"), "secret"); // trim rimuove tab iniziale
    assert.equal(sanitizeCsvValue("riga1\nriga2,val"), "riga1 riga2;val");
  });

  it("formatPerformanceCsvRow ignora il timestamp client e usa quello server", () => {
    const serverNow = new Date("2026-06-01T10:20:30.000Z");
    const row = formatPerformanceCsvRow(
      {
        name: "=evil,name",
        durationMs: 42.346,
        status: "success",
        timestamp: "1999-01-01T00:00:00.000Z",
        payloadSize: 128,
        additionalInfo: "ok\nline2",
      },
      serverNow
    );
    assert.ok(row.startsWith("2026-06-01T10:20:30.000Z,"));
    assert.ok(!row.includes("1999-01-01"));
    assert.ok(row.includes("'=evil;name"));
    assert.ok(row.includes("42.35"));
    assert.ok(row.includes("ok line2"));
    assert.ok(row.endsWith("\n"));
  });
});

describe("lib/genkit/json", () => {
  it("estrae blocchi JSON bilanciati ignorando graffe, quadre e quote escapate nelle stringhe", () => {
    const tricky =
      'Nota: {non valido e [aperto. Risposta reale: {"msg":"Usa \\"{a: [1,2]}\\" e path C:\\\\tmp\\\\x","items":["ok]","done}"]} fine.';
    const parsed = extractJsonFromResponse<{ msg: string; items: string[] }>(tricky);
    assert.equal(parsed.msg, 'Usa "{a: [1,2]}" e path C:\\tmp\\x');
    assert.deepEqual(parsed.items, ["ok]", "done}"]);
  });

  it("estrae array JSON dopo un preambolo con oggetto non valido", () => {
    const raw = 'Schema: {invalido. Dati: [{"note":"valore } con ]","n":1},{"note":"b","n":2}]';
    const parsed = extractJsonFromResponse<Array<{ note: string; n: number }>>(raw);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0]?.note, "valore } con ]");
    assert.equal(parsed[1]?.n, 2);
  });
});
