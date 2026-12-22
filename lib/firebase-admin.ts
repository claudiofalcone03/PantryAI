import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getFirestore, type Firestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

function loadLocalEnvIfNeeded(): void {
  if (
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NODE_ENV === "test"
  ) {
    return;
  }

  const loadEnvFile = (
    process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }
  ).loadEnvFile;
  if (typeof loadEnvFile !== "function") return;

  try {
    loadEnvFile(".env.local");
  } catch {
    try {
      loadEnvFile(".env");
    } catch {
      // Ignora se i file env non sono presenti
    }
  }
}

/**
 * Inizializza Firebase Admin SDK come Singleton.
 * Supporta sia ambiente locale sia produzione serverless (Vercel).
 * Nessun projectId reale è hardcoded nel sorgente.
 */
function getFirebaseAdminApp(): App {
  loadLocalEnvIfNeeded();

  const currentApps = getApps();
  if (currentApps.length > 0) {
    return currentApps[0]!;
  }

  const configuredProjectId =
    process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || undefined;

  // Scenario 1: JSON completo del service account in unica variabile stringa
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) as Record<
        string,
        unknown
      >;
      const projectId =
        configuredProjectId ||
        (typeof serviceAccount.project_id === "string" ? serviceAccount.project_id : undefined);

      return initializeApp({
        credential: cert(serviceAccount as Parameters<typeof cert>[0]),
        ...(projectId ? { projectId } : {}),
      });
    } catch (e) {
      console.error("[Firebase Admin] Errore nel parsing di FIREBASE_SERVICE_ACCOUNT_KEY:", e);
    }
  }

  // Scenario 2: Variabili separate (adatte alla dashboard di Vercel)
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (clientEmail && privateKey) {
    privateKey = privateKey.replace(/\\n/g, "\n");
    if (!configuredProjectId) {
      console.warn(
        "[Firebase Admin] FIREBASE_PROJECT_ID / NEXT_PUBLIC_FIREBASE_PROJECT_ID non impostato."
      );
    }
    return initializeApp({
      credential: cert({
        ...(configuredProjectId ? { projectId: configuredProjectId } : {}),
        clientEmail,
        privateKey,
      }),
      ...(configuredProjectId ? { projectId: configuredProjectId } : {}),
    });
  }

  // Scenario 3: Default application credentials o build-time senza credenziali server
  if (!configuredProjectId && process.env.NODE_ENV !== "test") {
    console.warn(
      "[Firebase Admin] Nessun FIREBASE_PROJECT_ID configurato: usare .env.local o variabili Vercel."
    );
  }
  return initializeApp(configuredProjectId ? { projectId: configuredProjectId } : undefined);
}

export const adminApp: App = getFirebaseAdminApp();
export const adminDb: Firestore = getFirestore(adminApp);
export const adminAuth: Auth = getAuth(adminApp);
export const adminMessaging: Messaging = getMessaging(adminApp);
export { FieldValue as AdminFieldValue, Timestamp as AdminTimestamp };
