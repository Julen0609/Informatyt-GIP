"use client";

import React from "react";
import {
  AlertTriangle,
  ExternalLink,
  Check,
  X,
  Calendar,
  DollarSign,
  User,
  FileText
} from "lucide-react";
import { ExistingInvoiceMatch } from "@/lib/duplicateInvoiceService";

interface DuplicateInvoiceModalProps {
  isOpen: boolean;
  existingInvoice: ExistingInvoiceMatch | null;
  onConfirmSave: () => void;
  onCancel: () => void;
}

export default function DuplicateInvoiceModal({
  isOpen,
  existingInvoice,
  onConfirmSave,
  onCancel
}: DuplicateInvoiceModalProps) {
  if (!isOpen || !existingInvoice) return null;

  const formatDate = (dStr?: string | null) => {
    if (!dStr) return "Date non définie";
    try {
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return dStr;
      return d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch {
      return dStr;
    }
  };

  const handleOpenExisting = () => {
    if (existingInvoice.id) {
      window.open(`/interventions/${existingInvoice.id}`, "_blank", "noopener,noreferrer");
    }
  };

  const formattedDate = formatDate(existingInvoice.date_du_bon);
  const formattedAmount = Number(existingInvoice.total_ca_ht || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col ring-2 ring-amber-500/40 shadow-[0_0_40px_rgba(245,158,11,0.2)] animate-in zoom-in-95 duration-200">
        
        {/* HEADER */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-950/80 via-[#161b22] to-amber-950/40 border-b border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/40 shadow-inner">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Numéro de facture déjà existant</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-mono font-bold bg-amber-950 text-amber-300 border border-amber-700">
                  Doublon détecté
                </span>
              </h2>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Une intervention est déjà enregistrée avec cette référence.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-[#8b949e] hover:text-white hover:bg-[#30363d]/50 rounded-xl transition-all cursor-pointer"
            title="Fermer et annuler"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 space-y-4 text-xs">
          
          {/* USER NOTIFICATION PROMPT MESSAGE */}
          <div className="p-4 bg-amber-950/40 border border-amber-800/60 rounded-2xl text-amber-200 leading-relaxed text-sm">
            L'intervention numéro <span className="font-mono font-bold text-white bg-amber-900/60 px-1.5 py-0.5 rounded border border-amber-700/50">{existingInvoice.numero_facture}</span> est déjà entrée en base de données à la date du <span className="font-bold text-white">{formattedDate}</span> pour un montant de <span className="font-bold text-white">{formattedAmount} € HT</span>.
          </div>

          {/* EXISTING INTERVENTION DETAILS CARD */}
          <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-2xl space-y-3">
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between pb-2 border-b border-[#30363d]/60">
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                <span>Intervention existante</span>
              </span>
              <span className="text-[11px] font-mono text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/60">
                {existingInvoice.numero_facture}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-[#8b949e] block">Date du bon</span>
                  <span className="font-mono font-medium text-white">{formattedDate}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-[#8b949e] block">Montant HT</span>
                  <span className="font-mono font-bold text-emerald-400">{formattedAmount} €</span>
                </div>
              </div>

              <div className="sm:col-span-2 flex items-center gap-2 pt-1 border-t border-[#30363d]/40">
                <User className="w-4 h-4 text-purple-400 shrink-0" />
                <div className="truncate">
                  <span className="text-[10px] text-[#8b949e] block">Client associé</span>
                  <span className="font-medium text-gray-200 truncate block">
                    {existingInvoice.clientName || "Non renseigné"}
                  </span>
                </div>
              </div>
            </div>

            {/* ACTION OPEN IN NEW TAB */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleOpenExisting}
                className="w-full px-3 py-2 bg-[#161b22] hover:bg-[#21262d] text-amber-300 hover:text-white border border-[#30363d] hover:border-amber-600/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Consulter l'intervention existante (nouvel onglet)</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#8b949e] italic text-center px-2">
            Souhaitez-vous annuler l'enregistrement ou sauvegarder quand même avec ce même numéro de facture ?
          </p>

        </div>

        {/* FOOTER ACTIONS */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#21262d] hover:bg-rose-950/60 text-gray-300 hover:text-rose-200 border border-[#30363d] hover:border-rose-800/80 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4 text-rose-400" />
            <span>Annuler</span>
          </button>

          <button
            type="button"
            onClick={onConfirmSave}
            className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-amber-900/30 transition-all cursor-pointer border border-amber-500/40 flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Sauvegarder quand même</span>
          </button>
        </div>

      </div>
    </div>
  );
}
