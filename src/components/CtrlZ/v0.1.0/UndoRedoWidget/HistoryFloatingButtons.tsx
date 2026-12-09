import React from 'react';
import { Undo2, Redo2 } from 'lucide-react';
import styles from './HistoryFloatingButtons.module.css';

interface HistoryFloatingButtonsProps {
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

/**
 * A floating UI widget containing premium glassmorphic Undo/Redo action buttons
 * with automated tooltip triggers and interactive scales.
 */
export function HistoryFloatingButtons({
  undo,
  redo,
  canUndo,
  canRedo,
}: HistoryFloatingButtonsProps) {
  const hasUndo = canUndo();
  const hasRedo = canRedo();

  // Hide the floating widget entirely if no action is undoable or redoable yet
  if (!hasUndo && !hasRedo) {
    return null;
  }

  return (
    <div className={styles.container}>
      <button
        onClick={undo}
        disabled={!hasUndo}
        className={styles.button}
        data-tooltip="Annuler (Ctrl+Z)"
        aria-label="Annuler la dernière action"
      >
        <Undo2 size={18} />
      </button>
      <button
        onClick={redo}
        disabled={!hasRedo}
        className={styles.button}
        data-tooltip="Rétablir (Ctrl+Y)"
        aria-label="Rétablir la dernière action"
      >
        <Redo2 size={18} />
      </button>
    </div>
  );
}

export default HistoryFloatingButtons;
