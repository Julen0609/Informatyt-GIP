"use client";

import React, { useState, useEffect } from "react";
import { Clock, AlertTriangle, X, Check } from "lucide-react";

const EVENT_NAME = "gip_session_expired_modal";

export function showSessionExpiredModal(entityLabel: string = "l'élément") {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(EVENT_NAME, {
        detail: { entityLabel }
      })
    );
  }
}

export default function SessionExpiredModal() {
  const [modalData, setModalData] = useState<{ isOpen: boolean; entityLabel: string }>({
    isOpen: false,
    entityLabel: "l'élément"
  });

  useEffect(() => {
    const handleEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ entityLabel: string }>;
      setModalData({
        isOpen: true,
        entityLabel: customEvent.detail?.entityLabel || "l'élément"
      });
    };

    window.addEventListener(EVENT_NAME, handleEvent);
    return () => window.removeEventListener(EVENT_NAME, handleEvent);
  }, []);

  if (!modalData.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-[#161b22] border border-amber-500/50 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-left">
        {/* Top Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#30363d]/80 bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">Limite de temps atteinte</h3>
              <p className="text-[11px] text-amber-300/80">Session d'édition expirée (30 min)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalData(prev => ({ ...prev, isOpen: false }))}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-xl hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message */}
        <div className="p-6 space-y-3">
          <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-2xl flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-300 leading-relaxed">
              La modification pour <span className="font-bold text-white">{modalData.entityLabel}</span> a été automatiquement annulée et le verrou libéré car le délai maximum de <span className="font-semibold text-amber-300">30 minutes</span> a été dépassé.
            </p>
          </div>
          <p className="text-[11px] text-[#8b949e]">
            Vos modifications en cours n'ont pas été enregistrées pour éviter les conflits avec d'autres utilisateurs. Vous pouvez rouvrir la fenêtre pour recommencer.
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end p-5 border-t border-[#30363d]/80 bg-[#0d1117]/50">
          <button
            type="button"
            onClick={() => setModalData(prev => ({ ...prev, isOpen: false }))}
            className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 rounded-xl transition-all shadow-lg shadow-amber-600/30 cursor-pointer flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>J'ai compris</span>
          </button>
        </div>
      </div>
    </div>
  );
}
