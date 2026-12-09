"use client";

import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { LockInfo } from "@/lib/lockService";

interface EntityLockBadgeProps {
  lock?: LockInfo | null;
  className?: string;
  floating?: boolean; // If true, position absolute on top-left of parent card
  compact?: boolean;  // If true, ultra-compact mode for dense table rows
}

export function EntityLockBadge({ lock, className = "", floating = false, compact = false }: EntityLockBadgeProps) {
  const [remainingTime, setRemainingTime] = useState<string>("30:00");

  useEffect(() => {
    if (!lock) return;

    const updateTimer = () => {
      const activityTime = new Date(lock.last_activity_at || lock.created_at || Date.now()).getTime();
      const elapsedSeconds = Math.floor((Date.now() - activityTime) / 1000);
      const remainingSeconds = Math.max(0, 30 * 60 - elapsedSeconds);

      const m = Math.floor(remainingSeconds / 60);
      const s = remainingSeconds % 60;
      setRemainingTime(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [lock?.last_activity_at, lock?.created_at, lock?.id]);

  if (!lock || !lock.technicien_nom) return null;

  const techName = lock.technicien_nom.split("#")[0].split("(")[0].trim() || "Technicien";

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/90 border border-rose-500/80 shadow-[0_0_8px_rgba(244,63,94,0.35)] text-white text-[9px] font-semibold tracking-tight backdrop-blur-md shrink-0 whitespace-nowrap ${className}`}
        title={`Verrouillé par ${techName} - Expire dans ${remainingTime}`}
      >
        <span className="w-1 h-1 rounded-full bg-rose-500 animate-pulse shrink-0" />
        <Lock className="w-2.5 h-2.5 text-rose-400 shrink-0" />
        <span className="truncate max-w-[85px] text-gray-100">{techName}</span>
        <span className="text-rose-300 font-mono text-[9px] shrink-0 font-bold">({remainingTime})</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/90 border border-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.45)] text-white text-[10px] sm:text-[11px] font-semibold tracking-wide backdrop-blur-md z-30 transition-all shrink-0 whitespace-nowrap ${
        floating ? "absolute -top-3 left-4 pointer-events-auto" : ""
      } ${className}`}
      title={`Verrouillé par ${techName} - Expire dans ${remainingTime}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
      <Lock className="w-3 h-3 text-rose-400 shrink-0" />
      <span className="truncate max-w-[120px] text-gray-100">{techName}</span>
      <span className="text-rose-300 font-mono text-[10px] shrink-0 font-bold">({remainingTime})</span>
    </div>
  );
}
