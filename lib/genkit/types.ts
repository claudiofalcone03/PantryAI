export interface GenkitFlowMetadata {
  id: string;
  name: string;
  category: "Vision" | "Voice" | "Chat" | "Planning" | "Recipes";
  description: string;
  model: string;
  inputDescription: string;
  outputDescription: string;
  clientSurfaces: {
    mobile: string[];
    desktop: string[];
  };
}

export interface DetectedProductItem {
  name: string;
  category: string;
  quantity: number;
  expiryDate?: string | null;
  shelfLifeDays?: number | null;
  confidence?: "high" | "medium" | "low";
}

export type VoiceActionType =
  | "create_new"
  | "update_quantity"
  | "open_item"
  | "freeze_item"
  | "unfreeze_item"
  | "consume_item"
  | "add_to_shopping_list";

export interface ExistingPantryProduct {
  id?: string;
  name: string;
  quantity: number;
  category?: string;
  isOpened?: boolean;
  isFrozen?: boolean;
  unit?: string;
}

export interface ParsedVoiceItem {
  name: string;
  quantity: number;
  category: string;
  action: VoiceActionType;
  matchedProductId?: string;
  matchedProductName?: string;
  existingQuantity?: number;
  newTotalQuantity?: number;
  monthsDuration?: number;
}

export interface VoiceParsingResult {
  rawTranscript: string;
  items?: ParsedVoiceItem[];
  success: boolean;
}

export interface AIPerDayMealSlot {
  recipeTitle: string;
  recipeIsAntiWaste: boolean;
  notes?: string;
  ingredients: { name: string; quantity?: string }[];
}

export interface AIMealPlanResponse {
  days: Record<
    string,
    {
      colazione: AIPerDayMealSlot | null;
      pranzo: AIPerDayMealSlot | null;
      merenda: AIPerDayMealSlot | null;
      cena: AIPerDayMealSlot | null;
    }
  >;
}

export interface PantryCopilotContext {
  pantryName?: string;
  categories?: string[];
  products?: {
    id: string;
    name: string;
    quantity: number;
    unit?: string;
    category?: string;
    isOpened?: boolean;
    isFrozen?: boolean;
    expiryDateStr?: string;
  }[];
  expiringProducts?: {
    id: string;
    name: string;
    quantity: number;
    expiryDateStr?: string;
  }[];
  userDietaryContext?: string;
}

export interface PantryCopilotResult {
  reply: string;
  proposedActions: import("@/types/assistant/assistantType").ProposedAction[];
  success: boolean;
}

export interface DetectedMemoryFact {
  text: string;
  category:
    | "diet"
    | "taste_dislike"
    | "taste_preference"
    | "cooking_habit"
    | "household"
    | "other";
}

export interface IdentifiedProductResult {
  productName: string;
  productCategory: string;
  success: boolean;
}

export interface PantryContextProduct {
  name: string;
  quantity: string | number;
  category?: string;
  expiryDate?: string;
  isExpiringSoon?: boolean;
}
