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

  // Fallback contenimento scroll per iOS/Safari (dove overscroll-behavior su container non scrollabili
  // non è ancora supportato), senza toccare overflow/position su html/body.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;

    let lastX = 0;
    let lastY = 0;

    const getTargetElement = (target: EventTarget | null): Element | null => {
      if (target instanceof Element) return target;
      if (target instanceof Node) return target.parentElement;
      return null;
    };

    const findScrollableParent = (
      target: EventTarget | null,
      axis: "y" | "x"
    ): HTMLElement | null => {
      let node = getTargetElement(target);
      while (node && node !== dialog) {
        if (node instanceof HTMLElement) {
          const style = window.getComputedStyle(node);
          const overflow = axis === "y" ? style.overflowY : style.overflowX;
          const canScroll =
            overflow === "auto" || overflow === "scroll" || overflow === "overlay";
          if (
            canScroll &&
            (axis === "y"
              ? node.scrollHeight > node.clientHeight + 1
              : node.scrollWidth > node.clientWidth + 1)
          ) {
            return node;
          }
        }
        node = node.parentElement;
      }
      return null;
    };

    const isInsideAnotherOpenDialog = (target: EventTarget | null): boolean => {
      const el = getTargetElement(target);
      const closestDialog = el?.closest("dialog[open]");
      return Boolean(closestDialog && closestDialog !== dialog);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      lastX = e.touches[0].clientX;
      lastY = e.touches[0].clientY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!dialog.open || e.touches.length !== 1) return;
      if (isInsideAnotherOpenDialog(e.target)) return;

      const targetEl = getTargetElement(e.target);
      if (targetEl instanceof HTMLInputElement && targetEl.type === "range") {
        return;
      }

      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const dx = currentX - lastX;
      const dy = currentY - lastY;
      lastX = currentX;
      lastY = currentY;

      // Tocco sul backdrop o fuori dal pannello della modale: blocca sempre lo scorrimento sottostante
      if (!targetEl || !dialog.contains(targetEl)) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const scrollableX = findScrollableParent(targetEl, "x");
      if (scrollableX && Math.abs(dx) > Math.abs(dy)) {
        const atLeft = scrollableX.scrollLeft <= 0 && dx > 0;
        const atRight =
          scrollableX.scrollLeft + scrollableX.clientWidth >= scrollableX.scrollWidth - 1 &&
          dx < 0;
        if ((atLeft || atRight) && e.cancelable) {
          e.preventDefault();
        }
        return;
      }

      const scrollableY = findScrollableParent(targetEl, "y");
      if (!scrollableY) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const atTop = scrollableY.scrollTop <= 0 && dy > 0;
      const atBottom =
        scrollableY.scrollTop + scrollableY.clientHeight >= scrollableY.scrollHeight - 1 &&
        dy < 0;

      if ((atTop || atBottom) && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!dialog.open) return;
      if (isInsideAnotherOpenDialog(e.target)) return;

      const targetEl = getTargetElement(e.target);
      if (!targetEl || !dialog.contains(targetEl)) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const scrollableX = findScrollableParent(targetEl, "x");
        if (!scrollableX) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        const atLeft = scrollableX.scrollLeft <= 0 && e.deltaX < 0;
        const atRight =
          scrollableX.scrollLeft + scrollableX.clientWidth >= scrollableX.scrollWidth - 1 &&
          e.deltaX > 0;
        if ((atLeft || atRight) && e.cancelable) {
          e.preventDefault();
        }
        return;
      }

      const scrollableY = findScrollableParent(targetEl, "y");
      if (!scrollableY) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const atTop = scrollableY.scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        scrollableY.scrollTop + scrollableY.clientHeight >= scrollableY.scrollHeight - 1 &&
        e.deltaY > 0;

      if ((atTop || atBottom) && e.cancelable) {
        e.preventDefault();
      }
    };

    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("wheel", handleWheel);
    };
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
