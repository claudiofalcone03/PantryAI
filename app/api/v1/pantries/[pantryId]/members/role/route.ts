import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { updateMemberRoleAsOwner } from "@/lib/server/pantryAdminService";

const UpdateRoleSchema = z.object({
  memberId: z.string().trim().min(1).max(128),
  role: z.enum(["owner", "editor"]),
});

export const OPTIONS = apiOptions;

export const PATCH = withAuth<{ params: Promise<{ pantryId: string }> }>(
  async (req, ctx, user) => {
    const { pantryId } = await ctx.params;
    const body = await parseBody(req, UpdateRoleSchema);
    await updateMemberRoleAsOwner(user.uid, pantryId, body.memberId, body.role);
    return apiOk({ updated: true, pantryId, memberId: body.memberId, role: body.role });
  }
);
