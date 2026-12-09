"use client";

import React from "react";
import {
  X,
  TrendingUp,
  TrendingDown,
  Scale,
  Package,
  Percent,
  AlertTriangle
} from "lucide-react";
import { PrestationLine, ProduitLine, AbonnementLine, TicketLine, PartenaireLine } from "./InterventionEditor";
import { VenteAbonnementLine } from "./EditVenteAbonnementModal";

export interface InterventionBilanTotals {
  totalHT: number;
  totalTTC: number;
  totalPrestationsHT: number;
  totalProduitsHT: number;
  totalAbonnementsHT: number;
  totalVentesAbonnementsHT?: number;
  totalTicketsHT: number;
  totalPartenairesHT: number;
  chargesProduitsHT: number;
  chargesAbonnementsHT?: number;
  chargesPartenairesHT: number;
  totalChargesHT: number;
  resultatNetHT: number;
  tauxMargePercent: number;
  margeCommercialeHT: number;
  tauxMargeProduitsPercent: number | null;
  coefficientMarge: number | null;
  margeBruteHT?: number;
  tauxMargeBrutePercent?: number | null;
}

interface InterventionBilanModalProps {
  isOpen: boolean;
  onClose: () => void;
  totals: InterventionBilanTotals;
  prestationsList?: PrestationLine[];
  produitsList: ProduitLine[];
  ventesAbonnementsList?: VenteAbonnementLine[];
  abonnementsList?: AbonnementLine[];
  ticketsList?: TicketLine[];
  partenairesList?: PartenaireLine[];
  isZeroTva?: boolean;
}

export default function InterventionBilanModal({
  isOpen,
  onClose,
  totals,
  produitsList,
  ventesAbonnementsList = [],
  isZeroTva = false
}: InterventionBilanModalProps) {
  if (!isOpen) return null;

  const margeBrute = totals.margeBruteHT !== undefined ? totals.margeBruteHT : totals.resultatNetHT;
  const isBruteBeneficiaire = margeBrute >= 0;
  const isCommercialeBeneficiaire = totals.margeCommercialeHT >= 0;

  // Statut de rentabilité globale basé sur le Taux de Marge Brute
  const getRentabiliteBruteBadge = () => {
    if (totals.totalHT === 0 && totals.totalChargesHT === 0) {
      return { text: "Neutre (0 €)", color: "text-gray-400 border-gray-700 bg-gray-900/60" };
    }
    if (margeBrute < 0) {
      return { text: "Déficitaire", color: "text-rose-400 border-rose-800 bg-rose-950/60" };
    }
    const taux = totals.tauxMargePercent;
    if (taux >= 50) {
      return { text: "Excellente marge brute (≥50%)", color: "text-emerald-400 border-emerald-700 bg-emerald-950/60" };
    }
    if (taux >= 25) {
      return { text: "Bonne marge brute (25-50%)", color: "text-blue-400 border-blue-700 bg-blue-950/60" };
    }
    return { text: "Marge brute modérée (<25%)", color: "text-amber-400 border-amber-700 bg-amber-950/60" };
  };

  const rentabilite = getRentabiliteBruteBadge();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#30363d] bg-[#0d1117]/80">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${isBruteBeneficiaire ? "bg-emerald-950/70 border-emerald-700/60 text-emerald-400" : "bg-rose-950/70 border-rose-700/60 text-rose-400"}`}>
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Bilan des Marges (Brute & Commerciale)
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${rentabilite.color}`}>
                  {rentabilite.text}
                </span>
              </h2>
              <p className="text-xs text-[#8b949e]">
                Marge brute globale de l'intervention et marge commerciale ciblée sur les produits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* TOP 4 KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* 1. MARGE BRUTE GLOBALE */}
            <div className={`rounded-xl p-3.5 flex flex-col border ${
              isBruteBeneficiaire
                ? "bg-emerald-950/30 border-emerald-600/80 shadow-[0_0_15px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/20"
                : "bg-rose-950/30 border-rose-600/80 shadow-[0_0_15px_rgba(244,63,94,0.15)] ring-1 ring-rose-500/20"
            }`}>
              <span className="text-[11px] text-white uppercase font-black tracking-wider mb-1 flex items-center gap-1">
                <Scale className="w-3.5 h-3.5 text-emerald-400" />
                Marge Brute
              </span>
              <span className={`text-xl font-black font-mono ${isBruteBeneficiaire ? "text-emerald-400" : "text-rose-400"}`}>
                {isBruteBeneficiaire ? "+" : ""}{margeBrute.toFixed(2)} €
              </span>
              <span className="text-[10px] text-[#8b949e] mt-1 font-mono">
                Taux : {totals.tauxMargePercent > 0 ? "+" : ""}{totals.tauxMargePercent.toFixed(1)}% (Total HT)
              </span>
            </div>

            {/* 2. MARGE COMMERCIALE PRODUITS */}
            <div className={`rounded-xl p-3.5 flex flex-col border bg-[#0d1117] ${
              isCommercialeBeneficiaire ? "border-[#30363d]" : "border-rose-800/60"
            }`}>
              <span className="text-[11px] text-[#8b949e] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-blue-400" />
                Marge Commerciale
              </span>
              <span className={`text-xl font-black font-mono ${isCommercialeBeneficiaire ? "text-blue-400" : "text-rose-400"}`}>
                {isCommercialeBeneficiaire ? "+" : ""}{totals.margeCommercialeHT.toFixed(2)} €
              </span>
              <span className="text-[10px] text-[#8b949e] mt-1 font-mono">
                {totals.tauxMargeProduitsPercent !== null ? `Taux : ${totals.tauxMargeProduitsPercent > 0 ? "+" : ""}${totals.tauxMargeProduitsPercent.toFixed(1)}% (Achats)` : "Hors produits"}
              </span>
            </div>

            {/* 3. TOTAL VENTES HT */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 flex flex-col">
              <span className="text-[11px] text-[#8b949e] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-emerald-400" />
                Total Ventes HT
              </span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                {totals.totalHT.toFixed(2)} €
              </span>
              <span className="text-[10px] text-[#8b949e] mt-1 truncate">
                Prestations, produits, abos
              </span>
            </div>

            {/* 4. TOTAL CHARGES HT */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 flex flex-col">
              <span className="text-[11px] text-[#8b949e] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                <TrendingDown className="w-3 h-3 text-rose-400" />
                Total Charges HT
              </span>
              <span className="text-xl font-bold font-mono text-rose-400">
                {totals.totalChargesHT.toFixed(2)} €
              </span>
              <span className="text-[10px] text-[#8b949e] mt-1 truncate">
                Achats pièces & partenaires
              </span>
            </div>
          </div>

          {/* ÉQUATION 1: MARGE BRUTE GLOBALE */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase text-white tracking-wider flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-emerald-400" />
              Équation de Marge Brute (Globale Intervention)
            </h3>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm font-mono bg-[#161b22] p-3 rounded-lg border border-[#30363d]">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-sans">Total Ventes HT :</span>
                <span className="text-emerald-400 font-bold">+{totals.totalHT.toFixed(2)} €</span>
              </div>
              <span className="text-gray-500 font-bold text-lg hidden sm:inline">-</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-sans">Total Charges HT :</span>
                <span className="text-rose-400 font-bold">-{totals.totalChargesHT.toFixed(2)} €</span>
              </div>
              <span className="text-gray-500 font-bold text-lg hidden sm:inline">=</span>
              <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-[#30363d] pt-2 sm:pt-0 sm:pl-3">
                <span className="text-xs text-[#8b949e] font-sans">Marge Brute HT :</span>
                <span className={`font-black text-base ${isBruteBeneficiaire ? "text-emerald-400" : "text-rose-400"}`}>
                  {isBruteBeneficiaire ? "+" : ""}{margeBrute.toFixed(2)} €
                </span>
              </div>
            </div>

            {/* Barre de rentabilité globale */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs text-[#8b949e]">
                <span>Taux de marge brute (Marge brute / Total HT)</span>
                <span className="font-mono font-bold text-white">
                  {totals.tauxMargePercent > 0 ? "+" : ""}{totals.tauxMargePercent.toFixed(1)}%
                </span>
              </div>
              <div className="w-full bg-[#21262d] h-2 rounded-full overflow-hidden border border-[#30363d]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    totals.tauxMargePercent >= 50
                      ? "bg-emerald-500"
                      : totals.tauxMargePercent >= 20
                      ? "bg-blue-500"
                      : totals.tauxMargePercent >= 0
                      ? "bg-amber-500"
                      : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, totals.tauxMargePercent || 0))}%` }}
                />
              </div>
            </div>
          </div>

          {/* ÉQUATION 2: MARGE COMMERCIALE (PRODUITS) */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase text-[#8b949e] tracking-wider flex items-center gap-1.5">
              <Package className="w-4 h-4 text-blue-400" />
              Équation de Marge Commerciale (Produits & Pièces)
            </h3>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm font-mono bg-[#161b22] p-3 rounded-lg border border-[#30363d]">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-sans">Prix de Vente Produits HT :</span>
                <span className="text-emerald-400 font-bold">+{totals.totalProduitsHT.toFixed(2)} €</span>
              </div>
              <span className="text-gray-500 font-bold text-lg hidden sm:inline">-</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-sans">Prix d&apos;Achat Produits HT :</span>
                <span className="text-rose-400 font-bold">-{totals.chargesProduitsHT.toFixed(2)} €</span>
              </div>
              <span className="text-gray-500 font-bold text-lg hidden sm:inline">=</span>
              <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-[#30363d] pt-2 sm:pt-0 sm:pl-3">
                <span className="text-xs text-[#8b949e] font-sans">Marge Commerciale HT :</span>
                <span className={`font-black text-base ${isCommercialeBeneficiaire ? "text-blue-400" : "text-rose-400"}`}>
                  {isCommercialeBeneficiaire ? "+" : ""}{totals.margeCommercialeHT.toFixed(2)} €
                </span>
              </div>
            </div>

            {/* Barre de rentabilité commerciale */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs text-[#8b949e]">
                <span>Taux de marge produits (Marge / Achat HT)</span>
                <span className="font-mono font-bold text-white">
                  {totals.tauxMargeProduitsPercent !== null ? `${totals.tauxMargeProduitsPercent > 0 ? "+" : ""}${totals.tauxMargeProduitsPercent.toFixed(1)}%` : "—"}
                </span>
              </div>
              <div className="w-full bg-[#21262d] h-2 rounded-full overflow-hidden border border-[#30363d]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    totals.tauxMargeProduitsPercent !== null && totals.tauxMargeProduitsPercent >= 50
                      ? "bg-emerald-500"
                      : totals.tauxMargeProduitsPercent !== null && totals.tauxMargeProduitsPercent >= 20
                      ? "bg-blue-500"
                      : totals.tauxMargeProduitsPercent !== null && totals.tauxMargeProduitsPercent >= 0
                      ? "bg-amber-500"
                      : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, totals.tauxMargeProduitsPercent || 0))}%` }}
                />
              </div>
            </div>
          </div>

          {/* DÉTAIL PAR PRODUIT */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#30363d] pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Package className="w-4 h-4" />
                Détail des Produits ({produitsList.length})
              </span>
              <span className="text-xs text-[#8b949e]">
                Taux de marge calculé sur le prix d&apos;achat
              </span>
            </div>

            {produitsList.length === 0 ? (
              <p className="text-xs text-[#8b949e] italic py-2">Aucun produit dans cette intervention.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-[#8b949e] uppercase border-b border-[#30363d] text-[10px]">
                      <th className="py-2 pr-2">Produit</th>
                      <th className="py-2 px-2 text-center">Qté</th>
                      <th className="py-2 px-2 text-right">Vente HT (tot.)</th>
                      <th className="py-2 px-2 text-right">Achat HT (tot.)</th>
                      <th className="py-2 px-2 text-right">Marge HT</th>
                      <th className="py-2 pl-2 text-right" title="Taux de marge = Marge / Achat">Taux de marge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {produitsList.map((p, idx) => {
                      const qty = Number(p.quantite) || 1;
                      const unitVenteHT = p.is_offert ? 0 : ((Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0));
                      const totalVenteHT = p.type_transaction === "reprise" ? -(unitVenteHT * qty) : (unitVenteHT * qty);
                      const unitAchatHT = Number(p.prix_achat) || 0;
                      const totalAchatHT = p.type_transaction === "reprise" ? -(unitAchatHT * qty) : (unitAchatHT * qty);
                      const lineMargeHT = totalVenteHT - totalAchatHT;
                      // Taux de marge = Marge / Achat (identique à EditProductModal)
                      const lineTaux = totalAchatHT > 0
                        ? Math.round(((lineMargeHT / totalAchatHT) * 100) * 10) / 10
                        : (totalAchatHT < 0 ? Math.round(((lineMargeHT / Math.abs(totalAchatHT)) * 100) * 10) / 10 : null);

                      return (
                        <tr key={p.id || idx} className="hover:bg-[#161b22] transition-colors">
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-white flex items-center gap-1.5">
                              <span>{p.nom_produit || "Produit sans nom"}</span>
                              {p.type_transaction === "reprise" && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-800 font-bold">
                                  Reprise
                                </span>
                              )}
                              {p.is_offert && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-teal-950 text-teal-300 border border-teal-800 font-bold">
                                  Offert
                                </span>
                              )}
                            </div>
                            {unitAchatHT === 0 && (
                              <span className="text-[10px] text-amber-400/80 flex items-center gap-1 mt-0.5">
                                <AlertTriangle className="w-3 h-3" /> Achat non renseigné (0 €)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono text-[#8b949e]">
                            x{qty}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-emerald-400 font-bold">
                            {totalVenteHT.toFixed(2)} €
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-rose-400">
                            {totalAchatHT.toFixed(2)} €
                          </td>
                          <td className={`py-2.5 px-2 text-right font-mono font-bold ${lineMargeHT >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {lineMargeHT >= 0 ? "+" : ""}{lineMargeHT.toFixed(2)} €
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono text-[#8b949e]">
                            {lineTaux !== null ? `${lineTaux > 0 ? "+" : ""}${lineTaux.toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#30363d] font-bold text-white">
                      <td className="py-3 pr-2 uppercase text-[10px] tracking-wider text-[#8b949e]">
                        Total Produits ({produitsList.length})
                      </td>
                      <td className="py-3 px-2 text-center text-[#8b949e] font-mono">
                        {produitsList.reduce((sum, p) => sum + (Number(p.quantite) || 1), 0)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-emerald-400 text-sm">
                        {totals.totalProduitsHT.toFixed(2)} €
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-rose-400 text-sm">
                        {totals.chargesProduitsHT.toFixed(2)} €
                      </td>
                      <td className={`py-3 px-2 text-right font-mono text-sm font-black ${totals.margeCommercialeHT >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {totals.margeCommercialeHT >= 0 ? "+" : ""}{totals.margeCommercialeHT.toFixed(2)} €
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-white text-sm">
                        {totals.tauxMargeProduitsPercent !== null ? `${totals.tauxMargeProduitsPercent > 0 ? "+" : ""}${totals.tauxMargeProduitsPercent.toFixed(1)}%` : "—"}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-[#30363d] bg-[#0d1117] flex items-center justify-between">
          <div className="text-xs text-[#8b949e]">
            {isZeroTva ? "Régime exonéré de TVA (0%)" : "Montants exprimés en Hors Taxes (HT)"} • Formule : Taux de marge = (Marge / Prix d&apos;achat) × 100
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-[#21262d] text-white border border-[#30363d] hover:bg-[#30363d] transition-all cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
