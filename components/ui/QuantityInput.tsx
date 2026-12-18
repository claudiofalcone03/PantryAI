"use client";

import React, { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";

interface QuantityInputProps {
  id?: string;
  name?: string;
  label?: string;
  labelClassName?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  withStepper?: boolean;
  disabled?: boolean;
}

/**
 * Input numerico per quantità privo del bug dello zero iniziale ("01" -> "011"):
 * gestisce il testo libero durante la digitazione (permettendo campo vuoto) e
 * normalizza al valore minimo solo su blur.
 */
export function QuantityInput({
  id,
  name = "quantity",
  label,
  labelClassName = "block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5",
  value,
  onChange,
  min = 0,
  max = 999,
  withStepper = true,
  disabled = false,
}: QuantityInputProps) {
  const autoId = useId();
  const inputId = id || autoId;

  // Draft testuale attivo solo mentre l'utente sta digitando
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft !== null ? draft : String(value);

  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^0-9]/g, "");
    if (digitsOnly === "") {
      setDraft("");
      return;
    }

    // Rimuove eventuali zeri iniziali superflui ("011" -> "11", "00" -> "0")
    const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
    const parsed = parseInt(normalized, 10);
    if (!Number.isNaN(parsed)) {
      const capped = Math.min(max, parsed);
      setDraft(String(capped));
      onChange(capped);
    }
  };

  const handleBlur = () => {
    if (draft === null) return;
    if (draft.trim() === "") {
      onChange(min);
    } else {
      const parsed = parseInt(draft, 10);
      onChange(Number.isNaN(parsed) ? min : clamp(parsed));
    }
    setDraft(null);
  };

  const handleStep = (delta: number) => {
    const base = draft !== null && draft !== "" ? parseInt(draft, 10) : value;
    const next = clamp((Number.isNaN(base) ? min : base) + delta);
    setDraft(null);
    onChange(next);
  };

  return (
    <div>
      {label && (
        <label htmlFor={inputId} className={labelClassName}>
          {label}
        </label>
      )}
      {withStepper ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={disabled || value <= min}
            aria-label="Diminuisci quantità"
            className="h-11 w-11 shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 active:scale-95 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-all disabled:opacity-40 touch-manipulation cursor-pointer"
          >
            <Minus className="w-4 h-4 stroke-[2.4]" />
          </button>

          <input
            id={inputId}
            name={name}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            disabled={disabled}
            value={displayValue}
            onFocus={(e) => {
              setDraft(String(value));
              e.currentTarget.select();
            }}
            onChange={handleInputChange}
            onBlur={handleBlur}
            className="w-full min-w-[3.25rem] h-11 px-2 text-center font-semibold text-base rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />

          <button
            type="button"
            onClick={() => handleStep(1)}
            disabled={disabled || value >= max}
            aria-label="Aumenta quantità"
            className="h-11 w-11 shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 active:scale-95 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-all disabled:opacity-40 touch-manipulation cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.4]" />
          </button>
        </div>
      ) : (
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="done"
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          onFocus={(e) => {
            setDraft(String(value));
            e.currentTarget.select();
          }}
          onChange={handleInputChange}
          onBlur={handleBlur}
          className="w-full h-11 px-3.5 text-base rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
        />
      )}
    </div>
  );
}

interface OptionalNumericInputProps {
  id?: string;
  name?: string;
  value: number | "";
  onChange: (value: number | "") => void;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Input numerico opzionale (vuoto = non impostato) senza zeri iniziali o quirk di type="number".
 */
export function OptionalNumericInput({
  id,
  name,
  value,
  onChange,
  min = 0,
  max = 999999,
  placeholder,
  className = "w-full h-11 px-3.5 text-base rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500",
  disabled = false,
}: OptionalNumericInputProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^0-9]/g, "");
    if (digitsOnly === "") {
      onChange("");
      return;
    }
    const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
    const parsed = parseInt(normalized, 10);
    if (!Number.isNaN(parsed)) {
      onChange(Math.min(max, Math.max(min, parsed)));
    }
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="done"
      autoComplete="off"
      disabled={disabled}
      placeholder={placeholder}
      value={value === "" ? "" : String(value)}
      onChange={handleChange}
      className={className}
    />
  );
}
