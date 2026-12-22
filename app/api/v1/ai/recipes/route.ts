import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import {
  extractStructuredRecipeFlow,
  generateMealInstructionsFlow,
  recipeChatbotFlow,
  recipeExpirationFlow,
  recipeFromIngredientsFlow,
} from "@/lib/genkit/flows/recipes";

const IngredientPairSchema = z.object({
  nome: z.string(),
  quantita: z.string(),
});

const RecipesRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("expiration"),
    prodotti: z.array(IngredientPairSchema),
    userDietaryContext: z.string().optional(),
  }),
  z.object({
    action: z.literal("ingredients"),
    prodotti: z.array(IngredientPairSchema),
    userDietaryContext: z.string().optional(),
  }),
  z.object({
    action: z.literal("chat"),
    promptChatbot: z.string().min(1).max(3000),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "ai"]),
          content: z.string(),
        })
      )
      .optional()
      .default([]),
    prodotti: z.array(IngredientPairSchema).optional(),
    userDietaryContext: z.string().optional(),
  }),
  z.object({
    action: z.literal("extract"),
    chatText: z.string().min(1),
    isAntiWaste: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal("instructions"),
    recipeTitle: z.string().min(1).max(200),
    ingredients: z
      .array(
        z.object({
          name: z.string(),
          quantity: z.string().optional(),
        })
      )
      .optional()
      .default([]),
    notes: z.string().optional(),
    userDietaryContext: z.string().optional(),
  }),
]);

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req) => {
  const body = await parseBody(req, RecipesRequestSchema);

  switch (body.action) {
    case "expiration": {
      const text = await recipeExpirationFlow({
        prodotti: body.prodotti,
        userDietaryContext: body.userDietaryContext,
      });
      return apiOk({ text });
    }
    case "ingredients": {
      const text = await recipeFromIngredientsFlow({
        prodotti: body.prodotti,
        userDietaryContext: body.userDietaryContext,
      });
      return apiOk({ text });
    }
    case "chat": {
      const text = await recipeChatbotFlow({
        promptChatbot: body.promptChatbot,
        history: body.history,
        prodotti: body.prodotti,
        userDietaryContext: body.userDietaryContext,
      });
      return apiOk({ text });
    }
    case "extract": {
      const recipe = await extractStructuredRecipeFlow({
        chatText: body.chatText,
        isAntiWaste: body.isAntiWaste,
      });
      return apiOk(recipe);
    }
    case "instructions": {
      const result = await generateMealInstructionsFlow({
        recipeTitle: body.recipeTitle,
        ingredients: body.ingredients,
        notes: body.notes,
        userDietaryContext: body.userDietaryContext,
      });
      return apiOk(result);
    }
  }
});
