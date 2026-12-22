import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { removeMemberAsOwner } from "@/lib/server/pantryAdminService";

const RemoveMemberSchema = z.object({
  memberId: z.string().trim().min(1).max(128),
});

export const OPTIONS = apiOptions;

export const POST = withAuth<{ params: Promise<{ pantryId: string }> }>(
  async (req, ctx, user) => {
    const { pantryId } = await ctx.params;
    const body = await parseBody(req, RemoveMemberSchema);
    await removeMemberAsOwner(user.uid, pantryId, body.memberId);
    return apiOk({ removed: true, pantryId, memberId: body.memberId });
  }
);
