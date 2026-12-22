import { apiOk, apiOptions, withAuth } from "@/lib/server/http";
import {
  getMcpTokenStatus,
  revokeMcpTokenForUser,
  rotateMcpTokenForUser,
} from "@/lib/server/mcpTokenService";

export const OPTIONS = apiOptions;

export const GET = withAuth(async (_req, _ctx, user) => {
  const status = await getMcpTokenStatus(user.uid);
  return apiOk(status);
});

export const POST = withAuth(async (_req, _ctx, user) => {
  const rotated = await rotateMcpTokenForUser(user.uid);
  return apiOk(rotated, 201);
});

export const DELETE = withAuth(async (_req, _ctx, user) => {
  await revokeMcpTokenForUser(user.uid);
  return apiOk({ revoked: true });
});
