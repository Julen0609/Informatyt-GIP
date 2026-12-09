"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Plus,
  Trash2,
  CreditCard,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Divide,
  DollarSign,
  AlertCircle,
  FileText
} from "lucide-react";
import CustomDatePicker from "./CustomDatePicker";
import { NumericInput } from "./NumericInput";

export type PaymentMethod = "CB" | "Espèces" | "Virement" | "Chèque" | "Prélèvement" | "Autre";
export type PaymentStatus = "paye" | "en_attente" | "annule";

export interface PaymentInstallmentLine {
  id?: string;
  date_paiement: string; // ISO String or YYYY-MM-DD
  montant_ttc: number;
  montant_ht?: number;
  mode_paiement?: PaymentMethod;
  statut: PaymentStatus;
  notes?: string;
  compter_date_intervention?: boolean;
  numero_facture?: string | null;
}

interface PaymentInstallmentsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetTotal: number; // The target intervention total (TTC or HT according to VAT regime)
  isZeroTva?: boolean;
  dateReference?: string; // Date of the intervention
  installments: PaymentInstallmentLine[];
  onInstallmentsChange: (newInstallments: PaymentInstallmentLine[]) => void;
  readOnly?: boolean;
}

/**
 * Compute the chronological rank (1..Y) for each installment based on date_paiement
 */
export function getChronologicalRankMap(lines: PaymentInstallmentLine[]): Map<number, number> {
  const sorted = lines
    .map((inst, originalIdx) => ({
      originalIdx,
      timestamp: new Date(inst.date_paiement || 0).getTime()
    }))
    .sort((a, b) => (a.timestamp - b.timestamp) || (a.originalIdx - b.originalIdx));

  const rankMap = new Map<number, number>();
  sorted.forEach((item, sortedRank) => {
    rankMap.set(item.originalIdx, sortedRank + 1);
  });
  return rankMap;
}

/**
 * Recompute default notes "Échéance X/Y" for all auto-named installments
 */
export function recomputeInstallmentNotes(lines: PaymentInstallmentLine[]): PaymentInstallmentLine[] {
  const total = lines.length;
  if (total <= 0) return [];
  const rankMap = getChronologicalRankMap(lines);

  return lines.map((line, idx) => {
    const rank = rankMap.get(idx) || (idx + 1);
    const defaultLabel = `Échéance ${rank}/${total}`;
    const isAutoName = !line.notes || /^Échéance(\s*#?\d+(\/\d+)?)?$/i.test(line.notes.trim()) || line.notes === "Paiement comptant";
    return {
      ...line,
      notes: isAutoName ? defaultLabel : line.notes
    };
  });
}

export default function PaymentInstallmentsDrawer({
  isOpen,
  onClose,
  targetTotal,
  isZeroTva = false,
  dateReference,
  installments,
  onInstallmentsChange,
  readOnly = false
}: PaymentInstallmentsDrawerProps) {
  if (!isOpen) return null;

  const [showBalanceError, setShowBalanceError] = useState(false);

  const effectiveTarget = Math.round(targetTotal * 100) / 100;

  // Compute total allocated and remaining
  const totalAllocated = useMemo(() => {
    return Math.round(installments.reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100) / 100;
  }, [installments]);

  const totalPaid = useMemo(() => {
    return Math.round(
      installments
        .filter(inst => inst.statut === "paye")
        .reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100
    ) / 100;
  }, [installments]);

  const remainingToAllocate = Math.round((effectiveTarget - totalAllocated) * 100) / 100;

  // Chronological rank map for current installments
  const rankMap = useMemo(() => getChronologicalRankMap(installments), [installments]);

  // Drawer validation: ensure exact allocation
  const handleValidateDrawer = () => {
    if (Math.abs(remainingToAllocate) > 0.05) {
      setShowBalanceError(true);
      return;
    }
    setShowBalanceError(false);
    onClose();
  };

  // Split in N installments helper with intelligent date & state preservation
  const handleQuickSplit = (splitCount: number) => {
    if (splitCount <= 0) return;
    const baseDate = dateReference ? new Date(dateReference) : new Date();

    // 1. Identify existing paid installments in current list
    const paidInstallments = installments.slice(0, splitCount).filter(inst => inst.statut === "paye");
    const totalPaidInSubset = paidInstallments.reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0);

    // 2. Compute remaining balance to split across non-paid slots
    const unpaidSlotsCount = splitCount - paidInstallments.length;
    const remainingToSplit = Math.max(0, Math.round((effectiveTarget - totalPaidInSubset) * 100) / 100);
    const splitAmountForUnpaid = unpaidSlotsCount > 0
      ? Math.round((remainingToSplit / unpaidSlotsCount) * 100) / 100
      : 0;

    const newLines: PaymentInstallmentLine[] = [];
    let allocatedUnpaidSoFar = 0;
    let unpaidIndex = 0;

    for (let i = 0; i < splitCount; i++) {
      const existing = installments[i];

      // Determine date: keep existing custom date if available; otherwise calculate monthly from baseDate
      let slotDate: string;
      if (existing?.date_paiement) {
        slotDate = existing.date_paiement;
      } else {
        const prevDateStr = i > 0 && newLines[i - 1]?.date_paiement ? newLines[i - 1].date_paiement : baseDate.toISOString();
        const d = new Date(prevDateStr);
        if (i > 0) {
          d.setMonth(d.getMonth() + 1);
        }
        slotDate = d.toISOString();
      }

      // If existing is already paid, keep its amount and status
      if (existing && existing.statut === "paye") {
        newLines.push({
          id: existing.id,
          date_paiement: slotDate,
          montant_ttc: existing.montant_ttc,
          montant_ht: isZeroTva ? existing.montant_ttc : Math.round((existing.montant_ttc / 1.20) * 100) / 100,
          statut: "paye",
          notes: existing.notes && !/^Échéance(\s*#?\d+(\/\d+)?)?$/i.test(existing.notes.trim())
            ? existing.notes
            : `Échéance ${i + 1}/${splitCount}`
        });
      } else {
        // Unpaid slot: distribute remaining balance
        unpaidIndex++;
        const isLastUnpaid = unpaidIndex === unpaidSlotsCount;
        const amount = isLastUnpaid
          ? Math.max(0, Math.round((remainingToSplit - allocatedUnpaidSoFar) * 100) / 100)
          : splitAmountForUnpaid;

        allocatedUnpaidSoFar += amount;

        newLines.push({
          id: existing?.id,
          date_paiement: slotDate,
          montant_ttc: amount,
          montant_ht: isZeroTva ? amount : Math.round((amount / 1.20) * 100) / 100,
          statut: "en_attente",
          notes: existing?.notes && !/^Échéance(\s*#?\d+(\/\d+)?)?$/i.test(existing.notes.trim())
            ? existing.notes
            : `Échéance ${i + 1}/${splitCount}`,
          numero_facture: existing?.numero_facture || null
        });
      }
    }

    onInstallmentsChange(recomputeInstallmentNotes(newLines));
  };

  // Auto-complete a specific installment to take the exact remaining balance
  const handleFillExactRemainder = (index: number) => {
    const otherAllocated = Math.round(
      installments
        .filter((_, idx) => idx !== index)
        .reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100
    ) / 100;
    const remainder = Math.max(0, Math.round((effectiveTarget - otherAllocated) * 100) / 100);
    handleUpdateInstallment(index, { montant_ttc: remainder });
  };

  // Balance the remaining balance evenly across all installments from startIndex to end
  const handleBalanceRemainingSlots = (startIndex: number) => {
    if (startIndex >= installments.length) return;
    const priorSum = Math.round(
      installments
        .slice(0, startIndex)
        .reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100
    ) / 100;
    const remainingBalance = Math.max(0, Math.round((effectiveTarget - priorSum) * 100) / 100);
    const subsequentCount = installments.length - startIndex;
    const splitUnit = Math.round((remainingBalance / subsequentCount) * 100) / 100;

    let allocated = 0;
    const updated = installments.map((item, idx) => {
      if (idx < startIndex) return item;
      const isLast = idx === installments.length - 1;
      const amt = isLast ? Math.max(0, Math.round((remainingBalance - allocated) * 100) / 100) : splitUnit;
      allocated += amt;
      return {
        ...item,
        montant_ttc: amt,
        montant_ht: isZeroTva ? amt : Math.round((amt / 1.20) * 100) / 100
      };
    });
    onInstallmentsChange(updated);
  };

  // Add a new installment line
  const handleAddInstallment = () => {
    const lastDateStr = installments.length > 0 ? installments[installments.length - 1].date_paiement : (dateReference || new Date().toISOString());
    const nextDate = new Date(lastDateStr);
    nextDate.setMonth(nextDate.getMonth() + 1);

    let nextAmount: number;
    let baseInstallments = [...installments];

    if (remainingToAllocate > 0) {
      // Exactly allocate the remaining amount to complete the target total
      nextAmount = Math.round(remainingToAllocate * 100) / 100;
    } else if (installments.length === 1 && installments[0].statut !== "paye") {
      // If single unpaid installment, split it in half smoothly
      const half = Math.round((installments[0].montant_ttc / 2) * 100) / 100;
      const otherHalf = Math.round((installments[0].montant_ttc - half) * 100) / 100;
      baseInstallments[0] = {
        ...baseInstallments[0],
        montant_ttc: half,
        montant_ht: isZeroTva ? half : Math.round((half / 1.20) * 100) / 100
      };
      nextAmount = otherHalf;
    } else {
      // Otherwise default to 0 to avoid creating an unexpected overflow
      nextAmount = 0;
    }

    const newLine: PaymentInstallmentLine = {
      date_paiement: nextDate.toISOString(),
      montant_ttc: nextAmount,
      montant_ht: isZeroTva ? nextAmount : Math.round((nextAmount / 1.20) * 100) / 100,
      statut: "en_attente",
      numero_facture: null
    };

    const newLines = [...baseInstallments, newLine];
    onInstallmentsChange(recomputeInstallmentNotes(newLines));
  };

  // Update a specific installment
  const handleUpdateInstallment = (index: number, updates: Partial<PaymentInstallmentLine>) => {
    const updated = installments.map((item, idx) => {
      if (idx !== index) return item;
      const merged = { ...item, ...updates };
      if (updates.montant_ttc !== undefined) {
        merged.montant_ht = isZeroTva ? updates.montant_ttc : Math.round((updates.montant_ttc / 1.20) * 100) / 100;
      }
      return merged;
    });

    if (updates.date_paiement) {
      onInstallmentsChange(recomputeInstallmentNotes(updated));
    } else {
      onInstallmentsChange(updated);
    }
  };

  // Delete an installment
  const handleDeleteInstallment = (index: number) => {
    if (installments.length <= 1) {
      // Keep at least 1 installment
      onInstallmentsChange([{
        date_paiement: dateReference || new Date().toISOString(),
        montant_ttc: effectiveTarget,
        montant_ht: isZeroTva ? effectiveTarget : Math.round((effectiveTarget / 1.20) * 100) / 100,
        statut: "paye",
        notes: "Échéance 1/1",
        numero_facture: installments[0]?.numero_facture || null
      }]);
      return;
    }
    const filtered = installments.filter((_, idx) => idx !== index);
    onInstallmentsChange(recomputeInstallmentNotes(filtered));
  };

  return (
    <div className="fixed inset-0 z-[85] overflow-hidden flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Backdrop */}
      <div className="flex-1" />

      {/* Drawer panel */}
      <div className="w-full max-w-xl bg-[#0d1117] border-l border-[#30363d] shadow-2xl h-full flex flex-col z-[85] animate-in slide-in-from-right duration-300">

        {/* Drawer Header */}
        <div className="p-5 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-950/60 border border-blue-800 text-blue-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Échelonnement des Factures</span>
                <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800 px-2 py-0.5 rounded-full font-mono">
                  {installments.length} échéance{installments.length > 1 ? "s" : ""}
                </span>
              </h2>
              <p className="text-xs text-[#8b949e]">
                Diviser et planifier les règlements de cette intervention
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Financial Summary Bar */}
        <div className="p-4 bg-[#161b22]/70 border-b border-[#30363d] grid grid-cols-3 gap-3 text-left shrink-0">
          <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
            <span className="text-[10px] uppercase font-bold text-[#8b949e] block mb-0.5">Total à Débiter</span>
            <span className="text-base font-bold font-mono text-white">
              {effectiveTarget.toFixed(2)} €
            </span>
            <span className="text-[9px] text-[#8b949e] block">{isZeroTva ? "Sans TVA" : "TTC"}</span>
          </div>

          <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
            <span className="text-[10px] uppercase font-bold text-[#8b949e] block mb-0.5">Total Échéancé</span>
            <span className="text-base font-bold font-mono text-blue-400">
              {totalAllocated.toFixed(2)} €
            </span>
            <span className="text-[9px] text-emerald-400 font-semibold block">
              {totalPaid.toFixed(2)} € encaissé
            </span>
          </div>

          <div className={`p-3 bg-[#0d1117] border rounded-xl transition-all ${remainingToAllocate === 0
              ? "border-emerald-500/60 text-emerald-400"
              : remainingToAllocate > 0
                ? "border-amber-500/60 text-amber-400"
                : "border-rose-500/60 text-rose-400"
            }`}>
            <span className="text-[10px] uppercase font-bold text-[#8b949e] block mb-0.5">Reste à Allouer</span>
            <span className="text-base font-bold font-mono">
              {remainingToAllocate.toFixed(2)} €
            </span>
            <span className="text-[9px] block">
              {remainingToAllocate === 0 ? "✓ Total équilibré" : remainingToAllocate > 0 ? "Reste à répartir" : "Dépassement"}
            </span>
          </div>
        </div>

        {/* Quick Split Buttons */}
        {!readOnly && (
          <div className="px-5 py-3 bg-[#0d1117] border-b border-[#30363d]/70 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#8b949e] flex items-center gap-1.5">
              <Divide className="w-3.5 h-3.5 text-blue-400" />
              <span>Division rapide :</span>
            </span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4].map(count => (
                <button
                  key={count}
                  type="button"
                  onClick={() => handleQuickSplit(count)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer ${installments.length === count
                      ? "bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-900/40"
                      : "bg-[#161b22] text-[#8b949e] border-[#30363d] hover:text-white hover:border-gray-500"
                    }`}
                >
                  {count === 1 ? "1x (Comptant)" : `${count}x`}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Installment Lines Scrollable List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {installments.map((inst, index) => {
            const isPaid = inst.statut === "paye";
            const chronoRank = rankMap.get(index) || (index + 1);
            const defaultLabel = `Échéance ${chronoRank}/${installments.length}`;

            const otherAllocated = Math.round(
              installments
                .filter((_, idx) => idx !== index)
                .reduce((sum, item) => sum + (Number(item.montant_ttc) || 0), 0) * 100
            ) / 100;
            const exactRemainderForThis = Math.max(0, Math.round((effectiveTarget - otherAllocated) * 100) / 100);
            const diff = Math.round((exactRemainderForThis - (Number(inst.montant_ttc) || 0)) * 100) / 100;

            return (
              <div
                key={inst.id || `inst-${index}`}
                className={`p-4 rounded-2xl border transition-all space-y-3 ${isPaid
                    ? "bg-[#161b22] border-emerald-500/40 shadow-sm"
                    : "bg-[#161b22] border-[#30363d] hover:border-gray-600"
                  }`}
              >
                {/* Header row for installment */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white px-2.5 py-0.5 rounded-md bg-[#0d1117] border border-[#30363d]">
                      Échéance {chronoRank}/{installments.length}
                    </span>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        handleUpdateInstallment(index, {
                          statut: isPaid ? "en_attente" : "paye"
                        })
                      }
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${isPaid
                          ? "bg-emerald-950/80 text-emerald-300 border-emerald-700 hover:bg-emerald-900/80"
                          : "bg-amber-950/60 text-amber-300 border-amber-700/80 hover:bg-amber-900/60"
                        }`}
                    >
                      {isPaid ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Payé</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          <span>En attente</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleDeleteInstallment(index)}
                      className="p-1 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer"
                      title="Supprimer cette échéance"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Form fields grid (Date and Amount on Row 1) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Date picker */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8b949e] mb-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-blue-400" />
                      <span>Date de la facture</span>
                    </label>
                    <CustomDatePicker
                      value={inst.date_paiement}
                      onChange={val => handleUpdateInstallment(index, { date_paiement: val })}
                      showTime={false}
                      readOnly={readOnly}
                      className="w-full"
                    />
                  </div>

                  {/* Amount input + Auto-completion button */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-[#8b949e] flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-emerald-400" />
                        <span>Montant (€ {isZeroTva ? "HT" : "TTC"})</span>
                      </label>

                      {!readOnly && Math.abs(diff) > 0.009 && (
                        <button
                          type="button"
                          onClick={() => handleFillExactRemainder(index)}
                          className="px-2 py-0.5 rounded-md bg-blue-950/90 hover:bg-blue-900 border border-blue-700/80 text-blue-300 hover:text-white text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-sm active:scale-95"
                          title="Ajuster automatiquement cette échéance avec le solde exact restant"
                        >
                          <Sparkles className="w-3 h-3 text-blue-400" />
                          <span>Solde : {exactRemainderForThis.toFixed(2)} €</span>
                        </button>
                      )}
                    </div>

                    {readOnly ? (
                      <div className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono font-bold text-xs">
                        {inst.montant_ttc.toFixed(2)} €
                      </div>
                    ) : (
                      <NumericInput
                        value={inst.montant_ttc}
                        onChange={val => handleUpdateInstallment(index, { montant_ttc: val })}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono font-bold text-xs focus:outline-none focus:border-blue-500"
                        placeholder="0.00"
                      />
                    )}
                  </div>
                </div>

                {/* Row 2: N° Facture & Notes / Référence */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Numéro de Facture */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8b949e] mb-1 flex items-center gap-1">
                      <FileText className="w-3 h-3 text-cyan-400" />
                      <span>N° Facture</span>
                    </label>
                    {readOnly ? (
                      <div className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono font-bold text-xs">
                        {inst.numero_facture && inst.numero_facture.trim() !== "F-" ? (
                          inst.numero_facture
                        ) : (
                          <span className="text-[#8b949e] font-normal italic">Non renseigné</span>
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={inst.numero_facture || ""}
                        placeholder="F-XXXX"
                        onChange={e => {
                          let val = e.target.value;
                          if (val && !val.startsWith("F-")) {
                            val = "F-" + val.replace(/^F-?/, "");
                          }
                          handleUpdateInstallment(index, { numero_facture: val });
                        }}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white font-mono font-bold text-xs focus:outline-none focus:border-blue-500 placeholder-[#8b949e]"
                      />
                    )}
                  </div>

                  {/* Notes / Référence */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">Notes / Référence</label>
                    <input
                      type="text"
                      value={inst.notes || defaultLabel}
                      readOnly={readOnly}
                      onChange={e => handleUpdateInstallment(index, { notes: e.target.value })}
                      placeholder={defaultLabel}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-white text-xs placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Compter à la date de l'intervention checkbox */}
                <div className="pt-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-[#8b949e] hover:text-[#c9d1d9] transition-colors">
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={!!inst.compter_date_intervention}
                      onChange={e => handleUpdateInstallment(index, { compter_date_intervention: e.target.checked })}
                      className="w-4 h-4 rounded border-[#30363d] bg-[#0d1117] text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
                    />
                    <span>Compter à la date de l'intervention (statistiques)</span>
                  </label>
                </div>

                {/* Quick balance helper for subsequent installments */}
                {!readOnly && installments.length > 1 && index < installments.length - 1 && remainingToAllocate !== 0 && (
                  <div className="flex items-center justify-end pt-2 border-t border-[#30363d]/40">
                    <button
                      type="button"
                      onClick={() => handleBalanceRemainingSlots(index + 1)}
                      className="text-[11px] text-teal-400 hover:text-teal-300 hover:underline flex items-center gap-1.5 cursor-pointer font-semibold py-0.5 px-2 rounded-lg hover:bg-teal-950/30 transition-all"
                      title="Répartir automatiquement le solde restant sur toutes les échéances suivantes"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>Équilibrer le reste sur les échéances suivantes</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {!readOnly && (
            <button
              type="button"
              onClick={handleAddInstallment}
              className="w-full py-3 rounded-2xl border-2 border-dashed border-[#30363d] hover:border-blue-500/80 bg-[#161b22]/50 hover:bg-blue-950/20 text-[#8b949e] hover:text-blue-400 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter une échéance ({remainingToAllocate > 0 ? `${remainingToAllocate.toFixed(2)} € restant` : "Personnalisée"})</span>
            </button>
          )}
        </div>

        {/* Unbalanced warning banner */}
        {showBalanceError && Math.abs(remainingToAllocate) > 0.05 && (
          <div className="mx-5 mb-2 p-3 rounded-xl bg-rose-950/90 border border-rose-800 text-rose-200 text-xs flex items-center justify-between gap-3 animate-in fade-in shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                {remainingToAllocate > 0
                  ? `Montant incomplet : il reste ${remainingToAllocate.toFixed(2)} € à répartir pour atteindre exactement ${effectiveTarget.toFixed(2)} €.`
                  : `Dépassement : le total alloué dépasse de ${Math.abs(remainingToAllocate).toFixed(2)} € le montant de l'intervention (${effectiveTarget.toFixed(2)} €).`}
              </span>
            </div>
            {!readOnly && installments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleFillExactRemainder(installments.length - 1);
                  setShowBalanceError(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-800 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 cursor-pointer shadow-sm active:scale-95"
              >
                Ajuster la fin
              </button>
            )}
          </div>
        )}

        {/* Drawer Footer */}
        <div className="p-5 bg-[#161b22] border-t border-[#30363d] flex items-center justify-between shrink-0">
          <div className="text-xs">
            <span className="text-[#8b949e]">Statut global : </span>
            <span className={`font-bold ${totalPaid >= effectiveTarget ? "text-emerald-400" : "text-amber-400"}`}>
              {totalPaid >= effectiveTarget ? "Totalement réglé" : `${(effectiveTarget - totalPaid).toFixed(2)} € restant à encaisser`}
            </span>
          </div>

          <button
            type="button"
            onClick={handleValidateDrawer}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-lg transition-all cursor-pointer ${
              Math.abs(remainingToAllocate) > 0.05
                ? "bg-rose-700 hover:bg-rose-600 text-white shadow-rose-950/40"
                : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/40"
            }`}
          >
            Valider l'échéancier
          </button>
        </div>

      </div>
    </div>
  );
}
