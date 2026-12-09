"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ListTodo,
  CheckCircle2,
  Edit2,
  ExternalLink,
  ImageIcon,
  Video,
  X,
  Eye,
  ChevronDown,
  ChevronRight,
  Layers,
  Sparkles,
  Globe
} from "lucide-react";
import {
  InterventionTaskItem,
  calculateTaskProgress,
  computeHierarchicalNumbers,
  cascadeToggleCompletion,
  getTaskDefaultAccordionState,
  notifyTaskCompleted
} from "@/lib/taskService";
import TaskCircularProgress from "./TaskCircularProgress";
import EditInterventionTasksModal from "./EditInterventionTasksModal";
import { extractHostname, getFaviconUrl } from "./TaskResourceModal";

interface InterventionTasksChecklistProps {
  tasks: InterventionTaskItem[];
  onTasksChange: (updatedTasks: InterventionTaskItem[]) => void;
  onPropagateCatalogue?: (itemId: string, type: "prestation" | "produit", taskNames: string[]) => Promise<void>;
  currentTechId?: string | null;
  currentTechName?: string | null;
  readOnly?: boolean;
  className?: string;
}

export default function InterventionTasksChecklist({
  tasks,
  onTasksChange,
  onPropagateCatalogue,
  currentTechId = null,
  currentTechName = null,
  readOnly = false,
  className = ""
}: InterventionTasksChecklistProps) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedTaskItem, setSelectedTaskItem] = useState<{ itemId: string; type: "prestation" | "produit"; name: string } | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);

  // Manual accordion overrides by task h_number
  const [manualAccordionState, setManualAccordionState] = useState<Record<string, boolean>>({});

  // Ensure hierarchical numbering is computed
  const numberedTasks = useMemo(() => {
    return computeHierarchicalNumbers(tasks);
  }, [tasks]);

  const { total, completed, percent, isAllCompleted } = calculateTaskProgress(numberedTasks);

  // Check if a task has children
  const hasChildren = (task: InterventionTaskItem) => {
    if (!task.h_number) return false;
    const prefix = `${task.h_number}.`;
    return numberedTasks.some(t => t.h_number && t.h_number.startsWith(prefix));
  };

  // Get descendants of a task
  const getDescendants = (task: InterventionTaskItem) => {
    if (!task.h_number) return [];
    const prefix = `${task.h_number}.`;
    return numberedTasks.filter(t => t.h_number && t.h_number.startsWith(prefix));
  };

  // Determine if a parent task is expanded (respects default rule, but allows manual toggle)
  const isTaskExpanded = (task: InterventionTaskItem) => {
    if (!task.h_number) return true;
    if (task.h_number in manualAccordionState) {
      return manualAccordionState[task.h_number];
    }
    // Default rule:
    // Si entamé => ouvert par défaut (true)
    // Si 100% complété ou 0% complété => fermé par défaut (false)
    return getTaskDefaultAccordionState(task, numberedTasks);
  };

  const handleToggleAccordion = (e: React.MouseEvent, hNumber: string) => {
    e.stopPropagation();
    const task = numberedTasks.find(t => t.h_number === hNumber);
    if (!task) return;
    const currentState = isTaskExpanded(task);
    setManualAccordionState(prev => ({
      ...prev,
      [hNumber]: !currentState
    }));
  };

  // Check if a task is visible (all its ancestors must be expanded)
  const isTaskVisible = (task: InterventionTaskItem) => {
    if (!task.h_number || (task.level ?? 0) === 0) return true;

    // Check all ancestor prefixes (e.g. for "1.2.3", check "1" and "1.2")
    const parts = task.h_number.split(".");
    for (let i = 1; i < parts.length; i++) {
      const ancestorH = parts.slice(0, i).join(".");
      const ancestor = numberedTasks.find(t => t.h_number === ancestorH);
      if (ancestor && !isTaskExpanded(ancestor)) {
        return false;
      }
    }
    return true;
  };

  // Toggle completion with CASCADE
  const handleToggleTask = (index: number) => {
    if (readOnly) return;
    const target = numberedTasks[index];
    if (!target) return;

    const nextCompleted = !target.is_completed;
    const targetHNumber = target.h_number || "";

    if (nextCompleted) {
      let newlyCompletedCount = 0;
      numberedTasks.forEach((t, i) => {
        const isTarget = i === index;
        const isDescendant = targetHNumber && t.h_number && t.h_number.startsWith(`${targetHNumber}.`);
        if ((isTarget || isDescendant) && !t.is_completed) {
          newlyCompletedCount++;
        }
      });

      if (newlyCompletedCount > 0) {
        notifyTaskCompleted(currentTechId, currentTechName, newlyCompletedCount);
      }
    }

    const updated = cascadeToggleCompletion(
      numberedTasks,
      index,
      nextCompleted,
      currentTechId,
      currentTechName
    );
    onTasksChange(updated);
  };

  const handleOpenEditModal = (taskItem?: { itemId: string; type: "prestation" | "produit"; name: string }) => {
    setSelectedTaskItem(taskItem || null);
    setIsEditModalOpen(true);
  };

  const handleSaveModalTasks = async (updatedTasks: InterventionTaskItem[], propagate: boolean) => {
    onTasksChange(updatedTasks);
    if (propagate && selectedTaskItem && onPropagateCatalogue) {
      const names = updatedTasks
        .filter(t => t.catalogue_item_id === selectedTaskItem.itemId || !t.catalogue_item_id)
        .map(t => t.nom.trim())
        .filter(Boolean);
      await onPropagateCatalogue(selectedTaskItem.itemId, selectedTaskItem.type, names);
    }
  };

  // Typography based on the 3 top levels
  const getLevelStyles = (level: number, isCompleted: boolean) => {
    if (level === 0) {
      return {
        textSize: "text-sm sm:text-base font-bold",
        textColor: isCompleted ? "line-through text-[#8b949e]" : "text-white",
        badgeStyle: isCompleted
          ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/40"
          : "bg-blue-900/30 text-blue-400 border-blue-700/50",
        containerStyle: isCompleted
          ? "bg-emerald-950/15 border-emerald-900/40"
          : "bg-[#161b22] border-[#30363d] shadow-sm",
        indentPadding: 0
      };
    }
    if (level === 1) {
      return {
        textSize: "text-xs sm:text-sm font-semibold",
        textColor: isCompleted ? "line-through text-[#8b949e]" : "text-slate-200",
        badgeStyle: isCompleted
          ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/40 text-[11px]"
          : "bg-cyan-950/50 text-cyan-300 border-cyan-800/40 text-[11px]",
        containerStyle: isCompleted
          ? "bg-emerald-950/10 border-emerald-900/30"
          : "bg-[#13171f] border-[#262c36]",
        indentPadding: 24
      };
    }
    // Level 2+
    return {
      textSize: "text-[11px] sm:text-xs font-normal",
      textColor: isCompleted ? "line-through text-[#8b949e]" : "text-slate-300",
      badgeStyle: isCompleted
        ? "bg-emerald-950/30 text-emerald-400 border-emerald-800/30 text-[10px]"
        : "bg-slate-800/60 text-slate-400 border-slate-700/50 text-[10px]",
      containerStyle: isCompleted
        ? "bg-emerald-950/5 border-emerald-900/20"
        : "bg-[#0f131a] border-[#1e232d]",
      indentPadding: Math.min(level * 24, 72)
    };
  };

  return (
    <>
      <div className={`bg-[#161b22] border border-[#30363d] rounded-3xl p-4 sm:p-6 shadow-xl space-y-4 ${className}`}>
        {/* Header & Progress Stats */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#30363d] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-950/80 border border-blue-800/80 rounded-2xl text-blue-400 shrink-0 shadow-inner">
              <ListTodo className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white">Checklist Technique & Process</h3>
                {total > 0 && (
                  <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                    isAllCompleted
                      ? "bg-emerald-950/80 text-emerald-300 border-emerald-800"
                      : "bg-blue-950/80 text-blue-300 border-blue-800"
                  }`}>
                    {completed}/{total} ({percent}%)
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8b949e]">
                {total === 0 
                  ? "Aucune tâche définie pour le moment." 
                  : isAllCompleted 
                  ? "✓ Toutes les étapes et sous-étapes sont complétées." 
                  : "Cochez une tâche pour valider instantanément ses sous-étapes en cascade."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center">
            <TaskCircularProgress completed={completed} total={total} size={40} strokeWidth={4} />
            {!readOnly && (
              <button
                type="button"
                onClick={() => handleOpenEditModal()}
                className="px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-all border border-[#30363d] cursor-pointer shadow-sm"
                title="Modifier les tâches de l'intervention"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Gérer le process</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress bar line */}
        {total > 0 && (
          <div className="w-full bg-[#0d1117] h-2 rounded-full overflow-hidden border border-[#30363d]/50 p-0.5">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                isAllCompleted
                  ? "bg-emerald-500 shadow-sm shadow-emerald-500/50"
                  : "bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        )}

        {/* Task List with Foldable Tree / Accordions */}
        <div className="space-y-1.5 pt-1">
          {numberedTasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#8b949e] italic border border-dashed border-[#30363d] rounded-2xl bg-[#0d1117]/40">
              Aucune tâche active. Ajoutez des prestations ou produits pour charger automatiquement les process techniques.
            </div>
          ) : (
            numberedTasks.map((task, idx) => {
              if (!isTaskVisible(task)) return null;

              const level = task.level ?? 0;
              const hasSubs = hasChildren(task);
              const descendants = getDescendants(task);
              const subCompletedCount = descendants.filter(d => d.is_completed).length;
              const isExpanded = isTaskExpanded(task);
              const styles = getLevelStyles(level, task.is_completed);

              return (
                <div
                  key={task.id || `t-${idx}`}
                  style={{ marginLeft: `${styles.indentPadding}px` }}
                  className={`group relative rounded-2xl border transition-all duration-150 select-none ${styles.containerStyle} ${
                    task.is_completed ? "opacity-85" : "hover:border-blue-500/40"
                  }`}
                >
                  {/* Visual tree guide line */}
                  {level > 0 && (
                    <div
                      className="absolute top-0 bottom-0 -left-3 w-px bg-[#30363d] pointer-events-none"
                      style={{ height: "100%" }}
                    />
                  )}

                  {/* Task Header Row */}
                  <div className="flex items-stretch justify-between select-none">
                    {/* Left: Checkbox + Number badge + Title & details (Validates on click) */}
                    <div
                      onClick={() => handleToggleTask(idx)}
                      className="p-3 flex items-start gap-3 cursor-pointer min-w-0 flex-initial max-w-[70%] sm:max-w-[75%] rounded-l-2xl hover:bg-white/[0.02] transition-colors"
                      title={hasSubs ? "Valider cette section et toutes ses sous-tâches en cascade" : "Valider cette tâche"}
                    >
                    {/* Checkbox button */}
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleToggleTask(idx);
                      }}
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all shrink-0 mt-0.5 cursor-pointer ${
                        task.is_completed
                          ? "bg-emerald-600 border-emerald-500 text-white shadow-sm shadow-emerald-500/40"
                          : "bg-[#0d1117] border-gray-600 group-hover:border-blue-400 text-transparent"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>

                    {/* Hierarchical Number Badge */}
                    <div className="mt-0.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded font-mono font-bold border ${styles.badgeStyle}`}>
                        {task.h_number || `${idx + 1}`}
                      </span>
                    </div>

                    {/* Task Title and Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className={`break-words tracking-tight ${styles.textSize} ${styles.textColor}`}>
                          {task.nom}
                        </span>

                        {/* Completed info or Subtasks badge */}
                        <div className="flex items-center gap-2 shrink-0">
                          {hasSubs && (
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                              subCompletedCount === descendants.length
                                ? "bg-emerald-950/60 text-emerald-300 border-emerald-800"
                                : subCompletedCount > 0
                                ? "bg-amber-950/60 text-amber-300 border-amber-800"
                                : "bg-slate-800/60 text-slate-400 border-slate-700"
                            }`}>
                              {subCompletedCount}/{descendants.length} sous-tâches
                            </span>
                          )}

                          {task.is_completed && (
                            <span className="text-[10px] font-mono font-bold text-emerald-400/90 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-full">
                              ✓ Validée
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Summary description preview if collapsed or subtle */}
                      {task.description && (
                        <p className="text-[11px] text-[#8b949e] mt-1 leading-relaxed line-clamp-2">
                          {task.description}
                        </p>
                      )}

                      {/* 3. Liens externes avec favicon du site cible */}
                      {task.lien && (
                        <div className="mt-2" onClick={e => e.stopPropagation()}>
                          <a
                            href={task.lien.startsWith("http") ? task.lien : `https://${task.lien}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#0d1117] hover:bg-[#161b22] text-blue-300 border border-blue-500/30 hover:border-blue-500/60 rounded-xl text-xs font-medium transition-all group shadow-sm"
                          >
                            {getFaviconUrl(task.lien) ? (
                              <img
                                src={getFaviconUrl(task.lien)!}
                                alt="fav"
                                className="w-3.5 h-3.5 rounded-sm object-contain"
                                onError={e => {
                                  (e.target as HTMLElement).style.display = "none";
                                }}
                              />
                            ) : (
                              <Globe className="w-3.5 h-3.5 text-blue-400" />
                            )}
                            <span className="font-semibold text-white group-hover:text-blue-200 truncate max-w-[200px]">
                              {extractHostname(task.lien)}
                            </span>
                            <ExternalLink className="w-3 h-3 text-[#8b949e] group-hover:text-blue-400 shrink-0" />
                          </a>
                        </div>
                      )}

                      {/* 4. Images & Vidéos */}
                      {(task.image_url || task.video_url) && (
                        <div className="flex items-center gap-2 mt-2 flex-wrap text-xs" onClick={e => e.stopPropagation()}>
                          {task.image_url && (
                            <button
                              type="button"
                              onClick={() => setPreviewImageUrl(task.image_url || null)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/50 rounded-xl text-xs font-medium transition-colors cursor-pointer shadow-sm"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Schéma / Photo</span>
                              <Eye className="w-3 h-3 text-[#8b949e]" />
                            </button>
                          )}

                          {task.video_url && (
                            <button
                              type="button"
                              onClick={() => setPreviewVideoUrl(task.video_url || null)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-950/40 hover:bg-purple-900/60 text-purple-300 border border-purple-800/50 rounded-xl text-xs font-medium transition-colors cursor-pointer shadow-sm"
                            >
                              <Video className="w-3.5 h-3.5 text-purple-400" />
                              <span>Tutoriel Vidéo</span>
                              <Eye className="w-3 h-3 text-[#8b949e]" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                    {/* Right zone: Accordion toggle if hasSubs, or direct validation */}
                    {hasSubs ? (
                      <div
                        onClick={e => handleToggleAccordion(e, task.h_number!)}
                        className="flex items-center justify-end p-3 pl-4 flex-1 cursor-pointer hover:bg-blue-500/[0.05] rounded-r-2xl transition-all group/rightzone"
                        title={isExpanded ? "Cliquer pour replier les sous-étapes" : "Cliquer pour déplier les sous-étapes"}
                      >
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleToggleAccordion(e, task.h_number!);
                          }}
                          title={isExpanded ? "Replier les sous-étapes" : "Déplier les sous-étapes"}
                          className={`p-1.5 sm:p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center shrink-0 shadow-lg group-hover/rightzone:scale-105 ${
                            isExpanded
                              ? "bg-blue-600/30 border-blue-500/70 text-blue-300 group-hover/rightzone:bg-blue-600/50 group-hover/rightzone:text-white ring-2 ring-blue-500/30 shadow-blue-950/60"
                              : "bg-[#161f30] border-blue-600/60 text-sky-400 group-hover/rightzone:bg-blue-900/60 group-hover/rightzone:border-blue-400 group-hover/rightzone:text-white shadow-blue-950/60"
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3] text-blue-300 transition-colors" />
                          ) : (
                            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3] text-sky-300 transition-colors" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <div
                        onClick={() => handleToggleTask(idx)}
                        className="flex-1 cursor-pointer rounded-r-2xl"
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Edit Modal */}
        {isEditModalOpen && (
          <EditInterventionTasksModal
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
            tasks={numberedTasks}
            catalogueItemInfo={selectedTaskItem}
            onSaveTasks={handleSaveModalTasks}
          />
        )}
      </div>

      {/* Image Preview Lightbox */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl border border-[#30363d] bg-[#161b22] p-2" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-4 right-4 p-2 bg-black/60 hover:bg-black text-white rounded-full z-10 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImageUrl}
              alt="Aperçu schéma"
              className="w-auto h-auto max-h-[82vh] max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* Video Preview Lightbox */}
      {previewVideoUrl && (
        <div
          className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewVideoUrl(null)}
        >
          <div
            className="relative w-full max-w-3xl bg-[#161b22] rounded-2xl border border-[#30363d] p-4 overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#30363d]">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-purple-400" /> Tutoriel Vidéo
              </span>
              <button
                type="button"
                onClick={() => setPreviewVideoUrl(null)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] cursor-pointer"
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
    </>
  );
}
