import { useRef, useCallback, useEffect } from "react";

export interface BackdropDismissHandlers {
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseUp: (e: React.MouseEvent) => void;
}

/**
 * Hook to handle backdrop dismiss safely.
 * Ensures the modal is closed ONLY when both mousedown AND mouseup
 * originate directly on the backdrop container itself (e.target === e.currentTarget).
 * This completely prevents accidental closures caused by text selections or
 * mouse drags that originate inside modal cards and release outside.
 */
export function useBackdropDismiss(
  onClose: (() => void) | undefined | null,
  options?: { enableEscape?: boolean }
): BackdropDismissHandlers {
  const isMouseDownOnBackdrop = useRef(false);
  const enableEscape = options?.enableEscape ?? true;

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      isMouseDownOnBackdrop.current = true;
    } else {
      isMouseDownOnBackdrop.current = false;
    }
  }, []);

  const onMouseUp = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget && isMouseDownOnBackdrop.current) {
      if (onClose) {
        onClose();
      }
    }
    isMouseDownOnBackdrop.current = false;
  }, [onClose]);

  useEffect(() => {
    if (!enableEscape || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enableEscape, onClose]);

  return {
    onMouseDown,
    onMouseUp,
  };
}
