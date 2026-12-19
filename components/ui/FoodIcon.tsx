"use client";

import React from "react";
import Image from "next/image";
import { resolveFoodIconAsset } from "@/lib/utils/foodIcons";

interface FoodIconProps {
  /** ID canonico (`iconito:*`, `fluent:*`) o vecchia emoji Unicode (convertita automaticamente in SVG). */
  icon?: string | null;
  /** Dimensione in pixel (larghezza e altezza). Default: 24. */
  size?: number;
  className?: string;
  /** Testo alternativo accessibile; lasciare vuoto quando l'icona è decorativa accanto al nome prodotto. */
  alt?: string;
}

/**
 * Renderizza l'icona vettoriale locale (Iconito Food + Fluent Emoji Flat) con fallback sicuro
 * per eventuali emoji personalizzate non mappate.
 */
export function FoodIcon({
  icon,
  size = 24,
  className = "",
  alt = "",
}: FoodIconProps) {
  const asset = resolveFoodIconAsset(icon);

  if (asset.type === "svg") {
    return (
      <Image
        src={asset.src}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        draggable={false}
        aria-hidden={alt === "" ? true : undefined}
        className={`inline-block shrink-0 object-contain select-none ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt === "" ? true : undefined}
      className={`inline-flex items-center justify-center shrink-0 leading-none select-none ${className}`}
      style={{ fontSize: Math.max(12, Math.round(size * 0.85)), width: size, height: size }}
    >
      {asset.value}
    </span>
  );
}
