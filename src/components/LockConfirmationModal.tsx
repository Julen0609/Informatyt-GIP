"use client";

import React, { useState, useEffect } from "react";
import { Lock, AlertTriangle, X, ArrowLeft, ArrowRight, Clock } from "lucide-react";

interface LockConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  lockedByEmail: string | null;
  entityLabel?: string;
  title?: string;
  lockCreatedAt?: string | null;
}

export default function LockConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  lockedByEmail,
  entityLabel = "Cet élément",
  title = "Élément en cours de modification",
  lockCreatedAt = null
}: LockConfirmationModalProps) {
  const [now, setNow] = useState<number>(Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  // Calculate elapsed time and remaining time out of 30 minutes (1800s)
  const lockTime = lockCreatedAt ? new Date(lockCreatedAt).getTime() : now;
  const elapsedMs = Math.max(0, now - (isNaN(lockTime) ? now : lockTime));
  const remainingSecs = Math.max(0, Math.floor((30 * 60 * 1000 - elapsedMs) / 1000));
  const mins = Math.floor(remainingSecs / 60);
  const secs = remainingSecs % 60;
  const formattedRemaining = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-2xl border border-rose-800/60 bg-[#161b22] text-white shadow-2xl shadow-rose-950/40 overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-rose-950/60 via-[#0d1117] to-[#0d1117] border-b border-rose-900/40 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-600/20 text-rose-400 border border-rose-500/30 rounded-xl">
              <Lock className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">{title}</h3>
              <p className="text-[11px] text-rose-300 font-mono">
                {lockedByEmail || "Un autre technicien"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8b949e] hover:text-white transition-colors cursor-pointer p-1 rounded-lg hover:bg-[#21262d]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="p-4 bg-rose-950/30 border border-rose-800/40 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-rose-300 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>Avertissement de conflit potentiel</span>
            </div>
            <p className="text-xs text-[#c9d1d9] leading-relaxed">
              <strong className="text-white">{entityLabel}</strong> est actuellement ouvert en édition par <span className="text-rose-400 font-semibold underline">{lockedByEmail || "un technicien"}</span>.
            </p>
            <p className="text-[11px] text-[#8b949e]">
              Si vous continuez et enregistrez des modifications en même temps, vous risquez d'écraser son travail ou de générer des incohérences.
            </p>
          </div>

          {/* 30-Minute Remaining Countdown Indicator */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs font-mono">
            <div className="flex items-center gap-2 text-[#8b949e]">
              <Clock className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
              <span>Temps restant avant 30 min :</span>
            </div>
            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-amber-400 text-sm">{formattedRemaining}</span>
              <span className="text-[10px] text-[#8b949e] font-normal">/ 30:00</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour (Ne rien faire)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="flex-1 py-2.5 px-4 bg-gradient-to-r from-rose-700 to-amber-700 hover:from-rose-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-950/40 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Continuer malgré tout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
