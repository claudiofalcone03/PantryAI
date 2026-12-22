import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { memorySpecialistFlow, pantryCopilotFlow } from "@/lib/genkit/flows/copilot";

const CopilotRequestSchema = z.object({
  mode: z.enum(["copilot", "memory"]).optional().default("copilot"),
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional()
    .default([]),
  context: z
    .object({
      pantryName: z.string().optional(),
      categories: z.array(z.string()).optional(),
      products: z.array(z.any()).optional(),
      expiringProducts: z.array(z.any()).optional(),
      userDietaryContext: z.string().optional(),
    })
    .optional()
    .default({}),
  userDietaryContext: z.string().optional(),
});

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req) => {
  const body = await parseBody(req, CopilotRequestSchema);
  if (body.mode === "memory") {
    const result = await memorySpecialistFlow({
      message: body.message,
      history: body.history,
      userDietaryContext: body.userDietaryContext ?? body.context.userDietaryContext ?? "",
    });
    return apiOk(result);
  }

  const result = await pantryCopilotFlow({
    message: body.message,
    history: body.history,
    context: {
      ...body.context,
      userDietaryContext: body.userDietaryContext ?? body.context.userDietaryContext,
    },
  });
  return apiOk(result);
});
