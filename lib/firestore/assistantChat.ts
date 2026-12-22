import { db } from "../firebase";
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limitToLast,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import type {
  AssistantMessage,
  ProposedAction,
  AssistantErrorDetails,
} from "@/types/assistant/assistantType";

const BATCH_CHUNK_SIZE = 450;

function getMessagesCollection(userId: string, pantryId: string) {
  return collection(db, "users", userId, "pantryChats", pantryId, "messages");
}

/**
 * Sottoscrive in tempo reale agli ultimi 50 messaggi della chat (limitToLast(50)).
 */
export function subscribeAssistantMessages(
  userId: string,
  pantryId: string,
  callback: (messages: AssistantMessage[]) => void
): () => void {
  if (!userId || !pantryId) {
    callback([]);
    return () => {};
  }

  const colRef = getMessagesCollection(userId, pantryId);
  const q = query(colRef, orderBy("createdAt", "asc"), limitToLast(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const messages: AssistantMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          role: data.role as "user" | "assistant",
          content: data.content || "",
          createdAt: data.createdAt || Timestamp.now(),
          proposedActions: data.proposedActions || [],
          error: data.error || undefined,
        };
      });
      callback(messages);
    },
    (err) => {
      console.error("[assistantChat] Errore ascolto messaggi Firestore:", err);
      callback([]);
    }
  );
}

export async function sendUserAssistantMessage(
  userId: string,
  pantryId: string,
  content: string
): Promise<string> {
  const colRef = getMessagesCollection(userId, pantryId);
  const docRef = await addDoc(colRef, {
    role: "user",
    content,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function saveAssistantReply(
  userId: string,
  pantryId: string,
  content: string,
  proposedActions: ProposedAction[] = [],
  error?: AssistantErrorDetails
): Promise<string> {
  const colRef = getMessagesCollection(userId, pantryId);
  const data: Record<string, unknown> = {
    role: "assistant",
    content,
    createdAt: serverTimestamp(),
    proposedActions,
  };
  if (error) {
    data.error = error;
  }
  const docRef = await addDoc(colRef, data);
  return docRef.id;
}

/**
 * Aggiorna lo stato di un'azione proposta con lettura puntuale getDoc().
 */
export async function updateProposedActionStatus(
  userId: string,
  pantryId: string,
  messageId: string,
  actionId: string,
  newStatus: "applied" | "cancelled"
): Promise<void> {
  const msgDocRef = doc(db, "users", userId, "pantryChats", pantryId, "messages", messageId);
  const snap = await getDoc(msgDocRef);
  if (!snap.exists()) return;

  const currentActions: ProposedAction[] = snap.data().proposedActions || [];
  const updatedActions = currentActions.map((act) =>
    act.id === actionId ? { ...act, status: newStatus } : act
  );

  await updateDoc(msgDocRef, {
    proposedActions: updatedActions,
  });
}

/**
 * Cancella tutti i messaggi della conversazione corrente in batch chunkati (<=450).
 */
export async function clearAssistantChat(userId: string, pantryId: string): Promise<void> {
  if (!userId || !pantryId) return;
  const colRef = getMessagesCollection(userId, pantryId);
  const snapshot = await getDocs(colRef);
  if (snapshot.empty) return;

  for (let i = 0; i < snapshot.docs.length; i += BATCH_CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const d of snapshot.docs.slice(i, i + BATCH_CHUNK_SIZE)) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}
