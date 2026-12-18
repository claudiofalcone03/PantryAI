"use client";

import React, { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, getDocFromCache, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { syncUserProfileData } from "@/lib/firestore/userProfile";

function isPermissionDeniedError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return (
    e?.code === "permission-denied" ||
    Boolean(e?.message?.includes("Missing or insufficient permissions"))
  );
}

export default function AppGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true); // se true, mostra il caricamento
  const [allowed, setAllowed] = useState(false);  // se false, non renderizza i figli (area protetta)

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (userAuth) => {
      try {
        if (!userAuth) {
          // Utente non autenticato quindi mando a /login
          router.replace("/login");
          if (active) {
            setAllowed(false);
            setChecking(false);
          }
          return;
        }

        const userDoc = doc(db, "users", userAuth.uid);

        // Cache-first: se il documento utente è già nella cache locale Firestore, sblocca subito la UI (<10ms)
        let resolvedFromCache = false;
        try {
          const cachedSnap = await getDocFromCache(userDoc);
          const cachedData = cachedSnap.exists() ? cachedSnap.data() : null;
          const cachedPantries: string[] | null | undefined = cachedData?.userProfilePantryIds;
          if (cachedData?.userId && cachedPantries && cachedPantries.length > 0) {
            resolvedFromCache = true;
            if (active) {
              setAllowed(true);
              setChecking(false);
            }
          }
        } catch {
          // Cache miss al primo avvio: proseguiamo col controllo remoto
        }

        // Validazione e sincronizzazione (con 1 retry su token refresh se permission-denied da token stantio)
        let snap;
        try {
          snap = await getDoc(userDoc);
        } catch (firstErr) {
          if (isPermissionDeniedError(firstErr)) {
            await userAuth.getIdToken(true);
            snap = await getDoc(userDoc);
          } else {
            throw firstErr;
          }
        }
        const data = snap.exists() ? snap.data() : null;

        if (!data || !data.userId) {
          await syncUserProfileData(userAuth);
        }

        const pantryIds: string[] | null | undefined = data?.userProfilePantryIds;

        if (!pantryIds || pantryIds.length === 0) {
          router.replace("/access-to-pantry");
          if (active) setAllowed(false);
        } else {
          const currentPantryId: string | null | undefined = data?.userProfileCurrentPantryId;
          const toUse = currentPantryId && pantryIds.includes(currentPantryId) ? currentPantryId : pantryIds[0];

          if (!currentPantryId || !pantryIds.includes(currentPantryId)) {
            setDoc(doc(db, "users", userAuth.uid), { userProfileCurrentPantryId: toUse }, { merge: true }).catch(
              (e) => console.error("Errore salvando currentPantryId:", e)
            );
          }

          if (active) setAllowed(true);
        }

        if (active && !resolvedFromCache) {
          setChecking(false);
        }
      } catch (err) {
        console.error("AppGuard error:", err);
        if (active) {
          setChecking(false);
          setAllowed((prev) => {
            if (!prev) {
              router.replace("/access-to-pantry");
            }
            return prev;
          });
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <svg className="w-12 h-12 text-green-600 animate-spin" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
        </svg>
      </div>
    );
  }

  if (!allowed) return null;

  return <>{children}</>;
}
