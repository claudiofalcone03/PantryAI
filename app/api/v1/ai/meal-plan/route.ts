import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { antiWasteWeeklyPlanFlow, singleMealSuggestionFlow } from "@/lib/genkit/flows/mealPlan";

const MealPlanRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("weekly"),
    days: z.array(
      z.object({
        dateStr: z.string(),
        dayName: z.string(),
      })
    ),
    expiringProducts: z
      .array(
        z.object({
          name: z.string(),
          quantity: z.string(),
          expiryDate: z.string().optional(),
        })
      )
      .optional()
      .default([]),
    availableProducts: z
      .array(
        z.object({
          name: z.string(),
          quantity: z.string(),
        })
      )
      .optional()
      .default([]),
    userDietaryContext: z.string().optional(),
  }),
  z.object({
    action: z.literal("single"),
    slotType: z.enum(["colazione", "pranzo", "merenda", "cena"]),
    dayName: z.string().min(1),
    expiringProducts: z
      .array(
        z.object({
          name: z.string(),
          quantity: z.string(),
        })
      )
      .optional()
      .default([]),
    availableProducts: z
      .array(
        z.object({
          name: z.string(),
          quantity: z.string(),
        })
      )
      .optional()
      .default([]),
    userDietaryContext: z.string().optional(),
  }),
]);

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req) => {
  const body = await parseBody(req, MealPlanRequestSchema);

  if (body.action === "weekly") {
    const plan = await antiWasteWeeklyPlanFlow({
      days: body.days,
      expiringProducts: body.expiringProducts,
      availableProducts: body.availableProducts,
      userDietaryContext: body.userDietaryContext,
    });
    return apiOk(plan);
  }

  const suggestion = await singleMealSuggestionFlow({
    slotType: body.slotType,
    dayName: body.dayName,
    expiringProducts: body.expiringProducts,
    availableProducts: body.availableProducts,
    userDietaryContext: body.userDietaryContext,
  });
  return apiOk(suggestion);
});
