import { apiOk, apiOptions, withAuth } from "@/lib/server/http";
import { createGeminiLiveSessionToken } from "@/lib/server/liveTokenService";

export const OPTIONS = apiOptions;

export const POST = withAuth(async (_req, _ctx, user) => {
  const session = await createGeminiLiveSessionToken(user.uid);
  return apiOk(session);
});
