"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Check,
  Plus,
  Trash2,
  ListTodo,
  Settings2,
  ChevronDown
} from "lucide-react";
import {
  InterventionTaskItem,
  fetchCatalogueTasks,
  computeHierarchicalNumbers,
  cascadeToggleCompletion
} from "@/lib/taskService";
import EditInterventionTasksModal from "./EditInterventionTasksModal";

interface ItemTasksChecklistProps {
  itemId?: string | null;
  itemType: "prestation" | "produit";
  itemName: string;
  lineKey: string; // e.g. "presta-0", "prod-0"
  allTasks: InterventionTaskItem[];
  onTasksChange: (updatedTasks: InterventionTaskItem[]) => void;
  onPropagateCatalogue?: (itemId: string, type: "prestation" | "produit", taskNames: string[]) => Promise<void>;
  readOnly?: boolean;
}

export default function ItemTasksChecklist({
  itemId,
  itemType,
  itemName,
  lineKey,
  allTasks,
  onTasksChange,
  onPropagateCatalogue,
  readOnly = false
}: ItemTasksChecklistProps) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddingInline, setIsAddingInline] = useState(false);
  const [inlineTaskName, setInlineTaskName] = useState("");
  const [isExpanded, setIsExpanded] = useState(true);

  // Filter tasks belonging to this specific element
  const itemTasks = useMemo(() => {
    return allTasks.filter(t => {
      if (t.source_line_id === lineKey) return true;
      if (itemId && t.catalogue_item_id === itemId && t.catalogue_type === itemType) return true;
      if (!t.source_line_id && !t.catalogue_item_id && t.nom === itemName) return true;
      return false;
    });
  }, [allTasks, lineKey, itemId, itemType, itemName]);

  // Hierarchical numbering
  const numberedItemTasks = useMemo(() => {
    return computeHierarchicalNumbers(itemTasks);
  }, [itemTasks]);

  // Auto-initialize default task if this item has no tasks yet
  useEffect(() => {
    if (itemTasks.length === 0 && itemName.trim()) {
      if (itemId) {
        fetchCatalogueTasks(itemId, itemType).then(catTasks => {
          if (catTasks && catTasks.length > 0) {
            const newTasks: InterventionTaskItem[] = catTasks.map((ct, i) => ({
              intervention_id: "",
              catalogue_item_id: itemId,
              catalogue_type: itemType,
              source_line_id: lineKey,
              nom: ct.nom,
              ordre: i,
              level: ct.level ?? 0,
              h_number: ct.h_number,
              description: ct.description || null,
              lien: ct.lien || null,
              image_url: ct.image_url || null,
              video_url: ct.video_url || null,
              is_completed: false
            }));
            onTasksChange([...allTasks, ...newTasks]);
          } else {
            const defaultTask: InterventionTaskItem = {
              intervention_id: "",
              catalogue_item_id: itemId,
              catalogue_type: itemType,
              source_line_id: lineKey,
              nom: itemName,
              ordre: 0,
              level: 0,
              h_number: "1",
              is_completed: false
            };
            onTasksChange([...allTasks, defaultTask]);
          }
        });
      } else {
        const defaultTask: InterventionTaskItem = {
          intervention_id: "",
          catalogue_item_id: null,
          catalogue_type: itemType,
          source_line_id: lineKey,
          nom: itemName,
          ordre: 0,
          level: 0,
          h_number: "1",
          is_completed: false
        };
        onTasksChange([...allTasks, defaultTask]);
      }
    }
  }, [itemId, itemType, itemName, lineKey]);

  const completedCount = numberedItemTasks.filter(t => t.is_completed).length;
  const totalCount = numberedItemTasks.length;
  const isAllCompleted = totalCount > 0 && completedCount === totalCount;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleToggleTask = (taskIndexInItem: number) => {
    if (readOnly) return;
    const targetTask = numberedItemTasks[taskIndexInItem];
    if (!targetTask) return;

    const newCompleted = !targetTask.is_completed;
    const updatedNumberedItemTasks = cascadeToggleCompletion(numberedItemTasks, taskIndexInItem, newCompleted);

    // Merge back into allTasks
    const updatedMap = new Map(updatedNumberedItemTasks.map(t => [t.id || `${t.source_line_id}-${t.nom}-${t.ordre}`, t]));
    const updatedAllTasks = allTasks.map(t => {
      const key = t.id || `${t.source_line_id}-${t.nom}-${t.ordre}`;
      const match = updatedMap.get(key);
      if (match) return match;
      return t;
    });

    onTasksChange(updatedAllTasks);
  };

  const handleAddInlineTask = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inlineTaskName.trim();
    if (!trimmed) return;

    const newTask: InterventionTaskItem = {
      intervention_id: "",
      catalogue_item_id: itemId || null,
      catalogue_type: itemType,
      source_line_id: lineKey,
      nom: trimmed,
      ordre: itemTasks.length,
      level: 0,
      is_completed: false
    };

    onTasksChange([...allTasks, newTask]);
    setInlineTaskName("");
    setIsAddingInline(false);
  };

  const handleRemoveTask = (taskIndexInItem: number) => {
    if (readOnly) return;
    const targetTask = numberedItemTasks[taskIndexInItem];
    if (!targetTask) return;

    const updatedAllTasks = allTasks.filter(t => t !== targetTask && t.id !== targetTask.id);
    onTasksChange(updatedAllTasks);
  };

  const handleSaveModalTasks = async (updatedItemTasks: InterventionTaskItem[], propagate: boolean) => {
    const otherTasks = allTasks.filter(t => !itemTasks.includes(t));
    const taggedUpdated = updatedItemTasks.map((t, idx) => ({
      ...t,
      source_line_id: lineKey,
      catalogue_item_id: itemId || null,
      catalogue_type: itemType,
      ordre: idx
    }));

    onTasksChange([...otherTasks, ...taggedUpdated]);

    if (propagate && itemId && onPropagateCatalogue) {
      await onPropagateCatalogue(itemId, itemType, updatedItemTasks.map(t => t.nom));
    }
  };

  const getLevelStyles = (level: number) => {
    if (level === 0) {
      return {
        textSize: "text-xs font-bold text-white",
        badgeStyle: "bg-blue-600/20 text-blue-400 border-blue-500/30 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded",
        indent: 0
      };
    }
    if (level === 1) {
      return {
        textSize: "text-[11px] font-semibold text-slate-200",
        badgeStyle: "bg-cyan-950/50 text-cyan-300 border-cyan-800/40 text-[9px] font-mono px-1 py-0.5 rounded",
        indent: 16
      };
    }
    return {
      textSize: "text-[10px] font-normal text-slate-300",
      badgeStyle: "bg-slate-800/60 text-slate-400 border-slate-700/50 text-[9px] font-mono px-1 py-0.5 rounded",
      indent: Math.min(level * 16, 48)
    };
  };

  return (
    <div className="mt-2.5 pt-2.5 border-t border-[#30363d]/60 bg-[#0d1117]/60 rounded-xl p-2.5 sm:p-3 space-y-2">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setIsExpanded(prev => !prev)}
          className="flex items-center gap-2 text-left cursor-pointer group"
        >
          <div className={`p-1 rounded-md transition-colors ${
            isAllCompleted
              ? "bg-emerald-950/80 text-emerald-400 border border-emerald-700/60"
              : totalCount > 0
              ? "bg-sky-950/80 text-sky-400 border border-sky-700/60"
              : "bg-[#21262d] text-[#8b949e]"
          }`}>
            <ListTodo className="w-3.5 h-3.5" />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white group-hover:text-blue-300 transition-colors">
              Process & Checklist
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              isAllCompleted
                ? "bg-emerald-950 text-emerald-300 border-emerald-700 shadow-sm shadow-emerald-900/40"
                : totalCount > 0
                ? "bg-sky-950 text-sky-300 border-sky-800"
                : "bg-[#21262d] text-[#8b949e] border-[#30363d]"
            }`}>
              {completedCount}/{totalCount} ({percent}%)
            </span>
          </div>

          <ChevronDown className={`w-3.5 h-3.5 text-[#8b949e] transition-transform duration-200 ${
            isExpanded ? "rotate-180 text-white" : ""
          }`} />
        </button>

        {!readOnly && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsAddingInline(true)}
              className="px-2 py-1 bg-[#161b22] hover:bg-[#21262d] text-blue-400 hover:text-white border border-[#30363d] hover:border-blue-500 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
              title="Ajouter une étape pour cet élément"
            >
              <Plus className="w-3 h-3" />
              <span>Étape</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="p-1 bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-white border border-[#30363d] hover:border-gray-500 rounded-lg transition-all cursor-pointer"
              title="Gérer les étapes & le modèle catalogue"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Mini Progress Bar */}
      {totalCount > 0 && (
        <div className="w-full bg-[#161b22] h-1.5 rounded-full overflow-hidden border border-[#30363d]/50">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              isAllCompleted
                ? "bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                : "bg-gradient-to-r from-sky-500 to-blue-500"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {/* Tasks List */}
      {isExpanded && (
        <div className="space-y-1.5 pt-1 animate-in fade-in duration-150">
          {numberedItemTasks.length === 0 ? (
            <div className="text-[11px] text-[#8b949e] italic py-1 pl-1">
              Aucune tâche associée. Cliquez sur "+ Étape" pour en ajouter.
            </div>
          ) : (
            numberedItemTasks.map((t, idx) => {
              const level = t.level ?? 0;
              const styles = getLevelStyles(level);

              return (
                <div
                  key={`task-${lineKey}-${idx}`}
                  style={{ marginLeft: `${styles.indent}px` }}
                  className={`flex items-center justify-between gap-2 p-1.5 sm:p-2 rounded-lg border transition-all ${
                    t.is_completed
                      ? "bg-emerald-950/20 border-emerald-800/40 text-gray-300"
                      : "bg-[#161b22] border-[#30363d] hover:border-blue-500/50 text-white"
                  }`}
                >
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => handleToggleTask(idx)}
                    className={`flex items-center gap-2 text-left flex-1 min-w-0 ${
                      readOnly ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <div className="shrink-0">
                      {t.is_completed ? (
                        <div className="w-4 h-4 rounded bg-emerald-500 flex items-center justify-center shadow-[0_0_8px_rgba(16,185,129,0.6)]">
                          <Check className="w-3 h-3 text-[#0d1117] stroke-[3.5]" />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded border border-gray-500 hover:border-blue-400 bg-[#0d1117]" />
                      )}
                    </div>

                    <span className={`border ${styles.badgeStyle}`}>
                      {t.h_number || `${idx + 1}`}
                    </span>

                    <span className={`truncate ${styles.textSize} ${t.is_completed ? "line-through text-[#8b949e]" : ""}`}>
                      {t.nom}
                    </span>
                  </button>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTask(idx)}
                      className="p-1 text-[#8b949e] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer rounded"
                      title="Supprimer cette étape"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })
          )}

          {/* Inline Add Input */}
          {isAddingInline && (
            <form onSubmit={handleAddInlineTask} className="flex items-center gap-2 pt-1 animate-in fade-in duration-150">
              <input
                type="text"
                autoFocus
                value={inlineTaskName}
                onChange={e => setInlineTaskName(e.target.value)}
                placeholder="Intitulé de la sous-étape..."
                className="flex-1 bg-[#161b22] border border-blue-500/80 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none placeholder-[#8b949e]"
              />
              <button
                type="submit"
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Ajouter
              </button>
              <button
                type="button"
                onClick={() => {
                  setInlineTaskName("");
                  setIsAddingInline(false);
                }}
                className="p-1 text-[#8b949e] hover:text-white text-xs cursor-pointer"
              >
                Annuler
              </button>
            </form>
          )}
        </div>
      )}

      {/* Full Modal for editing process */}
      {isEditModalOpen && (
        <EditInterventionTasksModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          tasks={numberedItemTasks}
          catalogueItemInfo={{
            itemId: itemId || "",
            type: itemType,
            name: itemName
          }}
          onSaveTasks={handleSaveModalTasks}
        />
      )}
    </div>
  );
}
