import type { Timestamp } from "firebase/firestore";

import type { PantryMember } from "./pantryMemberType";

//Tipo dispensa
export interface Pantry {
  pantryId?: string;
  pantryName: string;
  pantryOwnerId: string;
  pantryCreatedAt: Timestamp;
  pantryUpdatedAt?: Timestamp;
  pantryMembers?: PantryMember[];
  pantryMemberIds?: string[]; // Array denormalizzato di memberId per query & Security Rules O(1)
  pantryInviteCode?: string;
  pantryCategories?: string[]; //categorie nella dispensa
  pantryCategoryIcons?: Record<string, string>; //mappa opzionale icona/emoji per categoria (es. { "Latticini": "🧀" })
}

export const DEFAULT_PANTRY_CATEGORIES = [
  "Latticini", "Carne", "Pesce", "Frutta", "Verdura", "Bevande", "Dolci", "Snack", "Pasta", "Surgelati",
  "Altro"
];
