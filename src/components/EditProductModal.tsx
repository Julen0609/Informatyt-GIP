"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Package, Calculator, Info, AlertTriangle, Database, FileText, RotateCcw } from "lucide-react";
import { NumericInput } from "./NumericInput";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import LockTimerBadge from "./LockTimerBadge";

import UnsavedChangesModal from "./UnsavedChangesModal";

export interface ProduitLine {
  id?: string;
  nom_produit: string;
  description?: string;
  type_transaction: "vente" | "reprise";
  prix_unitaire: number;
  base_prix_ht?: number;
  quantite: number;
  remise: number;
  prix_achat: number;
  materiel_id?: string;
  produit_type_id?: string | null;
  is_offert?: boolean;
  is_aligned?: boolean;
}

interface EditProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProduitLine | null;
  isBeneficiaryAutoAE?: boolean;
  alignementGlobal?: boolean;
  onSave: (updated: ProduitLine, options?: { saveToCatalog?: boolean }) => void;
}

export default function EditProductModal({
  isOpen,
  onClose,
  product,
  isBeneficiaryAutoAE = false,
  alignementGlobal = false,
  onSave
}: EditProductModalProps) {
  // Realtime Entity Lock for product
  const productEntitiesToLock = React.useMemo(() => {
    const targetId = product?.produit_type_id || product?.id;
    if (!targetId) return [];
    return [{ entityType: "produit", entityId: targetId }];
  }, [product?.produit_type_id, product?.id]);

  const { isLockedByOther, lockedByEmail, remainingSeconds, formattedCountdown } = useEntityLock({
    entities: productEntitiesToLock,
    enabled: Boolean(isOpen && (product?.produit_type_id || product?.id)),
    onSessionExpired: () => {
      showSessionExpiredModal("le produit");
      onClose();
    }
  });

  const [form, setForm] = useState({
    nom_produit: "",
    description: "",
    prix_unitaire: 0,
    prix_achat: 0,
    quantite: 1
  });

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  useEffect(() => {
    if (product) {
      setForm({
        nom_produit: product.nom_produit || "",
        description: product.description || "",
        prix_unitaire: product.prix_unitaire || 0,
        prix_achat: product.prix_achat || 0,
        quantite: product.quantite || 1
      });
      setIsConfirmModalOpen(false);
      setIsUnsavedModalOpen(false);
    }
  }, [product, isOpen]);

  const isDirty = React.useMemo(() => {
    if (!product) return false;
    return (
      form.nom_produit !== (product.nom_produit || "") ||
      form.description !== (product.description || "") ||
      form.prix_unitaire !== (product.prix_unitaire || 0) ||
      form.prix_achat !== (product.prix_achat || 0) ||
      form.quantite !== (product.quantite || 1)
    );
  }, [form, product]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  if (!isOpen || !product) return null;

  // Calculate effective unit selling price from commercial settings
  const basePrice = form.prix_unitaire || 0;
  const isEffectiveAligned = isBeneficiaryAutoAE && (product.is_aligned !== undefined ? !!product.is_aligned : !!alignementGlobal);
  const alignedPrice = isEffectiveAligned ? basePrice * 1.20 : basePrice;
  const remiseEuro = product.remise || 0;

  const unitFinalHT = product.is_offert
    ? 0
    : (alignedPrice - remiseEuro);

  const qty = Math.max(1, form.quantite);
  const totalHT = unitFinalHT * qty;
  const totalTTC = isBeneficiaryAutoAE ? totalHT : totalHT * 1.2;

  // Margin calculation based on effective selling price vs purchase price
  const margeUnitaire = unitFinalHT - form.prix_achat;
  const margeTotale = margeUnitaire * qty;
  const tauxMarge = form.prix_achat > 0 ? (margeUnitaire / form.prix_achat) * 100 : null;

  const getUpdatedData = (): ProduitLine => ({
    ...product,
    nom_produit: form.nom_produit.trim(),
    description: form.description.trim(),
    prix_unitaire: form.prix_unitaire,
    prix_achat: Math.max(0, form.prix_achat),
    quantite: qty
  });

  const handleSaveLocal = () => {
    onSave(getUpdatedData(), { saveToCatalog: false });
    onClose();
  };

  const handleSaveGlobal = () => {
    onSave(getUpdatedData(), { saveToCatalog: true });
    setIsConfirmModalOpen(false);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="w-full max-w-lg bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 text-left">
          
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-950/60 border border-emerald-800/60 rounded-xl text-emerald-400">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-white text-base">Modifier le Produit</h3>
                  {form.prix_unitaire < 0 && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-950/60 text-sky-300 border border-sky-800/60">
                      Remboursement
                    </span>
                  )}
                </div>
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
              entityLabel="Ce produit"
            />

            {/* Nom du produit */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Nom du produit *</label>
              <input
                type="text"
                required
                value={form.nom_produit}
                onChange={e => setForm(prev => ({ ...prev, nom_produit: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 font-semibold"
              />
            </div>

            {/* Description du produit */}
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Description & Détails</label>
              <textarea
                rows={2}
                value={form.description}
                placeholder="Description technique, caractéristiques ou spécifications du produit..."
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 resize-none leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Prix de vente Base HT (Editable) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-semibold text-[#8b949e]">
                      Prix Vente Base HT (€) *
                    </label>
                    {form.prix_unitaire < 0 && (
                      <span className="text-[10px] font-bold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded">
                        Remboursement
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm(prev => {
                        const cur = prev.prix_unitaire || 0;
                        if (cur === 0) return { ...prev, prix_unitaire: 0 };
                        return { ...prev, prix_unitaire: -cur };
                      });
                    }}
                    className="text-[10px] font-medium px-2 py-0.5 rounded transition-all cursor-pointer flex items-center gap-1 bg-[#21262d] text-[#c9d1d9] border border-[#30363d] hover:bg-[#30363d] hover:text-white"
                    title="Basculer entre vente normale et remboursement"
                  >
                    <RotateCcw className="w-3 h-3 text-[#8b949e]" />
                    <span>± Remboursement</span>
                  </button>
                </div>
                <NumericInput
                  required
                  allowNegative={true}
                  value={form.prix_unitaire}
                  onChange={val => setForm(prev => ({ ...prev, prix_unitaire: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm font-bold text-emerald-400 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              {/* Prix d'achat HT (Editable) */}
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Prix d'achat HT (€)</label>
                <NumericInput
                  value={form.prix_achat}
                  onChange={val => setForm(prev => ({ ...prev, prix_achat: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            {/* Info Scope Banner */}
            <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-emerald-300">
              <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Vous pouvez enregistrer ces modifications uniquement pour ce bon d'intervention ou les répercuter globalement sur le produit du catalogue.
              </span>
            </div>

            {/* CALCULATED MARGIN & TOTALS CARD */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs border-b border-[#30363d] pb-2">
                <span className="font-semibold text-[#8b949e] flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-blue-400" /> Marge :
                </span>
                <div className="flex items-center gap-2">
                  <span className={`font-mono font-bold ${margeTotale >= 0 ? "text-emerald-400" : "text-gray-300"}`}>
                    {margeTotale.toFixed(2)} €
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-semibold ${tauxMarge !== null ? (tauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-gray-800/60 text-gray-300 border border-gray-700") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                    title={tauxMarge !== null ? `Taux de marge: ${tauxMarge > 0 ? "+" : ""}${tauxMarge.toFixed(1)}% (Marge / Prix d'achat)` : "Taux de marge non applicable (prix d'achat à 0€)"}
                  >
                    {tauxMarge !== null ? `Taux de marge : ${tauxMarge > 0 ? "+" : ""}${tauxMarge.toFixed(1)}%` : "Taux de marge : —"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-[#8b949e] block">Total HT Final</span>
                  <span className="text-base font-bold text-emerald-400 font-mono">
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
                className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-emerald-900/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Mettre à jour le produit source dans le catalogue global"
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
              Attention, vous êtes sur le point d'enregistrer une modification sur le produit d'origine dans le catalogue.
              Cette modification s'appliquera également à tous les futurs ajouts de ce produit.
            </p>

            <div className="space-y-1.5 text-xs bg-[#0d1117] p-3 rounded-xl border border-[#30363d]">
              <div className="text-[11px] text-[#8b949e] font-semibold uppercase">Modifications appliquées :</div>
              <div className="text-white font-medium">• Produit : <span className="text-emerald-400 font-bold">{form.nom_produit}</span></div>
              <div className="text-white font-medium">• Prix Vente Base : <span className="font-mono text-emerald-400">{form.prix_unitaire.toFixed(2)} € HT</span></div>
              {form.prix_achat > 0 && (
                <div className="text-white font-medium">• Prix d'achat : <span className="font-mono text-gray-300">{form.prix_achat.toFixed(2)} € HT</span></div>
              )}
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
                onClick={handleSaveGlobal}
                className="flex-1 py-2.5 bg-gradient-to-r from-amber-600 to-emerald-600 hover:from-amber-500 hover:to-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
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
