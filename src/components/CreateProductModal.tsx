"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { Package, X, Check, Save, Calculator } from "lucide-react";
import { ProduitLine } from "./EditProductModal";
import { NumericInput } from "./NumericInput";
import UnsavedChangesModal from "./UnsavedChangesModal";

interface CreateProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialNom?: string;
  catalogueGroupId?: string | null;
  onCreated: (newProduct: ProduitLine) => void;
}

const sanitizeNom = (nom?: string) => {
  if (!nom) return "";
  const lower = nom.trim().toLowerCase();
  if (["produit", "produits", "marchandise", "marchandises", "product", "products", "nouveau", "new"].includes(lower)) {
    return "";
  }
  return nom.trim();
};

export default function CreateProductModal({
  isOpen,
  onClose,
  initialNom = "",
  catalogueGroupId = null,
  onCreated
}: CreateProductModalProps) {
  const [form, setForm] = useState({
    nom_produit: sanitizeNom(initialNom),
    description: "",
    prix_vente_ht: 0,
    prix_achat_ht: 0,
    quantite: 1,
    saveToCatalog: true
  });
  const [loading, setLoading] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  const [targetGroupName, setTargetGroupName] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm({
        nom_produit: sanitizeNom(initialNom),
        description: "",
        prix_vente_ht: 0,
        prix_achat_ht: 0,
        quantite: 1,
        saveToCatalog: true
      });
      setIsUnsavedModalOpen(false);

      if (catalogueGroupId) {
        supabase
          .from("catalogue_groupes" as any)
          .select("nom")
          .eq("id", catalogueGroupId)
          .single()
          .then(({ data }) => {
            if (data) setTargetGroupName((data as any).nom);
            else setTargetGroupName(null);
          });
      } else {
        setTargetGroupName(null);
      }
    }
  }, [isOpen, initialNom, catalogueGroupId]);

  const isDirty = useMemo(() => {
    return (
      form.nom_produit !== sanitizeNom(initialNom) ||
      form.description !== "" ||
      form.prix_vente_ht !== 0 ||
      form.prix_achat_ht !== 0 ||
      form.quantite !== 1
    );
  }, [form, initialNom]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.nom_produit.trim()) return;

    setLoading(true);
    let createdId: string | undefined;

    try {
      if (form.saveToCatalog) {
        const { data, error } = await supabase
          .from("produits_types" as any)
          .insert([{
            nom: form.nom_produit.trim(),
            description: form.description.trim() || null,
            prix_vente_ht: form.prix_vente_ht,
            prix_achat_ht: Math.max(0, form.prix_achat_ht),
            catalogue_group_id: catalogueGroupId || null,
            is_archived: false
          }])
          .select("id")
          .single();

        if (!error && data) {
          createdId = (data as any).id;
        }
      }

      const newProd: ProduitLine = {
        id: createdId,
        produit_type_id: createdId || null,
        nom_produit: form.nom_produit.trim(),
        description: form.description.trim() || undefined,
        type_transaction: "vente",
        prix_unitaire: form.prix_vente_ht,
        prix_achat: Math.max(0, form.prix_achat_ht),
        quantite: Math.max(1, form.quantite),
        remise: 0
      };

      onCreated(newProd);
      onClose();
    } catch (err: any) {
      console.error("Error creating product:", err);
      // Fallback
      onCreated({
        produit_type_id: createdId || null,
        nom_produit: form.nom_produit.trim(),
        description: form.description.trim() || undefined,
        type_transaction: "vente",
        prix_unitaire: form.prix_vente_ht,
        prix_achat: Math.max(0, form.prix_achat_ht),
        quantite: Math.max(1, form.quantite),
        remise: 0
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
      >
        <div
          className="bg-[#161b22] border border-[#30363d] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-left"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-tr from-emerald-600 to-emerald-500 rounded-lg text-white shadow-lg">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Créer un Produit / Marchandise</h3>
                <p className="text-xs text-[#8b949e]">
                  Définir les prix et ajouter au panier d'intervention
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Nom / Libellé du produit *
              </label>
              <input
                type="text"
                required
                value={form.nom_produit}
                onChange={e => setForm(prev => ({ ...prev, nom_produit: e.target.value }))}
                placeholder="Ex: Clé USB 64Go, Chargeur USB-C 65W..."
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Description (optionnelle)
              </label>
              <textarea
                value={form.description}
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Détails, spécifications, référence..."
                rows={2}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-semibold text-[#8b949e]">
                      Prix Vente HT (€) *
                    </label>
                    {form.prix_vente_ht < 0 && (
                      <span className="text-[10px] font-bold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded">
                        Remboursement
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm(prev => {
                        const cur = prev.prix_vente_ht || 0;
                        if (cur === 0) return { ...prev, prix_vente_ht: 0 };
                        return { ...prev, prix_vente_ht: -cur };
                      });
                    }}
                    className="text-[10px] font-medium px-2 py-0.5 rounded transition-all cursor-pointer bg-[#21262d] text-[#c9d1d9] border border-[#30363d] hover:bg-[#30363d] hover:text-white"
                    title="Basculer entre vente normale et remboursement"
                  >
                    ± Remboursement
                  </button>
                </div>
                <NumericInput
                  required
                  allowNegative={true}
                  value={form.prix_vente_ht}
                  onChange={val => setForm(prev => ({ ...prev, prix_vente_ht: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-emerald-400 focus:outline-none focus:border-emerald-500 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                  Prix Achat HT (€)
                </label>
                <NumericInput
                  value={form.prix_achat_ht}
                  onChange={val => setForm(prev => ({ ...prev, prix_achat_ht: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono font-bold"
                />
              </div>
            </div>

            {(() => {
              const createMarge = (form.prix_vente_ht || 0) - (form.prix_achat_ht || 0);
              const createTauxMarge = form.prix_achat_ht > 0 ? (createMarge / form.prix_achat_ht) * 100 : null;
              return (
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 flex items-center justify-between text-xs">
                  <span className="text-[#8b949e] font-semibold flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-blue-400" />
                    Marge unitaire :
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono font-bold ${createMarge >= 0 ? "text-emerald-400" : "text-gray-300"}`}>
                      {createMarge.toFixed(2)} €
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-semibold ${createTauxMarge !== null ? (createTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-gray-800/60 text-gray-300 border border-gray-700") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                      title={createTauxMarge !== null ? `Taux de marge: ${createTauxMarge > 0 ? "+" : ""}${createTauxMarge.toFixed(1)}% (Marge / Prix d'achat)` : "Taux de marge non applicable (prix d'achat à 0€)"}
                    >
                      {createTauxMarge !== null ? `Taux de marge : ${createTauxMarge > 0 ? "+" : ""}${createTauxMarge.toFixed(1)}%` : "Taux de marge : —"}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="flex items-center gap-2 pt-2 border-t border-[#30363d]">
              <label className="flex items-center gap-2 text-xs text-[#8b949e] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.saveToCatalog}
                  onChange={e => setForm(prev => ({ ...prev, saveToCatalog: e.target.checked }))}
                  className="rounded bg-[#0d1117] border-[#30363d] text-emerald-500 focus:ring-0"
                />
                <span className="flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  Enregistrer dans le catalogue : <span className="font-bold text-white">{targetGroupName ? `Groupe "${targetGroupName}"` : "Catalogue par défaut"}</span>
                </span>
              </label>
            </div>

            {/* Actions */}
            <div className="pt-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleRequestClose}
                className="px-4 py-2.5 bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-white hover:bg-[#30363d] transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-emerald-900/40 transition-all flex items-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Créer & Ajouter</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* UNSAVED CHANGES CONFIRMATION MODAL */}
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        onSaveAndClose={async () => {
          setIsUnsavedModalOpen(false);
          await handleSubmit();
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
