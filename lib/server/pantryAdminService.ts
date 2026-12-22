import { adminDb, AdminFieldValue, AdminTimestamp } from "@/lib/firebase-admin";
import { HttpError } from "./http";

const MAX_PANTRY_MEMBERS = 10;
const BATCH_CHUNK_SIZE = 450;

interface StoredPantryMember {
  memberId: string;
  memberRole: "owner" | "editor";
  memberJoinedAtPantry: AdminTimestamp;
  memberName?: string | null;
}

function buildMemberIds(ownerId: string | undefined, members: StoredPantryMember[]): string[] {
  const set = new Set<string>();
  if (ownerId) set.add(ownerId);
  for (const m of members) {
    if (m.memberId) set.add(m.memberId);
  }
  return Array.from(set);
}

/**
 * Unisce un utente autenticato a una dispensa tramite codice invito in una transazione atomica.
 */
export async function joinPantryByInviteCode(
  uid: string,
  inviteCode: string,
  displayName?: string | null
): Promise<{ pantryId: string }> {
  const normalizedCode = inviteCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new HttpError(400, "INVALID_INVITE_CODE", "Codice invito obbligatorio.");
  }

  const querySnap = await adminDb
    .collection("pantries")
    .where("pantryInviteCode", "==", normalizedCode)
    .limit(1)
    .get();

  if (querySnap.empty) {
    throw new HttpError(404, "INVITE_CODE_NOT_FOUND", "Codice dispensa non valido o inesistente.");
  }

  const pantryRef = querySnap.docs[0]!.ref;
  const userRef = adminDb.collection("users").doc(uid);

  await adminDb.runTransaction(async (tx) => {
    const pantrySnap = await tx.get(pantryRef);
    if (!pantrySnap.exists) {
      throw new HttpError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
    }

    const pantryData = pantrySnap.data() || {};
    const members: StoredPantryMember[] = Array.isArray(pantryData.pantryMembers)
      ? (pantryData.pantryMembers as StoredPantryMember[])
      : [];

    if (members.some((m) => m.memberId === uid)) {
      throw new HttpError(409, "ALREADY_MEMBER", "Sei già membro di questa dispensa.");
    }

    if (members.length >= MAX_PANTRY_MEMBERS) {
      throw new HttpError(
        409,
        "PANTRY_FULL",
        `La dispensa ha già raggiunto il limite massimo di ${MAX_PANTRY_MEMBERS} membri.`
      );
    }

    const newMember: StoredPantryMember = {
      memberId: uid,
      memberRole: "editor",
      memberJoinedAtPantry: AdminTimestamp.now(),
      memberName: displayName || null,
    };

    const nextMembers = [...members, newMember];
    const nextMemberIds = buildMemberIds(
      typeof pantryData.pantryOwnerId === "string" ? pantryData.pantryOwnerId : undefined,
      nextMembers
    );

    tx.update(pantryRef, {
      pantryMembers: nextMembers,
      pantryMemberIds: nextMemberIds,
      pantryUpdatedAt: AdminFieldValue.serverTimestamp(),
    });

    tx.set(
      userRef,
      {
        userProfilePantryIds: AdminFieldValue.arrayUnion(pantryRef.id),
        userProfileCurrentPantryId: pantryRef.id,
      },
      { merge: true }
    );
  });

  return { pantryId: pantryRef.id };
}

/**
 * Rimuove un membro dalla dispensa verificando la ownership dell'utente chiamante.
 */
export async function removeMemberAsOwner(
  ownerUid: string,
  pantryId: string,
  targetMemberUid: string
): Promise<void> {
  const pantryRef = adminDb.collection("pantries").doc(pantryId);
  const targetUserRef = adminDb.collection("users").doc(targetMemberUid);

  await adminDb.runTransaction(async (tx) => {
    const pantrySnap = await tx.get(pantryRef);
    if (!pantrySnap.exists) {
      throw new HttpError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
    }

    const pantryData = pantrySnap.data() || {};
    if (pantryData.pantryOwnerId !== ownerUid) {
      throw new HttpError(403, "FORBIDDEN", "Solo il proprietario può rimuovere membri.");
    }

    if (targetMemberUid === ownerUid || targetMemberUid === pantryData.pantryOwnerId) {
      throw new HttpError(
        400,
        "CANNOT_REMOVE_OWNER",
        "Impossibile rimuovere il proprietario. Trasferisci prima il ruolo owner."
      );
    }

    const members: StoredPantryMember[] = Array.isArray(pantryData.pantryMembers)
      ? (pantryData.pantryMembers as StoredPantryMember[])
      : [];

    if (!members.some((m) => m.memberId === targetMemberUid)) {
      throw new HttpError(404, "MEMBER_NOT_FOUND", "Utente non trovato nella dispensa.");
    }

    const nextMembers = members.filter((m) => m.memberId !== targetMemberUid);
    const nextMemberIds = buildMemberIds(ownerUid, nextMembers);
    const targetUserSnap = await tx.get(targetUserRef);

    tx.update(pantryRef, {
      pantryMembers: nextMembers,
      pantryMemberIds: nextMemberIds,
      pantryUpdatedAt: AdminFieldValue.serverTimestamp(),
    });

    if (targetUserSnap.exists) {
      const userData = targetUserSnap.data() || {};
      const currentPantries: string[] = Array.isArray(userData.userProfilePantryIds)
        ? userData.userProfilePantryIds.filter((id: unknown) => typeof id === "string")
        : [];
      const remaining = currentPantries.filter((id) => id !== pantryId);
      const nextCurrent =
        userData.userProfileCurrentPantryId === pantryId
          ? remaining[0] ?? null
          : (userData.userProfileCurrentPantryId ?? null);

      tx.update(targetUserRef, {
        userProfilePantryIds: remaining,
        userProfileCurrentPantryId: nextCurrent,
      });
    }
  });
}

/**
 * Aggiorna il ruolo di un membro. Se newRole === "owner", trasferisce atomicamente
 * pantryOwnerId declassando l'ex owner a "editor".
 */
export async function updateMemberRoleAsOwner(
  ownerUid: string,
  pantryId: string,
  targetMemberUid: string,
  newRole: "owner" | "editor"
): Promise<void> {
  const pantryRef = adminDb.collection("pantries").doc(pantryId);

  await adminDb.runTransaction(async (tx) => {
    const pantrySnap = await tx.get(pantryRef);
    if (!pantrySnap.exists) {
      throw new HttpError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
    }

    const pantryData = pantrySnap.data() || {};
    if (pantryData.pantryOwnerId !== ownerUid) {
      throw new HttpError(403, "FORBIDDEN", "Solo il proprietario può modificare i ruoli.");
    }

    const members: StoredPantryMember[] = Array.isArray(pantryData.pantryMembers)
      ? (pantryData.pantryMembers as StoredPantryMember[])
      : [];

    if (!members.some((m) => m.memberId === targetMemberUid)) {
      throw new HttpError(404, "MEMBER_NOT_FOUND", "Utente non trovato nella dispensa.");
    }

    if (targetMemberUid === ownerUid && newRole !== "owner") {
      throw new HttpError(
        400,
        "CANNOT_DEMOTE_SELF",
        "Per cedere il ruolo owner, promuovi prima un altro membro a owner."
      );
    }

    let nextOwnerId = ownerUid;
    let nextMembers: StoredPantryMember[];

    if (newRole === "owner" && targetMemberUid !== ownerUid) {
      nextOwnerId = targetMemberUid;
      nextMembers = members.map((m) => {
        if (m.memberId === targetMemberUid) return { ...m, memberRole: "owner" as const };
        if (m.memberId === ownerUid) return { ...m, memberRole: "editor" as const };
        return m;
      });
    } else {
      nextMembers = members.map((m) =>
        m.memberId === targetMemberUid ? { ...m, memberRole: newRole } : m
      );
    }

    const nextMemberIds = buildMemberIds(nextOwnerId, nextMembers);

    tx.update(pantryRef, {
      pantryOwnerId: nextOwnerId,
      pantryMembers: nextMembers,
      pantryMemberIds: nextMemberIds,
      pantryUpdatedAt: AdminFieldValue.serverTimestamp(),
    });
  });
}

async function commitOperationsInChunks(
  ops: Array<(batch: FirebaseFirestore.WriteBatch) => void>
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = adminDb.batch();
    for (const apply of chunk) {
      apply(batch);
    }
    await batch.commit();
  }
}

/**
 * Elimina a cascata una dispensa, i suoi dati collegati e i riferimenti nei profili membri.
 */
export async function deletePantryCascade(ownerUid: string, pantryId: string): Promise<void> {
  const pantryRef = adminDb.collection("pantries").doc(pantryId);
  const pantrySnap = await pantryRef.get();

  if (!pantrySnap.exists) {
    throw new HttpError(404, "PANTRY_NOT_FOUND", "Dispensa non trovata.");
  }

  const pantryData = pantrySnap.data() || {};
  if (pantryData.pantryOwnerId !== ownerUid) {
    throw new HttpError(403, "FORBIDDEN", "Solo il proprietario può eliminare la dispensa.");
  }

  const members: StoredPantryMember[] = Array.isArray(pantryData.pantryMembers)
    ? (pantryData.pantryMembers as StoredPantryMember[])
    : [];
  const memberIds = buildMemberIds(
    ownerUid,
    Array.isArray(pantryData.pantryMemberIds)
      ? [
          ...members,
          ...(pantryData.pantryMemberIds as string[]).map((id) => ({
            memberId: id,
            memberRole: "editor" as const,
            memberJoinedAtPantry: AdminTimestamp.now(),
          })),
        ]
      : members
  );

  // Raccoglie documenti collegati in parallelo
  const [productsSnap, shoppingSnap, historySnap, sharedRecipesSnap, userSnaps] =
    await Promise.all([
      adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
      adminDb.collection("shoppingListItems").where("listItemPantryId", "==", pantryId).get(),
      pantryRef.collection("history").get(),
      pantryRef.collection("sharedRecipes").get(),
      Promise.all(memberIds.map((uid) => adminDb.collection("users").doc(uid).get())),
    ]);

  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

  for (const userSnap of userSnaps) {
    if (!userSnap.exists) continue;
    const userData = userSnap.data() || {};
    const currentPantries: string[] = Array.isArray(userData.userProfilePantryIds)
      ? userData.userProfilePantryIds.filter((id: unknown) => typeof id === "string")
      : [];
    const remaining = currentPantries.filter((id) => id !== pantryId);
    const nextCurrent =
      userData.userProfileCurrentPantryId === pantryId
        ? remaining[0] ?? null
        : (userData.userProfileCurrentPantryId ?? null);

    ops.push((batch) => {
      batch.update(userSnap.ref, {
        userProfilePantryIds: remaining,
        userProfileCurrentPantryId: nextCurrent,
      });
    });
  }

  for (const docSnap of productsSnap.docs) {
    ops.push((batch) => batch.delete(docSnap.ref));
  }
  for (const docSnap of shoppingSnap.docs) {
    ops.push((batch) => batch.delete(docSnap.ref));
  }
  for (const docSnap of historySnap.docs) {
    ops.push((batch) => batch.delete(docSnap.ref));
  }
  for (const docSnap of sharedRecipesSnap.docs) {
    ops.push((batch) => batch.delete(docSnap.ref));
  }

  ops.push((batch) => batch.delete(pantryRef));

  await commitOperationsInChunks(ops);
}
