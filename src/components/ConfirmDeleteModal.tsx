"use client";

import React from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDeleting?: boolean;
  zIndex?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = "Supprimer définitivement",
  cancelLabel = "Annuler",
  isDeleting = false,
  zIndex = "z-50",
  onConfirm,
  onClose
}) => {
  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200`}>
      <div className="relative w-full max-w-md bg-[#161b22] border border-rose-500/40 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-left">
        
        {/* Top Header / Close */}
        <div className="flex items-center justify-between p-5 border-b border-[#30363d]/80 bg-[#0d1117]/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">{title}</h3>
              <p className="text-[11px] text-[#8b949e]">Action irréversible</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-xl hover:bg-[#21262d] transition-all cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Message */}
        <div className="p-6 space-y-3">
          <p className="text-xs text-gray-300 leading-relaxed">
            {message}
          </p>
        </div>

        {/* Actions Footer */}
        <div className="flex items-center justify-end gap-3 p-5 border-t border-[#30363d]/80 bg-[#0d1117]/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-gray-300 hover:text-white bg-[#21262d] hover:bg-[#30363d] rounded-xl transition-all cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 rounded-xl transition-all shadow-lg shadow-rose-600/30 cursor-pointer disabled:opacity-50 flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleting ? "Suppression..." : confirmLabel}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
