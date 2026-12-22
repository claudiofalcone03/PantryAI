import { adminDb, AdminFieldValue } from "@/lib/firebase-admin";
import { generateMcpToken, hashMcpToken } from "./crypto";

const MCP_TOKENS_COLLECTION = "mcpTokens";

export interface McpTokenStatus {
  hasToken: boolean;
  tokenPrefix: string | null;
  createdAt: string | null;
}

export interface RotatedMcpTokenResult {
  token: string;
  tokenPrefix: string;
  createdAt: string;
}

/**
 * Ruota il token MCP personale dell'utente salvando esclusivamente l'hash SHA-256
 * nella collection privata `mcpTokens/{tokenHash}` e rimuovendo eventuali token legacy in chiaro.
 */
export async function rotateMcpTokenForUser(uid: string): Promise<RotatedMcpTokenResult> {
  const rawToken = generateMcpToken();
  const tokenHash = hashMcpToken(rawToken);
  const tokenPrefix = `${rawToken.slice(0, 17)}...`;
  const createdAtIso = new Date().toISOString();

  const existingSnap = await adminDb
    .collection(MCP_TOKENS_COLLECTION)
    .where("userId", "==", uid)
    .get();

  const batch = adminDb.batch();

  for (const docSnap of existingSnap.docs) {
    batch.delete(docSnap.ref);
  }

  const tokenRef = adminDb.collection(MCP_TOKENS_COLLECTION).doc(tokenHash);
  batch.set(tokenRef, {
    tokenHash,
    userId: uid,
    tokenPrefix,
    createdAt: AdminFieldValue.serverTimestamp(),
  });

  const userRef = adminDb.collection("users").doc(uid);
  batch.set(
    userRef,
    {
      mcpToken: AdminFieldValue.delete(),
      mcpTokenPrefix: tokenPrefix,
      mcpTokenCreatedAt: AdminFieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();

  return {
    token: rawToken,
    tokenPrefix,
    createdAt: createdAtIso,
  };
}

/**
 * Revoca tutti i token MCP associati all'utente e rimuove eventuali campi legacy.
 */
export async function revokeMcpTokenForUser(uid: string): Promise<void> {
  const existingSnap = await adminDb
    .collection(MCP_TOKENS_COLLECTION)
    .where("userId", "==", uid)
    .get();

  const batch = adminDb.batch();
  for (const docSnap of existingSnap.docs) {
    batch.delete(docSnap.ref);
  }

  const userRef = adminDb.collection("users").doc(uid);
  batch.set(
    userRef,
    {
      mcpToken: AdminFieldValue.delete(),
      mcpTokenPrefix: null,
      mcpTokenCreatedAt: null,
    },
    { merge: true }
  );

  await batch.commit();
}

/**
 * Restituisce solo lo stato del token MCP (mai il valore in chiaro).
 */
export async function getMcpTokenStatus(uid: string): Promise<McpTokenStatus> {
  const [tokenSnap, userSnap] = await Promise.all([
    adminDb.collection(MCP_TOKENS_COLLECTION).where("userId", "==", uid).limit(1).get(),
    adminDb.collection("users").doc(uid).get(),
  ]);

  if (!tokenSnap.empty) {
    const data = tokenSnap.docs[0]!.data();
    const createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : null;
    return {
      hasToken: true,
      tokenPrefix: typeof data.tokenPrefix === "string" ? data.tokenPrefix : null,
      createdAt,
    };
  }

  if (userSnap.exists) {
    const userData = userSnap.data() || {};
    if (typeof userData.mcpToken === "string" && userData.mcpToken.trim()) {
      const createdAt = userData.mcpTokenCreatedAt?.toDate
        ? userData.mcpTokenCreatedAt.toDate().toISOString()
        : null;
      return {
        hasToken: true,
        tokenPrefix: `${userData.mcpToken.slice(0, 17)}...`,
        createdAt,
      };
    }
  }

  return {
    hasToken: false,
    tokenPrefix: null,
    createdAt: null,
  };
}
