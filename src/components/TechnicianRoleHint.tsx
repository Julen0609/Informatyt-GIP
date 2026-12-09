"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, Store, UserCheck, Wrench } from "lucide-react";

export type TechnicianRoleType = "vendeur" | "beneficiaire" | "technicien";

export interface TechnicianRoleConfig {
  label: string;
  short: string;
  mini: string;
  description: string;
  icon: typeof Store;
  iconColorClass: string;
  badgeClass: string;
  glowClass: string;
}

export const TECHNICIAN_ROLES: Record<TechnicianRoleType, TechnicianRoleConfig> = {
  vendeur: {
    label: "Vendeur",
    short: "VEND",
    mini: "V",
    description: "Celui qui a vendu l'intervention",
    icon: Store,
    iconColorClass: "text-purple-400",
    badgeClass: "bg-purple-950/70 border-purple-700/70 text-purple-300",
    glowClass: "shadow-[0_0_24px_rgba(168,85,247,0.25)] border-purple-500/40"
  },
  beneficiaire: {
    label: "Bénéficiaire",
    short: "BÉNEF",
    mini: "B",
    description: "Celui à qui l'argent revient",
    icon: UserCheck,
    iconColorClass: "text-emerald-400",
    badgeClass: "bg-emerald-950/70 border-emerald-700/70 text-emerald-300",
    glowClass: "shadow-[0_0_24px_rgba(16,185,129,0.25)] border-emerald-500/40"
  },
  technicien: {
    label: "Technicien",
    short: "TECH",
    mini: "T",
    description: "Celui qui exécute le travail",
    icon: Wrench,
    iconColorClass: "text-cyan-400",
    badgeClass: "bg-cyan-950/70 border-cyan-700/70 text-cyan-300",
    glowClass: "shadow-[0_0_24px_rgba(6,182,212,0.25)] border-cyan-500/40"
  }
};

interface TechnicianRoleHintProps {
  role: TechnicianRoleType;
  children?: React.ReactNode;
  showInlineIcon?: boolean;
  className?: string;
}

export default function TechnicianRoleHint({
  role,
  children,
  showInlineIcon = false,
  className = ""
}: TechnicianRoleHintProps) {
  const config = TECHNICIAN_ROLES[role];
  const RoleIcon = config.icon;
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    placement: "top" | "bottom";
  }>({ top: 0, left: 0, placement: "top" });

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = () => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 240;
    const estimatedHeight = 70;
    const placement: "top" | "bottom" = rect.top > estimatedHeight + 16 ? "top" : "bottom";
    const top = placement === "top" ? rect.top - 10 : rect.bottom + 10;
    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, rawLeft));
    setCoords({ top, left: clampedLeft, placement });
  };

  const handleMouseEnter = () => {
    updatePosition();
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`inline-flex items-center gap-1 group/role-hint relative cursor-help ${className}`}
      >
        {children ?? <span>{config.label}</span>}
        {showInlineIcon && (
          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center rounded-full p-0.5 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isHovered
                ? `opacity-100 scale-110 bg-[#21262d] ${config.iconColorClass}`
                : "opacity-45 scale-90 text-[#8b949e] group-hover/role-hint:opacity-100 group-hover/role-hint:scale-105"
            }`}
          >
            <Info className="w-3 h-3" />
          </span>
        )}
      </span>

      {mounted && isHovered && typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: "240px",
              transform: coords.placement === "top" ? "translateY(-100%)" : "translateY(0)"
            }}
            className="z-[9999] pointer-events-none"
          >
            <div
              className={`bg-[#161b22]/95 backdrop-blur-xl border rounded-xl px-3 py-2.5 shadow-2xl animate-in fade-in zoom-in-95 duration-150 ${
                coords.placement === "top" ? "slide-in-from-bottom-1" : "slide-in-from-top-1"
              } ${config.glowClass}`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${config.badgeClass}`}>
                  <RoleIcon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight">
                    {config.label}
                  </div>
                  <p className="text-[11px] text-[#c9d1d9] leading-snug mt-0.5">
                    {config.description}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

