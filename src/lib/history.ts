/**
 * Global Transactional History Manager (Command Pattern)
 * For database and server-side state mutations with reversible actions.
 */

export interface Command {
  execute(): Promise<void>;
  undo(): Promise<void>;
  label: string;
}

type ToastNotifier = (message: string, type?: "success" | "error" | "info") => void;

class HistoryManager {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private listeners: (() => void)[] = [];
  private toastNotifier: ToastNotifier | null = null;

  setToastNotifier(notifier: ToastNotifier | null) {
    this.toastNotifier = notifier;
  }

  private notifyToast(message: string, type: "success" | "error" | "info" = "success") {
    if (this.toastNotifier) {
      this.toastNotifier(message, type);
    }
  }

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => {
      try {
        l();
      } catch (e) {
        console.error("Error in HistoryManager listener:", e);
      }
    });
  }

  /**
   * Execute an unperformed command and push it to the undo stack.
   */
  async execute(command: Command) {
    try {
      await command.execute();
      this.undoStack.push(command);
      if (this.undoStack.length > 50) this.undoStack.shift();
      this.redoStack = [];
      this.notify();
    } catch (err: any) {
      console.error("HistoryManager execute error:", err);
      this.notifyToast(`Échec de l'action : ${command.label}`, "error");
      throw err;
    }
  }

  /**
   * Register a command that was ALREADY executed by the UI caller,
   * so it can be undone via CTRL+Z without executing twice.
   */
  pushExecuted(command: Command) {
    this.undoStack.push(command);
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
    this.notify();
  }

  async undo() {
    const command = this.undoStack.pop();
    if (!command) return;

    try {
      await command.undo();
      this.redoStack.push(command);
      if (this.redoStack.length > 50) this.redoStack.shift();
      this.notifyToast(`Annulé : ${command.label}`, "info");
      this.notify();
    } catch (err: any) {
      console.error("HistoryManager undo error:", err);
      this.undoStack.push(command); // Re-queue command on failure
      this.notifyToast(`Erreur d'annulation : ${command.label}`, "error");
      this.notify();
      throw err;
    }
  }

  async redo() {
    const command = this.redoStack.pop();
    if (!command) return;

    try {
      await command.execute();
      this.undoStack.push(command);
      if (this.undoStack.length > 50) this.undoStack.shift();
      this.notifyToast(`Rétabli : ${command.label}`, "info");
      this.notify();
    } catch (err: any) {
      console.error("HistoryManager redo error:", err);
      this.redoStack.push(command); // Re-queue command on failure
      this.notifyToast(`Erreur de rétablissement : ${command.label}`, "error");
      this.notify();
      throw err;
    }
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.notify();
  }
}

export const dbHistoryManager = new HistoryManager();

import { useState, useEffect } from "react";

/**
 * React hook to bind any view or component to the global transactional history manager.
 */
export function useDbHistory() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    return dbHistoryManager.subscribe(() => {
      setVersion(v => v + 1);
    });
  }, []);

  return {
    undo: () => dbHistoryManager.undo(),
    redo: () => dbHistoryManager.redo(),
    canUndo: () => dbHistoryManager.canUndo(),
    canRedo: () => dbHistoryManager.canRedo(),
    execute: (command: Command) => dbHistoryManager.execute(command),
    pushExecuted: (command: Command) => dbHistoryManager.pushExecuted(command),
  };
}
