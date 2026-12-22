import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { parseSingleIngredient } from "@/lib/domain/recipeParser";
import { getEffectiveExpiryDate } from "@/lib/domain/expiry";
import { diffCalendarDays } from "@/lib/domain/dates";
import { recipeChatbotFlow, recipeExpirationFlow } from "@/lib/genkit/flows/recipes";
import type { ResolvedMcpUser } from "../auth";
import {
  formatAdminTimestamp,
  loadUserDietaryContext,
  resolvePantryId,
  type McpToolDefinition,
} from "./helpers";

export const RECIPE_TOOLS: McpToolDefinition[] = [
  {
    name: "recipes_list",
    description: "Elenca le ricette personali dell'utente e quelle condivise nella dispensa.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        include_shared: { type: "boolean" },
      },
    },
  },
  {
    name: "recipes_get",
    description: "Recupera tutti i dettagli di una ricetta salvata.",
    inputSchema: {
      type: "object",
      properties: {
        recipe_id: { type: "string" },
        pantry_id: { type: "string" },
      },
      required: ["recipe_id"],
    },
  },
  {
    name: "recipes_save",
    description:
      "Salva una ricetta nel formato canonico RecipeIngredient[] con Firestore Timestamp reali.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        ingredients: {
          type: "array",
          description: "Array di oggetti { name, quantity? } o stringhe da normalizzare",
          items: {},
        },
        instructions: { type: "array", items: { type: "string" } },
        prep_time_minutes: { type: "number" },
        servings: { type: "number" },
        difficulty: { type: "string", enum: ["facile", "media", "difficile"] },
        is_anti_waste: { type: "boolean" },
        share_with_pantry: { type: "boolean" },
        pantry_id: { type: "string" },
      },
      required: ["title", "ingredients", "instructions"],
    },
  },
  {
    name: "recipes_delete",
    description: "Elimina una ricetta salvata (personale ed eventualmente condivisa).",
    inputSchema: {
      type: "object",
      properties: {
        recipe_id: { type: "string" },
        pantry_id: { type: "string" },
      },
      required: ["recipe_id"],
    },
  },
  {
    name: "recipes_suggest_anti_waste",
    description:
      "Genera ricette salva-dispensa con Google Gemini rispettando allergie e regime alimentare utente.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        days: { type: "number" },
      },
    },
  },
  {
    name: "recipes_chat",
    description:
      "Conversa con lo Chef AI iniettando le reali giacenze della dispensa e il profilo dietetico utente.",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string" },
        pantry_id: { type: "string" },
      },
      required: ["message"],
    },
  },
];

function normalizeRecipeIngredients(raw: unknown[]): Array<{ name: string; quantity?: string }> {
  const result: Array<{ name: string; quantity?: string }> = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const parsed = parseSingleIngredient(item);
      if (parsed) {
        result.push({
          name: parsed.name,
          ...(parsed.quantity ? { quantity: parsed.quantity } : {}),
        });
      }
    } else if (item && typeof item === "object" && "name" in item) {
      const rec = item as { name?: unknown; quantity?: unknown };
      const name = String(rec.name || "").trim();
      if (!name) continue;
      const quantity =
        typeof rec.quantity === "string" && rec.quantity.trim() ? rec.quantity.trim() : undefined;
      result.push({ name, ...(quantity ? { quantity } : {}) });
    }
  }
  return result;
}

export async function handleRecipeTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  switch (toolName) {
    case "recipes_list": {
      const includeShared = args.include_shared !== false;
      const pantryId = includeShared && (args.pantry_id || user.currentPantryId)
        ? resolvePantryId(user, args.pantry_id)
        : null;

      const [personalSnap, sharedSnap] = await Promise.all([
        adminDb.collection("users").doc(user.userId).collection("recipes").get(),
        pantryId
          ? adminDb.collection("pantries").doc(pantryId).collection("sharedRecipes").get()
          : Promise.resolve(null),
      ]);

      const personal = personalSnap.docs.map((d) => {
        const r = d.data();
        return {
          recipeId: d.id,
          title: r.recipeTitle,
          prepTimeMinutes: r.recipePrepTimeMinutes ?? null,
          isAntiWaste: Boolean(r.recipeIsAntiWaste),
          sharedWithPantryId: r.recipeSharedWithPantryId || null,
          createdAt: formatAdminTimestamp(r.recipeCreatedAt),
        };
      });

      const shared = sharedSnap
        ? sharedSnap.docs.map((d) => {
            const r = d.data();
            return {
              recipeId: d.id,
              title: r.recipeTitle,
              authorName: r.recipeAuthorName || null,
              prepTimeMinutes: r.recipePrepTimeMinutes ?? null,
              isAntiWaste: Boolean(r.recipeIsAntiWaste),
              createdAt: formatAdminTimestamp(r.recipeCreatedAt),
            };
          })
        : [];

      return { text: JSON.stringify({ personal, shared }, null, 2) };
    }

    case "recipes_get": {
      const recipeId = String(args.recipe_id || "").trim();
      if (!recipeId) throw new Error("recipe_id obbligatorio.");

      const personalSnap = await adminDb
        .collection("users")
        .doc(user.userId)
        .collection("recipes")
        .doc(recipeId)
        .get();

      if (personalSnap.exists) {
        return { text: JSON.stringify({ ...personalSnap.data(), recipeId: personalSnap.id }, null, 2) };
      }

      if (args.pantry_id || user.currentPantryId) {
        const pantryId = resolvePantryId(user, args.pantry_id);
        const sharedSnap = await adminDb
          .collection("pantries")
          .doc(pantryId)
          .collection("sharedRecipes")
          .doc(recipeId)
          .get();
        if (sharedSnap.exists) {
          return { text: JSON.stringify({ ...sharedSnap.data(), recipeId: sharedSnap.id }, null, 2) };
        }
      }

      throw new Error(`Ricetta non trovata: ${recipeId}`);
    }

    case "recipes_save": {
      const title = String(args.title || "").trim();
      if (!title) throw new Error("Titolo ricetta obbligatorio.");

      const rawIngredients = Array.isArray(args.ingredients) ? args.ingredients : [];
      const recipeIngredients = normalizeRecipeIngredients(rawIngredients);
      if (recipeIngredients.length === 0) {
        throw new Error("Specificare almeno un ingrediente valido.");
      }

      const recipeInstructions = Array.isArray(args.instructions)
        ? args.instructions.map((s) => String(s).trim()).filter(Boolean)
        : [];
      if (recipeInstructions.length === 0) {
        throw new Error("Specificare almeno un passaggio di preparazione.");
      }

      const shareWithPantry = Boolean(args.share_with_pantry);
      const pantryId = shareWithPantry ? resolvePantryId(user, args.pantry_id) : null;

      const userRecipeRef = adminDb.collection("users").doc(user.userId).collection("recipes").doc();
      const difficulty =
        args.difficulty === "media" || args.difficulty === "difficile" ? args.difficulty : "facile";

      const docData = {
        recipeId: userRecipeRef.id,
        recipeTitle: title,
        recipeDescription: typeof args.description === "string" ? args.description.trim() : "",
        recipeIngredients,
        recipeInstructions,
        recipePrepTimeMinutes:
          typeof args.prep_time_minutes === "number" ? args.prep_time_minutes : 20,
        recipeServings: typeof args.servings === "number" ? args.servings : 2,
        recipeDifficulty: difficulty,
        recipeAuthorUid: user.userId,
        recipeAuthorName: user.userName || user.userEmail || undefined,
        recipeSharedWithPantryId: pantryId,
        recipeIsAntiWaste: Boolean(args.is_anti_waste),
        recipeCreatedAt: FieldValue.serverTimestamp(),
        recipeUpdatedAt: FieldValue.serverTimestamp(),
      };

      const cleanDocData = Object.fromEntries(
        Object.entries(docData).filter(([, v]) => v !== undefined)
      );

      const batch = adminDb.batch();
      batch.set(userRecipeRef, cleanDocData);
      if (pantryId) {
        batch.set(
          adminDb.collection("pantries").doc(pantryId).collection("sharedRecipes").doc(userRecipeRef.id),
          cleanDocData
        );
      }
      await batch.commit();

      return {
        text: `Ricetta '${title}' salvata con successo (ID: ${userRecipeRef.id}${pantryId ? `, condivisa in ${pantryId}` : ""}).`,
      };
    }

    case "recipes_delete": {
      const recipeId = String(args.recipe_id || "").trim();
      if (!recipeId) throw new Error("recipe_id obbligatorio.");

      const userRef = adminDb.collection("users").doc(user.userId).collection("recipes").doc(recipeId);
      const userSnap = await userRef.get();
      const sharedPantryId = args.pantry_id
        ? resolvePantryId(user, args.pantry_id)
        : userSnap.exists && userSnap.data()?.recipeSharedWithPantryId
        ? String(userSnap.data()?.recipeSharedWithPantryId)
        : null;

      const batch = adminDb.batch();
      batch.delete(userRef);
      if (sharedPantryId && user.pantryIds.includes(sharedPantryId)) {
        batch.delete(
          adminDb.collection("pantries").doc(sharedPantryId).collection("sharedRecipes").doc(recipeId)
        );
      }
      await batch.commit();

      return { text: `Ricetta ${recipeId} eliminata.` };
    }

    case "recipes_suggest_anti_waste": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const days = typeof args.days === "number" && args.days >= 0 ? args.days : 7;
      const now = new Date();

      const [productsSnap, userDietaryContext] = await Promise.all([
        adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
        loadUserDietaryContext(user.userId),
      ]);

      const expiring: Array<{ nome: string; quantita: string }> = [];
      productsSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const eff = getEffectiveExpiryDate(d);
        if (eff && diffCalendarDays(eff, now) <= days) {
          expiring.push({
            nome: d.productName,
            quantita: `${d.productQuantity ?? 1} ${d.productUnitOfMeasure || "pz"}`,
          });
        }
      });

      if (expiring.length === 0) {
        return {
          text: `Ottime notizie: nessun alimento in scadenza nei prossimi ${days} giorni nella dispensa.`,
        };
      }

      const recipeText = await recipeExpirationFlow({
        prodotti: expiring,
        userDietaryContext,
      });
      return { text: recipeText };
    }

    case "recipes_chat": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const message = String(args.message || "").trim();
      if (!message) throw new Error("Parametro 'message' obbligatorio.");

      const [productsSnap, userDietaryContext] = await Promise.all([
        adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
        loadUserDietaryContext(user.userId),
      ]);

      const prodotti = productsSnap.docs
        .map((docSnap) => docSnap.data())
        .filter((d) => (d.productQuantity ?? 0) > 0)
        .map((d) => ({
          nome: `${d.productQuantity} ${d.productUnitOfMeasure || "pz"} di ${d.productName}`,
          quantita: "",
        }));

      const reply = await recipeChatbotFlow({
        promptChatbot: message,
        history: [],
        prodotti,
        userDietaryContext,
      });
      return { text: reply };
    }

    default:
      return null;
  }
}
