"use client";

import React from "react";
import { Lock } from "lucide-react";

interface LockWarningBannerProps {
  isLocked: boolean;
  lockedByEmail: string | null;
  entityLabel?: string;
  className?: string;
}

export default function LockWarningBanner({
  isLocked,
  lockedByEmail,
  entityLabel = "Cet élément",
  className = ""
}: LockWarningBannerProps) {
  if (!isLocked || !lockedByEmail) return null;

  return (
    <div
      className={`bg-rose-950/50 border-2 border-rose-600 p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-4 text-rose-200 animate-in fade-in zoom-in-95 duration-200 shadow-2xl ${className}`}
    >
      <div className="flex items-center gap-3.5">
        <div className="p-2.5 rounded-xl bg-rose-900 text-rose-200 border border-rose-600 shrink-0">
          <Lock className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <div className="font-bold text-sm text-rose-200 flex items-center gap-2 flex-wrap">
            <span>En cours d'édition par un autre technicien</span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-rose-900 text-rose-200 border border-rose-600 font-mono uppercase font-bold">
              Verrou actif
            </span>
          </div>
          <p className="text-xs text-rose-300/90 mt-0.5">
            {entityLabel} est actuellement ouvert(e) ou modifié(e) par{" "}
            <span className="font-bold text-white underline underline-offset-2">
              {lockedByEmail}
            </span>
            . Vos modifications risquent d'écraser son travail en cours.
          </p>
        </div>
      </div>
    </div>
  );
}
