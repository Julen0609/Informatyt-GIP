"use client";

import React from "react";
import { Trash2, Calendar, Layers, Repeat, X, AlertTriangle } from "lucide-react";
import { CascadeScope } from "./RecurringEditCascadeModal";

interface RecurringDeleteCascadeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (scope: CascadeScope) => void;
}

export default function RecurringDeleteCascadeModal({
  isOpen,
  onClose,
  onConfirm
}: RecurringDeleteCascadeModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-[#161b22] border border-[#30363d] rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#30363d]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Suppression de série récurrente</h3>
              <p className="text-xs text-[#8b949e]">Cette intervention fait partie d'une répétition planifiée.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-rose-950/20 border border-rose-800/40 rounded-2xl flex items-center gap-2.5 text-xs text-rose-300">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Choisissez la portée de la suppression pour cette intervention récurrente.</span>
        </div>

        {/* Options */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onConfirm("single")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-rose-500/60 hover:bg-rose-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-white text-xs group-hover:text-rose-300 transition-colors">
                  Supprimer uniquement cette intervention
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Supprime cette occurrence uniquement. Le reste de la série demeure intact.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onConfirm("future")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-rose-500/60 hover:bg-rose-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Layers className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-white text-xs group-hover:text-rose-300 transition-colors">
                  Supprimer cette intervention et toutes les suivantes
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Supprime cette date et toutes les occurrences futures de la série. Les dates passées sont conservées.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onConfirm("all")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-rose-500/60 hover:bg-rose-950/30 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-rose-300 text-xs">
                  Supprimer toute la série récurrente
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Supprime définitivement l'ensemble des interventions de cette série.
                </div>
              </div>
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-colors"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
