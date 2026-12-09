"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Package, Clock, Info, AlertTriangle, Database, FileText } from "lucide-react";
import { PrestationLine } from "./InterventionEditor";
import { NumericInput } from "./NumericInput";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import LockTimerBadge from "./LockTimerBadge";

import UnsavedChangesModal from "./UnsavedChangesModal";

interface EditPrestationModalProps {
  isOpen: boolean;
  onClose: () => void;
  prestation: PrestationLine | null;
  isBeneficiaryAutoAE?: boolean;
  alignementGlobal?: boolean;
  onSave: (updated: PrestationLine, options?: { saveToCatalog?: boolean }) => void;
}

export default function EditPrestationModal({
  isOpen,
  onClose,
  prestation,
  isBeneficiaryAutoAE = false,
  alignementGlobal = false,
  onSave
}: EditPrestationModalProps) {
  // Realtime Entity Lock for prestation
  const prestationEntitiesToLock = React.useMemo(() => {
    const targetId = (prestation as any)?.inter_type_id || prestation?.id;
    if (!targetId) return [];
    return [{ entityType: "prestation", entityId: targetId }];
  }, [prestation]);

  const { isLockedByOther, lockedByEmail, remainingSeconds, formattedCountdown } = useEntityLock({
    entities: prestationEntitiesToLock,
    enabled: Boolean(isOpen && ((prestation as any)?.inter_type_id || prestation?.id)),
    onSessionExpired: () => {
      showSessionExpiredModal("la prestation");
      onClose();
    }
  });

  const [form, setForm] = useState({
    nom: "",
    description: "",
    prix_ht: 0,
    is_hourly: false,
    quantite_heures: 1
  });

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  useEffect(() => {
    if (prestation) {
      setForm({
        nom: prestation.nom || "",
        description: (prestation as any).description || "",
        prix_ht: prestation.prix_ht || 0,
        is_hourly: !!prestation.is_hourly,
        quantite_heures: prestation.quantite_heures || 1
      });
      setIsConfirmModalOpen(false);
      setIsUnsavedModalOpen(false);
    }
  }, [prestation, isOpen]);

  const isDirty = React.useMemo(() => {
    if (!prestation) return false;
    return (
      form.nom !== (prestation.nom || "") ||
      form.description !== ((prestation as any).description || "") ||
      form.prix_ht !== (prestation.prix_ht || 0) ||
      form.is_hourly !== (!!prestation.is_hourly) ||
      form.quantite_heures !== (prestation.quantite_heures || 1)
    );
  }, [form, prestation]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  if (!isOpen || !prestation) return null;

  const isAligned = isBeneficiaryAutoAE && (prestation.is_aligned !== undefined ? !!prestation.is_aligned : !!alignementGlobal);
  const effectivePrixHT = isAligned ? form.prix_ht * 1.20 : form.prix_ht;
  const totalHT = effectivePrixHT * (form.quantite_heures || 1);
  const totalTTC = isBeneficiaryAutoAE ? totalHT : totalHT * 1.2;

  const getUpdatedData = (): PrestationLine => ({
    ...prestation,
    nom: form.nom.trim(),
    description: form.description.trim(),
    prix_ht: form.prix_ht,
    is_hourly: form.is_hourly,
    quantite_heures: Math.max(0.01, form.quantite_heures)
  } as any);

  const handleSaveLocal = () => {
    onSave(getUpdatedData(), { saveToCatalog: false });
    onClose();
  };

  const handleConfirmCatalogSave = () => {
    setIsConfirmModalOpen(false);
    onSave(getUpdatedData(), { saveToCatalog: true });
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="w-full max-w-lg bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 text-left">
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-sky-950/60 border border-sky-800/60 rounded-xl text-sky-400">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Modifier la Prestation</h3>
                <p className="text-xs text-[#8b949e]">
                  Ajuster le tarif, la description et choisir la portée de la sauvegarde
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

          {/* Form Body */}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            
            {/* Realtime Entity Lock Warning Banner */}
            <LockWarningBanner
              isLocked={isLockedByOther}
              lockedByEmail={lockedByEmail}
              entityLabel="Cette prestation"
            />

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                Nom / Libellé de la Prestation *
              </label>
              <input
                type="text"
                required
                value={form.nom}
                onChange={e => setForm({ ...form, nom: e.target.value })}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>

            {/* Description de la prestation */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Description & Détails</label>
              <textarea
                rows={2}
                value={form.description}
                placeholder="Description des tâches incluses, prérequis ou détails de la prestation..."
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 resize-none leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Tarif Base HT (Editable) */}
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Tarif Base HT (€) *
                </label>
                <NumericInput
                  required
                  allowNegative={true}
                  value={form.prix_ht}
                  onChange={val => setForm({ ...form, prix_ht: val })}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-sky-400 font-bold focus:outline-none focus:border-sky-500 font-mono"
                />
              </div>

              {/* Mode de facturation */}
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Mode de Facturation
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, is_hourly: false })}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      !form.is_hourly
                        ? "bg-sky-600 border-sky-500 text-white"
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    Forfait
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, is_hourly: true })}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      form.is_hourly
                        ? "bg-sky-600 border-sky-500 text-white"
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Horaire</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quantité / Heures */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {form.is_hourly ? "Durée estimée (Heures)" : "Quantité"}
              </label>
              <NumericInput
                value={form.quantite_heures}
                onChange={val => setForm({ ...form, quantite_heures: val || 1 })}
                placeholder="1"
                allowDecimals={true}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
              />
            </div>

            {/* Info Scope Banner */}
            <div className="bg-sky-950/30 border border-sky-800/40 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-sky-300">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                Vous pouvez enregistrer ces modifications uniquement pour ce bon d'intervention ou les répercuter globalement sur la prestation du catalogue.
              </span>
            </div>

            {/* TOTAL ESTIMATION CARD */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-[#8b949e] block">Total HT Ligne</span>
                <span className="text-base font-bold text-sky-400 font-mono">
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

            {/* Dual Save Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onClose}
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
                className="flex-1 py-2.5 px-3 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-sky-900/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Mettre à jour la prestation source dans le catalogue global"
              >
                <Database className="w-4 h-4" />
                <span>Tout le Catalogue</span>
              </button>
            </div>

          </div>

        </div>
      </div>

      {/* Custom Confirmation Modal for Global Catalog Update */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[60] p-4 animate-in fade-in duration-150">
          <div className="bg-[#161b22] border border-amber-500/50 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-950/60 border border-amber-800/80 rounded-xl text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-white text-base">Modification du Catalogue</h4>
                <p className="text-xs text-amber-400/90 font-medium mt-0.5">Impact sur l'ensemble de l'application</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed bg-[#0d1117] p-3.5 rounded-xl border border-[#30363d]">
              Attention, vous êtes sur le point d'enregistrer une modification sur la prestation d'origine dans le catalogue.
              Cette modification s'appliquera également à tous les futurs ajouts de cette prestation.
            </p>

            <div className="space-y-1.5 text-xs bg-[#0d1117] p-3 rounded-xl border border-[#30363d]">
              <div className="text-[11px] text-[#8b949e] font-semibold uppercase">Modifications appliquées :</div>
              <div className="text-white font-medium">• Prestation : <span className="text-sky-400 font-bold">{form.nom}</span></div>
              <div className="text-white font-medium">• Tarif Base : <span className="font-mono text-sky-400">{form.prix_ht.toFixed(2)} € HT</span> ({form.is_hourly ? "Horaire" : "Forfait"})</div>
              {form.description.trim() && (
                <div className="text-[#8b949e] text-[11px] italic">• Description mise à jour</div>
              )}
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
                onClick={() => {
                  onSave(getUpdatedData(), { saveToCatalog: true });
                  setIsConfirmModalOpen(false);
                  onClose();
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-amber-600 to-sky-600 hover:from-amber-500 hover:to-sky-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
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
