import { useRef, useCallback, useState } from 'react';

/**
 * A generic hook to manage local state undo/redo history using snapshots.
 */
export function useHistory<T>(
  currentState: T,
  setState: (newState: T) => void,
  maxSize: number = 50
) {
  const undoStack = useRef<T[]>([]);
  const redoStack = useRef<T[]>([]);
  const lastSavedState = useRef<T>(currentState);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const [, setVersion] = useState(0);

  // Initialize or reset the history with a new starting point
  const resetHistory = useCallback((initialState: T) => {
    undoStack.current = [];
    redoStack.current = [];
    lastSavedState.current = JSON.parse(JSON.stringify(initialState));
    setVersion(v => v + 1);
  }, []);

  // Save the state to the undo stack
  const pushState = useCallback((nextState: T, immediate = true) => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }

    const save = () => {
      // Avoid duplicate saves if state hasn't changed
      if (JSON.stringify(lastSavedState.current) === JSON.stringify(nextState)) {
        return;
      }
      
      undoStack.current.push(JSON.parse(JSON.stringify(lastSavedState.current)));
      if (undoStack.current.length > maxSize) {
        undoStack.current.shift();
      }
      redoStack.current = []; // Clear redo on new actions
      lastSavedState.current = JSON.parse(JSON.stringify(nextState));
      setVersion(v => v + 1);
    };

    if (immediate) {
      save();
    } else {
      debounceTimer.current = setTimeout(() => {
        save();
      }, 500); // 500ms debounce for quick inputs (e.g., typing)
    }
  }, [maxSize]);

  const undo = useCallback(() => {
    if (undoStack.current.length === 0) return;

    // Save current state to redo stack
    redoStack.current.push(JSON.parse(JSON.stringify(currentState)));
    if (redoStack.current.length > maxSize) {
      redoStack.current.shift();
    }

    const previousState = undoStack.current.pop()!;
    lastSavedState.current = JSON.parse(JSON.stringify(previousState));
    setVersion(v => v + 1);
    setState(previousState);
  }, [currentState, setState, maxSize]);

  const redo = useCallback(() => {
    if (redoStack.current.length === 0) return;

    // Save current state to undo stack
    undoStack.current.push(JSON.parse(JSON.stringify(currentState)));
    if (undoStack.current.length > maxSize) {
      undoStack.current.shift();
    }

    const nextState = redoStack.current.pop()!;
    lastSavedState.current = JSON.parse(JSON.stringify(nextState));
    setVersion(v => v + 1);
    setState(nextState);
  }, [currentState, setState, maxSize]);

  const canUndo = useCallback(() => undoStack.current.length > 0, []);
  const canRedo = useCallback(() => redoStack.current.length > 0, []);

  return {
    pushState,
    undo,
    redo,
    resetHistory,
    canUndo,
    canRedo,
  };
}
