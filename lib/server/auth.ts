import { adminAuth, adminDb } from "@/lib/firebase-admin";

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  name?: string;
}

export class AuthError extends Error {
  public readonly status: 401 | 403 | 404;
  public readonly code: string;

  constructor(status: 401 | 403 | 404, code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Verifica obbligatoriamente un Firebase ID Token in tutti gli ambienti (dev e prod).
 */
export async function verifyFirebaseIdTokenString(token: string): Promise<AuthenticatedUser> {
  const trimmed = typeof token === "string" ? token.trim() : "";
  if (!trimmed) {
    throw new AuthError(401, "UNAUTHORIZED", "Token di autenticazione mancante.");
  }

  try {
    const decoded = await adminAuth.verifyIdToken(trimmed);
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === "string" ? decoded.name : undefined,
    };
  } catch {
    throw new AuthError(401, "INVALID_TOKEN", "Token di autenticazione non valido o scaduto.");
  }
}

/**
 * Estrae e verifica l'header Authorization: Bearer <Firebase ID Token> da una Request.
 */
export async function verifyFirebaseBearerToken(req: Request): Promise<AuthenticatedUser> {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    throw new AuthError(
      401,
      "UNAUTHORIZED",
      "Header 'Authorization: Bearer <token>' obbligatorio."
    );
  }

  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  return verifyFirebaseIdTokenString(token);
}

/**
 * Verifica che l'utente appartenga alla dispensa (su pantryMemberIds con fallback retrocompatibile
 * su pantryMembers[].memberId pre-migrazione).
 */
export async function assertPantryMember(
  uid: string,
  pantryId: string
): Promise<{ id: string; data: Record<string, unknown> }> {
  const cleanPantryId = pantryId.trim();
  if (!cleanPantryId) {
    throw new AuthError(404, "PANTRY_NOT_FOUND", "ID dispensa non valido.");
  }

  const pantrySnap = await adminDb.collection("pantries").doc(cleanPantryId).get();
  if (!pantrySnap.exists) {
    throw new AuthError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
  }

  const data = (pantrySnap.data() || {}) as Record<string, unknown>;
  const memberIds = Array.isArray(data.pantryMemberIds) ? data.pantryMemberIds : null;
  const isMember = memberIds
    ? memberIds.includes(uid)
    : data.pantryOwnerId === uid ||
      (Array.isArray(data.pantryMembers) &&
        data.pantryMembers.some(
          (m) => typeof m === "object" && m !== null && (m as { memberId?: unknown }).memberId === uid
        ));

  if (!isMember) {
    throw new AuthError(403, "FORBIDDEN", "Non hai accesso a questa dispensa.");
  }

  return { id: pantrySnap.id, data };
}

/**
 * Verifica che l'utente sia il proprietario (pantryOwnerId) della dispensa.
 */
export async function assertPantryOwner(
  uid: string,
  pantryId: string
): Promise<{ id: string; data: Record<string, unknown> }> {
  const cleanPantryId = pantryId.trim();
  if (!cleanPantryId) {
    throw new AuthError(404, "PANTRY_NOT_FOUND", "ID dispensa non valido.");
  }

  const pantrySnap = await adminDb.collection("pantries").doc(cleanPantryId).get();
  if (!pantrySnap.exists) {
    throw new AuthError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
  }

  const data = (pantrySnap.data() || {}) as Record<string, unknown>;
  if (data.pantryOwnerId !== uid) {
    throw new AuthError(403, "FORBIDDEN", "Solo il proprietario della dispensa può eseguire questa azione.");
  }

  return { id: pantrySnap.id, data };
}
