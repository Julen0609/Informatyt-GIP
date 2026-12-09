"use client";

import React from "react";
import { AlertTriangle, Lock, Unlock, X, ShieldAlert } from "lucide-react";

interface ForceLockConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  itemTitle: string;
  lockedByName?: string | null;
  entityTypeLabel?: string;
}

export default function ForceLockConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  itemTitle,
  lockedByName,
  entityTypeLabel = "Cet élément"
}: ForceLockConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[90] p-4 animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-amber-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-xl shadow-lg">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
                Accès Simultané Requis
              </h3>
              <p className="text-[11px] text-[#8b949e]">
                Un autre technicien est actuellement connecté
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-xl flex items-start gap-3 text-xs text-rose-200">
            <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-rose-100 block mb-0.5">
                {entityTypeLabel} est verrouillé
              </span>
              <span>
                Actuellement en cours de consultation ou d'édition par{" "}
                <strong className="text-white underline">{lockedByName || "un autre utilisateur"}</strong>.
              </span>
            </div>
          </div>

          <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs space-y-1.5">
            <div className="font-semibold text-gray-300">
              Élément ciblé : <span className="text-amber-300 font-bold">{itemTitle}</span>
            </div>
            <p className="text-[#8b949e] leading-relaxed">
              Le verrou n'est pas bloquant. Vous pouvez forcer l'accès simultané afin de sélectionner cet élément et le lier directement à votre intervention en cours.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-5 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Annuler
          </button>

          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-950/40 transition-all cursor-pointer"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Forcer l'accès et sélectionner</span>
          </button>
        </div>

      </div>
    </div>
  );
}
