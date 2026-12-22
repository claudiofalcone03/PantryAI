import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { voiceDictationParserFlow } from "@/lib/genkit/flows/voice";

const VoiceRequestSchema = z.object({
  audioBase64: z.string().min(1),
  mimeType: z.string().optional().default("audio/webm"),
  contextMode: z
    .enum(["shopping_list", "inventory", "chat_message"])
    .optional()
    .default("shopping_list"),
  pantryCategories: z.array(z.string().max(50)).max(40).optional(),
  existingProducts: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        quantity: z.number(),
        category: z.string().optional(),
        isOpened: z.boolean().optional(),
        isFrozen: z.boolean().optional(),
        unit: z.string().optional(),
      })
    )
    .optional(),
});

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req) => {
  const body = await parseBody(req, VoiceRequestSchema);
  const result = await voiceDictationParserFlow(body);
  return apiOk(result);
});
