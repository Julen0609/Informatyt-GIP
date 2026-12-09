"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ListTodo,
  Plus,
  Trash2,
  Save,
  Link as LinkIcon,
  AlignLeft,
  Image as ImageIcon,
  Video,
  Upload,
  ExternalLink,
  Eye,
  Copy,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  ArrowUp,
  ArrowDown,
  HelpCircle,
  Sparkles,
  Info,
  GripVertical,
  Paperclip,
  Globe,
  Film,
  Check,
  ClipboardPaste,
  RotateCcw,
  RotateCw
} from "lucide-react";
import {
  CatalogueTaskInput,
  fetchCatalogueTasks,
  saveCatalogueTasks,
  computeHierarchicalNumbers
} from "@/lib/taskService";
import { fileToOptimizedDataUrl } from "@/lib/imageUtils";
import UnsavedChangesModal from "./UnsavedChangesModal";
import TaskResourceModal, { extractHostname, getFaviconUrl } from "./TaskResourceModal";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";

export interface ProcessHierarchyEditorProps {
  isOpen: boolean;
  onClose: () => void;
  itemId: string;
  itemType: "prestation" | "produit" | "abonnement_vente";
  itemName: string;
  onSaved?: () => void;
}

interface EditableTaskItem extends CatalogueTaskInput {
  clientId: string;
  isDetailsOpen?: boolean;
}

export default function ProcessHierarchyEditor({
  isOpen,
  onClose,
  itemId,
  itemType,
  itemName,
  onSaved
}: ProcessHierarchyEditorProps) {
  const [mounted, setMounted] = useState(false);
  const [tasks, setTasks] = useState<EditableTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);

  // Duplication glow effect (UI Rule #2)
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(null);

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [targetUploadIndex, setTargetUploadIndex] = useState<number | null>(null);

  // Unsaved changes confirmation
  const initialSnapshotRef = useRef<string>("");
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Selection & Batch actions state
  const [selectedClientIds, setSelectedClientIds] = useState<Set<string>>(new Set());
  const [isConfirmBatchDeleteOpen, setIsConfirmBatchDeleteOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Undo / Redo history
  const undoStackRef = useRef<EditableTaskItem[][]>([]);
  const redoStackRef = useRef<EditableTaskItem[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // Resource modal and drag states
  const [resourceModalIndex, setResourceModalIndex] = useState<number | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Subtasks folding / accordion state
  const [collapsedTaskIds, setCollapsedTaskIds] = useState<Set<string>>(new Set());

  const toggleCollapse = (clientId: string) => {
    setCollapsedTaskIds(prev => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  };

  const handleCollapseAll = () => {
    const allParentIds = new Set<string>();
    tasks.forEach((t, i) => {
      if (getDescendantsOfIndex(i, tasks).length > 0) {
        allParentIds.add(t.clientId);
      }
    });
    setCollapsedTaskIds(allParentIds);
  };

  const handleExpandAll = () => {
    setCollapsedTaskIds(new Set());
  };

  // Computes which tasks are hidden because an ancestor is collapsed
  const hiddenTaskClientIds = React.useMemo(() => {
    const hidden = new Set<string>();
    let collapsingLevel: number | null = null;

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const lvl = task.level ?? 0;

      if (collapsingLevel !== null) {
        if (lvl > collapsingLevel) {
          hidden.add(task.clientId);
          continue;
        } else {
          collapsingLevel = null;
        }
      }

      if (collapsedTaskIds.has(task.clientId)) {
        collapsingLevel = lvl;
      }
    }
    return hidden;
  }, [tasks, collapsedTaskIds]);

  const pushToUndo = () => {
    const currentJson = serializeTasks(tasks);
    const lastJson = undoStackRef.current.length > 0
      ? serializeTasks(undoStackRef.current[undoStackRef.current.length - 1])
      : null;

    if (currentJson !== lastJson) {
      undoStackRef.current.push(tasks.map(t => ({ ...t })));
      if (undoStackRef.current.length > 50) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
      setCanUndo(true);
      setCanRedo(false);
    }
  };

  const handleUndo = () => {
    if (undoStackRef.current.length === 0) return;
    const previous = undoStackRef.current.pop()!;
    redoStackRef.current.push(tasks.map(t => ({ ...t })));
    setTasks(previous);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
    setToastMessage("Annulé (Ctrl+Z)");
    setTimeout(() => setToastMessage(null), 2000);
  };

  const handleRedo = () => {
    if (redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(tasks.map(t => ({ ...t })));
    setTasks(next);
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
    setToastMessage("Rétabli (Ctrl+Y)");
    setTimeout(() => setToastMessage(null), 2000);
  };

  const getDescendantsOfIndex = (parentIndex: number, currentTasks: EditableTaskItem[]): EditableTaskItem[] => {
    const parent = currentTasks[parentIndex];
    if (!parent) return [];
    const parentLevel = parent.level ?? 0;
    const descendants: EditableTaskItem[] = [];
    for (let i = parentIndex + 1; i < currentTasks.length; i++) {
      const item = currentTasks[i];
      if ((item.level ?? 0) > parentLevel) {
        descendants.push(item);
      } else {
        break;
      }
    }
    return descendants;
  };

  const handleToggleSelect = (clientId: string) => {
    const targetIndex = tasks.findIndex(t => t.clientId === clientId);
    if (targetIndex === -1) return;

    const isCurrentlySelected = selectedClientIds.has(clientId);
    const descendants = getDescendantsOfIndex(targetIndex, tasks);
    const affectedIds = [clientId, ...descendants.map(d => d.clientId)];

    setSelectedClientIds(prev => {
      const next = new Set(prev);
      if (isCurrentlySelected) {
        affectedIds.forEach(id => next.delete(id));
      } else {
        affectedIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedClientIds.size === tasks.length) {
      setSelectedClientIds(new Set());
    } else {
      setSelectedClientIds(new Set(tasks.map(t => t.clientId)));
    }
  };

  const handleCopySelected = () => {
    if (selectedClientIds.size === 0) return;
    const selectedTasks = tasks.filter(t => selectedClientIds.has(t.clientId));
    const payload = {
      type: "gip-process-tasks",
      items: selectedTasks.map(t => ({
        nom: t.nom,
        level: t.level ?? 0,
        description: t.description || "",
        lien: t.lien || "",
        image_url: t.image_url || null,
        video_url: t.video_url || null
      }))
    };

    const serialized = JSON.stringify(payload);
    try {
      localStorage.setItem("gip_copied_process_tasks", serialized);
    } catch {}
    if (navigator.clipboard) {
      navigator.clipboard.writeText(serialized).catch(() => {});
    }

    setToastMessage(`✓ ${selectedTasks.length} étape${selectedTasks.length > 1 ? "s" : ""} copiée${selectedTasks.length > 1 ? "s" : ""}`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handlePasteTasks = async () => {
    let itemsToPaste: any[] = [];
    try {
      const stored = localStorage.getItem("gip_copied_process_tasks");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.type === "gip-process-tasks" && Array.isArray(parsed.items)) {
          itemsToPaste = parsed.items;
        }
      }
    } catch {}

    if (itemsToPaste.length === 0 && navigator.clipboard) {
      try {
        const clipText = await navigator.clipboard.readText();
        const parsed = JSON.parse(clipText);
        if (parsed.type === "gip-process-tasks" && Array.isArray(parsed.items)) {
          itemsToPaste = parsed.items;
        }
      } catch {}
    }

    if (itemsToPaste.length === 0) {
      setToastMessage("Aucune étape copiée");
      setTimeout(() => setToastMessage(null), 2500);
      return;
    }

    pushToUndo();

    const pastedClientIds: string[] = [];
    const newItems: EditableTaskItem[] = itemsToPaste.map((item, idx) => {
      const newCId = `task-pasted-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`;
      pastedClientIds.push(newCId);
      return {
        clientId: newCId,
        nom: item.nom || "",
        level: item.level ?? 0,
        description: item.description || "",
        lien: item.lien || "",
        image_url: item.image_url || null,
        video_url: item.video_url || null,
        isDetailsOpen: false
      };
    });

    const updated = [...tasks, ...newItems];
    const numbered = computeHierarchicalNumbers(updated);
    setTasks(numbered);

    if (pastedClientIds.length > 0) {
      setHighlightedClientId(pastedClientIds[0]);
    }

    setToastMessage(`✓ ${newItems.length} étape${newItems.length > 1 ? "s" : ""} ajoutée${newItems.length > 1 ? "s" : ""} à la suite`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleConfirmBatchDelete = () => {
    if (selectedClientIds.size === 0) return;
    pushToUndo();
    const count = selectedClientIds.size;
    const updated = tasks.filter(t => !selectedClientIds.has(t.clientId));
    setTasks(computeHierarchicalNumbers(updated));
    setSelectedClientIds(new Set());
    setIsConfirmBatchDeleteOpen(false);
    setToastMessage(`✓ ${count} étape${count > 1 ? "s supprimées" : " supprimée"}`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    setDragOverIndex(index);
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    // Determine dragged block (the dragged task + all its descendants)
    const draggedDescendants = getDescendantsOfIndex(draggedIndex, tasks);
    const blockCount = 1 + draggedDescendants.length;

    // Do not allow dropping a parent onto one of its own descendants
    if (targetIndex > draggedIndex && targetIndex <= draggedIndex + draggedDescendants.length) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    pushToUndo();
    const updated = [...tasks];
    const targetTask = tasks[targetIndex];
    const isTargetCollapsed = collapsedTaskIds.has(targetTask.clientId);
    const targetDescendants = getDescendantsOfIndex(targetIndex, tasks);

    // Remove the block
    const movedBlock = updated.splice(draggedIndex, blockCount);

    // Find new insertion position in the spliced array
    let insertIndex = updated.findIndex(t => t.clientId === targetTask.clientId);
    if (insertIndex === -1) {
      insertIndex = Math.min(targetIndex, updated.length);
    } else {
      if (draggedIndex < targetIndex) {
        // Dragging DOWN:
        if (isTargetCollapsed) {
          // Place after target and all its hidden descendants
          insertIndex += 1 + targetDescendants.length;
        } else {
          insertIndex += 1;
        }
      } else {
        // Dragging UP: insert directly before target (at insertIndex)
      }
    }

    // Adjust level: when target is collapsed, always snap root of moved block to target's level (exterior sibling)
    const originalRootLevel = movedBlock[0].level ?? 0;
    const targetRootLevel = targetTask.level ?? 0;
    const levelDelta = targetRootLevel - originalRootLevel;

    movedBlock.forEach(item => {
      item.level = Math.max(0, (item.level ?? 0) + levelDelta);
    });

    updated.splice(insertIndex, 0, ...movedBlock);
    setTasks(computeHierarchicalNumbers(updated));
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const serializeTasks = (items: EditableTaskItem[]): string => {
    return JSON.stringify(
      items.map(t => ({
        nom: (t.nom || "").trim(),
        level: t.level ?? 0,
        description: (t.description || "").trim(),
        lien: (t.lien || "").trim(),
        image_url: t.image_url || null,
        video_url: (t.video_url || "").trim() || null
      }))
    );
  };

  const loadTasks = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCatalogueTasks(itemId, itemType);
      const editable: EditableTaskItem[] = list.map((t, idx) => ({
        id: t.id,
        clientId: `task-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
        nom: t.nom,
        description: t.description || "",
        lien: t.lien || "",
        image_url: t.image_url || null,
        video_url: t.video_url || null,
        level: t.level ?? 0,
        h_number: t.h_number,
        isDetailsOpen: Boolean(t.description || t.image_url || t.video_url || t.lien)
      }));

      const numbered = computeHierarchicalNumbers(editable);
      setTasks(numbered);
      initialSnapshotRef.current = serializeTasks(numbered);
    } catch (err: any) {
      console.error("Error loading catalogue tasks:", err);
      setError("Impossible de charger les étapes du process.");
    } finally {
      setLoading(false);
    }
  }, [itemId, itemType]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !itemId) return;
    loadTasks();
  }, [isOpen, itemId, loadTasks]);

  const isDirty = React.useMemo(() => {
    if (loading || !isOpen) return false;
    return serializeTasks(tasks) !== initialSnapshotRef.current;
  }, [tasks, loading, isOpen]);

  // Warn on tab/window close if dirty
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y (Redo), Ctrl+V (Paste)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      // Don't intercept if external modal is open
      if (isConfirmBatchDeleteOpen || showUnsavedModal || resourceModalIndex !== null) {
        return;
      }

      // Ctrl+Z or Cmd+Z (Undo / Redo)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      // Ctrl+Y or Cmd+Y (Redo)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Ctrl+V (Paste tasks if not focused in an input/textarea)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag !== "input" && activeTag !== "textarea") {
          e.preventDefault();
          handlePasteTasks();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDownGlobal);
    return () => window.removeEventListener("keydown", handleKeyDownGlobal);
  }, [isOpen, tasks, isConfirmBatchDeleteOpen, showUnsavedModal, resourceModalIndex]);

  const handleRequestClose = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      onClose();
    }
  };

  const recompute = (items: EditableTaskItem[]): EditableTaskItem[] => {
    return computeHierarchicalNumbers(items);
  };

  const handleTaskNameChange = (index: number, newName: string) => {
    pushToUndo();
    const updated = [...tasks];
    updated[index] = { ...updated[index], nom: newName };
    setTasks(updated);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    const current = tasks[index];
    if (!current) return;

    // 1. ALT + ARROW RIGHT / LEFT => Indent / Outdent (Tab is reserved for field navigation)
    if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      handleIndent(index);
      return;
    }
    if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      handleOutdent(index);
      return;
    }

    // 2. ENTER => Create next sibling task at same level
    if (e.key === "Enter") {
      e.preventDefault();
      pushToUndo();
      const newClientId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newTask: EditableTaskItem = {
        clientId: newClientId,
        nom: "",
        level: current.level ?? 0,
        description: "",
        lien: "",
        image_url: null,
        video_url: null,
        isDetailsOpen: false
      };

      const updated = [...tasks];
      updated.splice(index + 1, 0, newTask);
      const numbered = recompute(updated);
      setTasks(numbered);

      // Focus new input on next tick
      setTimeout(() => {
        const nextInput = inputRefs.current.get(newClientId);
        if (nextInput) {
          nextInput.focus();
        }
      }, 30);
      return;
    }

    // 3. BACKSPACE on empty task => Delete and focus previous
    if (e.key === "Backspace" && current.nom === "" && tasks.length > 1) {
      e.preventDefault();
      pushToUndo();
      const prevIndex = Math.max(0, index - 1);
      const prevClient = tasks[prevIndex]?.clientId;
      handleDeleteTask(index);

      if (prevClient) {
        setTimeout(() => {
          const prevInput = inputRefs.current.get(prevClient);
          if (prevInput) {
            prevInput.focus();
            prevInput.setSelectionRange(prevInput.value.length, prevInput.value.length);
          }
        }, 30);
      }
      return;
    }

    // 4. ARROW UP / DOWN
    if (e.key === "ArrowUp" && index > 0) {
      const prevClient = tasks[index - 1]?.clientId;
      if (prevClient) {
        const prevInput = inputRefs.current.get(prevClient);
        if (prevInput) prevInput.focus();
      }
    } else if (e.key === "ArrowDown" && index < tasks.length - 1) {
      const nextClient = tasks[index + 1]?.clientId;
      if (nextClient) {
        const nextInput = inputRefs.current.get(nextClient);
        if (nextInput) nextInput.focus();
      }
    }
  };

  const handleIndent = (index: number) => {
    if (index === 0) return; // Cannot indent first item
    const prev = tasks[index - 1];
    const current = tasks[index];
    if (!prev || !current) return;

    // Max level is prev.level + 1 (cannot skip levels)
    const maxLevel = (prev.level ?? 0) + 1;
    const nextLevel = Math.min((current.level ?? 0) + 1, maxLevel);

    if (nextLevel === current.level) return;

    pushToUndo();
    const updated = [...tasks];
    updated[index] = { ...current, level: nextLevel };
    setTasks(recompute(updated));
  };

  const handleOutdent = (index: number) => {
    const current = tasks[index];
    if (!current || (current.level ?? 0) <= 0) return;

    pushToUndo();
    const nextLevel = Math.max(0, (current.level ?? 0) - 1);
    const updated = [...tasks];
    updated[index] = { ...current, level: nextLevel };
    setTasks(recompute(updated));
  };

  const handleAddSubTask = (index: number) => {
    const current = tasks[index];
    if (!current) return;

    // Unfold parent if collapsed so new subtask is immediately visible
    if (collapsedTaskIds.has(current.clientId)) {
      setCollapsedTaskIds(prev => {
        const next = new Set(prev);
        next.delete(current.clientId);
        return next;
      });
    }

    pushToUndo();
    const newClientId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const subTask: EditableTaskItem = {
      clientId: newClientId,
      nom: "",
      level: (current.level ?? 0) + 1,
      description: "",
      lien: "",
      image_url: null,
      video_url: null,
      isDetailsOpen: false
    };

    const updated = [...tasks];
    updated.splice(index + 1, 0, subTask);
    setTasks(recompute(updated));

    setTimeout(() => {
      const el = inputRefs.current.get(newClientId);
      if (el) el.focus();
    }, 30);
  };

  const handleAddRootTask = () => {
    pushToUndo();
    const newClientId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newTask: EditableTaskItem = {
      clientId: newClientId,
      nom: "",
      level: 0,
      description: "",
      lien: "",
      image_url: null,
      video_url: null,
      isDetailsOpen: false
    };

    const updated = [...tasks, newTask];
    setTasks(recompute(updated));

    setTimeout(() => {
      const el = inputRefs.current.get(newClientId);
      if (el) el.focus();
    }, 30);
  };

  const handleAddStepAtLevel = (insertAfterIndex: number, targetLevel: number) => {
    pushToUndo();
    const newClientId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newTask: EditableTaskItem = {
      clientId: newClientId,
      nom: "",
      level: targetLevel,
      description: "",
      lien: "",
      image_url: null,
      video_url: null,
      isDetailsOpen: false
    };

    const updated = [...tasks];
    updated.splice(insertAfterIndex + 1, 0, newTask);
    const numbered = computeHierarchicalNumbers(updated);
    setTasks(numbered);

    setTimeout(() => {
      const el = inputRefs.current.get(newClientId);
      if (el) el.focus();
    }, 30);
  };

  const handleDeleteTask = (index: number) => {
    pushToUndo();
    const target = tasks[index];
    if (target && selectedClientIds.has(target.clientId)) {
      setSelectedClientIds(prev => {
        const next = new Set(prev);
        next.delete(target.clientId);
        return next;
      });
    }
    const updated = tasks.filter((_, idx) => idx !== index);
    setTasks(recompute(updated));
  };

  const handleMoveTask = (index: number, direction: "up" | "down") => {
    if ((direction === "up" && index === 0) || (direction === "down" && index === tasks.length - 1)) {
      return;
    }
    pushToUndo();
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const updated = [...tasks];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setTasks(recompute(updated));
  };

  const handleToggleDetails = (index: number) => {
    const updated = [...tasks];
    updated[index] = { ...updated[index], isDetailsOpen: !updated[index].isDetailsOpen };
    setTasks(updated);
  };

  const handleUpdateTaskField = (index: number, field: keyof EditableTaskItem, val: any) => {
    pushToUndo();
    const updated = [...tasks];
    updated[index] = { ...updated[index], [field]: val };
    setTasks(updated);
  };

  const handleTriggerUpload = (index: number) => {
    setTargetUploadIndex(index);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || targetUploadIndex === null) return;

    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      handleUpdateTaskField(targetUploadIndex, "image_url", dataUrl);
    } catch (err) {
      console.error("Error reading image:", err);
    } finally {
      setTargetUploadIndex(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const validTasks = tasks
        .filter(t => t.nom.trim().length > 0)
        .map(t => ({
          nom: t.nom.trim(),
          level: t.level ?? 0,
          h_number: t.h_number,
          description: t.description?.trim() || null,
          lien: t.lien?.trim() || null,
          image_url: t.image_url || null,
          video_url: t.video_url?.trim() || null
        }));

      await saveCatalogueTasks(itemId, itemType, validTasks);

      initialSnapshotRef.current = serializeTasks(tasks);
      setShowUnsavedModal(false);
      if (onSaved) onSaved();
      onClose();
    } catch (err: any) {
      console.error("Error saving catalogue tasks:", err);
      setError("Erreur lors de la sauvegarde du process.");
    } finally {
      setSaving(false);
    }
  };

  // Helper for font sizes based on level
  const getLevelTypography = (level: number) => {
    if (level === 0) {
      return {
        fontSize: "text-base font-bold text-white",
        badgeStyle: "bg-blue-600/20 text-blue-400 border-blue-500/30 text-xs font-mono font-bold px-2 py-0.5 rounded-md",
        containerStyle: "bg-[#161b22]/90 border border-[#30363d]/80 mt-2"
      };
    }
    if (level === 1) {
      return {
        fontSize: "text-sm font-semibold text-slate-200",
        badgeStyle: "bg-cyan-950/50 text-cyan-300 border-cyan-800/40 text-[11px] font-mono px-1.5 py-0.5 rounded",
        containerStyle: "bg-[#161b22]/60 border border-[#30363d]/50 mt-1"
      };
    }
    // Level 2+
    return {
      fontSize: "text-xs font-normal text-slate-300",
      badgeStyle: "bg-slate-800/60 text-slate-400 border-slate-700/50 text-[10px] font-mono px-1 py-0.5 rounded",
      containerStyle: "bg-[#13171f]/50 border border-[#262c36]/40 mt-1"
    };
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="bg-[#0d1117] border border-[#30363d] w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#161b22]/80 backdrop-blur shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-950/80 border border-blue-800/80 rounded-2xl text-blue-400 shrink-0 shadow-inner">
              <ListTodo className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Éditeur de Process Technique
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/30">
                  {itemType === "prestation" ? "Prestation" : itemType === "abonnement_vente" ? "Vente Abonnement" : "Produit"}
                </span>
                <span className="text-xs text-[#8b949e] font-medium truncate max-w-[240px]">
                  • {itemName}
                </span>
              </div>
              <p className="text-xs text-[#8b949e]">
                Organisez vos étapes et sous-étapes façon Notion (indentation, médias, guide technique).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowShortcutsHelp(!showShortcutsHelp)}
              title="Aide raccourcis clavier"
              className={`p-2 rounded-xl border transition-all cursor-pointer ${
                showShortcutsHelp
                  ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                  : "bg-[#21262d] text-[#8b949e] hover:text-white border-[#30363d]"
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRequestClose}
              className="p-2 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Shortcuts Banner */}
        {showShortcutsHelp && (
          <div className="px-6 py-2.5 bg-blue-950/30 border-b border-blue-900/40 flex items-center justify-between gap-4 text-xs text-blue-200">
            <div className="flex items-center gap-4 flex-wrap">
              <span className="font-semibold flex items-center gap-1 text-blue-300">
                <Info className="w-3.5 h-3.5" /> Raccourcis Notion :
              </span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">Entrée</kbd> Nouvelle étape</span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">Tab</kbd> Champ suivant</span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">Shift + Tab</kbd> Champ précédent</span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">Alt + →</kbd> Indenter</span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">Alt + ←</kbd> Désindenter</span>
              <span><kbd className="px-1.5 py-0.5 bg-black/40 border border-blue-800 rounded font-mono text-[10px]">↑ / ↓</kbd> Naviguer</span>
            </div>
            <button
              type="button"
              onClick={() => setShowShortcutsHelp(false)}
              className="text-[#8b949e] hover:text-white text-xs underline cursor-pointer shrink-0"
            >
              Masquer
            </button>
          </div>
        )}

        {/* Hidden File Input for Image Upload */}
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Editor Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2">
          {error && (
            <div className="p-3 bg-red-950/50 border border-red-800/80 rounded-xl text-xs text-red-300 flex items-center gap-2">
              <span className="font-bold">Erreur :</span> {error}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-[#8b949e] flex flex-col items-center gap-2">
              <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              <span>Chargement du process...</span>
            </div>
          ) : tasks.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#8b949e] border border-dashed border-[#30363d] rounded-2xl p-8 flex flex-col items-center gap-3">
              <ListTodo className="w-10 h-10 text-[#484f58] stroke-[1.5]" />
              <p className="font-medium text-white">Aucune étape définie dans ce process.</p>
              <p className="text-xs text-[#8b949e] max-w-md">
                Créez une arborescence claire pour guider les techniciens pas à pas lors de leurs interventions.
              </p>
              <button
                type="button"
                onClick={handleAddRootTask}
                className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg flex items-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Créer la première étape
              </button>
            </div>
          ) : (
            <div className="space-y-2 pb-8">
              {/* Batch Actions & History Toolbar */}
              <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#161b22]/90 border border-[#30363d] rounded-2xl flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Tout sélectionner */}
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl border border-[#30363d] flex items-center gap-2 transition-all cursor-pointer shadow-sm"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded border flex items-center justify-center transition-all ${
                        selectedClientIds.size === tasks.length && tasks.length > 0
                          ? "bg-blue-600 border-blue-500 text-white"
                          : selectedClientIds.size > 0
                          ? "bg-blue-950 border-blue-500 text-blue-400"
                          : "border-[#484f58] bg-black/40 text-transparent"
                      }`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span>
                      {selectedClientIds.size === tasks.length && tasks.length > 0
                        ? "Tout désélectionner"
                        : "Tout sélectionner"}
                    </span>
                  </button>

                  {/* Badges and Batch Actions */}
                  {selectedClientIds.size > 0 && (
                    <>
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        {selectedClientIds.size} sélectionnée{selectedClientIds.size > 1 ? "s" : ""}
                      </span>

                      {/* Copier la sélection */}
                      <button
                        type="button"
                        onClick={handleCopySelected}
                        title="Copier la sélection pour la coller ici ou dans un autre process"
                        className="px-2.5 py-1.5 bg-blue-950/60 hover:bg-blue-900/80 text-blue-300 hover:text-white border border-blue-800/60 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </button>

                      {/* Supprimer la sélection */}
                      <button
                        type="button"
                        onClick={() => setIsConfirmBatchDeleteOpen(true)}
                        title="Supprimer toutes les étapes sélectionnées"
                        className="px-2.5 py-1.5 bg-red-950/50 hover:bg-red-900/80 text-red-300 hover:text-white border border-red-800/50 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </>
                  )}

                  {/* Coller à la suite */}
                  <button
                    type="button"
                    onClick={handlePasteTasks}
                    title="Coller à la suite les étapes copiées (ou Ctrl+V)"
                    className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border border-[#30363d] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-blue-400" />
                    <span>Coller à la suite</span>
                  </button>

                  {/* Replier / Déplier tout */}
                  {tasks.some((t, i) => getDescendantsOfIndex(i, tasks).length > 0) && (
                    <button
                      type="button"
                      onClick={collapsedTaskIds.size > 0 ? handleExpandAll : handleCollapseAll}
                      className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border border-[#30363d] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                      title={collapsedTaskIds.size > 0 ? "Déplier toutes les sous-tâches" : "Replier toutes les sous-tâches"}
                    >
                      {collapsedTaskIds.size > 0 ? (
                        <>
                          <ChevronDown className="w-3.5 h-3.5 text-blue-400" />
                          <span>Tout déplier</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-3.5 h-3.5 text-[#8b949e]" />
                          <span>Tout replier</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Undo / Redo controls */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={!canUndo}
                    title="Annuler (Ctrl+Z)"
                    className={`p-1.5 rounded-xl border transition-all ${
                      canUndo
                        ? "bg-[#21262d] text-[#c9d1d9] hover:text-white hover:bg-[#30363d] border-[#30363d] cursor-pointer"
                        : "opacity-30 text-[#484f58] border-transparent cursor-not-allowed"
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={!canRedo}
                    title="Rétablir (Ctrl+Y)"
                    className={`p-1.5 rounded-xl border transition-all ${
                      canRedo
                        ? "bg-[#21262d] text-[#c9d1d9] hover:text-white hover:bg-[#30363d] border-[#30363d] cursor-pointer"
                        : "opacity-30 text-[#484f58] border-transparent cursor-not-allowed"
                    }`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {tasks.map((task, idx) => {
                if (hiddenTaskClientIds.has(task.clientId)) {
                  return null;
                }

                const level = task.level ?? 0;
                const typo = getLevelTypography(level);
                const isFirst = idx === 0;
                const isLast = idx === tasks.length - 1;
                const prev = !isFirst ? tasks[idx - 1] : null;
                const canIndent = prev ? level <= (prev.level ?? 0) : false;
                const canOutdent = level > 0;
                const isHighlighted = highlightedClientId === task.clientId;
                const isSelected = selectedClientIds.has(task.clientId);

                const descendants = getDescendantsOfIndex(idx, tasks);
                const hasChildren = descendants.length > 0;
                const childrenCount = descendants.length;
                const isCollapsed = collapsedTaskIds.has(task.clientId);

                // Indentation padding calculation
                const indentPadding = level * 26;

                const currentLevel = task.level ?? 0;
                const nextTask = idx < tasks.length - 1 ? tasks[idx + 1] : null;
                const isLastTask = idx === tasks.length - 1;

                // Collect contextual add buttons to render right after this task (only if not collapsed)
                const addButtons: Array<{ level: number; label: string; isChild?: boolean }> = [];

                if (!isCollapsed) {
                  if (isLastTask) {
                    // Siblings at each open level from currentLevel down to 1
                    for (let lvl = currentLevel; lvl >= 1; lvl--) {
                      addButtons.push({
                        level: lvl,
                        label: lvl === 1 ? "Ajouter une sous-tâche à la suite" : `Ajouter une sous-tâche (niveau ${lvl + 1}) à la suite`,
                        isChild: false
                      });
                    }
                  } else if (nextTask && (nextTask.level ?? 0) < currentLevel) {
                    // A sub-tree is closing before the next task
                    const nextL = nextTask.level ?? 0;
                    for (let lvl = currentLevel; lvl > nextL; lvl--) {
                      addButtons.push({
                        level: lvl,
                        label: lvl === 1 ? "Ajouter une sous-tâche à la suite" : `Ajouter une sous-tâche (niveau ${lvl + 1}) à la suite`,
                        isChild: false
                      });
                    }
                  }
                }

                return (
                  <React.Fragment key={task.clientId}>
                    <div
                      onMouseEnter={() => {
                        if (isHighlighted) setHighlightedClientId(null);
                      }}
                      onDragOver={e => handleDragOver(e, idx)}
                      onDrop={e => handleDrop(e, idx)}
                      style={{ marginLeft: `${indentPadding}px` }}
                      className={`group relative rounded-2xl transition-all duration-200 ${typo.containerStyle} ${
                      isSelected
                        ? "border-blue-500 ring-2 ring-blue-500/50 bg-[#161b22]"
                        : "hover:border-blue-500/50 hover:bg-[#161b22]"
                    } ${
                      dragOverIndex === idx ? "border-blue-400 ring-2 ring-blue-500/40" : ""
                    } ${
                      draggedIndex === idx ? "opacity-40" : ""
                    } ${
                      isHighlighted
                        ? "border-amber-500 ring-4 ring-amber-500/60 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                        : ""
                    }`}
                  >
                    {/* Visual guide line for nested tasks */}
                    {level > 0 && (
                      <div
                        className="absolute top-0 bottom-0 -left-3.5 w-px bg-[#30363d] pointer-events-none"
                        style={{ height: "100%" }}
                      />
                    )}

                    {/* Main Row */}
                    <div className="p-2.5 sm:p-3 flex items-start gap-2.5">
                      {/* Checkbox selection */}
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(task.clientId)}
                        title={isSelected ? "Désélectionner" : "Sélectionner"}
                        className={`mt-1 w-4 h-4 rounded border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                          isSelected
                            ? "bg-blue-600 border-blue-500 text-white shadow-sm"
                            : "border-[#484f58] hover:border-[#8b949e] bg-[#0d1117] text-transparent"
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      {/* Drag handle on the left */}
                      <div
                        draggable
                        onDragStart={e => handleDragStart(e, idx)}
                        onDragEnd={() => {
                          setDraggedIndex(null);
                          setDragOverIndex(null);
                        }}
                        title="Glisser pour réorganiser"
                        className="pt-1 text-[#484f58] hover:text-white cursor-grab active:cursor-grabbing p-0.5 rounded transition-colors shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      {/* Hierarchical badge */}
                      <div className="pt-0.5 shrink-0 flex items-center gap-1">
                        <span className={`border ${typo.badgeStyle}`}>
                          {task.h_number || `${idx + 1}`}
                        </span>
                      </div>

                      {/* Content zone: 1. Titre -> 2. Description -> 3. Liens -> 4. Images/Vidéos */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        {/* 1. Titre Input */}
                        <input
                          ref={el => {
                            if (el) inputRefs.current.set(task.clientId, el);
                            else inputRefs.current.delete(task.clientId);
                          }}
                          type="text"
                          spellCheck={true}
                          lang="fr"
                          value={task.nom}
                          onChange={e => handleTaskNameChange(idx, e.target.value)}
                          onKeyDown={e => handleKeyDown(e, idx)}
                          placeholder={
                            level === 0
                              ? "Titre de l'étape principale..."
                              : level === 1
                              ? "Sous-étape..."
                              : "Détail technique..."
                          }
                          className={`w-full bg-transparent border-0 focus:outline-none placeholder-[#484f58] tracking-tight leading-snug ${typo.fontSize}`}
                        />

                        {/* 2. Description direct sous le titre (auto-grow) */}
                        <textarea
                          spellCheck={true}
                          lang="fr"
                          value={task.description || ""}
                          onChange={e => {
                            handleUpdateTaskField(idx, "description", e.target.value);
                            e.target.style.height = "auto";
                            e.target.style.height = `${e.target.scrollHeight}px`;
                          }}
                          ref={el => {
                            if (el) {
                              el.style.height = "auto";
                              el.style.height = `${el.scrollHeight}px`;
                            }
                          }}
                          rows={1}
                          placeholder="Ajouter une description ou consigne détaillée..."
                          className="w-full bg-transparent border-0 focus:outline-none placeholder-[#484f58] text-xs text-slate-300 resize-none overflow-hidden min-h-[22px] leading-relaxed block"
                        />

                        {/* 3. Liens avec favicon du site cible */}
                        {task.lien && (
                          <div className="pt-1 flex items-center gap-2 flex-wrap">
                            <a
                              href={task.lien.startsWith("http") ? task.lien : `https://${task.lien}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#0d1117] hover:bg-[#1c2128] border border-blue-500/40 hover:border-blue-400 rounded-xl text-xs text-blue-300 transition-all group shadow-sm"
                            >
                              {getFaviconUrl(task.lien) ? (
                                <img
                                  src={getFaviconUrl(task.lien)!}
                                  alt="favicon"
                                  className="w-3.5 h-3.5 rounded-sm object-contain"
                                  onError={e => {
                                    (e.target as HTMLElement).style.display = "none";
                                  }}
                                />
                              ) : (
                                <Globe className="w-3.5 h-3.5 text-blue-400" />
                              )}
                              <span className="font-semibold text-white group-hover:text-blue-200 truncate max-w-[220px]">
                                {extractHostname(task.lien)}
                              </span>
                              <ExternalLink className="w-3 h-3 text-[#8b949e] group-hover:text-blue-400 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleUpdateTaskField(idx, "lien", null)}
                              className="p-1 text-[#8b949e] hover:text-red-400 hover:bg-red-950/20 rounded-lg transition-colors cursor-pointer"
                              title="Supprimer ce lien"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {/* 4. Images & Vidéos tout en bas */}
                        {(task.image_url || task.video_url) && (
                          <div className="pt-1 flex items-center gap-3 flex-wrap">
                            {task.image_url && (
                              <div className="relative group/img rounded-xl overflow-hidden border border-[#30363d] bg-black/60 w-24 h-18 shrink-0">
                                <img
                                  src={task.image_url}
                                  alt="Vignette"
                                  className="w-full h-full object-cover cursor-pointer transition-transform group-hover/img:scale-105"
                                  onClick={() => setPreviewImageUrl(task.image_url || null)}
                                />
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewImageUrl(task.image_url || null)}
                                    className="p-1 text-white hover:text-blue-300 cursor-pointer"
                                    title="Aperçu plein écran"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateTaskField(idx, "image_url", null)}
                                    className="p-1 text-white hover:text-red-400 cursor-pointer"
                                    title="Supprimer l'image"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {task.video_url && (
                              <div className="relative group/vid rounded-xl overflow-hidden border border-[#30363d] bg-[#0d1117] px-3 py-2 flex items-center gap-2.5">
                                <div
                                  onClick={() => setPreviewVideoUrl(task.video_url || null)}
                                  className="flex items-center gap-2 text-xs font-semibold text-purple-300 hover:text-purple-200 cursor-pointer"
                                >
                                  <div className="p-1.5 bg-purple-950/60 border border-purple-800/60 rounded-lg text-purple-400">
                                    <Film className="w-3.5 h-3.5" />
                                  </div>
                                  <span>Vidéo attachée</span>
                                  <Eye className="w-3 h-3 text-[#8b949e]" />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateTaskField(idx, "video_url", null)}
                                  className="p-1 text-[#8b949e] hover:text-red-400 cursor-pointer"
                                  title="Supprimer la vidéo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Action buttons toolbar */}
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        {/* Duplicate badge if highlighted */}
                        {isHighlighted && (
                          <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/50 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 mr-1">
                            <Sparkles className="w-3 h-3" /> Dupliqué
                          </span>
                        )}

                        {/* Indent / Outdent buttons */}
                        <div className="flex items-center bg-[#0d1117] border border-[#30363d] rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => handleOutdent(idx)}
                            disabled={!canOutdent}
                            title="Désindenter (Shift + Tab)"
                            className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                              canOutdent ? "text-[#8b949e] hover:text-white hover:bg-[#21262d]" : "text-[#30363d] cursor-not-allowed"
                            }`}
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIndent(idx)}
                            disabled={!canIndent}
                            title="Indenter (Tab)"
                            className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                              canIndent ? "text-[#8b949e] hover:text-white hover:bg-[#21262d]" : "text-[#30363d] cursor-not-allowed"
                            }`}
                          >
                            →
                          </button>
                        </div>

                        {/* Add subtask */}
                        <button
                          type="button"
                          onClick={() => handleAddSubTask(idx)}
                          title="Ajouter une sous-tâche"
                          className="px-2 py-1 bg-blue-950/40 hover:bg-blue-900/60 text-blue-300 hover:text-white border border-blue-800/40 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <CornerDownRight className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline text-[11px]">Sous-tâche</span>
                        </button>

                        {/* Bouton Ajouter une ressource (remplace le bouton détails) */}
                        <button
                          type="button"
                          onClick={() => setResourceModalIndex(idx)}
                          title="Ajouter une ressource (Image, Vidéo, Lien externe)"
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                            task.image_url || task.video_url || task.lien
                              ? "bg-purple-950/50 text-purple-300 border-purple-700/60 shadow-sm"
                              : "bg-[#21262d] text-[#8b949e] hover:text-white border-[#30363d] hover:border-[#8b949e]/50"
                          }`}
                        >
                          <Paperclip className="w-3.5 h-3.5 text-purple-400" />
                          <span className="hidden sm:inline text-[11px]">
                            {task.image_url || task.video_url || task.lien ? "Ressources" : "+ Ressource"}
                          </span>
                        </button>

                        {/* Move Up / Down */}
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => handleMoveTask(idx, "up")}
                            disabled={isFirst}
                            className={`p-0.5 text-[#8b949e] hover:text-white cursor-pointer ${isFirst ? "opacity-20 cursor-not-allowed" : ""}`}
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveTask(idx, "down")}
                            disabled={isLast}
                            className={`p-0.5 text-[#8b949e] hover:text-white cursor-pointer ${isLast ? "opacity-20 cursor-not-allowed" : ""}`}
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(idx)}
                          title="Supprimer cette étape"
                          className="p-1.5 bg-red-950/30 hover:bg-red-900/60 text-red-400 hover:text-red-200 border border-red-800/40 rounded-lg transition-colors cursor-pointer ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Bottom collapsible footer if task has children */}
                    {hasChildren && (
                      <div className="border-t border-[#30363d]/40 px-3 py-1.5 bg-[#0d1117]/50 rounded-b-2xl flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => toggleCollapse(task.clientId)}
                          className={`w-full py-1.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            isCollapsed
                              ? "bg-blue-950/60 hover:bg-blue-900/80 text-blue-300 border-blue-700/60 shadow-sm"
                              : "bg-[#21262d]/60 hover:bg-[#30363d] text-[#8b949e] hover:text-white border-[#30363d]/70"
                          }`}
                          title={isCollapsed ? "Déplier les sous-tâches vers le bas" : "Replier les sous-tâches"}
                        >
                          {isCollapsed ? (
                            <>
                              <ChevronDown className="w-4 h-4 text-blue-400 shrink-0" />
                              <span>Contient {childrenCount} sous-tâche{childrenCount > 1 ? "s" : ""}</span>
                              <span className="text-[10px] text-blue-300 font-bold ml-1 bg-blue-500/20 px-2 py-0.5 rounded-md border border-blue-500/30">
                                Déplier
                              </span>
                            </>
                          ) : (
                            <>
                              <ChevronUp className="w-4 h-4 text-[#8b949e] shrink-0" />
                              <span>{childrenCount} sous-tâche{childrenCount > 1 ? "s" : ""}</span>
                              <span className="text-[10px] text-[#8b949e] font-medium ml-1 bg-[#161b22] px-2 py-0.5 rounded-md border border-[#30363d]">
                                Replier
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Contextual Sub-task Add Buttons with indentation */}
                  {addButtons.map((btn, bIdx) => {
                    const btnIndent = btn.level * 26;
                    return (
                      <div
                        key={`add-btn-${task.clientId}-${btn.level}-${bIdx}`}
                        style={{ marginLeft: `${btnIndent}px` }}
                        className="relative pt-1 pb-0.5"
                      >
                        {btn.level > 0 && (
                          <div
                            className="absolute top-0 bottom-0 -left-3.5 w-px bg-[#30363d]/60 pointer-events-none"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddStepAtLevel(idx, btn.level)}
                          className="w-full py-2 px-3 bg-[#13171f]/60 hover:bg-[#1c2128] text-[#8b949e] hover:text-white border border-dashed border-[#30363d]/80 hover:border-blue-500/60 rounded-xl text-xs font-medium flex items-center justify-start gap-2.5 transition-all cursor-pointer group shadow-sm"
                        >
                          <div
                            className={`p-1 rounded-md transition-colors ${
                              btn.isChild
                                ? "bg-purple-500/10 text-purple-400 group-hover:bg-purple-500/20 group-hover:text-purple-300"
                                : "bg-blue-500/10 text-blue-400 group-hover:bg-blue-500/20 group-hover:text-blue-300"
                            }`}
                          >
                            {btn.isChild ? (
                              <CornerDownRight className="w-3.5 h-3.5" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <span className="font-semibold text-[11px] sm:text-xs">
                            {btn.label}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </React.Fragment>
              );
              })}

              {/* Add next root button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleAddRootTask}
                  className="w-full py-2.5 bg-[#161b22]/70 hover:bg-[#21262d] text-[#8b949e] hover:text-white border border-dashed border-[#30363d] hover:border-blue-500/60 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-blue-400" /> Ajouter une nouvelle étape principale
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#30363d] bg-[#161b22]/90 backdrop-blur flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-[#8b949e]">
            <span className="font-semibold text-white">{tasks.length}</span> étape{tasks.length > 1 ? "s" : ""} configurée{tasks.length > 1 ? "s" : ""}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={saving}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl border border-[#30363d] transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Enregistrement..." : "Enregistrer le process"}
            </button>
          </div>
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[110] bg-black/90 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh] bg-[#161b22] rounded-2xl border border-[#30363d] p-2 overflow-hidden">
            <img
              src={previewImageUrl}
              alt="Aperçu plein écran"
              className="max-w-full max-h-[80vh] object-contain rounded-xl"
            />
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-4 right-4 p-2 bg-black/60 text-white hover:bg-black rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Video Lightbox Modal */}
      {previewVideoUrl && (
        <div
          className="fixed inset-0 z-[110] bg-black/90 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewVideoUrl(null)}
        >
          <div
            className="relative w-full max-w-3xl bg-[#161b22] rounded-2xl border border-[#30363d] p-4 overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#30363d]">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-purple-400" /> Aperçu Vidéo
              </span>
              <button
                type="button"
                onClick={() => setPreviewVideoUrl(null)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 aspect-video bg-black rounded-xl overflow-hidden flex items-center justify-center">
              {previewVideoUrl.includes("youtube.com") || previewVideoUrl.includes("youtu.be") ? (
                <iframe
                  src={
                    previewVideoUrl.includes("watch?v=")
                      ? previewVideoUrl.replace("watch?v=", "embed/")
                      : previewVideoUrl.replace("youtu.be/", "www.youtube.com/embed/")
                  }
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : previewVideoUrl.includes("loom.com") ? (
                <iframe
                  src={previewVideoUrl.replace("/share/", "/embed/")}
                  className="w-full h-full border-0"
                  allowFullScreen
                />
              ) : (
                <video src={previewVideoUrl} controls className="w-full h-full" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Resource Modal (Image upload, Video, External Link with Favicon) */}
      {resourceModalIndex !== null && tasks[resourceModalIndex] && (
        <TaskResourceModal
          isOpen={true}
          taskTitle={tasks[resourceModalIndex].nom}
          initialValues={{
            image_url: tasks[resourceModalIndex].image_url,
            video_url: tasks[resourceModalIndex].video_url,
            lien: tasks[resourceModalIndex].lien
          }}
          onClose={() => setResourceModalIndex(null)}
          onSave={resources => {
            pushToUndo();
            const updated = [...tasks];
            updated[resourceModalIndex] = {
              ...updated[resourceModalIndex],
              image_url: resources.image_url,
              video_url: resources.video_url,
              lien: resources.lien
            };
            setTasks(updated);
            setResourceModalIndex(null);
          }}
        />
      )}

      {/* Batch Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isConfirmBatchDeleteOpen}
        title="Supprimer les étapes sélectionnées"
        message={`Êtes-vous sûr de vouloir supprimer ${selectedClientIds.size} étape${selectedClientIds.size > 1 ? "s" : ""} ? Vous pourrez annuler cette action avec Ctrl+Z.`}
        confirmLabel="Supprimer définitivement"
        cancelLabel="Annuler"
        zIndex="z-[130]"
        onConfirm={handleConfirmBatchDelete}
        onClose={() => setIsConfirmBatchDeleteOpen(false)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 bg-blue-600 text-white border border-blue-400 font-semibold text-xs rounded-full shadow-2xl flex items-center gap-2 backdrop-blur animate-in fade-in slide-in-from-bottom-2">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Unsaved Changes Confirmation Modal */}
      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        title="Modifications du process non enregistrées"
        description="Des modifications ont été apportées aux étapes de ce process technique. Que souhaitez-vous faire avant de quitter ?"
        isSaving={saving}
        onSaveAndClose={async () => {
          await handleSave();
        }}
        onDiscardAndClose={() => {
          setShowUnsavedModal(false);
          onClose();
        }}
        onCancel={() => setShowUnsavedModal(false)}
      />
    </div>
  );

  if (!isOpen || !mounted) return null;

  return createPortal(modalContent, document.body);
}
