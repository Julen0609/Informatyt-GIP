"use client";

import React from "react";
import {
  AlertTriangle,
  ExternalLink,
  Check,
  X,
  Calendar,
  DollarSign,
  FileText,
  Layers,
  ArrowRight,
  ShieldAlert
} from "lucide-react";
import { CandidateInterventionMatch } from "@/lib/duplicateInterventionService";

interface DuplicateInterventionModalProps {
  isOpen: boolean;
  similarityScore: number;
  existingIntervention: CandidateInterventionMatch | null;
  reasons: string[];
  currentData: {
    clientName?: string;
    date: string;
    totalHT: number;
    totalTTC?: number;
    linesCount: number;
    linesSummary?: string[];
  };
  onConfirmSave: () => void;
  onCancel: () => void;
}

export default function DuplicateInterventionModal({
  isOpen,
  similarityScore,
  existingIntervention,
  reasons,
  currentData,
  onConfirmSave,
  onCancel
}: DuplicateInterventionModalProps) {
  if (!isOpen || !existingIntervention) return null;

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
    if (existingIntervention.id) {
      window.open(`/interventions?id=${existingIntervention.id}`, "_blank", "noopener,noreferrer");
    }
  };

  const isCriticalScore = similarityScore >= 80;

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ring-2 ring-amber-500/40 shadow-[0_0_40px_rgba(245,158,11,0.2)] animate-in zoom-in-95 duration-200">
        
        {/* HEADER */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-950/80 via-[#161b22] to-amber-950/40 border-b border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/40 shadow-inner">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Intervention Similaire Détectée</span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-bold border ${
                  isCriticalScore 
                    ? "bg-rose-950 text-rose-300 border-rose-800" 
                    : "bg-amber-950 text-amber-300 border-amber-700"
                }`}>
                  {similarityScore}% de similarité
                </span>
              </h2>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Une intervention très proche existe déjà pour ce client dans un intervalle de ±15 jours.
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
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          
          {/* REASONS ALERT BADGES */}
          {reasons && reasons.length > 0 && (
            <div className="p-3.5 bg-amber-950/30 border border-amber-800/50 rounded-2xl space-y-2">
              <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Points de concordance détectés</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {reasons.map((r, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 bg-amber-900/40 border border-amber-700/60 rounded-xl text-amber-200 text-xs font-medium flex items-center gap-1.5"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                    <span>{r}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* SIDE-BY-SIDE COMPARISON */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            
            {/* EXISTING INTERVENTION */}
            <div className="p-4 bg-[#0d1117] border border-amber-900/50 rounded-2xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-[#30363d]/60">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                  <span>📌 Déjà en base</span>
                </span>
                {existingIntervention.numero_facture && (
                  <span className="text-[10px] text-gray-400 font-mono bg-[#161b22] px-2 py-0.5 rounded border border-[#30363d]">
                    Facture #{existingIntervention.numero_facture}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#8b949e] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" />
                    <span>Date du bon :</span>
                  </span>
                  <span className="font-mono font-bold text-white">
                    {formatDate(existingIntervention.date_du_bon || existingIntervention.created_at)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#8b949e] flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Montant total HT :</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">
                    {Number(existingIntervention.total_ca_ht || 0).toFixed(2)} €
                  </span>
                </div>

                {existingIntervention.linesSummary && existingIntervention.linesSummary.length > 0 && (
                  <div className="pt-2 border-t border-[#30363d]/40">
                    <span className="text-[10px] text-[#8b949e] block mb-1">Prestations / Éléments :</span>
                    <ul className="space-y-1">
                      {existingIntervention.linesSummary.map((l, i) => (
                        <li key={i} className="text-[11px] text-gray-300 truncate flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-amber-400 shrink-0"></span>
                          <span className="truncate">{l}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* ACTION OPEN IN NEW TAB */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleOpenExisting}
                  className="w-full px-3 py-2 bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 hover:text-white border border-amber-700/60 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Voir l'intervention (nouvel onglet)</span>
                </button>
              </div>
            </div>

            {/* CURRENT NEW INTERVENTION */}
            <div className="p-4 bg-[#0d1117] border border-blue-900/40 rounded-2xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-[#30363d]/60">
                <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1">
                  <span>✨ En cours de création</span>
                </span>
                <span className="text-[10px] text-blue-300 font-mono bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800">
                  Nouvelle
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#8b949e] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" />
                    <span>Date du bon :</span>
                  </span>
                  <span className="font-mono font-bold text-white">
                    {formatDate(currentData.date)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#8b949e] flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Montant total HT :</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">
                    {Number(currentData.totalHT || 0).toFixed(2)} €
                  </span>
                </div>

                {currentData.linesSummary && currentData.linesSummary.length > 0 && (
                  <div className="pt-2 border-t border-[#30363d]/40">
                    <span className="text-[10px] text-[#8b949e] block mb-1">Prestations / Éléments :</span>
                    <ul className="space-y-1">
                      {currentData.linesSummary.map((l, i) => (
                        <li key={i} className="text-[11px] text-gray-300 truncate flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-blue-400 shrink-0"></span>
                          <span className="truncate">{l}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

          </div>

        </div>

        {/* FOOTER ACTIONS */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#21262d] hover:bg-rose-950/60 text-gray-300 hover:text-rose-200 border border-[#30363d] hover:border-rose-800/80 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4 text-rose-400" />
            <span>Ce sont les mêmes (Annuler)</span>
          </button>

          <button
            type="button"
            onClick={onConfirmSave}
            className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-amber-600 via-emerald-600 to-teal-600 hover:from-amber-500 hover:to-teal-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-900/30 transition-all cursor-pointer border border-emerald-500/30 flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Ce ne sont pas les mêmes (Sauvegarder)</span>
          </button>
        </div>

      </div>
    </div>
  );
}
