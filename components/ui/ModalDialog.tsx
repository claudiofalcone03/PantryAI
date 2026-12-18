"use client";

import React, { useEffect, useRef } from "react";

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  labelledBy?: string;
  ariaLabel?: string;
  maxWidthClass?: string;
  showMobileHandle?: boolean;
  children: React.ReactNode;
}

/**
 * Modale basata su <dialog> nativo HTML (top-layer, Esc/back-gesture, ripristino focus)
 * con presentazione bottom-sheet su iPhone/mobile e centrata su desktop.
 */
export function ModalDialog({
  isOpen,
  onClose,
  labelledBy,
  ariaLabel,
  maxWidthClass = "sm:max-w-md",
  showMobileHandle = true,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Fallback difensivo se già aperto
      }
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback light-dismiss per Safari (dove closedby="any" non è ancora supportato)
  const isOutsidePanel = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const panel = panelRef.current;
    if (!panel) return false;
    const r = panel.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    pressedOutsideRef.current = isOutsidePanel(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if (pressedOutsideRef.current && isOutsidePanel(e)) {
      dialogRef.current?.close();
    }
    pressedOutsideRef.current = false;
  };

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      onClose={onClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...({ closedby: "any" } as Record<string, string>)}
      className="pantry-modal open:flex fixed inset-0 w-full h-full items-end sm:items-center justify-center p-0 sm:p-4 m-0"
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200/90 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200`}
      >
        {showMobileHandle && (
          <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden shrink-0" aria-hidden="true">
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
