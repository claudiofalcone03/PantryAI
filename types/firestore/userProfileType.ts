import type { Timestamp } from "firebase/firestore";
import type { UserDietaryPreferences } from "./userMemoryType";

export type SortCriteria =
  | "none"
  | "az"
  | "za"
  | "expiry_asc"
  | "expiry_desc"
  | "qty_desc"
  | "qty_asc"
  | "newest";

export interface UserNotificationPreferences {
  enabled: boolean;
  notifyOnExpiryDays: number; // quanti giorni prima avvisare (0 = giorno stesso, 1, 2, 3)
  notifyOpenedProducts: boolean; // se avvisare anche per prodotti aperti con shelf-life in scadenza
  notifyLowStock: boolean; // se avvisare per prodotti esauriti
  preferredHour?: number; // ora preferita di invio (default 9 = 09:00)
}

//Tipo profilo utente
export interface UserProfile {
  userId: string;
  userEmail: string;
  userProfileName?: string; //nickname dell'utente, se vuole inserirlo
  userProfilePhotoURL?: string;
  userProfileCreatedAt?: Timestamp;
  userProfilePantryIds?: string[] | null; // Array di ID delle dispense a cui l'utente appartiene, se è vuoto vuol dire che devo ancora accedere ancora ad almeno una dispensa
  userProfileCurrentPantryId?: string | null;
  /** @deprecated Usare la collection privata server-side `mcpTokens/{tokenHash}` */
  mcpToken?: string | null; // Legacy pre-migrazione v2
  mcpTokenPrefix?: string | null; // Prefisso non sensibile del token MCP attivo (es. "pantry_mcp_a1b2c3...")
  mcpTokenCreatedAt?: Timestamp | null;
  fcmTokens?: string[] | null; // Token FCM registrati dai dispositivi dell'utente
  notificationPreferences?: UserNotificationPreferences | null;
  userProfileNavTabs?: string[] | null; // Array ordinato di ID delle schermate nella navbar mobile
  userProfileDesktopNavTabs?: string[] | null; // Array ordinato di ID delle schermate nella sidebar desktop
  foodWasteTelemetryEnabled?: boolean | null; // se true (default), il decremento manuale chiede 'Mangiato/Buttato' e registra lo spreco
  inventorySortCriteria?: SortCriteria | null; // Criterio di ordinamento preferito per l'inventario salvato nel profilo
  dietaryPreferences?: UserDietaryPreferences | null; // Regime alimentare e allergie
  memoryFactsCount?: number | null; // Numero di fatti memorizzati dall'IA
}


