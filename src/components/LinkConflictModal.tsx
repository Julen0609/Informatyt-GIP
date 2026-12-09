"use client";

import React, { useState, useEffect } from "react";
import {
  AlertTriangle,
  Check,
  X,
  SlidersHorizontal,
  ShieldAlert,
  User,
  ShieldCheck,
  Ticket,
  Save,
  Layers
} from "lucide-react";

export type ConflictSelections = Record<string, "gip" | "item">;

export interface ConflictDifference {
  field: "is_trsh" | "beneficiaire" | "vendeur";
  label: string;
  currentValue: string;
  itemValue: string;
  targetItemTrsh?: boolean;
  targetItemBeneficiaireId?: string | null;
  targetItemVendeurId?: string | null;
}

export interface LinkConflictData {
  type?: "ticket" | "abonnement" | "magic_intervention" | "global";
  itemTitle?: string;
  item?: any;
  itemIsTrsh?: boolean;
  itemBeneficiaireId?: string | null;
  itemVendeurId?: string | null;
  differences: ConflictDifference[];
  abonnementsCount?: number;
  ticketsCount?: number;
  totalItemsCount?: number;
}

interface LinkConflictModalProps {
  isOpen: boolean;
  conflictData: LinkConflictData | null;
  onCancel: () => void;
  onConfirm: (selections: ConflictSelections) => void;
}

export default function LinkConflictModal({
  isOpen,
  conflictData,
  onCancel,
  onConfirm
}: LinkConflictModalProps) {
  const [selections, setSelections] = useState<ConflictSelections>({});

  // Re-initialize selections if conflictData changes
  useEffect(() => {
    if (conflictData?.differences) {
      const initial: ConflictSelections = {};
      conflictData.differences.forEach(diff => {
        initial[diff.field] = "gip";
      });
      setSelections(initial);
    }
  }, [conflictData]);

  if (!isOpen || !conflictData) return null;

  const isGlobal = conflictData.type === "global" || (!conflictData.type && (conflictData.totalItemsCount || 0) > 0);

  const handleSelect = (field: string, choice: "gip" | "item") => {
    setSelections(prev => ({
      ...prev,
      [field]: choice
    }));
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[80] p-4 animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-amber-500/40 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-xl shadow-lg">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                {isGlobal ? "Arbitrage des Paramètres Globaux" : "Arbitrage des Paramètres Détecté"}
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-800">
                  {isGlobal ? "Enregistrement & Harmonisation" : "Liaison & Harmonisation"}
                </span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                {isGlobal
                  ? "Des divergences ont été détectées entre l'intervention et les éléments rattachés. Vos choix s'appliqueront à l'ensemble du dossier."
                  : "Des divergences ont été détectées pour les éléments à lier. Vos choix réorienteront l'ensemble des éléments sélectionnés et l'intervention."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">
          
          {/* Summary Banner */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-950/60 border border-blue-800/60 rounded-lg text-blue-400">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-[#8b949e] uppercase tracking-wider block">
                  {isGlobal ? "Éléments concernés par l'harmonisation" : "Élément à lier"}
                </span>
                <span className="text-sm font-bold text-white flex items-center gap-2">
                  {isGlobal ? (
                    <>
                      <span>{conflictData.totalItemsCount || 0} élément(s) en divergence</span>
                      {conflictData.abonnementsCount && conflictData.abonnementsCount > 0 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 flex items-center gap-1 font-normal">
                          <ShieldCheck className="w-3 h-3 text-cyan-400" />
                          {conflictData.abonnementsCount} Antivirus
                        </span>
                      ) : null}
                      {conflictData.ticketsCount && conflictData.ticketsCount > 0 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-800 flex items-center gap-1 font-normal">
                          <Ticket className="w-3 h-3 text-purple-400" />
                          {conflictData.ticketsCount} Ticket(s)
                        </span>
                      ) : null}
                    </>
                  ) : (
                    conflictData.itemTitle || "Élément lié"
                  )}
                </span>
              </div>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[#161b22] border border-[#30363d] text-amber-300">
              {conflictData.differences.length} paramètre{conflictData.differences.length > 1 ? "s" : ""} à arbitrer
            </span>
          </div>

          {/* Conflict Column Table */}
          <div className="space-y-2.5">
            {/* Column Headers at Top */}
            <div className="grid grid-cols-12 gap-3 px-3 py-2 bg-[#0d1117] rounded-xl border border-[#30363d] text-xs font-bold uppercase tracking-wider text-[#8b949e]">
              <div className="col-span-4 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
                <span>Paramètre</span>
              </div>
              <div className="col-span-4 flex items-center justify-between px-2 text-blue-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span>Intervention (GIP)</span>
                </div>
              </div>
              <div className="col-span-4 flex items-center justify-between px-2 text-purple-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  <span>Éléments Liés</span>
                </div>
              </div>
            </div>

            {/* Differences Rows */}
            <div className="space-y-2">
              {conflictData.differences.map((diff) => {
                const isGipSelected = selections[diff.field] === "gip";
                const isItemSelected = selections[diff.field] === "item";

                return (
                  <div
                    key={diff.field}
                    className="grid grid-cols-12 gap-3 items-center p-2.5 rounded-xl bg-[#0d1117]/70 border border-[#30363d] hover:border-[#484f58] transition-all"
                  >
                    {/* Column 1: Field Label */}
                    <div className="col-span-4 flex items-center gap-2 pl-2">
                      {diff.field === "is_trsh" ? (
                        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <User className="w-4 h-4 text-cyan-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block truncate">{diff.label}</span>
                        <span className="text-[10px] text-amber-400/90 font-medium">En divergence</span>
                      </div>
                    </div>

                    {/* Column 2: Option GIP */}
                    <div className="col-span-4">
                      <button
                        type="button"
                        onClick={() => handleSelect(diff.field, "gip")}
                        className={`w-full p-2.5 rounded-xl border text-xs text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          isGipSelected
                            ? "border-blue-500 bg-blue-600/20 text-white font-bold shadow-[0_0_15px_rgba(59,130,246,0.25)] ring-1 ring-blue-500"
                            : "border-[#30363d] bg-[#161b22] text-[#8b949e] hover:text-white hover:border-[#484f58]"
                        }`}
                      >
                        <span className="truncate">{diff.currentValue}</span>
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isGipSelected ? "bg-blue-500 text-white" : "border border-[#484f58]"
                        }`}>
                          {isGipSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    </div>

                    {/* Column 3: Option Items */}
                    <div className="col-span-4">
                      <button
                        type="button"
                        onClick={() => handleSelect(diff.field, "item")}
                        className={`w-full p-2.5 rounded-xl border text-xs text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          isItemSelected
                            ? "border-purple-500 bg-purple-600/20 text-white font-bold shadow-[0_0_15px_rgba(168,85,247,0.25)] ring-1 ring-purple-500"
                            : "border-[#30363d] bg-[#161b22] text-[#8b949e] hover:text-white hover:border-[#484f58]"
                        }`}
                      >
                        <span className="truncate">{diff.itemValue}</span>
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isItemSelected ? "bg-purple-500 text-white" : "border border-[#484f58]"
                        }`}>
                          {isItemSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Explanation Alert */}
          <div className="p-3 bg-[#0d1117] border border-blue-500/20 rounded-xl text-xs text-[#8b949e] space-y-1">
            <span className="font-semibold text-blue-400 block">
              {isGlobal ? "Application globale des choix :" : "Application et synchronisation du lot :"}
            </span>
            <p>
              {isGlobal
                ? "Pour chaque paramètre, choisissez la valeur à conserver : celle de l'intervention (GIP) ou celle des Éléments Liés. La valeur retenue synchronisera l'ensemble du dossier avant l'enregistrement."
                : "Pour chaque paramètre, choisissez la valeur à conserver. La valeur retenue réorientera et synchronisera l'ensemble des éléments sélectionnés et l'intervention avant de les ajouter au panier."}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-xl text-xs font-semibold transition-all border border-[#30363d] cursor-pointer"
          >
            Annuler
          </button>

          <button
            type="button"
            onClick={() => onConfirm(selections)}
            className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-900/30 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isGlobal ? "Appliquer à tous et Enregistrer" : "Appliquer et Lier à l'intervention"}</span>
          </button>
        </div>

      </div>
    </div>
  );
}
