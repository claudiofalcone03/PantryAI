import { apiOk, apiOptions, withAuth } from "@/lib/server/http";
import { deletePantryCascade } from "@/lib/server/pantryAdminService";

export const OPTIONS = apiOptions;

export const DELETE = withAuth<{ params: Promise<{ pantryId: string }> }>(
  async (_req, ctx, user) => {
    const { pantryId } = await ctx.params;
    await deletePantryCascade(user.uid, pantryId);
    return apiOk({ deleted: true, pantryId });
  }
);
