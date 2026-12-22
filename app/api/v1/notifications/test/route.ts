import { z } from "zod";
import { apiOk, apiOptions, parseBody, withAuth } from "@/lib/server/http";
import { sendTestNotificationToUser } from "@/lib/server/notificationService";

const TestNotificationSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    message: z.string().trim().max(400).optional(),
  })
  .optional()
  .default({});

export const OPTIONS = apiOptions;

export const POST = withAuth(async (req, _ctx, user) => {
  // Il userId viene derivato ESCLUSIVAMENTE dal Bearer token, mai dal body
  let title: string | undefined;
  let message: string | undefined;

  const contentLength = req.headers.get("content-length");
  if (contentLength !== "0") {
    const body = await parseBody(req, TestNotificationSchema);
    title = body.title;
    message = body.message;
  }

  const result = await sendTestNotificationToUser(user.uid, title, message);
  return apiOk(result);
});
