# 📊 PantryAI — Data Models & Firestore Schemas

This document provides the authoritative reference for all database schemas, TypeScript interfaces, expiration calculation algorithms, and offline IndexedDB structures in PantryAI.

---

## 1. Cloud Firestore Collection Hierarchy

PantryAI organizes data within Google Cloud Firestore (`(default)` database, location `nam5`):

```
Cloud Firestore Root
│
├── /users/{userId}                           [UserProfile]
│   ├── /recipes/{recipeId}                   [Recipe: Personal recipes]
│   ├── /mealPlans/{weekId}                   [WeeklyMealPlan: e.g. "2026-W41"]
│   ├── /pantryChats/{pantryId}/messages/{id} [AssistantChatMessage]
│   └── /memoryFacts/{factId}                 [AtomicMemoryPrinciple: AI memory]
│
├── /pantries/{pantryId}                      [Pantry]
│   ├── /sharedRecipes/{recipeId}             [Recipe: Shared recipes]
│   └── /history/{logId}                      [ProductHistoryLog: Waste audit log]
│
├── /products/{productId}                     [Product: Inventory items]
│
├── /shoppingListItems/{itemId}               [ShoppingListItem: Shopping list]
│
└── /mcpTokens/{tokenHash}                    [Server-only SHA-256 MCP token records]
```

---

## 2. Document Schemas & TypeScript Types

### 2.1 User Profile (`/users/{userId}`)
**File**: `types/firestore/userProfileType.ts`

```typescript
export interface UserProfile {
  userId: string;                                // Matches Firebase Auth UID
  userEmail: string;
  userProfileName?: string;
  userProfilePhotoURL?: string;
  userProfilePantryIds?: string[];               // Pantries user belongs to
  userProfileCurrentPantryId?: string | null;    // Currently selected active pantry
  mcpToken?: string | null;                      // @deprecated legacy plaintext (migrated to mcpTokens/{tokenHash})
  mcpTokenPrefix?: string | null;                // Non-sensitive display prefix
  mcpTokenCreatedAt?: Timestamp | null;
  fcmTokens?: string[] | null;                   // FCM device registration tokens
  notificationPreferences?: UserNotificationPreferences;
  userProfileNavTabs?: string[] | null;          // Customized mobile bottom navigation tabs
  userProfileDesktopNavTabs?: string[] | null;   // Customized desktop sidebar navigation tabs
  foodWasteTelemetryEnabled?: boolean | null;    // Opt-in for CO2 & waste analytics
  inventorySortCriteria?: SortCriteria;          // Default sort (e.g. "expiry_asc", "az")
  dietaryPreferences?: UserDietaryPreferences;   // Regime (mediterranean, vegan, celiac, etc.)
  memoryFactsCount?: number | null;              // Count of active AI memory principles
}
```

### 2.2 Atomic AI Memory Principle (`/users/{userId}/memoryFacts/{factId}`)
**File**: `types/firestore/userMemoryType.ts`

```typescript
export interface AtomicMemoryPrinciple {
  id: string;
  text: string;                                  // Atomic statement (1-1000 chars, e.g. "Non gradisce l'aglio crudo")
  category: "diet" | "taste_dislike" | "taste_preference" | "cooking_habit" | "household" | "other";
  source: "learned" | "user";                    // Discovered by Copilot or entered by user
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
```

### 2.3 Pantry (`/pantries/{pantryId}`)
**File**: `types/firestore/pantryType.ts`

```typescript
export interface Pantry {
  pantryId: string;
  pantryName: string;                            // 1-100 chars
  pantryOwnerId: string;                         // UID of creator
  pantryCreatedAt: Timestamp;
  pantryUpdatedAt?: Timestamp;
  pantryInviteCode?: string;                     // 6 uppercase alphanumeric chars
  pantryCategories?: string[];                   // Default: Latticini, Carne, Pesce, Frutta, Verdura, Bevande, Dolci, Snack, Pasta, Surgelati, Altro
  pantryCategoryIcons?: Record<string, string>;  // Custom emoji mappings
  pantryMembers?: PantryMember[];                // Member access array
  pantryMemberIds?: string[];                    // Flat UID array for rules & array-contains queries
}

export interface PantryMember {
  memberId: string;
  memberRole: "owner" | "editor";
  memberJoinedAtPantry: Timestamp;
  memberName?: string;
}
```

### 2.4 Product / Inventory Item (`/products/{productId}`)
**File**: `types/firestore/productType.ts`

```typescript
export interface Product {
  productId: string;
  productName: string;                           // 1-200 chars
  productCategory?: string;
  productQuantity: number;
  productUnitOfMeasure?: string;                 // pz, kg, g, l, ml, conf, etc.
  expiryDateProduct?: Timestamp | null;          // Packaging expiration date
  productBarcode?: string | null;
  productOpenedAt?: Timestamp | null;            // When package was unsealed
  productOpenedExpiryAt?: Timestamp | null;      // Computed expiration post-opening
  isOpened?: boolean | null;                     // Explicit opened flag (reset at qty <= 0)
  shelfLifeDays?: number | null;                 // Expected duration after unsealing
  isFrozen?: boolean | null;                     // In freezer flag
  productFrozenAt?: Timestamp | null;            // Date moved to freezer
  productFrozenExpiryAt?: Timestamp | null;      // Expiration date in freezer
  originalExpiryDateBeforeFreeze?: Timestamp | null; // Stored packaging expiry before freezing
  frozenMonthsDuration?: number | null;          // Months product can stay frozen (default 3)
  addToShoppingList: boolean;                    // Active cart flag
  productPantryId: string;                       // Foreign key to Pantry
  productShoppingListItemId?: string | null;     // Link to corresponding ShoppingListItem
  carbonFootprint?: number | null;               // CO2 calculation based on Agribalyse
  productIcon?: string | null;                   // Custom emoji/icon
  productCreatedAt: Timestamp;
  productUpdatedAt?: Timestamp;
}
```

### 2.5 Shopping List Item (`/shoppingListItems/{itemId}`)
**File**: `types/firestore/shoppingListItemType.ts`

```typescript
export interface ShoppingListItem {
  listItemId: string;
  listItemPantryId: string;
  listItemName: string;
  listItemProductId?: string;                    // Foreign key to inventory Product
  listItemStatus: "toBuy" | "reserved" | "purchased";
  listItemReservedBy?: string;
  listItemReservedAt?: Timestamp | null;
  listItemPurchasedBy?: string;
  listItemPurchasedAt?: Timestamp | null;
  listItemNote?: string;
  listItemCreatedAt: Timestamp;
  listItemUpdatedAt?: Timestamp;
}
```

### 2.6 Product History Audit Log (`/pantries/{pantryId}/history/{logId}`)
**File**: `types/firestore/productHistoryType.ts`

```typescript
export interface ProductHistoryLog {
  logId: string;
  pantryId: string;
  productId?: string;
  productName: string;
  productCategory?: string;
  quantityHistory: number;
  resolvedAt: Timestamp;
  resolution: "consumed" | "rescued" | "wasted";
  carbonFootprint?: number | null;
}
```

### 2.7 Weekly Meal Plan (`/users/{userId}/mealPlans/{weekId}`)
**File**: `types/firestore/mealPlanType.ts`

```typescript
export interface WeeklyMealPlan {
  weekId: string;                                // ISO week format (e.g. "2026-W41")
  userId: string;
  startDate: string;                             // Monday date (YYYY-MM-DD)
  endDate: string;                               // Sunday date (YYYY-MM-DD)
  days: Record<string, DayMealPlan>;             // Keyed by YYYY-MM-DD
}

export interface DayMealPlan {
  date: string;
  dayName: string;                               // Lunedì, Martedì, etc.
  slots: {
    colazione?: MealSlotItem[];
    pranzo?: MealSlotItem[];
    merenda?: MealSlotItem[];
    cena?: MealSlotItem[];
  };
}
```

---

## 3. Expiration Computation & Business Rules

PantryAI implements a rigorous expiration calculation algorithm across regular, opened, and frozen items in `lib/firestore/products.ts`:

### 3.1 Effective Expiry Date Formula (`getEffectiveExpiryDate`)
The effective expiration date is derived via the following logic:
1. **If Frozen (`isFrozen === true`)**:
   - Uses `productFrozenExpiryAt`.
   - If not explicitly set, calculates `productFrozenAt + (frozenMonthsDuration || 3) months`.
2. **If Unfrozen (`isFrozen !== true`)**:
   - If the item is opened (`productOpenedExpiryAt` exists):
     - Takes the **minimum** of `productOpenedExpiryAt` and packaging expiry `expiryDateProduct`.
     - Formula: `effectiveExpiry = min(productOpenedExpiryAt, expiryDateProduct)`.
   - If unopened: uses `expiryDateProduct`.

### 3.2 Opening a Product (`openProduct`)
When a user opens an item:
- Sets `productOpenedAt = new Date()`.
- Calculates `productOpenedExpiryAt = productOpenedAt + (shelfLifeDays * 24 * 60 * 60 * 1000)`.
- Recomputes the effective expiration.

### 3.3 Freezing & Thawing Lifecycle
- **Freezing (`freezeProduct`)**:
  - Saves current packaging expiry to `originalExpiryDateBeforeFreeze`.
  - Sets `isFrozen = true`, `productFrozenAt = new Date()`.
  - Calculates `productFrozenExpiryAt = productFrozenAt + frozenMonthsDuration (default 3 months)`.
- **Thawing (`unfreezeProduct`)**:
  - Sets `isFrozen = false`.
  - Restores `expiryDateProduct = originalExpiryDateBeforeFreeze` (or sets a 48-hour immediate consumption window if packaging date has passed).

### 3.4 Waste Telemetry: Rescued vs. Wasted
When an item is consumed (`consumeProduct`):
- If `diffDays = (effectiveExpiry - now) in days`:
  - If `diffDays >= 0 && diffDays <= 3` (product was within 3 days of expiring), the resolution is automatically upgraded from `'consumed'` to **`'rescued'`**.
  - If user explicitly marks product as discarded, the resolution is logged as **`'wasted'`**.
- The event is logged in `pantries/{pantryId}/history/{logId}` with Agribalyse carbon footprint calculations.

---

## 4. Bi-Directional Shopping List Binding

The inventory and shopping list are bidirectionally synchronized:

1. **Adding to Shopping List**:
   - NLP matcher (`findPantryMatch`) checks for an existing product with fuzzy name matching.
   - If a match exists: Sets `addToShoppingList = true` and links `productShoppingListItemId`.
   - If no match exists: Creates a placeholder `Product` with `quantity = 0` and `addToShoppingList = true`, then creates the `ShoppingListItem`.
2. **Checking Out / Purchasing**:
   - Marking items as `purchased` in the shopping list updates or increments the corresponding `Product` quantity in inventory.
   - Resets `addToShoppingList = false`.

---

## 5. Offline Storage: Firestore Native Persistence

PantryAI uses **Firestore `persistentLocalCache`** (single-layer multi-tab IndexedDB cache managed directly by the Firebase SDK). The legacy custom `PantryAIOfflineDB` and `lib/offline/syncManager.ts` have been removed to eliminate split-brain conflicts.

Date utilities (`lib/domain/dates.ts`) enforce local-noon parsing for `YYYY-MM-DD`, DST-safe `diffCalendarDays`, `addMonthsClamped`, and ISO Thursday-year `getIsoWeekInfo`. Zero-quantity resets use `buildZeroQuantityResetPatch()`.
