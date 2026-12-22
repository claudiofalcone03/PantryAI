import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { analyzeImageProductsFlow } from "@/lib/genkit/flows/vision";

const VisionRequestSchema = z.object({
  base64Image: z.string().min(1),
  pantryCategories: z.array(z.string().max(50)).max(40).optional(),
});

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req) => {
  const body = await parseBody(req, VisionRequestSchema);
  const result = await analyzeImageProductsFlow(body);
  return apiOk(result);
});
