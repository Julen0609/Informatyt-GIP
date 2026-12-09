"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";
import { 
  CreditCard, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Calendar, 
  Save, 
  Clock,
  FileText
} from "lucide-react";
import { formatParisDate } from "@/lib/dateUtils";
import { syncPaymentRelatedStatuses } from "@/lib/paymentService";

export interface PaymentChronologyItem {
  id: string;
  intervention_id: string;
  date_paiement: string;
  montant_ttc: number;
  montant_ht?: number;
  mode_paiement?: string;
  statut: "paye" | "en_attente";
  notes?: string | null;
  compter_date_intervention?: boolean;
  numero_facture?: string | null;
}

interface PaymentChronologyModalProps {
  isOpen: boolean;
  onClose: () => void;
  interventionId: string;
  clientName?: string;
  numeroFacture?: string | null;
  totalTtc?: number;
  installments: PaymentChronologyItem[];
  onSaved: (updatedInstallments: PaymentChronologyItem[]) => void;
}

export default function PaymentChronologyModal({
  isOpen,
  onClose,
  interventionId,
  clientName = "Client",
  numeroFacture,
  totalTtc = 0,
  installments,
  onSaved
}: PaymentChronologyModalProps) {
  const [mounted, setMounted] = useState(false);
  const [localItems, setLocalItems] = useState<PaymentChronologyItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setLocalItems(JSON.parse(JSON.stringify(installments || [])));
    }
  }, [isOpen, installments]);

  if (!isOpen || !mounted) return null;

  const totalAmount = localItems.reduce((acc, i) => acc + (Number(i.montant_ttc) || 0), 0);
  const paidAmount = localItems.filter(i => i.statut === "paye").reduce((acc, i) => acc + (Number(i.montant_ttc) || 0), 0);
  const paidCount = localItems.filter(i => i.statut === "paye").length;
  const isFullyPaid = localItems.length > 0 && paidCount === localItems.length;

  const handleToggleItem = (index: number) => {
    setLocalItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item;
      return {
        ...item,
        statut: item.statut === "paye" ? "en_attente" : "paye"
      };
    }));
  };

  const handleMarkAll = (targetStatut: "paye" | "en_attente") => {
    setLocalItems(prev => prev.map(item => ({ ...item, statut: targetStatut })));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // 1. Update all installments in database
      for (const item of localItems) {
        await supabase
          .from("paiement_interventions" as any)
          .update({
            statut: item.statut,
            compter_date_intervention: !!item.compter_date_intervention,
            updated_at: new Date().toISOString()
          })
          .eq("id", item.id);
      }

      // 2. Synchronize Antivirus & Tickets status based on full payment
      await syncPaymentRelatedStatuses(interventionId, isFullyPaid);

      onSaved(localItems);
      onClose();
    } catch (err: any) {
      console.error("Error updating payment chronology:", err);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-[#30363d] bg-[#0d1117]/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>Chronologie des Factures</span>
                {numeroFacture && (
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#21262d] text-blue-300 border border-[#30363d]">
                    {numeroFacture}
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Client : <strong className="text-white">{clientName}</strong> • {localItems.length} échéance(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Progress Bar & Quick Actions */}
        <div className="p-5 bg-[#0d1117]/40 border-b border-[#30363d]/60 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="text-xs text-[#8b949e] font-medium block">Statut Global :</span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-sm font-bold flex items-center gap-1.5 ${
                  isFullyPaid ? "text-emerald-400" : paidCount > 0 ? "text-amber-400" : "text-rose-400"
                }`}>
                  {isFullyPaid ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Entièrement Payé
                    </>
                  ) : paidCount > 0 ? (
                    <>
                      <Clock className="w-4 h-4" /> Partiellement Payé ({paidCount}/{localItems.length})
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4" /> En attente de règlement
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs text-[#8b949e] font-medium block">Total Encaissé / Montant TTC :</span>
              <span className="text-base font-black font-mono text-white">
                <span className="text-emerald-400">{paidAmount.toFixed(2)} €</span>
                <span className="text-[#8b949e] font-normal"> / {totalAmount.toFixed(2)} €</span>
              </span>
            </div>
          </div>

          {/* Visual Progress Track */}
          <div className="w-full bg-[#21262d] h-2.5 rounded-full overflow-hidden border border-[#30363d]">
            <div 
              className={`h-full transition-all duration-300 rounded-full ${
                isFullyPaid ? "bg-emerald-500" : "bg-gradient-to-r from-amber-500 to-blue-500"
              }`}
              style={{ width: `${totalAmount > 0 ? (paidAmount / totalAmount) * 100 : 0}%` }}
            />
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleMarkAll("paye")}
              className="px-3 py-1.5 bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/60 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Tout marquer comme Payé</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAll("en_attente")}
              className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white border border-[#30363d] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Tout réinitialiser (Non payé)</span>
            </button>
          </div>
        </div>

        {/* Chronology Items List */}
        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {localItems.map((item, index) => {
            const isPaid = item.statut === "paye";

            return (
              <div
                key={item.id || index}
                className={`p-4 rounded-xl border transition-all flex flex-col gap-3 select-none ${
                  isPaid
                    ? "bg-[#0d1117] border-emerald-600/50 shadow-[0_0_15px_rgba(16,185,129,0.08)]"
                    : "bg-[#0d1117]/60 border-[#30363d]"
                }`}
              >
                <div 
                  onClick={() => handleToggleItem(index)}
                  className="flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    {/* Step Number Badge */}
                    <div className={`px-2.5 py-1 rounded-xl font-mono font-bold text-xs flex items-center justify-center border shrink-0 ${
                      isPaid
                        ? "bg-emerald-950 text-emerald-300 border-emerald-700"
                        : "bg-[#21262d] text-[#8b949e] border-[#30363d]"
                    }`}>
                      Échéance {index + 1}/{localItems.length}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-400" />
                          <span>{formatParisDate(item.date_paiement)}</span>
                        </span>
                        {item.numero_facture && item.numero_facture.trim() !== "F-" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-950/60 border border-blue-800 text-blue-300 rounded font-mono text-[10px] font-bold">
                            <FileText className="w-2.5 h-2.5" />
                            <span>{item.numero_facture}</span>
                          </span>
                        )}
                        {item.notes && item.notes !== `Échéance ${index + 1}/${localItems.length}` && (
                          <span className="text-[11px] text-gray-400 italic truncate max-w-[200px]">
                            • {item.notes}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-black font-mono text-white">
                        {Number(item.montant_ttc).toFixed(2)} € TTC
                      </div>
                    </div>
                  </div>

                  {/* Status Toggle Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleItem(index);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 border ${
                      isPaid
                        ? "bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-900/30"
                        : "bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border-rose-800/80"
                    }`}
                  >
                    {isPaid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>PAYÉ</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>EN ATTENTE</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Date Reference Override Checkbox */}
                <div className="pt-2 border-t border-[#30363d]/50 flex items-center justify-between">
                  <label 
                    onClick={e => e.stopPropagation()} 
                    className="flex items-center gap-2 cursor-pointer select-none text-xs text-[#8b949e] hover:text-[#c9d1d9] transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={!!item.compter_date_intervention}
                      onChange={e => {
                        e.stopPropagation();
                        const checked = e.target.checked;
                        setLocalItems(prev => prev.map((it, idx) => idx === index ? { ...it, compter_date_intervention: checked } : it));
                      }}
                      className="w-4 h-4 rounded border-[#30363d] bg-[#0d1117] text-blue-500 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Compter à la date de l'intervention (statistiques)</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#30363d] bg-[#0d1117]/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
          >
            Annuler
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-900/30 cursor-pointer flex items-center gap-2 border border-blue-500/30"
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Enregistrer et Valider</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
