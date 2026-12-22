import { NextResponse } from "next/server";
import type { ZodType, ZodTypeDef } from "zod";
import { AuthError, verifyFirebaseBearerToken, type AuthenticatedUser } from "./auth";

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export function apiOk<T>(
  data: T,
  status = 200,
  extraHeaders?: Record<string, string>
): NextResponse<ApiSuccess<T>> {
  return NextResponse.json(
    { ok: true, data },
    {
      status,
      headers: { ...corsHeaders(), ...extraHeaders },
    }
  );
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
  extraHeaders?: Record<string, string>
): NextResponse<ApiErrorBody> {
  const errorPayload: ApiErrorBody["error"] = { code, message };
  if (details !== undefined) {
    errorPayload.details = details;
  }

  return NextResponse.json(
    { ok: false, error: errorPayload },
    {
      status,
      headers: { ...corsHeaders(), ...extraHeaders },
    }
  );
}

export function apiOptions(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

/**
 * Esegue il parsing JSON e la validazione Zod del body HTTP.
 */
export async function parseBody<T>(
  req: Request,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Il corpo della richiesta non è un JSON valido.");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(
      400,
      "VALIDATION_ERROR",
      "Parametri della richiesta non validi.",
      parsed.error.flatten()
    );
  }

  return parsed.data;
}

/**
 * Higher-order wrapper che applica autenticazione Bearer obbligatoria, gestione uniforme
 * degli errori (AuthError / HttpError / 500) ed header CORS.
 */
export function withAuth<C = unknown>(
  handler: (req: Request, ctx: C, user: AuthenticatedUser) => Promise<Response>
): (req: Request, ctx: C) => Promise<Response> {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      const user = await verifyFirebaseBearerToken(req);
      return await handler(req, ctx, user);
    } catch (err: unknown) {
      if (err instanceof AuthError) {
        return apiError(err.status, err.code, err.message);
      }
      if (err instanceof HttpError) {
        return apiError(err.status, err.code, err.message, err.details);
      }
      console.error("[API v1] Errore interno non gestito:", err);
      const message =
        err instanceof Error && process.env.NODE_ENV !== "production"
          ? err.message
          : "Errore interno del server.";
      return apiError(500, "INTERNAL_ERROR", message);
    }
  };
}
