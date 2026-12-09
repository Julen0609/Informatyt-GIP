"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  ChevronRight,
  ChevronDown,
  Check,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Pencil,
  Package,
  Wrench,
  ShieldCheck,
  Clock,
  Briefcase,
  Settings2,
  Sparkles,
  Unlink,
  ExternalLink,
  PartyPopper,
  Zap,
  Image as ImageIcon,
  Video,
  Globe,
  Ticket,
  X,
  Repeat
} from "lucide-react";
import {
  InterventionTaskItem,
  fetchCatalogueTasks,
  saveCatalogueTasks,
  CatalogueTaskInput,
  notifyTaskCompleted,
  computeHierarchicalNumbers,
  cascadeToggleCompletion,
  getTaskDefaultAccordionState
} from "@/lib/taskService";
import EditInterventionTasksModal from "./EditInterventionTasksModal";
import TaskCircularProgress from "./TaskCircularProgress";
import { NumericInput } from "./NumericInput";
import { extractHostname, getFaviconUrl } from "./TaskResourceModal";

export interface InterventionElementCardProps {
  id?: string;
  itemId?: string | null;
  prestationLigneId?: string | null;
  produitLigneId?: string | null;
  abonnementVenteLigneId?: string | null;
  type: "prestation" | "produit" | "abonnement_vente" | "antivirus" | "ticket" | "partenaire" | "magic_intervention";
  title: string;
  subtitle?: string;
  description?: string;
  priceHT: number;
  basePriceHT?: number;
  isOffert?: boolean;
  isAligned?: boolean;
  remise?: number;
  isHourly?: boolean;
  hoursOrQty?: number;
  onQuantityChange?: (newQty: number) => void;
  onEdit?: () => void;
  onCommercialEdit?: () => void;
  onDelete?: () => void;
  onUnlink?: () => void;
  lineKey: string;
  allTasks: InterventionTaskItem[];
  onTasksChange: (tasks: InterventionTaskItem[]) => void;
  onPropagateCatalogue?: (itemId: string, type: "prestation" | "produit" | "abonnement_vente", taskNames: (string | CatalogueTaskInput)[]) => Promise<void>;
  readOnly?: boolean;
  defaultExpanded?: boolean;
  currentTechId?: string | null;
  currentTechName?: string | null;
  clientId?: string | null;
  bdfUrl?: string | null;
  isZeroTva?: boolean;
  isExpired?: boolean;
}

export default function InterventionElementCard({
  id,
  itemId,
  prestationLigneId,
  produitLigneId,
  abonnementVenteLigneId,
  type,
  title,
  subtitle,
  description,
  priceHT,
  basePriceHT,
  isOffert = false,
  isAligned = false,
  remise = 0,
  isHourly = false,
  hoursOrQty = 1,
  onQuantityChange,
  onEdit,
  onCommercialEdit,
  onDelete,
  onUnlink,
  lineKey,
  allTasks,
  onTasksChange,
  onPropagateCatalogue,
  readOnly = false,
  defaultExpanded = false,
  currentTechId,
  currentTechName,
  clientId,
  bdfUrl,
  isZeroTva = false,
  isExpired = false
}: InterventionElementCardProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isAddingInline, setIsAddingInline] = useState<boolean>(false);
  const [inlineTaskName, setInlineTaskName] = useState<string>("");
  const [inlineTaskDesc, setInlineTaskDesc] = useState<string>("");
  const [inlineTaskLien, setInlineTaskLien] = useState<string>("");
  const [showInlineDetails, setShowInlineDetails] = useState<boolean>(false);

  // Animation trigger states
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [show100Celebration, setShow100Celebration] = useState<boolean>(false);

  const supportsTasks = type === "prestation" || type === "produit" || type === "abonnement_vente";

  // Filter tasks belonging specifically to this element row
  const rawItemTasks = useMemo(() => {
    return allTasks.filter(t => {
      if (prestationLigneId && t.prestation_ligne_id === prestationLigneId) return true;
      if (produitLigneId && t.produit_ligne_id === produitLigneId) return true;
      if (abonnementVenteLigneId && t.abonnement_vente_ligne_id === abonnementVenteLigneId) return true;
      if (lineKey && t.source_line_id === lineKey) return true;
      // Fallback strictly when neither task nor card has specific line/prestation/product IDs
      if (!t.source_line_id && !t.prestation_ligne_id && !t.produit_ligne_id && !t.abonnement_vente_ligne_id && !lineKey && !prestationLigneId && !produitLigneId && !abonnementVenteLigneId) {
        if (itemId && t.catalogue_item_id === itemId && (!t.catalogue_type || t.catalogue_type === type)) return true;
        if (t.nom && title && t.nom.toLowerCase().trim() === title.toLowerCase().trim()) return true;
      }
      return false;
    });
  }, [allTasks, prestationLigneId, produitLigneId, abonnementVenteLigneId, lineKey, itemId, title, type]);

  // Compute hierarchical numbers (1, 1.1, 1.2, 1.2.1...) and levels
  const itemTasks = useMemo(() => {
    return computeHierarchicalNumbers(rawItemTasks);
  }, [rawItemTasks]);

  // Manual accordion overrides by task h_number
  const [manualAccordionState, setManualAccordionState] = useState<Record<string, boolean>>({});
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);

  // Check if a task has children
  const hasChildren = (task: InterventionTaskItem) => {
    if (!task.h_number) return false;
    const prefix = `${task.h_number}.`;
    return itemTasks.some(t => t.h_number && t.h_number.startsWith(prefix));
  };

  // Get descendants of a task
  const getDescendants = (task: InterventionTaskItem) => {
    if (!task.h_number) return [];
    const prefix = `${task.h_number}.`;
    return itemTasks.filter(t => t.h_number && t.h_number.startsWith(prefix));
  };

  // Determine if a parent task is expanded (respects default rule, allows manual toggle)
  const isTaskExpanded = (task: InterventionTaskItem) => {
    if (!task.h_number) return true;
    if (task.h_number in manualAccordionState) {
      return manualAccordionState[task.h_number];
    }
    // Default rule:
    // Si entamé => ouvert par défaut (true)
    // Si 100% complété ou 0% complété => fermé par défaut (false)
    return getTaskDefaultAccordionState(task, itemTasks);
  };

  const handleToggleAccordion = (e: React.MouseEvent, hNumber: string) => {
    e.stopPropagation();
    const task = itemTasks.find(t => t.h_number === hNumber);
    if (!task) return;
    const currentState = isTaskExpanded(task);
    setManualAccordionState(prev => ({
      ...prev,
      [hNumber]: !currentState
    }));
  };

  const hasAnyParents = useMemo(() => {
    return itemTasks.some(t => hasChildren(t));
  }, [itemTasks]);

  const areAllParentsExpanded = useMemo(() => {
    const parents = itemTasks.filter(t => hasChildren(t));
    if (parents.length === 0) return false;
    return parents.every(t => isTaskExpanded(t));
  }, [itemTasks, manualAccordionState]);

  const handleToggleAllAccordions = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextState = !areAllParentsExpanded;
    const newStates: Record<string, boolean> = {};
    itemTasks.forEach(t => {
      if (hasChildren(t) && t.h_number) {
        newStates[t.h_number] = nextState;
      }
    });
    setManualAccordionState(newStates);
  };

  // Check if a task is visible (all its ancestors must be expanded)
  const isTaskVisible = (task: InterventionTaskItem) => {
    if (!task.h_number || (task.level ?? 0) === 0) return true;
    const parts = task.h_number.split(".");
    for (let i = 1; i < parts.length; i++) {
      const ancestorH = parts.slice(0, i).join(".");
      const ancestor = itemTasks.find(t => t.h_number === ancestorH);
      if (ancestor && !isTaskExpanded(ancestor)) {
        return false;
      }
    }
    return true;
  };

  const validCatalogueType: "prestation" | "produit" | "abonnement_vente" | null =
    type === "prestation" || type === "produit" || type === "abonnement_vente" ? type : null;

  const completedCount = itemTasks.filter(t => t.is_completed).length;
  const totalCount = itemTasks.length;
  const isAllCompleted = totalCount > 0 && completedCount === totalCount;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const effectiveBdfUrl =
    bdfUrl || (clientId ? `https://bdf-five.vercel.app/bitpanel?clientId=${clientId}` : `https://bdf-five.vercel.app/bitpanel`);

  // Trigger celebration animation whenever an element reaches 100%
  useEffect(() => {
    if (isAllCompleted) {
      setShow100Celebration(true);
      const timer = setTimeout(() => setShow100Celebration(false), 4000);
      return () => clearTimeout(timer);
    } else {
      setShow100Celebration(false);
    }
  }, [isAllCompleted]);

  // Toggle completion with cascade across all descendants
  const handleToggleTask = (taskIndexInItem: number) => {
    const targetTask = itemTasks[taskIndexInItem];
    if (!targetTask) return;

    const newCompleted = !targetTask.is_completed;
    const targetHNumber = targetTask.h_number || "";

    if (newCompleted) {
      setJustCompletedIndex(taskIndexInItem);
      setTimeout(() => setJustCompletedIndex(null), 1000);

      // Count all tasks in this hierarchy branch that transition from uncompleted to completed
      let newlyCompletedCount = 0;
      itemTasks.forEach((t, i) => {
        const isTarget = i === taskIndexInItem;
        const isDescendant = targetHNumber && t.h_number && t.h_number.startsWith(`${targetHNumber}.`);
        if ((isTarget || isDescendant) && !t.is_completed) {
          newlyCompletedCount++;
        }
      });

      if (newlyCompletedCount > 0) {
        notifyTaskCompleted(currentTechId, currentTechName, newlyCompletedCount);
      }
    }

    const updatedItemTasks = cascadeToggleCompletion(
      itemTasks,
      taskIndexInItem,
      newCompleted,
      currentTechId,
      currentTechName
    );

    // Synchronize changes back into allTasks
    const rawSet = new Set(rawItemTasks);
    let itemIdx = 0;
    const updatedAllTasks = allTasks.map(t => {
      if (rawSet.has(t)) {
        const updated = updatedItemTasks[itemIdx++];
        return updated || t;
      }
      return t;
    });

    if (itemIdx < updatedItemTasks.length) {
      for (let i = itemIdx; i < updatedItemTasks.length; i++) {
        updatedAllTasks.push(updatedItemTasks[i]);
      }
    }

    onTasksChange(updatedAllTasks);
  };

  const handleAddInlineTask = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inlineTaskName.trim();
    if (!trimmed) return;

    const newTask: InterventionTaskItem = {
      intervention_id: "",
      prestation_ligne_id: prestationLigneId || null,
      produit_ligne_id: produitLigneId || null,
      catalogue_item_id: itemId || null,
      catalogue_type: validCatalogueType,
      source_line_id: lineKey,
      nom: trimmed,
      description: inlineTaskDesc.trim() || null,
      lien: inlineTaskLien.trim() || null,
      ordre: itemTasks.length,
      is_completed: false,
      level: 0
    };

    onTasksChange([...allTasks, newTask]);
    setInlineTaskName("");
    setInlineTaskDesc("");
    setInlineTaskLien("");
    setShowInlineDetails(false);
    setIsAddingInline(false);
  };

  const handleRemoveTask = (taskIndexInItem: number) => {
    if (readOnly) return;
    const targetTask = itemTasks[taskIndexInItem];
    if (!targetTask) return;

    const toRemoveIndices = new Set<number>([taskIndexInItem]);
    if (targetTask.h_number) {
      const prefix = `${targetTask.h_number}.`;
      itemTasks.forEach((t, i) => {
        if (t.h_number && t.h_number.startsWith(prefix)) {
          toRemoveIndices.add(i);
        }
      });
    }

    const tasksToRemove = new Set(Array.from(toRemoveIndices).map(i => rawItemTasks[i]).filter(Boolean));
    const updatedAllTasks = allTasks.filter(t => !tasksToRemove.has(t));
    onTasksChange(updatedAllTasks);
  };

  const handleSaveModalTasks = async (updatedItemTasks: InterventionTaskItem[], propagate: boolean) => {
    const rawSet = new Set(rawItemTasks);
    const otherTasks = allTasks.filter(t => !rawSet.has(t));
    const taggedUpdated: InterventionTaskItem[] = updatedItemTasks.map((t, idx) => ({
      ...t,
      prestation_ligne_id: prestationLigneId || null,
      produit_ligne_id: produitLigneId || null,
      source_line_id: lineKey,
      catalogue_item_id: itemId || null,
      catalogue_type: validCatalogueType,
      ordre: idx
    }));

    onTasksChange([...otherTasks, ...taggedUpdated]);

    if (propagate && itemId && onPropagateCatalogue && (type === "prestation" || type === "produit" || type === "abonnement_vente")) {
      await onPropagateCatalogue(itemId, type, updatedItemTasks.map(t => ({
        nom: t.nom,
        description: t.description || null,
        lien: t.lien || null
      })));
    }
  };

  let Icon = Wrench;
  let accentColor = "text-sky-400";
  let borderAccent = "hover:border-sky-500/50";
  if (type === "produit") {
    Icon = Package;
    accentColor = "text-emerald-400";
    borderAccent = "hover:border-emerald-500/50";
  } else if (type === "abonnement_vente") {
    Icon = Repeat;
    accentColor = "text-violet-400";
    borderAccent = "hover:border-violet-500/50";
  } else if (type === "antivirus") {
    Icon = ShieldCheck;
    accentColor = "text-amber-400";
    borderAccent = "hover:border-amber-500/50";
  } else if (type === "ticket") {
    Icon = Ticket;
    accentColor = "text-purple-400";
    borderAccent = "hover:border-purple-500/50";
  } else if (type === "partenaire") {
    Icon = Briefcase;
    accentColor = "text-indigo-400";
    borderAccent = "hover:border-indigo-500/50";
  } else if (type === "magic_intervention") {
    Icon = Sparkles;
    accentColor = "text-purple-400";
    borderAccent = "hover:border-purple-500/50";
  }

  const isRefund = !isOffert && priceHT < 0;

  return (
    <div
      className={`rounded-2xl border transition-all duration-300 relative overflow-hidden ${
        isAllCompleted
          ? "bg-gradient-to-r from-[#161b22] via-[#0d281e]/40 to-[#161b22] border-emerald-600/60 shadow-lg shadow-emerald-950/40"
          : isExpanded
          ? "bg-[#161b22] border-[#30363d] shadow-xl"
          : isExpired
          ? "bg-[#161b22]/95 border-red-900/50 hover:border-red-500/60 shadow-inner"
          : "bg-[#0d1117]/90 border-[#30363d]/80 hover:bg-[#161b22]/90 " + borderAccent
      }`}
    >
      {/* 100% Completion Celebration Banner Effect */}
      {show100Celebration && (
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-500 animate-pulse z-10" />
      )}

      {/* Effet rayé / hachuré pour élément arrivé à échéance (<= 0 jour) */}
      {isExpired && (
        <div
          className="absolute inset-0 pointer-events-none rounded-2xl z-0"
          style={{
            background:
              "repeating-linear-gradient(-45deg, rgba(239, 68, 68, 0.22) 0px, rgba(239, 68, 68, 0.22) 4px, transparent 4px, transparent 15px)"
          }}
          title="Abonnement arrivé à expiration"
        />
      )}

      {/* 1. COMPACT HEADER BAR (CLICKABLE TO EXPAND/COLLAPSE) */}
      <div
        onClick={() => setIsExpanded(prev => !prev)}
        className="p-3 sm:p-3.5 flex items-center justify-between gap-3 cursor-pointer select-none relative z-10"
      >
        {/* Left Side: Arrow + Icon + Title + Badges */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              setIsExpanded(prev => !prev);
            }}
            className="p-1 text-gray-400 hover:text-white rounded-lg transition-transform"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-blue-400 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 shrink-0" />
            )}
          </button>

          <div className="hidden sm:flex p-1.5 rounded-lg bg-[#0d1117] border border-[#30363d] shrink-0">
            <Icon className={`w-4 h-4 ${accentColor}`} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-xs sm:text-sm font-bold truncate transition-colors ${
                isAllCompleted ? "text-emerald-300" : "text-white"
              }`}>
                {(((hoursOrQty || 1) > 1 || isHourly) && type !== "magic_intervention") ? (
                  <span className="text-sky-400 font-mono font-bold mr-1">
                    {isHourly ? `${hoursOrQty}h` : `${hoursOrQty}x`}
                  </span>
                ) : null}
                {title}
              </span>

              {isAllCompleted && (
                <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-700/80 px-2 py-0.5 rounded-full font-extrabold flex items-center gap-1 shadow-sm shadow-emerald-950 animate-in zoom-in-95 duration-200">
                  <Sparkles className="w-3 h-3 text-emerald-400 animate-pulse" />
                  <span>100% Validé</span>
                </span>
              )}

              {/* Commercial Badges */}
              {isRefund ? (
                <span className="text-[9px] bg-sky-950/60 text-sky-300 border border-sky-800/60 px-1.5 py-0.5 rounded font-bold shrink-0">
                  Remboursement
                </span>
              ) : isOffert ? (
                <span className="text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-1.5 py-0.5 rounded font-bold shrink-0">
                  OFFERT
                </span>
              ) : isAligned ? (
                <span className="text-[9px] bg-amber-950 text-amber-400 border border-amber-800 px-1.5 py-0.5 rounded font-bold shrink-0">
                  Aligné
                </span>
              ) : null}
              {remise > 0 && !isOffert && !isRefund && (
                <span className="text-[9px] bg-blue-950 text-blue-400 border border-blue-800 px-1.5 py-0.5 rounded font-bold shrink-0">
                  -{remise.toFixed(2)}€
                </span>
              )}
            </div>

            {subtitle && (
              <p className="text-[11px] text-[#8b949e] truncate">{subtitle}</p>
            )}
          </div>
        </div>

        {/* Right Side: In-line Quantité, PU HT, Total HT, Total TTC + Action Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap sm:flex-nowrap" onClick={e => e.stopPropagation()}>
          
          {/* Direct BitPanel Link Button for Antivirus / BDF */}
          {type === "antivirus" && (
            <a
              href={effectiveBdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-amber-950/80 hover:bg-amber-900 border border-amber-700/80 hover:border-amber-500 text-amber-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm hover:scale-105"
              title="Ouvrir sur BitPanel"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">BitPanel</span>
              <ExternalLink className="w-3 h-3 text-amber-400" />
            </a>
          )}

          {/* 1. Quantité (Desktop In-Line Stepper >= md) */}
          {!readOnly && onQuantityChange ? (
            <div
              className="hidden md:flex items-center gap-1 bg-[#161b22] border border-[#30363d] rounded-xl px-1.5 py-0.5 shadow-inner"
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={(hoursOrQty || 1) <= 0.1}
                onClick={(e) => {
                  e.stopPropagation();
                  onQuantityChange(Math.max(0.1, Math.round(((hoursOrQty || 1) - 1) * 100) / 100));
                }}
                className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-white disabled:opacity-30 rounded hover:bg-[#21262d] cursor-pointer text-xs font-bold transition-colors shrink-0"
                title="Diminuer"
              >
                -
              </button>
              <NumericInput
                value={hoursOrQty ?? 1}
                allowDecimals={true}
                allowNegative={false}
                onChange={(val) => {
                  onQuantityChange(val);
                }}
                onClick={e => e.stopPropagation()}
                className="w-12 bg-transparent text-xs font-mono font-bold text-white text-center focus:outline-none focus:bg-[#0d1117] rounded py-0.5 border border-transparent focus:border-blue-500 transition-all"
              />
              {isHourly && <span className="text-[10px] font-mono font-bold text-sky-400 pr-0.5 select-none">h</span>}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuantityChange(Math.round(((hoursOrQty || 1) + 1) * 100) / 100);
                }}
                className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-white rounded hover:bg-[#21262d] cursor-pointer text-xs font-bold transition-colors shrink-0"
                title="Augmenter"
              >
                +
              </button>
            </div>
          ) : (
            type === "magic_intervention" ? (
              <div className="hidden md:flex px-2.5 py-1 bg-purple-950/50 border border-purple-800/60 rounded-xl text-xs font-mono font-bold text-purple-300">
                {hoursOrQty || 0} min
              </div>
            ) : (
              ((hoursOrQty || 1) !== 1 || isHourly) && (
                <div className="hidden md:flex px-2.5 py-1 bg-[#161b22] border border-[#30363d] rounded-xl text-xs font-mono font-bold text-gray-300">
                  {isHourly ? `${hoursOrQty}h` : `x${hoursOrQty || 1}`}
                </div>
              )
            )
          )}


          {/* 2. Circular Completion Ring (0% / 100%) */}
          {supportsTasks && totalCount > 0 && (
            <div className="relative w-8 h-8 flex items-center justify-center shrink-0 bg-[#0d1117] rounded-full border border-[#30363d] shadow-sm">
              <svg className="w-8 h-8 -rotate-90 transform" viewBox="0 0 36 36">
                <path
                  className="text-[#21262d]"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className={isAllCompleted ? "text-emerald-400" : (completedCount > 0 ? "text-blue-400" : "text-transparent")}
                  strokeDasharray={`${totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <span className={`absolute text-[9px] font-bold font-mono ${isAllCompleted ? "text-emerald-400 font-extrabold" : completedCount > 0 ? "text-blue-300 font-bold" : "text-gray-400"}`}>
                {totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%
              </span>
            </div>
          )}

          {/* Prices Calculation (Real vs Base Price when Discount/Offert) */}
          {(() => {
            const qty = (typeof hoursOrQty === "number" && hoursOrQty > 0) ? hoursOrQty : 1;

            // Effective prices: if negative price or offert, effective HT is clamped to 0 or real positive price
            const effectiveTotalHT = isOffert ? 0 : Math.max(0, priceHT);
            const effectiveUnitHT = effectiveTotalHT / qty;
            const effectiveTotalTTC = isZeroTva ? effectiveTotalHT : effectiveTotalHT * 1.20;

            // Unit base price & Total base price (before discount / free)
            const rawBaseHT = basePriceHT !== undefined && Number(basePriceHT) !== 0
              ? Math.abs(Number(basePriceHT))
              : (isOffert
                  ? (remise > 0 ? remise : 0)
                  : (remise > 0 ? (effectiveTotalHT / qty + remise) : (priceHT < 0 ? Math.abs(priceHT) / qty : (effectiveTotalHT / qty))));
            const unitBaseHT = rawBaseHT;
            const totalBaseHT = unitBaseHT * (type === "prestation" || type === "produit" || type === "abonnement_vente" ? qty : 1);
            const totalBaseTTC = isZeroTva ? totalBaseHT : totalBaseHT * 1.20;

            const isReducedOrOffert = isOffert || (remise > 0) || priceHT < 0 || totalBaseHT > effectiveTotalHT;
            const hasActiveDiscount = isReducedOrOffert && totalBaseHT > 0 && (totalBaseHT > effectiveTotalHT || isOffert || (remise > 0));

            return (
              <>
                {/* Mobile Price: Single Total HT Price (< md) */}
                <div className="md:hidden px-2.5 py-1 bg-[#161b22] border border-[#30363d] rounded-xl text-xs font-mono whitespace-nowrap text-white shadow-sm flex flex-col items-end leading-tight justify-center min-h-[34px]">
                  {hasActiveDiscount ? (
                    <>
                      <span className="text-[9px] text-[#8b949e] line-through font-normal">
                        {totalBaseHT.toFixed(2)} €
                      </span>
                      <span className={`font-black text-xs ${isOffert || effectiveTotalHT === 0 ? "text-emerald-400 font-extrabold" : "text-white"}`}>
                        {effectiveTotalHT.toFixed(2)} €
                      </span>
                    </>
                  ) : (
                    <span className="font-black text-xs text-white">
                      {effectiveTotalHT.toFixed(2)} €
                    </span>
                  )}
                </div>

                {/* Desktop Detailed Prices (>= md) */}
                <div className="hidden md:flex items-center gap-1.5 sm:gap-2 font-mono">
                  {/* Prix Unitaire HT (Affiché uniquement pour Prestations et Produits avec Quantité > 1) */}
                  {(type === "prestation" || type === "produit" || type === "abonnement_vente") && qty > 1 && (
                    <div className="px-2 py-1 bg-[#161b22] border border-[#30363d] rounded-xl text-xs whitespace-nowrap text-[#8b949e] flex items-center gap-1 min-h-[34px]">
                      <span className="text-[10px]">PU HT:</span>
                      {hasActiveDiscount ? (
                        <div className="flex flex-col items-end leading-tight">
                          <span className="text-[9px] text-[#8b949e] line-through font-normal">
                            {unitBaseHT.toFixed(2)} €
                          </span>
                          <span className={`font-bold text-xs ${isOffert || effectiveUnitHT === 0 ? "text-emerald-400" : "text-white"}`}>
                            {effectiveUnitHT.toFixed(2)} €
                          </span>
                        </div>
                      ) : (
                        <span className="font-bold text-white">
                          {effectiveUnitHT.toFixed(2)} €
                        </span>
                      )}
                    </div>
                  )}

                  {/* Prix Total HT */}
                  <div className="px-2.5 py-1 bg-[#161b22] border border-[#30363d] rounded-xl text-xs whitespace-nowrap text-white flex items-center gap-1.5 min-h-[34px]">
                    <span className="text-[10px] text-[#8b949e]">Total HT:</span>
                    {hasActiveDiscount ? (
                      <div className="flex flex-col items-end leading-tight">
                        <span className="text-[9px] text-[#8b949e] line-through font-normal">
                          {totalBaseHT.toFixed(2)} €
                        </span>
                        <span className={`font-black text-xs ${isOffert || effectiveTotalHT === 0 ? "text-emerald-400 font-extrabold" : "text-white"}`}>
                          {effectiveTotalHT.toFixed(2)} €
                        </span>
                      </div>
                    ) : (
                      <span className="font-black text-white">
                        {effectiveTotalHT.toFixed(2)} €
                      </span>
                    )}
                  </div>

                  {/* Prix Total TTC (Masqué si Auto-Entrepreneur / TRSH / Sans TVA) */}
                  {!isZeroTva && (
                    <div className="hidden lg:inline-flex px-2.5 py-1 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-xs font-mono whitespace-nowrap text-emerald-300 items-center gap-1.5 min-h-[34px]">
                      <span className="text-[10px] text-emerald-400/80">TTC:</span>
                      {hasActiveDiscount ? (
                        <div className="flex flex-col items-end leading-tight">
                          <span className="text-[9px] text-emerald-600/80 line-through font-normal">
                            {totalBaseTTC.toFixed(2)} €
                          </span>
                          <span className={`font-black text-xs ${isOffert || effectiveTotalTTC === 0 ? "text-emerald-400 font-extrabold" : "text-emerald-400"}`}>
                            {effectiveTotalTTC.toFixed(2)} €
                          </span>
                        </div>
                      ) : (
                        <span className="font-black text-emerald-400">
                          {effectiveTotalTTC.toFixed(2)} €
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          {/* Action Buttons */}
          {!readOnly && (
            <div className="flex items-center gap-1.5">
              {/* 1. Commercial Modal (€ on blue background) */}
              {onCommercialEdit && (
                <button
                  type="button"
                  onClick={onCommercialEdit}
                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center min-w-[28px]"
                  title="Modifier les options commerciales (prix, remise, offert, aligné)"
                >
                  €
                </button>
              )}

              {/* 2. Catalogue / Item Edition Modal / Magic Edit / Ticket Edit / Partenaire Edit */}
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className={`p-2 ${
                    type === "magic_intervention"
                      ? "bg-purple-600 hover:bg-purple-500"
                      : type === "ticket"
                      ? "bg-indigo-600 hover:bg-indigo-500"
                      : type === "partenaire"
                      ? "bg-indigo-600 hover:bg-indigo-500"
                      : "bg-orange-600 hover:bg-orange-500"
                  } text-white rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center`}
                  title={
                    type === "magic_intervention"
                      ? "Modifier l'intervention ticket"
                      : type === "ticket"
                      ? "Modifier le ticket"
                      : type === "partenaire"
                      ? "Configurer la prestation partenaire / sous-traitance"
                      : "Modifier les informations catalogue (local / global)"
                  }
                >
                  {(type === "magic_intervention" || type === "ticket") ? (
                    <Pencil className="w-3.5 h-3.5" />
                  ) : type === "partenaire" ? (
                    <Briefcase className="w-3.5 h-3.5" />
                  ) : (
                    <Package className="w-3.5 h-3.5" />
                  )}
                </button>
              )}

              {/* 4. Unlink Button if available */}
              {onUnlink && (
                <button
                  type="button"
                  onClick={onUnlink}
                  className="p-2 bg-[#21262d] hover:bg-amber-950/60 text-gray-400 hover:text-amber-300 rounded-xl transition-all cursor-pointer flex items-center justify-center"
                  title="Délier de l'intervention"
                >
                  <Unlink className="w-3.5 h-3.5" />
                </button>
              )}

              {/* 5. Delete Button */}
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="p-2 bg-[#21262d] hover:bg-rose-950/60 text-gray-400 hover:text-rose-300 rounded-xl transition-all cursor-pointer flex items-center justify-center"
                  title="Supprimer définitivement"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>


      </div>

      {/* 2. EXPANDED ACCORDION BODY (TASKS & DETAILS) */}
      {isExpanded && (
        <div className="px-3.5 pb-4 pt-1 border-t border-[#30363d]/60 space-y-3.5 animate-in fade-in duration-200 relative z-10">
          
          {/* Element Full Description (if any) */}
          {description && type !== "magic_intervention" && type !== "ticket" && (
            <div className="p-3 rounded-xl bg-[#0d1117] border border-[#30363d]/60 text-xs text-gray-300 whitespace-pre-wrap leading-relaxed">
              {description}
            </div>
          )}

          {/* 3. MAGIC INTERVENTION DETAILS & ACTIONS */}
          {type === "magic_intervention" && (
            <div className="p-3.5 rounded-xl bg-purple-950/20 border border-purple-800/40 text-xs text-gray-300 flex items-center justify-between gap-3 shadow-inner">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-purple-300 font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  <span>Intervention Ticket Décomptée</span>
                </div>
                {subtitle && <p className="text-[11px] text-[#8b949e]">{subtitle}</p>}
                {description && (
                  <p className="text-gray-300 text-[11px] whitespace-pre-wrap bg-[#0d1117]/80 p-2.5 rounded-lg border border-purple-900/40 mt-1.5">
                    {description}
                  </p>
                )}
              </div>
              {!readOnly && onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="px-3 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-purple-950/40 transition-all shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Modifier</span>
                </button>
              )}
            </div>
          )}

          {/* 3b. TICKET DETAILS & ACTIONS */}
          {type === "ticket" && (
            <div className="p-3.5 rounded-xl bg-indigo-950/20 border border-indigo-800/40 text-xs text-gray-300 flex items-center justify-between gap-3 shadow-inner">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-indigo-300 font-bold">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Ticket Acheté / Crédité</span>
                </div>
                {subtitle && <p className="text-[11px] text-[#8b949e]">{subtitle}</p>}
                {description && (
                  <p className="text-gray-300 text-[11px] whitespace-pre-wrap bg-[#0d1117]/80 p-2.5 rounded-lg border border-indigo-900/40 mt-1.5">
                    {description}
                  </p>
                )}
              </div>
              {!readOnly && onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="px-3 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-indigo-950/40 transition-all shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Modifier</span>
                </button>
              )}
            </div>
          )}

          {/* 4. BDF / BITPANEL DIRECT CALLOUT (REPLACES TASKS FOR BDF) */}
          {type === "antivirus" && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/40 via-[#161b22] to-amber-950/30 border border-amber-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                  <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Gestion & Activation de la Protection sur "BDF"</span>
                </div>
                <p className="text-[11px] text-gray-300 leading-relaxed">
                  Rendez-vous sur le portail BitPanel pour configurer, activer et assigner les licences de cet abonnement.
                </p>
              </div>
              <a
                href={effectiveBdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold text-xs rounded-xl flex items-center gap-2 shadow-lg shadow-amber-950/60 transition-all shrink-0 hover:scale-105 active:scale-95"
              >
                <span>Ouvrir BitPanel</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* 4b. PARTENAIRE / PRESTATAIRE EXTERNE CALLOUT */}
          {type === "partenaire" && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-950/40 via-[#161b22] to-indigo-950/30 border border-indigo-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
                  <Briefcase className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>Prestataire / Partenaire externe : {title}</span>
                </div>
                {subtitle && <p className="text-[11px] text-[#8b949e]">{subtitle}</p>}
                {description && (
                  <p className="text-gray-300 text-[11px] whitespace-pre-wrap bg-[#0d1117]/80 p-2.5 rounded-lg border border-indigo-900/40 mt-1.5">
                    {description}
                  </p>
                )}
              </div>
              {!readOnly && onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-lg shadow-indigo-950/60 transition-all shrink-0 cursor-pointer hover:scale-105 active:scale-95"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Configurer le prestataire / partenaire</span>
                </button>
              )}
            </div>
          )}

          {/* 4. INDENTED TASKS & CONTROLS CHECKLIST (FOR PRESTATIONS & PRODUITS) */}
          {supportsTasks && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Tâches & Contrôles ({completedCount}/{totalCount})
                  </span>
                  {isAllCompleted && (
                    <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                      <Check className="w-3 h-3 stroke-[3]" />
                      Terminé
                    </span>
                  )}
                  {hasAnyParents && (
                    <button
                      type="button"
                      onClick={handleToggleAllAccordions}
                      className="px-2 py-0.5 text-[10px] font-semibold text-gray-400 hover:text-blue-300 bg-[#161b22] hover:bg-[#21262d] border border-[#30363d] rounded-md transition-all flex items-center gap-1 cursor-pointer"
                      title={areAllParentsExpanded ? "Tout replier" : "Tout déplier"}
                    >
                      {areAllParentsExpanded ? (
                        <ChevronDown className="w-3 h-3 text-blue-400" />
                      ) : (
                        <ChevronRight className="w-3 h-3 text-gray-400" />
                      )}
                      <span>{areAllParentsExpanded ? "Replier tout" : "Déplier tout"}</span>
                    </button>
                  )}
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingInline(true)}
                      className="px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-700/50 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Étape</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="p-1 text-gray-400 hover:text-white rounded transition-colors"
                      title="Gérer les tâches de cet élément"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Completion Progress Bar */}
              {totalCount > 0 && (
                <div className="w-full h-1.5 bg-[#0d1117] rounded-full overflow-hidden border border-[#30363d]/60 my-1">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      isAllCompleted
                        ? "bg-emerald-500 shadow-sm shadow-emerald-500/50"
                        : "bg-gradient-to-r from-blue-500 to-teal-400"
                    }`}
                    style={{ width: `${(completedCount / totalCount) * 100}%` }}
                  />
                </div>
              )}

              {/* Tasks List with Collapsible Tree Accordions */}
              <div className="space-y-1.5">
                {itemTasks.length === 0 ? (
                  <div className="text-xs text-[#8b949e] italic p-2 bg-[#0d1117] rounded-xl border border-[#30363d]/50">
                    Aucune tâche configurée. Cliquez sur "+ Étape" pour en ajouter une.
                  </div>
                ) : (
                  itemTasks.map((task, idx) => {
                    if (!isTaskVisible(task)) return null;

                    const level = task.level ?? 0;
                    const hasSubs = hasChildren(task);
                    const descendants = getDescendants(task);
                    const subCompletedCount = descendants.filter(d => d.is_completed).length;
                    const isExpanded = isTaskExpanded(task);
                    const isJustDone = justCompletedIndex === idx;
                    const indentPx = Math.min(level * 22, 66);

                    return (
                      <div
                        key={`task-row-${lineKey}-${task.id || idx}-${task.h_number}`}
                        style={{ marginLeft: `${indentPx}px` }}
                        className={`relative group rounded-xl border transition-all duration-200 ${
                          level === 0
                            ? task.is_completed
                              ? "bg-emerald-950/20 border-emerald-800/40 text-gray-300"
                              : "bg-[#161b22] border-[#30363d] hover:border-blue-500/50 text-white shadow-sm"
                            : level === 1
                            ? task.is_completed
                              ? "bg-emerald-950/15 border-emerald-900/30 text-gray-300"
                              : "bg-[#11161d] border-[#252c38] hover:border-blue-500/40 text-slate-200"
                            : task.is_completed
                            ? "bg-emerald-950/10 border-emerald-900/20 text-gray-400"
                            : "bg-[#0d1117] border-[#21262d] hover:border-blue-500/30 text-slate-300"
                        } ${isJustDone ? "ring-2 ring-emerald-500 shadow-lg shadow-emerald-900/50 scale-[1.01]" : ""}`}
                      >
                        {/* Tree connector indicator line for nested levels */}
                        {level > 0 && (
                          <div
                            className="absolute -left-2.5 top-0 bottom-0 w-px bg-[#30363d]/80 pointer-events-none"
                          />
                        )}

                        <div className="flex items-stretch justify-between select-none">
                          {/* Left: Checkbox + Number badge + Title & details (Validates on click) */}
                          <div
                            onClick={() => handleToggleTask(idx)}
                            className="flex items-start gap-2.5 p-2.5 cursor-pointer min-w-0 flex-initial max-w-[70%] sm:max-w-[75%] rounded-l-xl hover:bg-white/[0.02] transition-colors"
                            title={hasSubs ? "Valider cette section et toutes ses sous-tâches en cascade" : "Valider cette tâche"}
                          >
                            {/* Checkbox button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleTask(idx);
                              }}
                              className="shrink-0 mt-0.5 cursor-pointer group"
                              title={hasSubs ? "Valider cette section et toutes ses sous-tâches en cascade" : "Valider cette tâche"}
                            >
                              {task.is_completed ? (
                                <div className="w-4 h-4 rounded bg-emerald-500 flex items-center justify-center shadow-[0_0_8px_rgba(16,185,129,0.6)] animate-in zoom-in-75 duration-200">
                                  <Check className="w-3 h-3 text-[#0d1117] stroke-[3.5]" />
                                </div>
                              ) : (
                                <div className="w-4 h-4 rounded border border-gray-500 hover:border-blue-400 group-hover:scale-105 bg-[#161b22] flex items-center justify-center transition-all" />
                              )}
                            </button>

                            {/* Hierarchical Number Badge */}
                            <div className="mt-0.5 shrink-0">
                              <span
                                className={`font-mono font-bold rounded px-1.5 py-0.5 border ${
                                  level === 0
                                    ? task.is_completed
                                      ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/40 text-xs"
                                      : "bg-blue-900/40 text-blue-300 border-blue-700/60 text-xs"
                                    : level === 1
                                    ? task.is_completed
                                      ? "bg-emerald-950/30 text-emerald-400 border-emerald-800/30 text-[11px]"
                                      : "bg-cyan-950/40 text-cyan-300 border-cyan-800/40 text-[11px]"
                                    : task.is_completed
                                    ? "bg-emerald-950/20 text-emerald-400/80 border-emerald-800/20 text-[10px]"
                                    : "bg-slate-800/60 text-slate-400 border-slate-700/50 text-[10px]"
                                }`}
                              >
                                {task.h_number || `${idx + 1}`}
                              </span>
                            </div>

                            {/* Task Content */}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p
                                  className={`leading-relaxed break-words whitespace-pre-wrap transition-colors ${
                                    level === 0
                                      ? "text-xs sm:text-sm font-bold"
                                      : level === 1
                                      ? "text-xs font-semibold"
                                      : "text-[11px] font-medium"
                                  } ${task.is_completed ? "line-through text-[#8b949e]" : "text-white"}`}
                                >
                                  {task.nom}
                                </p>

                                {/* Sub-tasks count badge on parents */}
                                {hasSubs && (
                                  <span
                                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${
                                      subCompletedCount === descendants.length
                                        ? "bg-emerald-950/60 text-emerald-300 border-emerald-800"
                                        : subCompletedCount > 0
                                        ? "bg-amber-950/60 text-amber-300 border-amber-800"
                                        : "bg-slate-800/60 text-slate-400 border-slate-700"
                                    }`}
                                  >
                                    {subCompletedCount}/{descendants.length} sous-tâche{descendants.length > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>

                              {/* Description */}
                              {task.description && (
                                <p
                                  className={`text-[11px] font-normal leading-relaxed break-words whitespace-pre-wrap mt-0.5 transition-colors ${
                                    task.is_completed ? "text-[#8b949e]/70" : "text-gray-400"
                                  }`}
                                >
                                  {task.description}
                                </p>
                              )}

                              {/* Resources (Links, Images, Videos) */}
                              <div className="flex items-center gap-2 mt-1.5 flex-wrap" onClick={e => e.stopPropagation()}>
                                {/* External Link with Favicon */}
                                {task.lien && (
                                  <a
                                    href={task.lien.startsWith("http") ? task.lien : `https://${task.lien}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-0.5 bg-[#0d1117] hover:bg-[#161b22] border border-blue-500/30 hover:border-blue-500/60 text-blue-300 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 shadow-sm group"
                                    title="Ouvrir la ressource externe"
                                  >
                                    {getFaviconUrl(task.lien) ? (
                                      <img
                                        src={getFaviconUrl(task.lien)!}
                                        alt="fav"
                                        className="w-3 h-3 rounded-sm object-contain"
                                        onError={e => {
                                          (e.target as HTMLElement).style.display = "none";
                                        }}
                                      />
                                    ) : (
                                      <ExternalLink className="w-3 h-3 text-blue-400" />
                                    )}
                                    <span className="truncate max-w-[120px]">{extractHostname(task.lien)}</span>
                                    <ExternalLink className="w-2.5 h-2.5 text-gray-500 group-hover:text-blue-400 shrink-0" />
                                  </a>
                                )}

                                {/* Image thumbnail / preview button */}
                                {task.image_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewImageUrl(task.image_url || null)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/50 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shadow-sm"
                                    title="Voir l'image / schéma"
                                  >
                                    <ImageIcon className="w-3 h-3 text-emerald-400" />
                                    <span>Photo / Schéma</span>
                                  </button>
                                )}

                                {/* Video tutorial button */}
                                {task.video_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewVideoUrl(task.video_url || null)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-950/40 hover:bg-purple-900/60 text-purple-300 border border-purple-800/50 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shadow-sm"
                                    title="Voir le tutoriel vidéo"
                                  >
                                    <Video className="w-3 h-3 text-purple-400" />
                                    <span>Tuto Vidéo</span>
                                  </button>
                                )}
                              </div>

                              {/* Validation Metadata */}
                              {task.is_completed && (task.technicien_nom || task.completed_at) && (
                                <div className="flex items-center gap-1 text-[10px] font-mono text-emerald-400/90 mt-1 flex-wrap">
                                  <span className="inline-flex items-center gap-1 bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-800/60 shadow-sm">
                                    <Check className="w-3 h-3 text-emerald-400 stroke-[3]" />
                                    <span>Validé {task.technicien_nom ? `par ${task.technicien_nom}` : ""}</span>
                                    {task.completed_at && (
                                      <span className="text-emerald-300/70 font-sans text-[10px]">
                                        • {new Date(task.completed_at).toLocaleDateString("fr-FR")} à {new Date(task.completed_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right zone: Accordion toggle if hasSubs, or direct validation + Actions */}
                          {hasSubs ? (
                            <div
                              onClick={(e) => handleToggleAccordion(e, task.h_number!)}
                              className="flex items-center justify-end gap-2 p-2.5 pl-4 flex-1 cursor-pointer hover:bg-blue-500/[0.05] rounded-r-xl transition-all group/rightzone"
                              title={isExpanded ? "Cliquer pour replier les sous-étapes" : "Cliquer pour déplier les sous-étapes"}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleAccordion(e, task.h_number!);
                                }}
                                className={`p-1.5 sm:p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center shadow-lg group-hover/rightzone:scale-105 ${
                                  isExpanded
                                    ? "bg-blue-600/30 border-blue-500/70 text-blue-300 group-hover/rightzone:bg-blue-600/50 group-hover/rightzone:text-white ring-2 ring-blue-500/30 shadow-blue-950/60"
                                    : "bg-[#161f30] border-blue-600/60 text-sky-400 group-hover/rightzone:bg-blue-900/60 group-hover/rightzone:border-blue-400 group-hover/rightzone:text-white shadow-blue-950/60"
                                }`}
                                title={isExpanded ? "Replier les sous-étapes" : "Déplier les sous-étapes"}
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3] text-blue-300 transition-colors" />
                                ) : (
                                  <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3] text-sky-300 transition-colors" />
                                )}
                              </button>

                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTask(idx);
                                  }}
                                  className="p-1 text-[#8b949e] hover:text-rose-400 hover:bg-rose-950/30 rounded transition-all cursor-pointer"
                                  title="Supprimer cette section et ses sous-étapes"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div
                              onClick={() => handleToggleTask(idx)}
                              className="flex items-center justify-end gap-2 p-2.5 flex-1 cursor-pointer rounded-r-xl"
                            >
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTask(idx);
                                  }}
                                  className="p-1 text-[#8b949e] hover:text-rose-400 hover:bg-rose-950/30 rounded transition-all cursor-pointer"
                                  title="Supprimer cette tâche"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

                {/* Inline Add Task Form */}
                {isAddingInline && !readOnly && (
                  <form onSubmit={handleAddInlineTask} className="p-2.5 bg-[#0d1117] border border-blue-500/60 rounded-xl space-y-2 pt-1 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={inlineTaskName}
                        onChange={e => setInlineTaskName(e.target.value)}
                        placeholder="Intitulé ou étape..."
                        className="flex-1 bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowInlineDetails(prev => !prev)}
                        className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                          showInlineDetails || inlineTaskDesc || inlineTaskLien
                            ? "bg-blue-950 border-blue-700 text-blue-300"
                            : "bg-[#161b22] border-[#30363d] text-gray-400 hover:text-white"
                        }`}
                        title="Ajouter description ou lien"
                      >
                        Détails
                      </button>
                      <button
                        type="submit"
                        disabled={!inlineTaskName.trim()}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        Ajouter
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingInline(false);
                          setInlineTaskName("");
                          setInlineTaskDesc("");
                          setInlineTaskLien("");
                          setShowInlineDetails(false);
                        }}
                        className="px-2.5 py-1.5 bg-[#21262d] text-gray-400 hover:text-white rounded-xl text-xs font-semibold"
                      >
                        Annuler
                      </button>
                    </div>

                    {showInlineDetails && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-[#30363d]/50">
                        <input
                          type="text"
                          value={inlineTaskDesc}
                          onChange={e => setInlineTaskDesc(e.target.value)}
                          placeholder="Description / consignes détaillées..."
                          className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-1 text-xs text-white placeholder-gray-500 focus:outline-none"
                        />
                        <input
                          type="url"
                          value={inlineTaskLien}
                      onChange={e => setInlineTaskLien(e.target.value)}
                          placeholder="Lien documentation (https://...)"
                          className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-1 text-xs text-white placeholder-gray-500 focus:outline-none font-mono text-[11px]"
                        />
                      </div>
                    )}
                  </form>
                )}

              {/* Bottom Card Summary (Circular Ring + Price) matching mockup */}
              <div className="flex items-center justify-between pt-3 border-t border-[#30363d]/60 mt-3">
                <div className="flex items-center gap-2">
                  <div className="relative w-8 h-8 flex items-center justify-center shrink-0 bg-[#0d1117] rounded-full border border-[#30363d] shadow-sm">
                    <svg className="w-8 h-8 -rotate-90 transform" viewBox="0 0 36 36">
                      <path
                        className="text-[#21262d]"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className={isAllCompleted ? "text-emerald-400" : (completedCount > 0 ? "text-blue-400" : "text-transparent")}
                        strokeDasharray={`${totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className={`absolute text-[9px] font-bold font-mono ${isAllCompleted ? "text-emerald-400 font-extrabold" : completedCount > 0 ? "text-blue-300 font-bold" : "text-gray-400"}`}>
                      {totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%
                    </span>
                  </div>
                  <span className="text-xs text-[#8b949e] font-semibold">
                    {completedCount}/{totalCount} validée{totalCount > 1 ? "s" : ""}
                  </span>
                </div>

                <div className="px-3 py-1 bg-[#161b22] border border-[#30363d] rounded-xl text-xs font-mono font-bold text-white shadow-sm">
                  {(isOffert ? 0 : priceHT).toFixed(2)} €
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Tasks Modal */}
      {isEditModalOpen && (
        <EditInterventionTasksModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          tasks={itemTasks}
          catalogueItemInfo={
            itemId && (type === "prestation" || type === "produit" || type === "abonnement_vente")
              ? { itemId, type, name: title }
              : null
          }
          onSaveTasks={handleSaveModalTasks}
        />
      )}

      {/* Lightbox Image Preview */}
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
              alt="Preview"
              className="max-w-full max-h-[85vh] object-contain rounded-xl mx-auto"
            />
          </div>
        </div>
      )}

      {/* Lightbox Video Preview */}
      {previewVideoUrl && (
        <div
          className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewVideoUrl(null)}
        >
          <div className="relative w-full max-w-3xl aspect-video overflow-hidden rounded-2xl border border-[#30363d] bg-[#161b22] shadow-2xl" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewVideoUrl(null)}
              className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black text-white rounded-full z-10 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {previewVideoUrl.includes("youtube.com") || previewVideoUrl.includes("youtu.be") ? (
              <iframe
                src={previewVideoUrl.replace("watch?v=", "embed/").replace("youtu.be/", "youtube.com/embed/")}
                className="w-full h-full"
                allowFullScreen
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            ) : (
              <video src={previewVideoUrl} controls autoPlay className="w-full h-full object-contain" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
