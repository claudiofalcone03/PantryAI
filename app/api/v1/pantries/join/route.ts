import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { joinPantryByInviteCode } from "@/lib/server/pantryAdminService";

const JoinPantrySchema = z.object({
  inviteCode: z.string().trim().min(4).max(16),
  displayName: z.string().trim().max(100).optional(),
});

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req, _ctx, user) => {
  const body = await parseBody(req, JoinPantrySchema);
  const result = await joinPantryByInviteCode(
    user.uid,
    body.inviteCode,
    body.displayName || user.name || user.email || null
  );
  return apiOk(result, 200);
});
