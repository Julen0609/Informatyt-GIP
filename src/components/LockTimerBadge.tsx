"use client";

import React, { useState, useEffect } from "react";
import { Clock, Lock } from "lucide-react";

interface LockTimerBadgeProps {
  remainingSeconds?: number;
  formattedCountdown?: string;
  subscribeCountdown?: (cb: (sec: number) => void) => () => void;
  isLockedByOther?: boolean;
  lockedByEmail?: string | null;
  className?: string;
}

const formatSeconds = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export default function LockTimerBadge({
  remainingSeconds = 1800,
  formattedCountdown,
  subscribeCountdown,
  isLockedByOther = false,
  lockedByEmail = null,
  className = ""
}: LockTimerBadgeProps) {
  const [localSeconds, setLocalSeconds] = useState<number>(remainingSeconds);

  useEffect(() => {
    if (subscribeCountdown) {
      return subscribeCountdown((sec) => setLocalSeconds(sec));
    }
  }, [subscribeCountdown]);

  if (isLockedByOther) {
    return (
      <div className={`flex items-center gap-1.5 px-3 py-1 bg-rose-950/40 border border-rose-800/60 rounded-xl text-xs font-mono text-rose-300 shadow-sm ${className}`}>
        <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0 animate-pulse" />
        <span className="text-[11px] font-semibold truncate max-w-[180px]">
          Verrouillé par {lockedByEmail || "un autre technicien"}
        </span>
      </div>
    );
  }

  const effectiveRemaining = subscribeCountdown ? localSeconds : remainingSeconds;
  const isUrgent = effectiveRemaining < 300; // Under 5 minutes
  const isCritical = effectiveRemaining < 60; // Under 1 minute
  const displayCountdown = subscribeCountdown
    ? formatSeconds(localSeconds)
    : (formattedCountdown || formatSeconds(remainingSeconds));

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1 rounded-xl border text-xs font-mono transition-colors shadow-sm ${
        isCritical
          ? "bg-red-950/50 border-red-700/80 text-red-300 animate-pulse"
          : isUrgent
          ? "bg-amber-950/40 border-amber-700/60 text-amber-300"
          : "bg-[#0d1117] border-[#30363d] text-[#c9d1d9]"
      } ${className}`}
      title="Durée de verrouillage restante avant libération automatique (30 min)"
    >
      <Clock className={`w-3.5 h-3.5 shrink-0 ${
        isCritical ? "text-red-400" : isUrgent ? "text-amber-400" : "text-blue-400"
      }`} />
      <span className="text-[11px] text-[#8b949e]">Verrou :</span>
      <span className={`font-bold ${
        isCritical ? "text-red-300" : isUrgent ? "text-amber-300" : "text-white"
      }`}>
        {displayCountdown}
      </span>
    </div>
  );
}
