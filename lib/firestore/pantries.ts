import { auth, db } from "../firebase";
import {
  collection,
  doc,
  setDoc,
  arrayUnion,
  serverTimestamp,
  Timestamp,
  getDoc,
  arrayRemove,
  writeBatch,
} from "firebase/firestore";
import { type Pantry, DEFAULT_PANTRY_CATEGORIES } from "../../types/firestore/pantryType";
import { getEffectiveExpiryDate } from "@/lib/domain/expiry";

export { getEffectiveExpiryDate };

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateSecureInviteCodeClient(length = 6): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => INVITE_ALPHABET[b & 31]!).join("");
  }
  throw new Error("CSPRNG non disponibile per la generazione del codice invito.");
}

async function callPantryApi<T>(
  path: string,
  init: { method: "POST" | "PATCH" | "DELETE"; body?: Record<string, unknown> }
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Devi effettuare l'accesso per completare questa operazione.");
  }

  const idToken = await user.getIdToken();
  const res = await fetch(path, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });

  const payload = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { message?: string } }
    | null;

  if (!res.ok || !payload || !payload.ok) {
    const message =
      payload && "error" in payload && payload.error?.message
        ? payload.error.message
        : `Errore richiesta server (${res.status}).`;
    throw new Error(message);
  }

  return payload.data;
}

/**
 * Creazione nuova dispensa atomica via writeBatch con pantryMemberIds: [userId].
 */
export async function createPantry(userId: string, pantryName: string, userProfileName?: string) {
  const pantryRef = doc(collection(db, "pantries"));
  const userRef = doc(db, "users", userId);
  const inviteCode = generateSecureInviteCodeClient(6);

  const newPantry = {
    pantryId: pantryRef.id,
    pantryName,
    pantryOwnerId: userId,
    pantryCreatedAt: serverTimestamp(),
    pantryUpdatedAt: serverTimestamp(),
    pantryInviteCode: inviteCode,
    pantryCategories: DEFAULT_PANTRY_CATEGORIES,
    pantryMemberIds: [userId],
    pantryMembers: [
      {
        memberId: userId,
        memberRole: "owner",
        memberJoinedAtPantry: Timestamp.now(),
        memberName: userProfileName || null,
      },
    ],
  };

  const batch = writeBatch(db);
  batch.set(pantryRef, newPantry);
  batch.set(
    userRef,
    {
      userProfilePantryIds: arrayUnion(pantryRef.id),
      userProfileCurrentPantryId: pantryRef.id,
    },
    { merge: true }
  );

  await batch.commit();
  return pantryRef.id;
}

/**
 * Accesso a una dispensa tramite codice invito (instradato a /api/v1/pantries/join).
 */
export async function joinPantryWithCode(
  _userId: string,
  inviteCode: string,
  userProfileName?: string
): Promise<string> {
  const data = await callPantryApi<{ pantryId: string }>("/api/v1/pantries/join", {
    method: "POST",
    body: {
      inviteCode: inviteCode.trim().toUpperCase(),
      displayName: userProfileName || undefined,
    },
  });
  return data.pantryId;
}

/**
 * Recupero resiliente delle dispense dell'utente: usa Promise.allSettled così eventuali
 * pantryId obsoleti/eliminati in userProfilePantryIds (che restituiscono permission-denied)
 * non bloccano il caricamento delle dispense valide.
 */
export async function getUserPantries(userId: string): Promise<Pantry[]> {
  if (!userId) return [];
  const userSnap = await getDoc(doc(db, "users", userId));
  if (!userSnap.exists()) return [];

  const rawIds = userSnap.data().userProfilePantryIds;
  const pantryIds = Array.isArray(rawIds)
    ? Array.from(new Set(rawIds.filter((id): id is string => typeof id === "string" && id.trim() !== "")))
    : [];
  if (pantryIds.length === 0) return [];

  const results = await Promise.allSettled(pantryIds.map((pId) => getDoc(doc(db, "pantries", pId))));

  const pantries: Pantry[] = [];
  for (const res of results) {
    if (res.status === "fulfilled" && res.value.exists()) {
      pantries.push({ ...res.value.data(), pantryId: res.value.id } as Pantry);
    }
  }
  return pantries;
}

/**
 * Abbandono di una dispensa. Se l'utente è l'unico membro/owner delega a deletePantry.
 */
export async function leavePantry(userId: string, pantryId: string) {
  const pantryRef = doc(db, "pantries", pantryId);
  const userRef = doc(db, "users", userId);

  const pantrySnap = await getDoc(pantryRef);
  if (!pantrySnap.exists()) throw new Error("Dispensa non trovata");

  const pantryData = pantrySnap.data() as Pantry;
  const members = pantryData.pantryMembers || [];
  const memberObj = members.find((m) => m.memberId === userId);
  if (!memberObj) throw new Error("Non sei membro di questa dispensa");

  if (pantryData.pantryOwnerId === userId && members.length <= 1) {
    await deletePantry(pantryId);
    return;
  }

  if (pantryData.pantryOwnerId === userId) {
    throw new Error(
      "Prima di abbandonare la dispensa devi trasferire il ruolo Owner a un altro membro."
    );
  }

  const batch = writeBatch(db);
  batch.update(pantryRef, {
    pantryMembers: arrayRemove(memberObj),
    pantryMemberIds: arrayRemove(userId),
    pantryUpdatedAt: serverTimestamp(),
  });

  const userSnap = await getDoc(userRef);
  if (userSnap.exists()) {
    const userData = userSnap.data();
    if (userData.userProfileCurrentPantryId === pantryId) {
      const remainingPantries = (userData.userProfilePantryIds || []).filter(
        (id: string) => id !== pantryId
      );
      batch.update(userRef, {
        userProfilePantryIds: arrayRemove(pantryId),
        userProfileCurrentPantryId: remainingPantries.length > 0 ? remainingPantries[0] : null,
      });
    } else {
      batch.update(userRef, {
        userProfilePantryIds: arrayRemove(pantryId),
      });
    }
  }

  await batch.commit();
}

export async function setCurrentPantry(userId: string, pantryId: string) {
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { userProfileCurrentPantryId: pantryId }, { merge: true });
}

export async function updatePantryName(pantryId: string, newName: string) {
  const pantryRef = doc(db, "pantries", pantryId);
  await setDoc(
    pantryRef,
    { pantryName: newName, pantryUpdatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function updatePantryCategories(pantryId: string, newCategories: string[]) {
  const pantryRef = doc(db, "pantries", pantryId);
  await setDoc(
    pantryRef,
    { pantryCategories: newCategories, pantryUpdatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function updatePantryCategoryIcons(
  pantryId: string,
  newCategoryIcons: Record<string, string>
) {
  const pantryRef = doc(db, "pantries", pantryId);
  await setDoc(
    pantryRef,
    { pantryCategoryIcons: newCategoryIcons, pantryUpdatedAt: serverTimestamp() },
    { merge: true }
  );
}

/**
 * Rimuove un membro (instradato a /api/v1/pantries/[pantryId]/members/remove).
 */
export async function removeMemberFromPantry(pantryId: string, memberToRemoveId: string) {
  await callPantryApi<{ removed: boolean }>(`/api/v1/pantries/${encodeURIComponent(pantryId)}/members/remove`, {
    method: "POST",
    body: { memberId: memberToRemoveId },
  });
}

/**
 * Aggiorna il ruolo di un membro (instradato a /api/v1/pantries/[pantryId]/members/role).
 */
export async function updateMemberRoleInPantry(
  pantryId: string,
  memberIdToUpdate: string,
  newRole: "owner" | "editor"
) {
  await callPantryApi<{ updated: boolean }>(
    `/api/v1/pantries/${encodeURIComponent(pantryId)}/members/role`,
    {
      method: "PATCH",
      body: { memberId: memberIdToUpdate, role: newRole },
    }
  );
}

/**
 * Elimina completamente la dispensa a cascata (instradato a DELETE /api/v1/pantries/[pantryId]).
 */
export async function deletePantry(pantryId: string) {
  await callPantryApi<{ deleted: boolean }>(`/api/v1/pantries/${encodeURIComponent(pantryId)}`, {
    method: "DELETE",
  });
}
