// Carica variabili d'ambiente se eseguito via tsx fuori da Next.js
if (typeof process !== "undefined" && typeof (process as any).loadEnvFile === "function") {
  try {
    (process as any).loadEnvFile(".env.local");
  } catch {
    try {
      (process as any).loadEnvFile(".env");
    } catch {
      // Ignora se non presenti
    }
  }
}

import { adminDb, AdminFieldValue, AdminTimestamp } from "@/lib/firebase-admin";
import { buildZeroQuantityResetPatch } from "@/lib/domain/expiry";
import { hashMcpToken } from "@/lib/server/crypto";

const APPLY = process.argv.includes("--apply");
const BATCH_CHUNK_SIZE = 450;

type BatchOp = (batch: FirebaseFirestore.WriteBatch) => void;

async function commitInChunks(ops: BatchOp[], dryRunLabel: string): Promise<void> {
  if (!APPLY) {
    console.log(`  [DRY-RUN] ${dryRunLabel}: ${ops.length} operazioni pianificate.`);
    return;
  }

  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = adminDb.batch();
    for (const apply of chunk) {
      apply(batch);
    }
    await batch.commit();
  }
  console.log(`  [APPLY] ${dryRunLabel}: ${ops.length} operazioni applicate.`);
}

function isCorruptedServerTimestamp(val: unknown): boolean {
  return (
    typeof val === "object" &&
    val !== null &&
    "_methodName" in val &&
    (val as { _methodName?: unknown })._methodName === "serverTimestamp"
  );
}

async function migratePantryMemberIds(): Promise<number> {
  const snap = await adminDb.collection("pantries").get();
  const ops: BatchOp[] = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    const expected = new Set<string>();
    if (typeof data.pantryOwnerId === "string" && data.pantryOwnerId) {
      expected.add(data.pantryOwnerId);
    }
    if (Array.isArray(data.pantryMembers)) {
      for (const m of data.pantryMembers) {
        if (m && typeof m.memberId === "string" && m.memberId) {
          expected.add(m.memberId);
        }
      }
    }

    const nextMemberIds = Array.from(expected).sort();
    const currentMemberIds = Array.isArray(data.pantryMemberIds)
      ? [...data.pantryMemberIds].filter((id): id is string => typeof id === "string").sort()
      : [];

    const matches =
      currentMemberIds.length === nextMemberIds.length &&
      currentMemberIds.every((id, idx) => id === nextMemberIds[idx]);

    if (!matches) {
      ops.push((batch) => {
        batch.update(docSnap.ref, {
          pantryMemberIds: nextMemberIds,
          pantryUpdatedAt: AdminFieldValue.serverTimestamp(),
        });
      });
    }
  }

  await commitInChunks(ops, "pantries.pantryMemberIds");
  return ops.length;
}

async function migrateMcpTokens(): Promise<number> {
  const snap = await adminDb.collection("users").get();
  const ops: BatchOp[] = [];
  let migratedUsers = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    const rawToken = typeof data.mcpToken === "string" ? data.mcpToken.trim() : "";
    if (!rawToken) continue;

    migratedUsers++;
    const tokenHash = hashMcpToken(rawToken);
    const tokenPrefix = `${rawToken.slice(0, 17)}...`;
    const tokenRef = adminDb.collection("mcpTokens").doc(tokenHash);

    ops.push((batch) => {
      batch.set(
        tokenRef,
        {
          tokenHash,
          userId: docSnap.id,
          tokenPrefix,
          createdAt: data.mcpTokenCreatedAt || AdminFieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    });

    ops.push((batch) => {
      batch.update(docSnap.ref, {
        mcpToken: AdminFieldValue.delete(),
        mcpTokenPrefix: tokenPrefix,
        ...(data.mcpTokenCreatedAt ? {} : { mcpTokenCreatedAt: AdminFieldValue.serverTimestamp() }),
      });
    });
  }

  await commitInChunks(ops, "mcpTokens (hash SHA-256 + rimozione plaintext)");
  return migratedUsers;
}

async function migrateCorruptedRecipeTimestamps(): Promise<number> {
  const ops: BatchOp[] = [];
  const fallbackTs = AdminTimestamp.now();

  const inspectRecipeDoc = (docSnap: FirebaseFirestore.QueryDocumentSnapshot) => {
    const data = docSnap.data() || {};
    const patch: Record<string, unknown> = {};
    if (isCorruptedServerTimestamp(data.recipeCreatedAt)) {
      patch.recipeCreatedAt = fallbackTs;
    }
    if (isCorruptedServerTimestamp(data.recipeUpdatedAt)) {
      patch.recipeUpdatedAt = fallbackTs;
    }
    if (Object.keys(patch).length > 0) {
      ops.push((batch) => batch.update(docSnap.ref, patch));
    }
  };

  const [personalSnap, sharedSnap] = await Promise.all([
    adminDb.collectionGroup("recipes").get(),
    adminDb.collectionGroup("sharedRecipes").get(),
  ]);

  personalSnap.forEach(inspectRecipeDoc);
  sharedSnap.forEach(inspectRecipeDoc);

  await commitInChunks(ops, "recipes/sharedRecipes (Timestamp corrotti)");
  return ops.length;
}

async function migrateZeroQuantityProducts(): Promise<number> {
  const snap = await adminDb.collection("products").get();
  const ops: BatchOp[] = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    const qty = typeof data.productQuantity === "number" ? data.productQuantity : 0;
    if (qty > 0) continue;

    const hasResidual =
      data.productQuantity !== 0 ||
      Boolean(data.expiryDateProduct) ||
      Boolean(data.productOpenedAt) ||
      Boolean(data.productOpenedExpiryAt) ||
      Boolean(data.isOpened) ||
      Boolean(data.isFrozen) ||
      Boolean(data.productFrozenAt) ||
      Boolean(data.productFrozenExpiryAt) ||
      Boolean(data.originalExpiryDateBeforeFreeze);

    if (hasResidual) {
      ops.push((batch) => {
        batch.update(docSnap.ref, {
          ...buildZeroQuantityResetPatch(),
          productUpdatedAt: AdminFieldValue.serverTimestamp(),
        });
      });
    }
  }

  await commitInChunks(ops, "products (reset scadenze/flag per qty <= 0)");
  return ops.length;
}

async function main() {
  console.log("=====================================================");
  console.log(`PantryAI Migration v2 — Modalità: ${APPLY ? "APPLY (scrittura reale)" : "DRY-RUN (solo lettura)"}`);
  console.log("=====================================================");

  const pantryCount = await migratePantryMemberIds();
  const tokenCount = await migrateMcpTokens();
  const recipeCount = await migrateCorruptedRecipeTimestamps();
  const productCount = await migrateZeroQuantityProducts();

  console.log("-----------------------------------------------------");
  console.log("Riepilogo:");
  console.log(`  - Dispense da aggiornare (pantryMemberIds): ${pantryCount}`);
  console.log(`  - Token MCP da migrare a SHA-256:           ${tokenCount}`);
  console.log(`  - Ricette con Timestamp corrotto:           ${recipeCount}`);
  console.log(`  - Prodotti qty <= 0 con residui:            ${productCount}`);
  if (!APPLY) {
    console.log("\nNessuna scrittura eseguita. Per applicare: npm run migrate:v2 -- --apply");
  } else {
    console.log("\nMigrazione completata. Ora puoi deployare rules & indexes:");
    console.log("  firebase deploy --only firestore:rules,firestore:indexes");
  }
}

main().catch((err) => {
  console.error("[migrate-firestore-v2] Errore fatale:", err);
  process.exit(1);
});
