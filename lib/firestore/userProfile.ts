import { auth, db } from "../firebase";
import { doc, getDoc, updateDoc, setDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import type {
  UserProfile,
  UserNotificationPreferences,
  SortCriteria,
} from "../../types/firestore/userProfileType";

export const DEFAULT_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
  enabled: true,
  notifyOnExpiryDays: 2,
  notifyOpenedProducts: true,
  notifyLowStock: false,
  preferredHour: 8,
};

export interface ClientMcpTokenStatus {
  hasToken: boolean;
  tokenPrefix: string | null;
  createdAt: string | null;
}

async function callMcpTokenApi<T>(method: "GET" | "POST" | "DELETE"): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Devi effettuare l'accesso per gestire il token MCP.");
  }

  const idToken = await user.getIdToken();
  const res = await fetch("/api/v1/mcp/token", {
    method,
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  const payload = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { message?: string } }
    | null;

  if (!res.ok || !payload || !payload.ok) {
    const message =
      payload && "error" in payload && payload.error?.message
        ? payload.error.message
        : `Errore gestione token MCP (${res.status}).`;
    throw new Error(message);
  }

  return payload.data;
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const userRef = doc(db, "users", userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

/**
 * Legge solo lo stato del token MCP (senza esporre mai il token in chiaro).
 */
export async function getUserMcpTokenStatus(): Promise<ClientMcpTokenStatus> {
  return callMcpTokenApi<ClientMcpTokenStatus>("GET");
}

/**
 * Rigenera il token MCP lato server (salva solo hash SHA-256) e restituisce il valore in chiaro UNA sola volta.
 */
export async function rotateUserMcpToken(_userId?: string): Promise<string> {
  void _userId;
  const data = await callMcpTokenApi<{ token: string; tokenPrefix: string; createdAt: string }>(
    "POST"
  );
  return data.token;
}

/**
 * Revoca il token MCP lato server.
 */
export async function revokeUserMcpToken(_userId?: string): Promise<void> {
  void _userId;
  await callMcpTokenApi<{ revoked: boolean }>("DELETE");
}

export async function registerFcmToken(userId: string, token: string): Promise<void> {
  if (!userId || !token) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { fcmTokens: arrayUnion(token) }, { merge: true });
}

export async function unregisterFcmToken(userId: string, token: string): Promise<void> {
  if (!userId || !token) return;
  const userRef = doc(db, "users", userId);
  await updateDoc(userRef, { fcmTokens: arrayRemove(token) });
}

export async function updateNotificationPreferences(
  userId: string,
  preferences: Partial<UserNotificationPreferences>
): Promise<void> {
  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { notificationPreferences: preferences }, { merge: true });
}

export interface AppNavScreen {
  id: string;
  name: string;
  href: string;
  description: string;
  iconName: "Refrigerator" | "ShoppingCart" | "ChefHat" | "CalendarDays" | "Trash2" | "Settings";
}

export const ALL_APP_SCREENS: AppNavScreen[] = [
  {
    id: "inventario",
    name: "Dispensa",
    href: "/inventario",
    description: "Dispensa, scadenze e prodotti nel freezer",
    iconName: "Refrigerator",
  },
  {
    id: "spesa",
    name: "Spesa",
    href: "/lista-della-spesa",
    description: "Lista della spesa collaborativa e check-out",
    iconName: "ShoppingCart",
  },
  {
    id: "piano-settimanale",
    name: "Pasti",
    href: "/piano-settimanale",
    description: "Pianificazione pasti settimanale (Colazione, Pranzo, Merenda, Cena)",
    iconName: "CalendarDays",
  },
  {
    id: "ricettario",
    name: "Ricettario",
    href: "/ricettario",
    description: "Ricette salvate, idee anti-spreco e Chef AI",
    iconName: "ChefHat",
  },
  {
    id: "spreco",
    name: "Spreco",
    href: "/spreco",
    description: "Metriche, statistiche e storico degli sprechi",
    iconName: "Trash2",
  },
];

export const DEFAULT_NAV_TABS: string[] = [
  "inventario",
  "spesa",
  "piano-settimanale",
  "ricettario",
  "spreco",
];
export const DEFAULT_DESKTOP_NAV_TABS: string[] = [
  "inventario",
  "spesa",
  "piano-settimanale",
  "ricettario",
  "spreco",
];

export async function updateNavTabsPreferences(userId: string, tabs: string[]): Promise<void> {
  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { userProfileNavTabs: tabs }, { merge: true });
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("user_nav_tabs", JSON.stringify(tabs));
      window.dispatchEvent(new CustomEvent("nav-tabs-updated", { detail: { tabs } }));
    } catch {}
  }
}

export async function updateDesktopNavTabsPreferences(
  userId: string,
  tabs: string[]
): Promise<void> {
  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { userProfileDesktopNavTabs: tabs }, { merge: true });
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("user_desktop_nav_tabs", JSON.stringify(tabs));
      window.dispatchEvent(new CustomEvent("desktop-nav-tabs-updated", { detail: { tabs } }));
    } catch {}
  }
}

export async function updateBothNavTabsPreferences(
  userId: string,
  mobileTabs: string[],
  desktopTabs: string[]
): Promise<void> {
  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(
    userRef,
    {
      userProfileNavTabs: mobileTabs,
      userProfileDesktopNavTabs: desktopTabs,
    },
    { merge: true }
  );

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("user_nav_tabs", JSON.stringify(mobileTabs));
      localStorage.setItem("user_desktop_nav_tabs", JSON.stringify(desktopTabs));
      window.dispatchEvent(new CustomEvent("nav-tabs-updated", { detail: { tabs: mobileTabs } }));
      window.dispatchEvent(
        new CustomEvent("desktop-nav-tabs-updated", { detail: { tabs: desktopTabs } })
      );
    } catch {}
  }
}

export const STORAGE_KEY_FOOD_WASTE_TELEMETRY = "food_waste_telemetry_enabled";

export async function updateFoodWasteTelemetryPreference(
  userId: string,
  enabled: boolean
): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_FOOD_WASTE_TELEMETRY, String(enabled));
      window.dispatchEvent(
        new CustomEvent("food-waste-telemetry-changed", { detail: { enabled } })
      );
    } catch {}
  }

  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { foodWasteTelemetryEnabled: enabled }, { merge: true });
}

export const STORAGE_KEY_INVENTORY_SORT = "inventory_sort_criteria";

export async function updateInventorySortPreference(
  userId: string,
  sort: SortCriteria
): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_INVENTORY_SORT, sort);
      window.dispatchEvent(new CustomEvent("inventory-sort-changed", { detail: { sort } }));
    } catch {}
  }

  if (!userId) return;
  const userRef = doc(db, "users", userId);
  await setDoc(userRef, { inventorySortCriteria: sort }, { merge: true });
}

export async function syncUserProfileData(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<void> {
  if (!user?.uid) return;
  try {
    const userRef = doc(db, "users", user.uid);
    const profileData: Partial<UserProfile> = {
      userId: user.uid,
      userEmail: user.email ?? "",
      ...(user.displayName ? { userProfileName: user.displayName } : {}),
      ...(user.photoURL ? { userProfilePhotoURL: user.photoURL } : {}),
    };
    await setDoc(userRef, profileData, { merge: true });
  } catch (err) {
    console.warn("[UserProfile] Avviso sincronizzazione profilo utente:", err);
  }
}
