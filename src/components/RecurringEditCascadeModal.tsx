"use client";

import React from "react";
import { Repeat, Calendar, Layers, CheckCircle2, X } from "lucide-react";

export type CascadeScope = "single" | "future" | "all";

interface RecurringEditCascadeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (scope: CascadeScope) => void;
  interventionDate?: string;
}

export default function RecurringEditCascadeModal({
  isOpen,
  onClose,
  onConfirm,
  interventionDate
}: RecurringEditCascadeModalProps) {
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
            <div className="p-2.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Modification de série récurrente</h3>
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

        {/* Options */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onConfirm("single")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-purple-500/60 hover:bg-purple-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-white text-xs group-hover:text-purple-300 transition-colors">
                  Uniquement cette intervention
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Applique les modifications à cette date seulement. Les autres interventions de la série restent inchangées.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onConfirm("future")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-purple-500/60 hover:bg-purple-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Layers className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-white text-xs group-hover:text-purple-300 transition-colors">
                  Cette intervention et toutes les suivantes
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Modifie cette intervention et toutes les futures dates planifiées de la série. Les dates passées sont préservées.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onConfirm("all")}
            className="w-full text-left p-3.5 rounded-2xl bg-[#0d1117] border border-[#30363d] hover:border-purple-500/60 hover:bg-purple-950/20 transition-all group cursor-pointer"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 group-hover:scale-105 transition-transform mt-0.5">
                <Repeat className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="font-semibold text-white text-xs group-hover:text-purple-300 transition-colors">
                  Toutes les interventions de la série
                </div>
                <div className="text-[11px] text-[#8b949e]">
                  Met à jour l'intégralité des occurrences de la série (passées, présentes et futures).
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
