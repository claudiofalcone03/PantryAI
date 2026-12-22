import { adminDb } from "@/lib/firebase-admin";
import { hashMcpToken } from "@/lib/server/crypto";
import type { UserProfile } from "@/types/firestore/userProfileType";

export interface ResolvedMcpUser {
  userId: string;
  userEmail: string;
  userName?: string;
  currentPantryId: string;
  pantryIds: string[];
}

function buildResolvedUser(userId: string, userData: UserProfile): ResolvedMcpUser {
  const pantryIds = Array.isArray(userData.userProfilePantryIds)
    ? userData.userProfilePantryIds.filter(Boolean)
    : [];

  const currentPantryId =
    userData.userProfileCurrentPantryId || (pantryIds.length > 0 ? pantryIds[0] : "") || "";

  return {
    userId,
    userEmail: userData.userEmail || "",
    userName: userData.userProfileName || undefined,
    currentPantryId,
    pantryIds,
  };
}

/**
 * Autentica un token MCP personale cercando prima l'hash SHA-256 nella collection
 * privata `mcpTokens/{tokenHash}`, con fallback temporaneo deprecato pre-migrazione.
 */
export async function authenticateMcpToken(rawToken: string): Promise<ResolvedMcpUser | null> {
  const token = (rawToken || "").trim();
  if (!token) return null;

  try {
    // 1. Percorso canonico sicuro: SHA-256 lookup su mcpTokens/{tokenHash}
    const tokenHash = hashMcpToken(token);
    const tokenDoc = await adminDb.collection("mcpTokens").doc(tokenHash).get();

    if (tokenDoc.exists) {
      const tokenData = tokenDoc.data() || {};
      const userId = typeof tokenData.userId === "string" ? tokenData.userId.trim() : "";
      if (!userId) return null;

      const userDoc = await adminDb.collection("users").doc(userId).get();
      if (!userDoc.exists) return null;

      return buildResolvedUser(userDoc.id, userDoc.data() as UserProfile);
    }

    // 2. Fallback legacy temporaneo pre-migrazione (rimuovibile dopo migrate-firestore-v2 --apply)
    const legacySnap = await adminDb
      .collection("users")
      .where("mcpToken", "==", token)
      .limit(1)
      .get();

    if (!legacySnap.empty) {
      console.warn(
        "[MCP Auth] Token legacy in chiaro rilevato su users/{uid}. Eseguire `npm run migrate:v2 -- --apply`."
      );
      const userDoc = legacySnap.docs[0]!;
      return buildResolvedUser(userDoc.id, userDoc.data() as UserProfile);
    }

    return null;
  } catch (error) {
    console.error("[MCP Auth Error] Errore verifica token:", error);
    return null;
  }
}

export async function authenticateMcpRequest(
  authHeader: string | null
): Promise<ResolvedMcpUser | null> {
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    return null;
  }
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  return authenticateMcpToken(token);
}
