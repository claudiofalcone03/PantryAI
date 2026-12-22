import { addMonthsClamped, diffCalendarDays, toValidDate, type DateLike } from "./dates";

export interface ExpiryProductLike {
  productQuantity?: number | null;
  isFrozen?: boolean | null;
  productFrozenAt?: DateLike;
  productFrozenExpiryAt?: DateLike;
  frozenMonthsDuration?: number | null;
  productOpenedExpiryAt?: DateLike;
  expiryDateProduct?: DateLike;
}

export type ConsumptionResolution = "consumed" | "rescued" | "wasted";

export interface ZeroQuantityResetPatch {
  productQuantity: 0;
  expiryDateProduct: null;
  productOpenedAt: null;
  productOpenedExpiryAt: null;
  isOpened: false;
  isFrozen: false;
  productFrozenAt: null;
  productFrozenExpiryAt: null;
  originalExpiryDateBeforeFreeze: null;
}

/**
 * Calcola la data di scadenza effettiva di un prodotto:
 * - quantità <= 0 -> null
 * - congelato -> productFrozenExpiryAt o fallback addMonthsClamped(productFrozenAt, frozenMonthsDuration || 3)
 * - altrimenti -> min(productOpenedExpiryAt, expiryDateProduct)
 */
export function getEffectiveExpiryDate(product: ExpiryProductLike): Date | null {
  if ((product.productQuantity ?? 0) <= 0) {
    return null;
  }

  if (product.isFrozen) {
    const frozenExpiry = toValidDate(product.productFrozenExpiryAt);
    if (frozenExpiry) return frozenExpiry;

    const frozenAt = toValidDate(product.productFrozenAt);
    if (frozenAt) {
      const fallbackMonths =
        typeof product.frozenMonthsDuration === "number" && product.frozenMonthsDuration > 0
          ? product.frozenMonthsDuration
          : 3;
      return addMonthsClamped(frozenAt, fallbackMonths);
    }
  }

  const openedExpiry = toValidDate(product.productOpenedExpiryAt);
  const productExpiry = toValidDate(product.expiryDateProduct);

  if (openedExpiry && productExpiry) {
    return openedExpiry.getTime() < productExpiry.getTime() ? openedExpiry : productExpiry;
  }

  return openedExpiry || productExpiry || null;
}

/**
 * Classifica l'esito del consumo di un prodotto:
 * - ritorna "rescued" solo se requestedResolution === "consumed" (o "auto") e diffDays >= 0 && diffDays <= 3
 * - non classifica mai un prodotto già scaduto (diffDays < 0) come "rescued"
 */
export function classifyConsumptionResolution(
  product: ExpiryProductLike,
  requestedResolution: ConsumptionResolution | "auto",
  now: Date = new Date()
): ConsumptionResolution {
  if (requestedResolution === "wasted") return "wasted";
  if (requestedResolution === "rescued") return "rescued";

  const effectiveExpiry = getEffectiveExpiryDate(product);
  if (!effectiveExpiry) return "consumed";

  const diffDays = diffCalendarDays(effectiveExpiry, now);

  if (requestedResolution === "auto") {
    if (diffDays < 0) return "wasted";
    if (diffDays <= 3) return "rescued";
    return "consumed";
  }

  // requestedResolution === "consumed"
  if (diffDays >= 0 && diffDays <= 3) {
    return "rescued";
  }

  return "consumed";
}

/**
 * Restituisce la patch canonica di azzeramento quando la quantità di un prodotto scende a <= 0.
 */
export function buildZeroQuantityResetPatch(): ZeroQuantityResetPatch {
  return {
    productQuantity: 0,
    expiryDateProduct: null,
    productOpenedAt: null,
    productOpenedExpiryAt: null,
    isOpened: false,
    isFrozen: false,
    productFrozenAt: null,
    productFrozenExpiryAt: null,
    originalExpiryDateBeforeFreeze: null,
  };
}
