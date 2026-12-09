"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { 
  Laptop, 
  ExternalLink, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Key, 
  Hash, 
  Calendar,
  Layers,
  ArrowRight
} from "lucide-react";
import { formatParisDate } from "@/lib/dateUtils";

export interface HoverPopoverAnchor {
  top: number;
  left: number;
  bottom: number;
  right: number;
  width: number;
  height: number;
}

export interface MaterialHoverData {
  type: "material";
  anchor: HoverPopoverAnchor;
  devices: any[];
  clientName?: string | null;
  interventionId: string;
}

export interface PaymentHoverData {
  type: "payment";
  anchor: HoverPopoverAnchor;
  interventionId: string;
  totalTtc: number;
  isFullyPaid: boolean;
  isPartiallyPaid: boolean;
  paidCount: number;
  totalCount: number;
  installments: any[];
}

export interface StatusHoverData {
  type: "status";
  anchor: HoverPopoverAnchor;
  interventionId: string;
  isTermine: boolean;
  dateRetrait?: string | null;
}

export type HoverPopoverState = MaterialHoverData | PaymentHoverData | StatusHoverData | null;

interface InterventionHoverPopoversProps {
  popover: HoverPopoverState;
  onClose: () => void;
  onMouseEnterPopover?: () => void;
  onMouseLeavePopover?: () => void;
  onOpenMaterial?: (materialId: string) => void;
  onToggleInstallment?: (interId: string, installmentId: string, targetStatut: "paye" | "en_attente") => Promise<void>;
  onToggleSinglePayment?: (interId: string, currentIsPaid: boolean) => Promise<void>;
  onToggleTermineStatus?: (interId: string) => Promise<void>;
}

export default function InterventionHoverPopovers({
  popover,
  onClose,
  onMouseEnterPopover,
  onMouseLeavePopover,
  onOpenMaterial,
  onToggleInstallment,
  onToggleSinglePayment,
  onToggleTermineStatus
}: InterventionHoverPopoversProps) {
  const [mounted, setMounted] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !popover || typeof document === "undefined") return null;

  const { anchor } = popover;
  
  // Calculate smart floating position (default above or below anchor)
  const windowWidth = typeof window !== "undefined" ? window.innerWidth : 1200;
  const windowHeight = typeof window !== "undefined" ? window.innerHeight : 800;

  let popoverWidth = 320;
  if (popover.type === "material") popoverWidth = 340;
  if (popover.type === "payment") popoverWidth = 330;
  if (popover.type === "status") popoverWidth = 290;

  // Horizontal position centered on anchor, clamped to screen edges
  let left = anchor.left + anchor.width / 2 - popoverWidth / 2;
  if (left < 16) left = 16;
  if (left + popoverWidth > windowWidth - 16) {
    left = windowWidth - popoverWidth - 16;
  }

  // Vertical position: prefer above if enough space, otherwise below
  const spaceBelow = windowHeight - anchor.bottom;
  const spaceAbove = anchor.top;
  
  let top = anchor.bottom + 8;
  let isAbove = false;

  if (spaceBelow < 240 && spaceAbove > spaceBelow) {
    // Show above
    top = Math.max(16, anchor.top - 8);
    isAbove = true;
  }

  return createPortal(
    <div
      ref={popoverRef}
      onMouseEnter={() => {
        if (onMouseEnterPopover) onMouseEnterPopover();
      }}
      onMouseLeave={() => {
        if (onMouseLeavePopover) onMouseLeavePopover();
        else onClose();
      }}
      style={{
        position: "fixed",
        top: isAbove ? undefined : `${top}px`,
        bottom: isAbove ? `${windowHeight - anchor.top + 8}px` : undefined,
        left: `${left}px`,
        width: `${popoverWidth}px`,
        zIndex: 99999
      }}
      className={`bg-[#161b22]/95 border border-[#30363d] shadow-[0_20px_50px_rgba(0,0,0,0.85)] rounded-2xl p-3.5 backdrop-blur-xl text-left select-none ring-1 ring-white/10 ${
        isAbove
          ? "animate-popover-above after:content-[''] after:absolute after:inset-x-0 after:-bottom-3 after:h-3"
          : "animate-popover-below before:content-[''] before:absolute before:inset-x-0 before:-top-3 before:h-3"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* MATERIAL HOVER POPOVER */}
      {popover.type === "material" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#30363d]/70 pb-2 animate-popover-item-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Laptop className="w-4 h-4 text-blue-400" />
              <span>
                {popover.devices.length <= 1 
                  ? "Détail du matériel" 
                  : `${popover.devices.length} matériels`}
              </span>
            </div>
            {popover.clientName && (
              <span className="text-[10px] text-[#8b949e] font-mono truncate max-w-[130px]" title={popover.clientName}>
                {popover.clientName}
              </span>
            )}
          </div>

          <div className="max-h-[280px] overflow-y-auto space-y-2 pr-1 custom-scrollbar animate-popover-item-2">
            {popover.devices.length === 0 ? (
              <div className="text-xs text-[#8b949e] italic py-2 text-center">
                Aucun matériel associé
              </div>
            ) : (
              popover.devices.map((d, index) => {
                const name = d.reference || [d.marque, d.modele].filter(Boolean).join(" ") || "Matériel sans nom";
                const specs = [
                  d.marque,
                  d.modele,
                  d.annee ? `(${d.annee})` : null,
                  d.taille_ecran ? `${d.taille_ecran}` : null,
                  d.emc ? `EMC ${d.emc}` : null
                ].filter(Boolean).join(" ");

                return (
                  <div
                    key={d.id || index}
                    onClick={() => {
                      if (d.id && onOpenMaterial) {
                        onOpenMaterial(d.id);
                        onClose();
                      }
                    }}
                    className={`p-2.5 rounded-xl bg-[#21262d]/60 border border-[#30363d]/80 transition-all ${
                      d.id && onOpenMaterial 
                        ? "hover:bg-blue-950/40 hover:border-blue-700/60 hover:shadow-sm cursor-pointer group/mat" 
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="font-semibold text-xs text-white group-hover/mat:text-blue-300 font-mono truncate flex items-center gap-1.5 transition-colors">
                        <span className="truncate">{name}</span>
                        {d.id && (
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover/mat:opacity-100 text-blue-400 shrink-0 transition-opacity" />
                        )}
                      </div>
                      {d.type && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-950/80 border border-blue-800 text-blue-300 shrink-0">
                          {d.type}
                        </span>
                      )}
                    </div>

                    {specs && (
                      <div className="text-[10px] text-[#8b949e] mt-1 truncate">
                        {specs}
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
                      {d.numero_serie && (
                        <div className="flex items-center gap-1 text-[#8b949e] font-mono">
                          <Hash className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate max-w-[150px]">{d.numero_serie}</span>
                        </div>
                      )}
                      {d.mot_de_passe && (
                        <div className="flex items-center gap-1 text-[#8b949e] font-mono">
                          <Key className="w-3 h-3 text-amber-400 shrink-0" />
                          <span className="truncate max-w-[120px]">{d.mot_de_passe}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PAYMENT HOVER POPOVER */}
      {popover.type === "payment" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#30363d]/70 pb-2 animate-popover-item-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              {popover.isFullyPaid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : popover.isPartiallyPaid ? (
                <Clock className="w-4 h-4 text-amber-400" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400" />
              )}
              <span>Échéances de paiement</span>
            </div>
            <div className="font-mono text-xs font-bold text-emerald-400">
              {popover.totalTtc.toFixed(2)} € TTC
            </div>
          </div>

          <div className="text-[11px] text-[#8b949e] flex items-center justify-between px-0.5 animate-popover-item-1">
            <span>Cochez pour marquer payé / en attente :</span>
            <span className="font-semibold text-white">
              {popover.paidCount} / {popover.totalCount || 1}
            </span>
          </div>

          <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1 custom-scrollbar animate-popover-item-2">
            {popover.installments.length <= 1 ? (
              // Single payment item
              <div 
                onClick={async (e) => {
                  e.stopPropagation();
                  if (onToggleSinglePayment) {
                    await onToggleSinglePayment(popover.interventionId, popover.isFullyPaid);
                  }
                }}
                className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  popover.isFullyPaid
                    ? "bg-emerald-950/30 border-emerald-800/60 hover:bg-emerald-900/40 text-emerald-300"
                    : "bg-rose-950/20 border-rose-800/60 hover:bg-rose-900/40 text-rose-300"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={popover.isFullyPaid}
                    readOnly
                    className="w-4 h-4 rounded text-emerald-500 bg-[#0d1117] border-[#30363d] focus:ring-emerald-500 cursor-pointer pointer-events-none"
                  />
                  <div>
                    <div className="font-semibold text-xs text-white">
                      {popover.isFullyPaid ? "Paiement validé" : "Paiement en attente"}
                    </div>
                    <div className="text-[10px] text-[#8b949e]">Paiement comptant unique</div>
                  </div>
                </div>
                <div className="font-mono text-xs font-bold text-white">
                  {popover.totalTtc.toFixed(2)} €
                </div>
              </div>
            ) : (
              // Multiple installments
              popover.installments.map((inst, idx) => {
                const isPaid = inst.statut === "paye";
                const amount = Number(inst.montant_ttc) || 0;
                const dateStr = inst.date_paiement ? formatParisDate(inst.date_paiement) : `Échéance ${idx + 1}`;

                return (
                  <div
                    key={inst.id || idx}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (onToggleInstallment) {
                        await onToggleInstallment(
                          popover.interventionId,
                          inst.id,
                          isPaid ? "en_attente" : "paye"
                        );
                      }
                    }}
                    className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isPaid
                        ? "bg-emerald-950/25 border-emerald-800/60 hover:bg-emerald-900/35"
                        : "bg-[#21262d]/50 border-[#30363d]/80 hover:bg-[#21262d]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isPaid}
                        readOnly
                        className="w-4 h-4 rounded text-emerald-500 bg-[#0d1117] border-[#30363d] focus:ring-emerald-500 cursor-pointer pointer-events-none shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <span>Échéance {idx + 1}</span>
                          {inst.numero_facture && (
                            <span className="text-[9px] font-mono text-blue-400 bg-blue-950/70 px-1 rounded border border-blue-800/60">
                              {inst.numero_facture}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#8b949e] flex items-center gap-1 font-mono">
                          <Calendar className="w-2.5 h-2.5 text-[#8b949e]" />
                          <span>{dateStr}</span>
                          {inst.mode_paiement && (
                            <span className="text-[#8b949e] truncate">({inst.mode_paiement})</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold text-white shrink-0">
                      {amount.toFixed(2)} €
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* STATUS HOVER POPOVER */}
      {popover.type === "status" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[#30363d]/70 pb-2 animate-popover-item-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              {popover.isTermine ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <Clock className="w-4 h-4 text-amber-400" />
              )}
              <span>Statut de l'intervention</span>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                popover.isTermine
                  ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800"
                  : "bg-amber-950/80 text-amber-300 border border-amber-800"
              }`}
            >
              {popover.isTermine ? "Terminé" : "En cours"}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-[#21262d]/60 border border-[#30363d]/80 text-xs space-y-1 animate-popover-item-2">
            {popover.isTermine ? (
              <>
                <p className="text-emerald-300 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Intervention terminée
                </p>
                <p className="text-[#8b949e] text-[11px] leading-relaxed">
                  Toutes les opérations sont closes. Cliquez sur le statut pour repasser l'intervention en cours.
                </p>
              </>
            ) : (
              <>
                <p className="text-amber-300 font-semibold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  Intervention en cours
                </p>
                <p className="text-[#8b949e] text-[11px] leading-relaxed">
                  L'intervention est toujours active. Cliquez sur le statut pour marquer l'intervention comme terminée.
                </p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={async (e) => {
              e.stopPropagation();
              if (onToggleTermineStatus) {
                await onToggleTermineStatus(popover.interventionId);
                onClose();
              }
            }}
            className={`w-full py-1.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer shadow-sm animate-popover-item-3 hover:scale-[1.02] active:scale-[0.98] ${
              popover.isTermine
                ? "bg-[#21262d] hover:bg-[#30363d] text-gray-200 border border-[#30363d]"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border border-emerald-500/60 shadow-emerald-950/40"
            }`}
          >
            <span>{popover.isTermine ? "Repasser en cours" : "Marquer comme terminée"}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
