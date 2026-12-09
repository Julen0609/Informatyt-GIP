"use client";

import React, { useState, useEffect } from "react";
import { Check } from "lucide-react";

export interface TaskCircularProgressProps {
  completed: number;
  total: number;
  size?: number;
  strokeWidth?: number;
  showText?: boolean;
  textFormat?: "ratio" | "percent" | "auto";
  className?: string;
  onClick?: () => void;
}

export default function TaskCircularProgress({
  completed,
  total,
  size = 32,
  strokeWidth = 3,
  showText = true,
  textFormat = "ratio",
  className = "",
  onClick
}: TaskCircularProgressProps) {
  const targetPercent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const isComplete = total > 0 && completed >= total;

  // LERP animated percentage for silky smooth progress bar movement
  const [animatedPercent, setAnimatedPercent] = useState<number>(targetPercent);

  useEffect(() => {
    let startTimestamp: number | null = null;
    const initialPercent = animatedPercent;
    const duration = 650; // ms duration

    if (initialPercent === targetPercent) return;

    let animFrameId: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);

      // Smooth ease-out cubic curve: 1 - (1 - t)^3
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const current = initialPercent + (targetPercent - initialPercent) * easeOut;

      setAnimatedPercent(current);

      if (progress < 1) {
        animFrameId = requestAnimationFrame(step);
      } else {
        setAnimatedPercent(targetPercent);
      }
    };

    animFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animFrameId);
  }, [targetPercent]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, animatedPercent)) / 100) * circumference;

  let strokeColor = "#3b82f6"; // blue
  if (total === 0) strokeColor = "#30363d"; // dark gray
  else if (animatedPercent >= 99.5 || isComplete) strokeColor = "#10b981"; // emerald
  else if (animatedPercent >= 50) strokeColor = "#06b6d4"; // cyan
  else if (animatedPercent > 0) strokeColor = "#38bdf8"; // sky

  const displayText =
    textFormat === "ratio"
      ? `${completed}/${total}`
      : textFormat === "percent"
      ? `${Math.round(animatedPercent)}%`
      : size >= 36
      ? `${Math.round(animatedPercent)}%`
      : `${completed}/${total}`;

  // Font size calculation to fit nicely in the circle
  const fontSizeClass =
    displayText.length > 4 ? "text-[8px]" : size >= 36 ? "text-[10px]" : "text-[9px]";

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center shrink-0 select-none transition-all duration-300 ${
        isComplete ? "shadow-[0_0_14px_rgba(16,185,129,0.55)] rounded-full ring-1 ring-emerald-500/40" : ""
      } ${
        onClick ? "cursor-pointer hover:scale-110 active:scale-95 transition-transform" : ""
      } ${className}`}
      style={{ width: size, height: size }}
      title={
        total > 0
          ? `${completed}/${total} tâche(s) terminée(s) (${targetPercent}%)`
          : "Aucune tâche définie"
      }
    >
      {/* Background circle */}
      <svg className="w-full h-full -rotate-90 transform" viewBox={`0 0 ${size} ${size}`}>
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#21262d"
          strokeWidth={strokeWidth}
          fill="#161b22"
        />
        {/* Progress track with smooth lerp animation */}
        {total > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-[stroke] duration-300"
          />
        )}
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex items-center justify-center font-mono font-bold">
        {total === 0 ? (
          <span className="text-[9px] text-[#8b949e]">-</span>
        ) : isComplete ? (
          <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3] animate-in zoom-in duration-300" />
        ) : showText ? (
          <span className={`${fontSizeClass} text-white tracking-tighter transition-all duration-150`}>
            {displayText}
          </span>
        ) : null}
      </div>
    </div>
  );
}
