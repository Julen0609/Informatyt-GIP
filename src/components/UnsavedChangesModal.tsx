"use client";

import React from "react";
import { AlertTriangle, Save, Trash2, ArrowLeft } from "lucide-react";

export interface UnsavedChangesModalProps {
  isOpen: boolean;
  title?: string;
  description?: string;
  isSaving?: boolean;
  onSaveAndClose: () => void | Promise<void>;
  onDiscardAndClose: () => void;
  onCancel: () => void;
}

export default function UnsavedChangesModal({
  isOpen,
  title = "Modifications non enregistrées",
  description = "Des modifications ont été apportées depuis l'ouverture. Que souhaitez-vous faire avant de quitter ?",
  isSaving = false,
  onSaveAndClose,
  onDiscardAndClose,
  onCancel,
}: UnsavedChangesModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        className="w-full max-w-md bg-[#161b22] border border-amber-500/40 rounded-2xl p-6 shadow-2xl shadow-amber-950/30 space-y-5 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Icon */}
        <div className="flex items-start gap-4">
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 shrink-0">
            <AlertTriangle className="w-6 h-6 animate-pulse" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white leading-tight">
              {title}
            </h3>
            <p className="text-xs text-[#8b949e] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {/* 3 Action Buttons */}
        <div className="space-y-2.5 pt-2">
          {/* 1. Save and Close */}
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveAndClose}
            className="w-full flex items-center justify-between px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold text-xs shadow-lg shadow-emerald-950/40 transition-all cursor-pointer border border-emerald-400/30 group"
          >
            <div className="flex items-center gap-2.5">
              {isSaving ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4 text-emerald-200 group-hover:scale-110 transition-transform" />
              )}
              <span>Quitter et sauvegarder</span>
            </div>
            <span className="text-[10px] text-emerald-200 font-normal">Appliquer les modifs</span>
          </button>

          {/* 2. Discard and Close */}
          <button
            type="button"
            disabled={isSaving}
            onClick={onDiscardAndClose}
            className="w-full flex items-center justify-between px-4 py-3 bg-red-950/30 hover:bg-red-950/60 text-red-300 hover:text-red-200 border border-red-500/30 hover:border-red-500/60 rounded-xl font-bold text-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-2.5">
              <Trash2 className="w-4 h-4 text-red-400 group-hover:scale-110 transition-transform" />
              <span>Quitter sans enregistrer</span>
            </div>
            <span className="text-[10px] text-red-400/80 font-normal">Ignorer les modifs</span>
          </button>

          {/* 3. Return to Modal (Cancel close) */}
          <button
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-white border border-[#30363d] rounded-xl font-semibold text-xs transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Revenir sur la modale (continuer l'édition)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
