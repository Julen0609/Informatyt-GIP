import { useEffect } from 'react';

interface HistoryShortcutsProps {
  undo: () => void;
  redo: () => void;
  enabled?: boolean;
}

/**
 * A headless component that listens to keyboard events globally (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z)
 * and triggers the appropriate history callbacks.
 */
export function HistoryShortcuts({ undo, redo, enabled = true }: HistoryShortcutsProps) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // Skip intercepting when typing in inputs/textareas to let the browser handle native text undo/redo
      const isEditable =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable;

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();

        if (key === 'z') {
          if (e.shiftKey) {
            // Ctrl+Shift+Z (Redo)
            e.preventDefault();
            redo();
          } else if (!isEditable) {
            // Ctrl+Z (Undo)
            e.preventDefault();
            undo();
          }
        } else if (key === 'y') {
          // Ctrl+Y (Redo)
          if (!isEditable) {
            e.preventDefault();
            redo();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, enabled]);

  return null;
}
export default HistoryShortcuts;
