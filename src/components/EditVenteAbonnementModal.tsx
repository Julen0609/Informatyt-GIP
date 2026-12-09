"use client";

import React, { useState, useEffect, useMemo } from "react";
import { X, Check, Repeat, Calculator, Info, AlertTriangle, Database, FileText, Calendar } from "lucide-react";
import { NumericInput } from "./NumericInput";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import LockTimerBadge from "./LockTimerBadge";
import UnsavedChangesModal from "./UnsavedChangesModal";
import CustomDatePicker from "./CustomDatePicker";
import { addDurationToDateString, getParisDateString } from "@/lib/dateUtils";

export interface VenteAbonnementLine {
  id?: string;
  abonnement_vente_type_id?: string | null;
  nom_abonnement: string;
  description?: string;
  prix_unitaire: number;
  base_prix_ht?: number;
  prix_achat: number;
  quantite: number;
  remise: number;
  frequence: "annuel" | "mensuel";
  date_debut: string;
  date_fin: string;
  is_offert?: boolean;
  is_aligned?: boolean;
}

interface EditVenteAbonnementModalProps {
  isOpen: boolean;
  onClose: () => void;
  abonnement: VenteAbonnementLine | null;
  isBeneficiaryAutoAE?: boolean;
  alignementGlobal?: boolean;
  onSave: (updated: VenteAbonnementLine, options?: { saveToCatalog?: boolean }) => void;
}

export default function EditVenteAbonnementModal({
  isOpen,
  onClose,
  abonnement,
  isBeneficiaryAutoAE = false,
  alignementGlobal = false,
  onSave
}: EditVenteAbonnementModalProps) {
  const entitiesToLock = useMemo(() => {
    const targetId = abonnement?.abonnement_vente_type_id || abonnement?.id;
    if (!targetId) return [];
    return [{ entityType: "abonnement_vente", entityId: targetId }];
  }, [abonnement?.abonnement_vente_type_id, abonnement?.id]);

  const { isLockedByOther, lockedByEmail, remainingSeconds, formattedCountdown } = useEntityLock({
    entities: entitiesToLock,
    enabled: Boolean(isOpen && (abonnement?.abonnement_vente_type_id || abonnement?.id)),
    onSessionExpired: () => {
      showSessionExpiredModal("la vente abonnement");
      onClose();
    }
  });

  const today = getParisDateString(new Date());

  const [form, setForm] = useState<{
    nom_abonnement: string;
    description: string;
    prix_unitaire: number;
    prix_achat: number;
    quantite: number;
    frequence: "annuel" | "mensuel";
    date_debut: string;
    date_fin: string;
  }>({
    nom_abonnement: "",
    description: "",
    prix_unitaire: 0,
    prix_achat: 0,
    quantite: 1,
    frequence: "annuel",
    date_debut: today,
    date_fin: addDurationToDateString(today, "annuel")
  });

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  useEffect(() => {
    if (abonnement) {
      const freq: "annuel" | "mensuel" = abonnement.frequence === "mensuel" ? "mensuel" : "annuel";
      const start = abonnement.date_debut ? abonnement.date_debut.slice(0, 10) : today;
      const end = abonnement.date_fin ? abonnement.date_fin.slice(0, 10) : addDurationToDateString(start, freq);
      setForm({
        nom_abonnement: abonnement.nom_abonnement || "",
        description: abonnement.description || "",
        prix_unitaire: abonnement.prix_unitaire || 0,
        prix_achat: abonnement.prix_achat || 0,
        quantite: abonnement.quantite || 1,
        frequence: freq,
        date_debut: start,
        date_fin: end
      });
      setIsConfirmModalOpen(false);
      setIsUnsavedModalOpen(false);
    }
  }, [abonnement, isOpen, today]);

  const isDirty = useMemo(() => {
    if (!abonnement) return false;
    const origFreq = abonnement.frequence === "mensuel" ? "mensuel" : "annuel";
    const origStart = abonnement.date_debut ? abonnement.date_debut.slice(0, 10) : today;
    const origEnd = abonnement.date_fin ? abonnement.date_fin.slice(0, 10) : addDurationToDateString(origStart, origFreq);
    return (
      form.nom_abonnement !== (abonnement.nom_abonnement || "") ||
      form.description !== (abonnement.description || "") ||
      form.prix_unitaire !== (abonnement.prix_unitaire || 0) ||
      form.prix_achat !== (abonnement.prix_achat || 0) ||
      form.quantite !== (abonnement.quantite || 1) ||
      form.frequence !== origFreq ||
      form.date_debut !== origStart ||
      form.date_fin !== origEnd
    );
  }, [form, abonnement, today]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  if (!isOpen || !abonnement) return null;

  const basePrice = form.prix_unitaire || 0;
  const isEffectiveAligned = isBeneficiaryAutoAE && (abonnement.is_aligned !== undefined ? !!abonnement.is_aligned : !!alignementGlobal);
  const alignedPrice = isEffectiveAligned ? basePrice * 1.20 : basePrice;
  const remiseEuro = abonnement.remise || 0;
  const unitFinalHT = abonnement.is_offert ? 0 : Math.max(0, alignedPrice - remiseEuro);
  const qty = Math.max(1, form.quantite);
  const totalHT = unitFinalHT * qty;
  const totalTTC = isBeneficiaryAutoAE ? totalHT : totalHT * 1.2;

  const margeUnitaire = unitFinalHT - form.prix_achat;
  const margeTotale = margeUnitaire * qty;
  const tauxMarge = form.prix_achat > 0 ? (margeUnitaire / form.prix_achat) * 100 : null;

  const getUpdatedData = (): VenteAbonnementLine => ({
    ...abonnement,
    nom_abonnement: form.nom_abonnement.trim(),
    description: form.description.trim(),
    prix_unitaire: form.prix_unitaire,
    prix_achat: Math.max(0, form.prix_achat),
    quantite: qty,
    frequence: form.frequence,
    date_debut: form.date_debut,
    date_fin: form.date_fin
  });

  const handleSaveLocal = () => {
    if (!form.nom_abonnement.trim()) return;
    onSave(getUpdatedData(), { saveToCatalog: false });
    onClose();
  };

  const handleSaveGlobal = () => {
    if (!form.nom_abonnement.trim()) return;
    onSave(getUpdatedData(), { saveToCatalog: true });
    setIsConfirmModalOpen(false);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="w-full max-w-lg bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200 text-left">
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-violet-950/60 border border-violet-800/60 rounded-xl text-violet-400">
                <Repeat className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Modifier la Vente Abonnement</h3>
                <p className="text-xs text-[#8b949e]">
                  Ajuster la durée, la fréquence, les tarifs et la portée de la sauvegarde
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <LockTimerBadge
                remainingSeconds={remainingSeconds}
                formattedCountdown={formattedCountdown}
                isLockedByOther={isLockedByOther}
                lockedByEmail={lockedByEmail}
              />
              <button
                type="button"
                onClick={handleRequestClose}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            <LockWarningBanner
              isLocked={isLockedByOther}
              lockedByEmail={lockedByEmail}
              entityLabel="Cet abonnement"
            />

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Nom de l&apos;abonnement *</label>
              <input
                type="text"
                required
                value={form.nom_abonnement}
                onChange={e => setForm(prev => ({ ...prev, nom_abonnement: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Description &amp; Détails</label>
              <textarea
                rows={2}
                value={form.description}
                placeholder="Détails, nom de domaine, fournisseur..."
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 resize-none leading-relaxed"
              />
            </div>

            {/* Fréquence & Quantité */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Fréquence</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        frequence: "annuel",
                        date_fin: addDurationToDateString(prev.date_debut, "annuel")
                      }))
                    }
                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      form.frequence === "annuel"
                        ? "bg-violet-600/20 border-violet-500 text-violet-300"
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    Annuel (N+1)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        frequence: "mensuel",
                        date_fin: addDurationToDateString(prev.date_debut, "mensuel")
                      }))
                    }
                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      form.frequence === "mensuel"
                        ? "bg-fuchsia-600/20 border-fuchsia-500 text-fuchsia-300"
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    Mensuel (M+1)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Quantité</label>
                <NumericInput
                  min={1}
                  value={form.quantite}
                  onChange={val => setForm(prev => ({ ...prev, quantite: Math.max(1, Math.round(val || 1)) }))}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono font-bold"
                />
              </div>
            </div>

            {/* Période : Date de début & Date de fin */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
                <Calendar className="w-3.5 h-3.5 text-violet-400" />
                <span>Période de validité de l&apos;abonnement</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">Date de début</label>
                  <CustomDatePicker
                    value={form.date_debut}
                    onChange={val => {
                      const clean = (val || "").slice(0, 10);
                      setForm(prev => ({
                        ...prev,
                        date_debut: clean,
                        date_fin: addDurationToDateString(clean, prev.frequence)
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">Date de fin</label>
                  <CustomDatePicker
                    value={form.date_fin}
                    onChange={val => setForm(prev => ({ ...prev, date_fin: (val || "").slice(0, 10) }))}
                  />
                </div>
              </div>
            </div>

            {/* Prix Vente & Prix Achat */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Prix Vente Base HT (€) *</label>
                <NumericInput
                  required
                  value={form.prix_unitaire}
                  onChange={val => setForm(prev => ({ ...prev, prix_unitaire: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm font-bold text-violet-400 focus:outline-none focus:border-violet-500 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Prix d&apos;achat HT (€)</label>
                <NumericInput
                  value={form.prix_achat}
                  onChange={val => setForm(prev => ({ ...prev, prix_achat: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono"
                />
              </div>
            </div>

            <div className="bg-violet-950/30 border border-violet-800/40 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-violet-200">
              <Info className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
              <span>
                Vous pouvez enregistrer ces modifications uniquement pour ce bon d&apos;intervention ou les répercuter globalement dans le catalogue (nom, tarifs et fréquence).
              </span>
            </div>

            {/* Marge & Totaux */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs border-b border-[#30363d] pb-2">
                <span className="font-semibold text-[#8b949e] flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-blue-400" /> Marge :
                </span>
                <div className="flex items-center gap-2">
                  <span className={`font-mono font-bold ${margeTotale >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {margeTotale.toFixed(2)} €
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-semibold ${tauxMarge !== null ? (tauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-rose-950/60 text-rose-300 border border-rose-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                  >
                    {tauxMarge !== null ? `Taux de marge : ${tauxMarge > 0 ? "+" : ""}${tauxMarge.toFixed(1)}%` : "Taux de marge : —"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-[#8b949e] block">Total HT Final</span>
                  <span className="text-base font-bold text-violet-400 font-mono">
                    {totalHT.toFixed(2)} € HT
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-[#8b949e] block">
                    Total TTC ({isBeneficiaryAutoAE ? "TVA 0% AE" : "TVA 20%"})
                  </span>
                  <span className="text-base font-bold text-white font-mono">
                    {totalTTC.toFixed(2)} € TTC
                  </span>
                </div>
              </div>
            </div>

            {/* Dual Save Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleRequestClose}
                className="py-2.5 px-3 bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-white hover:bg-[#30363d] transition-all cursor-pointer text-center"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveLocal}
                className="flex-1 py-2.5 px-3 bg-[#1e293b] hover:bg-[#334155] border border-blue-500/40 text-blue-300 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                title="Enregistrer les modifications sur cette intervention uniquement sans impacter le catalogue"
              >
                <FileText className="w-4 h-4 text-blue-400" />
                <span>Ce bon uniquement</span>
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(true)}
                className="flex-1 py-2.5 px-3 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-violet-900/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Mettre à jour cet abonnement dans le catalogue global"
              >
                <Database className="w-4 h-4" />
                <span>Tout le Catalogue</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Global Catalog Update */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[60] p-4 animate-in fade-in duration-150">
          <div className="bg-[#161b22] border border-amber-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-950/60 border border-amber-800/80 rounded-xl text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-white text-base">Modification du Catalogue</h4>
                <p className="text-xs text-amber-400/90 font-medium mt-0.5">Impact sur l&apos;ensemble de l&apos;application</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed bg-[#0d1117] p-3.5 rounded-xl border border-[#30363d]">
              Attention, vous êtes sur le point d&apos;enregistrer une modification sur l&apos;abonnement d&apos;origine dans le catalogue.
              Cette modification (tarifs et fréquence) s&apos;appliquera également aux futurs ajouts.
            </p>

            <div className="space-y-1.5 text-xs bg-[#0d1117] p-3 rounded-xl border border-[#30363d]">
              <div className="text-[11px] text-[#8b949e] font-semibold uppercase">Modifications appliquées :</div>
              <div className="text-white font-medium">• Abonnement : <span className="text-violet-400 font-bold">{form.nom_abonnement}</span></div>
              <div className="text-white font-medium">• Fréquence : <span className="text-violet-300 font-bold">{form.frequence === "mensuel" ? "Mensuel" : "Annuel"}</span></div>
              <div className="text-white font-medium">• Prix Vente Base : <span className="font-mono text-violet-400">{form.prix_unitaire.toFixed(2)} € HT</span></div>
              <div className="text-white font-medium">• Prix d&apos;achat : <span className="font-mono text-gray-300">{form.prix_achat.toFixed(2)} € HT</span></div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="flex-1 py-2.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-white transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveGlobal}
                className="flex-1 py-2.5 bg-gradient-to-r from-amber-600 to-violet-600 hover:from-amber-500 hover:to-violet-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Confirmer la modification</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirmation Modal */}
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        onSaveAndClose={() => {
          setIsUnsavedModalOpen(false);
          handleSaveLocal();
        }}
        onDiscardAndClose={() => {
          setIsUnsavedModalOpen(false);
          onClose();
        }}
        onCancel={() => setIsUnsavedModalOpen(false)}
      />
    </>
  );
}

