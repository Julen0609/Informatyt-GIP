"use client";

import React, { useState, useEffect, useRef } from "react";

export interface CustomCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: (checked: boolean, e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
  title?: string;
  id?: string;
  "aria-label"?: string;
}

/**
 * CustomCheckbox - Composant case à cocher ultra-moderne avec Motion Design :
 * - Tracé dynamique du checkmark SVG (stroke-dashoffset fluide)
 * - Rebond élastique spring lors du cochage
 * - Onde de halo lumineuse (radial ripple)
 * - Support de l'état indéterminé (barre horizontale pour en-têtes)
 * - Accessibilité complète au clavier (Espace/Entrée) et ARIA
 */
export default function CustomCheckbox({
  checked,
  indeterminate = false,
  onChange,
  disabled = false,
  className = "",
  size = "md",
  title,
  id,
  "aria-label": ariaLabel,
}: CustomCheckboxProps) {
  const [wasJustChecked, setWasJustChecked] = useState(false);
  const prevCheckedRef = useRef(checked);

  useEffect(() => {
    if (!prevCheckedRef.current && checked) {
      setWasJustChecked(true);
      const timer = setTimeout(() => setWasJustChecked(false), 450);
      return () => clearTimeout(timer);
    }
    prevCheckedRef.current = checked;
  }, [checked]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    onChange?.(!checked, e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      onChange?.(!checked, e as any);
    }
  };

  // Dimensional tokens
  const sizeClasses = {
    sm: "w-3.5 h-3.5 rounded-[4px]",
    md: "w-[18px] h-[18px] rounded-[5px]",
    lg: "w-5 h-5 rounded-[6px]",
  }[size];

  const svgSizes = {
    sm: "w-2.5 h-2.5",
    md: "w-3 h-3",
    lg: "w-3.5 h-3.5",
  }[size];

  const isCheckedOrIndeterminate = checked || indeterminate;

  return (
    <button
      type="button"
      id={id}
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={ariaLabel || title}
      title={title}
      disabled={disabled}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`relative inline-flex items-center justify-center shrink-0 select-none cursor-pointer outline-none transition-all duration-200 ease-out active:scale-90 focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1117] before:absolute before:-inset-2 before:content-[''] ${sizeClasses} ${
        disabled ? "opacity-40 cursor-not-allowed" : "hover:scale-105"
      } ${
        isCheckedOrIndeterminate
          ? "bg-gradient-to-tr from-blue-600 via-blue-500 to-sky-400 border border-blue-400/90 shadow-[0_0_10px_rgba(59,130,246,0.55)]"
          : "bg-[#0d1117] border border-[#30363d] hover:border-blue-400/70 hover:bg-[#161b22] hover:shadow-[0_0_8px_rgba(59,130,246,0.2)]"
      } ${wasJustChecked ? "animate-checkbox-pop" : ""} ${className}`}
    >
      {/* Expanding halo ripple wave on check */}
      {wasJustChecked && (
        <span
          className="absolute inset-0 rounded-[inherit] border border-blue-400/80 animate-checkbox-ripple pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Vector Icon */}
      <svg
        viewBox="0 0 16 16"
        className={`${svgSizes} pointer-events-none overflow-visible`}
        fill="none"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {indeterminate ? (
          /* Minus line for Indeterminate state */
          <line
            x1="3"
            y1="8"
            x2="13"
            y2="8"
            className="transition-all duration-200"
            style={{
              transformOrigin: "center",
              transform: indeterminate ? "scaleX(1)" : "scaleX(0)",
            }}
          />
        ) : (
          /* Smoothly drawn Checkmark path */
          <path
            d="M3.2 8.3L6.4 11.5L12.8 4.5"
            style={{
              strokeDasharray: 22,
              strokeDashoffset: checked ? 0 : 22,
              opacity: checked ? 1 : 0,
              transition:
                "stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1) 30ms, opacity 120ms ease",
            }}
          />
        )}
      </svg>
    </button>
  );
}
