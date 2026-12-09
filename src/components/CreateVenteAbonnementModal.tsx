"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { Repeat, X, Check, Save, Calculator, Calendar, AlertCircle } from "lucide-react";
import { VenteAbonnementLine } from "./EditVenteAbonnementModal";
import { NumericInput } from "./NumericInput";
import UnsavedChangesModal from "./UnsavedChangesModal";
import CustomDatePicker from "./CustomDatePicker";
import { addDurationToDateString, getParisDateString } from "@/lib/dateUtils";

interface CreateVenteAbonnementModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialNom?: string;
  catalogueGroupId?: string | null;
  onCreated: (newAbo: VenteAbonnementLine) => void;
}

const sanitizeNom = (nom?: string) => {
  if (!nom) return "";
  const lower = nom.trim().toLowerCase();
  if (["abonnement", "abonnements", "vente abonnement", "vente_abonnement", "nouveau", "new"].includes(lower)) {
    return "";
  }
  return nom.trim();
};

export default function CreateVenteAbonnementModal({
  isOpen,
  onClose,
  initialNom = "",
  catalogueGroupId = null,
  onCreated
}: CreateVenteAbonnementModalProps) {
  const today = getParisDateString(new Date());

  const [form, setForm] = useState<{
    nom_abonnement: string;
    description: string;
    prix_vente_ht: number;
    prix_achat_ht: number;
    quantite: number;
    frequence: "annuel" | "mensuel";
    date_debut: string;
    date_fin: string;
    saveToCatalog: boolean;
  }>({
    nom_abonnement: sanitizeNom(initialNom),
    description: "",
    prix_vente_ht: 0,
    prix_achat_ht: 0,
    quantite: 1,
    frequence: "annuel",
    date_debut: today,
    date_fin: addDurationToDateString(today, "annuel"),
    saveToCatalog: true
  });
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
  const [targetGroupName, setTargetGroupName] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const t = getParisDateString(new Date());
      setForm({
        nom_abonnement: sanitizeNom(initialNom),
        description: "",
        prix_vente_ht: 0,
        prix_achat_ht: 0,
        quantite: 1,
        frequence: "annuel",
        date_debut: t,
        date_fin: addDurationToDateString(t, "annuel"),
        saveToCatalog: true
      });
      setErrorMessage(null);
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
      form.nom_abonnement !== sanitizeNom(initialNom) ||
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
    if (!form.nom_abonnement.trim()) return;

    setLoading(true);
    setErrorMessage(null);
    let createdTypeId: string | undefined;

    try {
      if (form.saveToCatalog) {
        const { data, error } = await supabase
          .from("abonnements_vente_types" as any)
          .insert([{
            nom: form.nom_abonnement.trim(),
            description: form.description.trim() || null,
            prix_vente_ht: form.prix_vente_ht,
            prix_achat_ht: Math.max(0, form.prix_achat_ht),
            frequence: form.frequence,
            catalogue_group_id: catalogueGroupId || null,
            is_archived: false
          }])
          .select("id")
          .single();

        if (error) {
          throw error;
        }
        if (data) {
          createdTypeId = (data as any).id;
        }
      }

      const newAbo: VenteAbonnementLine = {
        abonnement_vente_type_id: createdTypeId || null,
        nom_abonnement: form.nom_abonnement.trim(),
        description: form.description.trim() || undefined,
        prix_unitaire: form.prix_vente_ht,
        prix_achat: Math.max(0, form.prix_achat_ht),
        quantite: Math.max(1, form.quantite),
        remise: 0,
        frequence: form.frequence,
        date_debut: form.date_debut,
        date_fin: form.date_fin
      };

      onCreated(newAbo);
      onClose();
    } catch (err: any) {
      console.error("Error creating vente abonnement:", err);
      setErrorMessage(err?.message || "Impossible d'enregistrer l'abonnement dans le catalogue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
        <div
          className="bg-[#161b22] border border-[#30363d] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-left max-h-[92vh] flex flex-col"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-tr from-violet-600 to-fuchsia-500 rounded-lg text-white shadow-lg">
                <Repeat className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Créer une Vente Abonnement</h3>
                <p className="text-xs text-[#8b949e]">
                  Définir les tarifs, la fréquence et la période de validité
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

          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
            {errorMessage && (
              <div className="bg-rose-950/60 border border-rose-500/60 text-rose-200 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Nom de l&apos;abonnement *
              </label>
              <input
                type="text"
                required
                value={form.nom_abonnement}
                onChange={e => setForm(prev => ({ ...prev, nom_abonnement: e.target.value }))}
                placeholder="Ex: Nom de domaine .fr, Abonnement TV..."
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                Description (optionnelle)
              </label>
              <textarea
                value={form.description}
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Détails, fournisseur, notes..."
                rows={2}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                  Fréquence
                </label>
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
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                  Quantité
                </label>
                <NumericInput
                  min={1}
                  value={form.quantite}
                  onChange={val => setForm(prev => ({ ...prev, quantite: Math.max(1, Math.round(val || 1)) }))}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono font-bold"
                />
              </div>
            </div>

            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
                <Calendar className="w-3.5 h-3.5 text-violet-400" />
                <span>Période de validité (défaut : aujourd&apos;hui à {form.frequence === "mensuel" ? "M+1" : "N+1"})</span>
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

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                  Prix Vente HT (€) *
                </label>
                <NumericInput
                  required
                  value={form.prix_vente_ht}
                  onChange={val => setForm(prev => ({ ...prev, prix_vente_ht: val }))}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-violet-400 focus:outline-none focus:border-violet-500 font-mono font-bold"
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
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono font-bold"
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
                    <span className={`font-mono font-bold ${createMarge >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {createMarge.toFixed(2)} €
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-semibold ${createTauxMarge !== null ? (createTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-rose-950/60 text-rose-300 border border-rose-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}>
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
                  className="rounded bg-[#0d1117] border-[#30363d] text-violet-500 focus:ring-0"
                />
                <span className="flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-violet-400" />
                  Enregistrer dans le catalogue : <span className="font-bold text-white">{targetGroupName ? `Groupe "${targetGroupName}"` : "Catalogue par défaut"}</span>
                </span>
              </label>
            </div>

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
                className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-violet-900/40 transition-all flex items-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Créer &amp; Ajouter</span>
              </button>
            </div>
          </form>
        </div>
      </div>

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

