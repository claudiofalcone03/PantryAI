import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  addMonthsClamped,
  diffCalendarDays,
  formatLocalISODate,
  getIsoWeekInfo,
  toValidDate,
} from "../lib/domain/dates";
import {
  buildZeroQuantityResetPatch,
  classifyConsumptionResolution,
  getEffectiveExpiryDate,
} from "../lib/domain/expiry";
import {
  findPantryMatch,
  normalizeFoodItem,
  singularizeItalianWord,
} from "../lib/domain/ingredientMatcher";
import {
  parseRecipeFromChatText,
  parseSingleIngredient,
} from "../lib/domain/recipeParser";
import { getFoodIcon } from "../lib/domain/foodIcons";

describe("lib/domain/dates", () => {
  it("parsa YYYY-MM-DD a mezzogiorno locale e rifiuta date non valide", () => {
    const parsed = toValidDate("2026-05-14");
    assert.ok(parsed instanceof Date);
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 4);
    assert.equal(parsed.getDate(), 14);
    assert.equal(parsed.getHours(), 12);

    assert.equal(toValidDate("2026-02-31"), null);
    assert.equal(toValidDate("2026-13-01"), null);
    assert.equal(toValidDate(""), null);
    assert.equal(toValidDate(null), null);
  });

  it("supporta oggetti Timestamp-like ({ seconds } e { toDate })", () => {
    const fromSeconds = toValidDate({ seconds: 1_700_000_000, nanoseconds: 0 });
    assert.ok(fromSeconds instanceof Date);
    assert.equal(fromSeconds.getTime(), 1_700_000_000_000);

    const ref = new Date(2026, 3, 10, 15, 30, 0);
    const fromToDate = toValidDate({ toDate: () => ref });
    assert.ok(fromToDate instanceof Date);
    assert.equal(fromToDate.getTime(), ref.getTime());
    assert.notEqual(fromToDate, ref);
  });

  it("formatta YYYY-MM-DD usando componenti locali", () => {
    const d = new Date(2026, 0, 5, 0, 15, 0);
    assert.equal(formatLocalISODate(d), "2026-01-05");
  });

  it("calcola diffCalendarDays in modo immune alle transizioni DST (25h)", () => {
    const beforeFallBack = new Date(2026, 9, 25, 0, 30, 0); // 25 Oct 2026
    const afterFallBack = new Date(2026, 9, 26, 0, 30, 0); // 26 Oct 2026
    assert.equal(diffCalendarDays(afterFallBack, beforeFallBack), 1);
    assert.equal(diffCalendarDays(beforeFallBack, afterFallBack), -1);
  });

  it("esegue addMonthsClamped senza overflow di fine mese (incl. anni bisestili)", () => {
    const jan31NonLeap = new Date(2026, 0, 31, 12, 0, 0);
    assert.equal(formatLocalISODate(addMonthsClamped(jan31NonLeap, 1)), "2026-02-28");

    const jan31Leap = new Date(2028, 0, 31, 12, 0, 0);
    assert.equal(formatLocalISODate(addMonthsClamped(jan31Leap, 1)), "2028-02-29");
  });

  it("calcola getIsoWeekInfo usando l'anno del giovedì ISO (2025-12-29 -> 2026-W01)", () => {
    const info = getIsoWeekInfo(new Date(2025, 11, 29, 12, 0, 0), new Date(2025, 11, 29, 12, 0, 0));
    assert.equal(info.weekId, "2026-W01");
    assert.equal(info.startDate, "2025-12-29");
    assert.equal(info.endDate, "2026-01-04");
    assert.equal(info.days.length, 7);
    assert.equal(info.days[0]?.isToday, true);
  });
});

describe("lib/domain/expiry", () => {
  it("restituisce null quando la quantità è <= 0", () => {
    assert.equal(
      getEffectiveExpiryDate({ productQuantity: 0, expiryDateProduct: "2026-12-31" }),
      null
    );
    assert.equal(
      getEffectiveExpiryDate({ productQuantity: -1, expiryDateProduct: "2026-12-31" }),
      null
    );
  });

  it("usa fallback addMonthsClamped per prodotti congelati privi di productFrozenExpiryAt", () => {
    const eff = getEffectiveExpiryDate({
      productQuantity: 2,
      isFrozen: true,
      productFrozenAt: "2026-01-31",
      frozenMonthsDuration: 1,
    });
    assert.ok(eff instanceof Date);
    assert.equal(formatLocalISODate(eff), "2026-02-28");
  });

  it("seleziona la minore tra productOpenedExpiryAt ed expiryDateProduct", () => {
    const eff = getEffectiveExpiryDate({
      productQuantity: 1,
      productOpenedExpiryAt: "2026-05-03",
      expiryDateProduct: "2026-05-20",
    });
    assert.ok(eff instanceof Date);
    assert.equal(formatLocalISODate(eff), "2026-05-03");
  });

  it("classifica correttamente consumed, rescued e wasted senza promuovere scaduti a rescued", () => {
    const now = new Date(2026, 4, 10, 12, 0, 0);

    // Scade tra 2 giorni -> consumed diventa rescued
    assert.equal(
      classifyConsumptionResolution(
        { productQuantity: 1, expiryDateProduct: "2026-05-12" },
        "consumed",
        now
      ),
      "rescued"
    );

    // Scaduto da 1 giorno -> consumed resta consumed (mai rescued)
    assert.equal(
      classifyConsumptionResolution(
        { productQuantity: 1, expiryDateProduct: "2026-05-09" },
        "consumed",
        now
      ),
      "consumed"
    );

    // Auto su scaduto -> wasted
    assert.equal(
      classifyConsumptionResolution(
        { productQuantity: 1, expiryDateProduct: "2026-05-09" },
        "auto",
        now
      ),
      "wasted"
    );

    // Esplicito wasted
    assert.equal(
      classifyConsumptionResolution(
        { productQuantity: 1, expiryDateProduct: "2026-05-20" },
        "wasted",
        now
      ),
      "wasted"
    );
  });

  it("genera la patch canonica di azzeramento per quantità <= 0", () => {
    assert.deepEqual(buildZeroQuantityResetPatch(), {
      productQuantity: 0,
      expiryDateProduct: null,
      productOpenedAt: null,
      productOpenedExpiryAt: null,
      isOpened: false,
      isFrozen: false,
      productFrozenAt: null,
      productFrozenExpiryAt: null,
      originalExpiryDateBeforeFreeze: null,
    });
  });
});

describe("lib/domain/ingredientMatcher", () => {
  it("preserva i singolari italiani in -e e normalizza rumore multi-parola", () => {
    assert.equal(singularizeItalianWord("limone"), "limone");
    assert.equal(singularizeItalianWord("limoni"), "limone");
    assert.equal(singularizeItalianWord("peperone"), "peperone");
    assert.equal(singularizeItalianWord("peperoni"), "peperone");

    assert.equal(normalizeFoodItem("Prezzemolo q.b.").normalized, "prezzemolo");
    assert.equal(normalizeFoodItem("Carote a dadini").normalized, "carota");
  });

  it("blocca match dieteticamente/allergenicamente incompatibili", () => {
    const soyMilk = [{ productId: "1", productName: "Latte di soia" }];
    const lactoseFreeMilk = [{ productId: "2", productName: "Latte senza lattosio" }];
    const regularPasta = [{ productId: "3", productName: "Pasta di semola" }];

    assert.equal(findPantryMatch("Latte Intero", soyMilk).matched, false);
    assert.equal(findPantryMatch("Latte Intero", lactoseFreeMilk).matched, false);
    assert.equal(findPantryMatch("Pasta senza glutine", regularPasta).matched, false);
  });

  it("permette match validi quando non ci sono conflitti dietetici", () => {
    const pantry = [{ productId: "p1", productName: "Latte Intero" }];
    const res = findPantryMatch("Latte", pantry);
    assert.equal(res.matched, true);
    assert.equal(res.matchedProduct?.productId, "p1");
  });
});

describe("lib/domain/recipeParser", () => {
  it("parsa correttamente '1 limone', decimali italiani e nomi con trattino interno", () => {
    assert.deepEqual(parseSingleIngredient("1 limone"), { name: "Limone", quantity: "1" });
    assert.deepEqual(parseSingleIngredient("1,5 kg di patate"), {
      name: "Patate",
      quantity: "1,5 kg",
    });
    assert.deepEqual(parseSingleIngredient("Olio extra-vergine"), {
      name: "Olio extra-vergine",
    });
  });

  it("mantiene interi i decimali con virgola e non tronca i passaggi numerati che citano 'ingredienti'", () => {
    const text = [
      "# Tortino di patate",
      "Ingredienti:",
      "- 1,5 kg di patate, 1 limone",
      "- Olio extra-vergine",
      "Preparazione:",
      "1. Taglia le patate.",
      "2. Unisci tutti gli ingredienti secchi in una ciotola.",
      "3. Cuoci in forno per 30 minuti.",
    ].join("\n");

    const draft = parseRecipeFromChatText(text);
    assert.equal(draft.recipeTitle, "Tortino di patate");
    assert.equal(draft.recipeIngredients.length, 3);
    assert.deepEqual(draft.recipeIngredients[0], { name: "Patate", quantity: "1,5 kg" });
    assert.deepEqual(draft.recipeIngredients[1], { name: "Limone", quantity: "1" });
    assert.deepEqual(draft.recipeIngredients[2], { name: "Olio extra-vergine" });

    assert.equal(draft.recipeInstructions.length, 3);
    assert.equal(
      draft.recipeInstructions[1],
      "Unisci tutti gli ingredienti secchi in una ciotola."
    );
  });
});

describe("lib/domain/foodIcons", () => {
  it("risolve con priorità deterministica multi-parola e senza falsi positivi da parole corte", () => {
    assert.equal(getFoodIcon("sacchetti gelo"), "❄️");
    assert.equal(getFoodIcon("snack cane"), "🦴");
    assert.notEqual(getFoodIcon("Polpette"), "🍵");
    assert.equal(getFoodIcon("Torte"), "🍰");
    assert.notEqual(getFoodIcon("Pesto rosso"), "🦴");
  });
});
