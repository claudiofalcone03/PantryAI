/**
 * Test Suite per Flussi Genkit e Funzionalità AI di PantryAI
 * Esegue la verifica di tutti i 12 flussi, schemi Zod, estrazione JSON, difese SSRF,
 * sanitizzazione MIME, dimensione payload, thinkingConfig, safeAiGenerate e edge cases.
 */

import assert from "node:assert/strict";
import {
  recipeExpirationFlow,
  recipeFromIngredientsFlow,
  recipeChatbotFlow,
  analyzeImageProductsFlow,
  voiceDictationParserFlow,
  antiWasteWeeklyPlanFlow,
  singleMealSuggestionFlow,
  pantryCopilotFlow,
  extractStructuredRecipeFlow,
  generateMealInstructionsFlow,
  detectMemoryPrinciplesFlow,
  memorySpecialistFlow,
  GENKIT_FLOWS_MANIFEST,
  extractJsonFromResponse,
  getThinkingConfig,
  safeAiGenerate,
} from "../lib/genkit/flows.ts";
import { buildLiveChefPantryContext } from "../lib/genkit/genkit.ts";

console.log("==================================================");
console.log("🚀 AVVIO TEST SUITE FLUSSI GENKIT PANTRYAI");
console.log("==================================================");

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Errore: ${err.message}`);
    failed++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Errore: ${err.message}`);
    failed++;
  }
}

// 1. Verifica Registrazione Flussi Genkit (12/12)
runTest("1. Tutti i 12 flussi sono definiti e registrati in Genkit", () => {
  const flows = [
    recipeExpirationFlow,
    recipeFromIngredientsFlow,
    recipeChatbotFlow,
    analyzeImageProductsFlow,
    voiceDictationParserFlow,
    antiWasteWeeklyPlanFlow,
    singleMealSuggestionFlow,
    pantryCopilotFlow,
    extractStructuredRecipeFlow,
    generateMealInstructionsFlow,
    detectMemoryPrinciplesFlow,
    memorySpecialistFlow,
  ];

  assert.equal(flows.length, 12, "Devono essere presenti esattamente 12 flussi");
  for (const f of flows) {
    assert.equal(typeof f, "function", "Ogni flusso deve essere una funzione eseguibile");
  }
});

// 2. Verifica Manifest Flussi (12/12)
runTest("2. Manifest GENKIT_FLOWS_MANIFEST contiene tutti i 12 metadati", () => {
  assert.equal(GENKIT_FLOWS_MANIFEST.length, 12);
  for (const m of GENKIT_FLOWS_MANIFEST) {
    assert.ok(m.id, "ID mancante");
    assert.ok(m.name, "Nome mancante");
    assert.ok(m.category, "Categoria mancante");
    assert.ok(m.clientSurfaces.mobile.length > 0, "Superfici mobile mancanti");
    assert.ok(m.clientSurfaces.desktop.length > 0, "Superfici desktop mancanti");
  }
});

// 3. Test Estrattore Robusto JSON (Trailing commas, preamboli, markdown e graffe precedenti)
runTest("3. extractJsonFromResponse gestisce JSON puro, markdown, trailing commas ed edge case", () => {
  const pure = extractJsonFromResponse('{"key": "value"}');
  assert.equal(pure.key, "value");

  const md = extractJsonFromResponse('```json\n{"products": [{"name": "Mela"}]}\n```');
  assert.equal(md.products[0].name, "Mela");

  const preamble = extractJsonFromResponse(
    'Ecco il risultato:\n```json\n{"reply": "Ciao"}\n```\nSpero sia utile!'
  );
  assert.equal(preamble.reply, "Ciao");

  const arr = extractJsonFromResponse('Risposta:\n[{"id": 1}, {"id": 2}]\nFine');
  assert.equal(arr.length, 2);
  assert.equal(arr[1].id, 2);

  const trailing = extractJsonFromResponse('{\n  "title": "Pasta",\n  "count": 2,\n}');
  assert.equal(trailing.title, "Pasta");
  assert.equal(trailing.count, 2);

  const trailingArr = extractJsonFromResponse('[{"a": 1,}, {"b": 2,},]');
  assert.equal(trailingArr.length, 2);

  const braceBeforeArr = extractJsonFromResponse(
    'Esempio di schema: {}. Ecco i dati reali elaborati:\n[{"name": "Latte", "qty": 1}]'
  );
  assert.ok(Array.isArray(braceBeforeArr), "Deve estrarre l'array effettivo ignorando {}");
  assert.equal(braceBeforeArr[0].name, "Latte");
});

// 4. Edge Cases: Gestione Input Vuoti sui flussi
await runAsyncTest("4. Edge cases su input vuoti sui flussi (Gestione controllata senza crash)", async () => {
  const expRes = await recipeExpirationFlow([]);
  assert.ok(expRes.includes("Nessun prodotto"), "Deve restituire messaggio di guardia");

  const ingRes = await recipeFromIngredientsFlow([]);
  assert.ok(ingRes.includes("Nessun ingrediente"), "Deve restituire messaggio di guardia");

  const chatRes = await recipeChatbotFlow({ promptChatbot: "   " });
  assert.ok(chatRes.includes("Scrivi una domanda"), "Deve richiedere una domanda valida");

  const imgRes = await analyzeImageProductsFlow({ base64Image: "" });
  assert.equal(imgRes.success, false);
  assert.equal(imgRes.products.length, 0);

  const voiceRes = await voiceDictationParserFlow({ audioBase64: "" });
  assert.equal(voiceRes.success, false);

  const planRes = await antiWasteWeeklyPlanFlow({ days: [] });
  assert.deepEqual(planRes, { days: {} }, "Deve gestire giorni vuoti senza chiamare il modello");

  const mealRes = await singleMealSuggestionFlow({ slotType: "pranzo", dayName: "   " });
  assert.equal(mealRes, null, "Deve ritornare null per dayName vuoto");

  const copilotRes = await pantryCopilotFlow({ message: "   " });
  assert.equal(copilotRes.success, true);
  assert.ok(copilotRes.reply.length > 0);

  const memRes = await detectMemoryPrinciplesFlow({ userMessage: "   " });
  assert.deepEqual(memRes, { facts: [] }, "Deve gestire messaggio vuoto senza chiamare il modello");

  const specRes = await memorySpecialistFlow({ message: "   " });
  assert.equal(specRes.success, true);
  assert.deepEqual(specRes.proposedActions, []);
});

// 5. Difesa SSRF e DoS su voiceDictationParserFlow
await runAsyncTest("5. Protezione SSRF e DoS su voiceDictationParserFlow", async () => {
  const ssrf1 = await voiceDictationParserFlow({ audioBase64: "https://evil.com/audio.webm" });
  assert.equal(ssrf1.success, false, "Deve bloccare URL esterni http:");

  const ssrf2 = await voiceDictationParserFlow({ audioBase64: "file:///etc/passwd" });
  assert.equal(ssrf2.success, false, "Deve bloccare schemi file:");

  const largeAudio = "A".repeat(16 * 1024 * 1024);
  const dosRes = await voiceDictationParserFlow({ audioBase64: largeAudio });
  assert.equal(dosRes.success, false, "Deve bloccare audio > 15MB");
});

// 6. Difesa SSRF, MIME whitelist e payload > 4.5MB su analyzeImageProductsFlow
await runAsyncTest("6. Protezione SSRF, MIME whitelist e DoS su analyzeImageProductsFlow", async () => {
  const ssrfHttp = await analyzeImageProductsFlow({ base64Image: "http://evil.com/img.png" });
  assert.equal(ssrfHttp.success, false, "Deve bloccare URL http:");

  const ssrfFile = await analyzeImageProductsFlow({ base64Image: "file:///etc/passwd" });
  assert.equal(ssrfFile.success, false, "Deve bloccare URL file:");

  const badMimeSvg = await analyzeImageProductsFlow({
    base64Image: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
  });
  assert.equal(badMimeSvg.success, false, "Deve rifiutare MIME image/svg+xml");

  const badMimeHtml = await analyzeImageProductsFlow({
    base64Image: "data:text/html;base64,PGgxPmhpPC9oMT4=",
  });
  assert.equal(badMimeHtml.success, false, "Deve rifiutare MIME text/html");

  const oversizedImg = "data:image/jpeg;base64," + "A".repeat(Math.ceil(4.6 * 1024 * 1024 * (4 / 3)));
  const dosImg = await analyzeImageProductsFlow({ base64Image: oversizedImg });
  assert.equal(dosImg.success, false, "Deve bloccare immagini > 4.5MB");
});

// 7. Configurazione thinking per Gemini 3 vs Gemini 2.5
runTest("7. getThinkingConfig differenzia gemini-3* e gemini-2.5*", () => {
  assert.deepEqual(getThinkingConfig("gemini-3.1-flash-lite"), { thinkingLevel: "MINIMAL" });
  assert.deepEqual(getThinkingConfig("gemini-3.8-flash"), { thinkingLevel: "MINIMAL" });
  assert.deepEqual(getThinkingConfig("gemini-2.5-flash"), { thinkingBudget: 0 });
});

// 8. safeAiGenerate: fallback su 503/429 e skip retry se primario === fallback
await runAsyncTest("8. safeAiGenerate gestisce fallback su 503/429 e skip retry se stesso modello", async () => {
  let calls = [];
  const res503 = await safeAiGenerate("Ciao", {
    json: true,
    primaryModel: "gemini-3.1-flash-lite",
    fallbackModel: "gemini-3.8-flash",
    generateFn: async (req) => {
      calls.push(req);
      if (calls.length === 1) {
        const err = new Error("503 Service Unavailable");
        err.code = 503;
        throw err;
      }
      return { text: '{"ok":true}' };
    },
  });
  assert.equal(calls.length, 2, "Deve effettuare il fallback su 503");
  assert.equal(res503.text, '{"ok":true}');
  assert.deepEqual(calls[0].output, { format: "json" });
  assert.equal(calls[0].config.responseMimeType, undefined);
  assert.deepEqual(calls[0].config.thinkingConfig, { thinkingLevel: "MINIMAL" });

  let calls429 = 0;
  await safeAiGenerate("Ciao", {
    primaryModel: "gemini-3.1-flash-lite",
    fallbackModel: "gemini-3.8-flash",
    generateFn: async () => {
      calls429++;
      if (calls429 === 1) {
        const err = new Error("429 RESOURCE_EXHAUSTED");
        err.code = 429;
        throw err;
      }
      return { text: "fallback-ok" };
    },
  });
  assert.equal(calls429, 2, "Deve effettuare il fallback su 429");

  let sameModelCalls = 0;
  await assert.rejects(
    () =>
      safeAiGenerate("Ciao", {
        primaryModel: "gemini-3.8-flash",
        fallbackModel: "gemini-3.8-flash",
        generateFn: async () => {
          sameModelCalls++;
          const err = new Error("503 overloaded");
          err.code = 503;
          throw err;
        },
      }),
    /503/
  );
  assert.equal(sameModelCalls, 1, "Non deve ritentare se primaryModel === fallbackModel");
});

// 9. Resilienza helper contesti (buildLiveChefPantryContext)
await runAsyncTest("9. Resilienza helper contesti per Chef Vocale", async () => {
  const emptyCtx = await buildLiveChefPantryContext([]);
  assert.ok(emptyCtx.includes("DISPENSA ATTUALE: Al momento non ci sono prodotti"));

  const mixedCtx = await buildLiveChefPantryContext([
    { name: "Yogurt", quantity: 2, isExpiringSoon: true, expiryDate: "2026-10-15" },
    { name: "Pasta", quantity: 1, isExpiringSoon: false },
  ]);
  assert.ok(mixedCtx.includes("PRODOTTI IN SCADENZA RAVVICINATA"));
  assert.ok(mixedCtx.includes("Yogurt"));
  assert.ok(mixedCtx.includes("Pasta"));
});

console.log("==================================================");
console.log(`📊 RISULTATI TEST SUITE: ${passed} PASSATI, ${failed} FALLITI`);
console.log("==================================================");

if (failed > 0) {
  process.exit(1);
}
