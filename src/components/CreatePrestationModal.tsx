"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { Wrench, X, Check, Save, Plus } from "lucide-react";
import { PrestationLine } from "./InterventionEditor";
import { NumericInput } from "./NumericInput";
import UnsavedChangesModal from "./UnsavedChangesModal";

interface CreatePrestationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialNom?: string;
  catalogueGroupId?: string | null;
  onCreated: (newPresta: PrestationLine) => void;
}

const sanitizeNom = (nom?: string) => {
  if (!nom) return "";
  const lower = nom.trim().toLowerCase();
  if (["service", "services", "prestation", "prestations", "nouveau", "new"].includes(lower)) {
    return "";
  }
  return nom.trim();
};

export default function CreatePrestationModal({
  isOpen,
  onClose,
  initialNom = "",
  catalogueGroupId = null,
  onCreated
}: CreatePrestationModalProps) {
  const [form, setForm] = useState({
    nom: sanitizeNom(initialNom),
    description: "",
    prix_ht: 0,
    is_hourly: false,
    quantite_heures: 1,
    saveToCatalog: true
  });
  const [loading, setLoading] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  const [targetGroupName, setTargetGroupName] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm({
        nom: sanitizeNom(initialNom),
        description: "",
        prix_ht: 0,
        is_hourly: false,
        quantite_heures: 1,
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
      form.nom !== sanitizeNom(initialNom) ||
      form.description !== "" ||
      form.prix_ht !== 0 ||
      form.is_hourly !== false ||
      form.quantite_heures !== 1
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
    if (!form.nom.trim()) return;

    setLoading(true);
    let createdTypeId: string | undefined;

    try {
      if (form.saveToCatalog) {
        const { data, error } = await supabase
          .from("interventions_types_sur_site" as any)
          .insert([{
            nom: form.nom.trim(),
            description: form.description.trim() || null,
            prix_ht: form.prix_ht,
            is_hourly: form.is_hourly,
            catalogue_group_id: catalogueGroupId || null,
            is_archived: false,
            is_temp: false
          }])
          .select("id")
          .single();

        if (!error && data) {
          createdTypeId = (data as any).id;
        }
      }

      const newPresta: PrestationLine = {
        typeId: createdTypeId,
        nom: form.nom.trim(),
        prix_ht: form.prix_ht,
        is_hourly: form.is_hourly,
        quantite_heures: Math.max(1, form.quantite_heures)
      };

      onCreated(newPresta);
      onClose();
    } catch (err: any) {
      console.error("Error creating prestation:", err);
      // Fallback: create line anyway
      onCreated({
        nom: form.nom.trim(),
        prix_ht: form.prix_ht,
        is_hourly: form.is_hourly,
        quantite_heures: Math.max(1, form.quantite_heures)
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
              <div className="p-2 bg-sky-950/60 border border-sky-800/60 rounded-xl text-sky-400">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Ajouter une prestation</h3>
                <p className="text-xs text-[#8b949e]">Service sur site ou remise forfaitaire</p>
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

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Nom de la prestation *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ex: Remise fidélité, Diagnostic, etc."
                value={form.nom}
                onChange={e => setForm(prev => ({ ...prev, nom: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Description (Optionnel)
              </label>
              <textarea
                rows={2}
                placeholder="Détails complémentaires sur cette ligne..."
                value={form.description}
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 resize-none leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Prix Unitaire HT (€) (peut être négatif pour une remise) *
              </label>
              <NumericInput
                required
                allowNegative={true}
                value={form.prix_ht}
                onChange={val => setForm(prev => ({ ...prev, prix_ht: val }))}
                placeholder="0.00"
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-sky-400 focus:outline-none focus:border-sky-500 font-mono font-bold"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.is_hourly}
                  onChange={e => setForm(prev => ({ ...prev, is_hourly: e.target.checked }))}
                  className="rounded bg-[#0d1117] border-[#30363d] text-sky-500 focus:ring-0"
                />
                <span>Tarif horaire (Facturé à l'heure)</span>
              </label>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#30363d]">
              <label className="flex items-center gap-2 text-xs text-[#8b949e] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.saveToCatalog}
                  onChange={e => setForm(prev => ({ ...prev, saveToCatalog: e.target.checked }))}
                  className="rounded bg-[#0d1117] border-[#30363d] text-sky-500 focus:ring-0"
                />
                <span className="flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-sky-400" />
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
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-sky-900/40 transition-all flex items-center gap-2 cursor-pointer"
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
