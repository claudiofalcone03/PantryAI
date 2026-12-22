// Barrel export compatibile con `genkit start`, import esistenti e test suite
export {
  ai,
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  getThinkingConfig,
  isRetryableAiError,
  safeAiGenerate,
  type SafeAiGenerateOptions,
} from "./client";

export { extractJsonFromResponse } from "./json";

export {
  AnalyzeImageInputSchema,
  AnalyzeImageOutputSchema,
  analyzeImageProductsFlow,
} from "./flows/vision";

export {
  VoiceDictationInputSchema,
  voiceDictationParserFlow,
} from "./flows/voice";

export {
  RecipeExpirationInputSchema,
  recipeExpirationFlow,
  RecipeFromIngredientsInputSchema,
  recipeFromIngredientsFlow,
  RecipeChatbotInputSchema,
  recipeChatbotFlow,
  ExtractStructuredRecipeInputSchema,
  ExtractStructuredRecipeOutputSchema,
  extractStructuredRecipeFlow,
  GenerateMealInstructionsInputSchema,
  generateMealInstructionsFlow,
} from "./flows/recipes";

export {
  AntiWasteWeeklyPlanInputSchema,
  antiWasteWeeklyPlanFlow,
  SingleMealSuggestionInputSchema,
  singleMealSuggestionFlow,
} from "./flows/mealPlan";

export {
  PantryCopilotInputSchema,
  pantryCopilotFlow,
  DetectMemoryPrinciplesInputSchema,
  detectMemoryPrinciplesFlow,
  MemorySpecialistInputSchema,
  memorySpecialistFlow,
} from "./flows/copilot";

export { GENKIT_FLOWS_MANIFEST } from "./manifest";

export type {
  DetectedProductItem,
  VoiceActionType,
  ExistingPantryProduct,
  ParsedVoiceItem,
  VoiceParsingResult,
  AIPerDayMealSlot,
  AIMealPlanResponse,
  PantryCopilotContext,
  PantryCopilotResult,
  DetectedMemoryFact,
  GenkitFlowMetadata,
} from "./types";
