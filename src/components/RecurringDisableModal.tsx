"use client";

import React from "react";
import { Trash2, Layers, AlertTriangle, X, Unlink } from "lucide-react";

export type RecurringDisableAction = "delete_future" | "detach_single";

interface RecurringDisableModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (action: RecurringDisableAction) => void;
}

export default function RecurringDisableModal({
  isOpen,
  onClose,
  onConfirm
}: RecurringDisableModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-[#161b22] border border-[#30363d] rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#30363d]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Désactivation de la répétition</h3>
              <p className="text-xs text-[#8b949e]">Cette intervention faisait partie d'une série récurrente.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 bg-amber-950/25 border border-amber-800/50 rounded-2xl flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-bold mb-0.5">Attention, vous avez décoché la récurrence.</strong>
            <span>Que souhaitez-vous faire des interventions suivantes planifiées pour cette série ?</span>
          </div>
        </div>

        {/* Options */}
        <div className="space-y-3">
          {/* Action 1: Delete all future occurrences */}
          <button
            type="button"
            onClick={() => onConfirm("delete_future")}
            className="w-full text-left p-4 rounded-2xl bg-[#0d1117] border border-rose-900/40 hover:border-rose-500 hover:bg-rose-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="space-y-1 flex-1">
                <div className="font-bold text-rose-300 text-xs flex items-center justify-between">
                  <span>Supprimer toutes les interventions futures de la série</span>
                  <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-800 px-2 py-0.5 rounded font-mono">
                    Recommandé
                  </span>
                </div>
                <div className="text-[11px] text-[#8b949e] leading-relaxed">
                  Cette intervention est conservée comme intervention individuelle sans récurrence, et <strong>toutes les interventions suivantes de la série sont définitivement supprimées</strong>.
                </div>
              </div>
            </div>
          </button>

          {/* Action 2: Detach only this occurrence */}
          <button
            type="button"
            onClick={() => onConfirm("detach_single")}
            className="w-full text-left p-4 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-blue-500/60 hover:bg-blue-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Unlink className="w-4 h-4" />
              </div>
              <div className="space-y-1 flex-1">
                <div className="font-bold text-white text-xs group-hover:text-blue-300 transition-colors">
                  Détacher uniquement cette intervention
                </div>
                <div className="text-[11px] text-[#8b949e] leading-relaxed">
                  Cette intervention devient individuelle. Les autres interventions futures de la série sont <strong>conservées</strong>.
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
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer border border-[#30363d]"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
