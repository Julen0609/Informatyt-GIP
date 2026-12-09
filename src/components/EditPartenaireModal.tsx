"use client";

import React, { useState, useEffect } from "react";
import { X, Check, Briefcase, DollarSign, Calendar, FileText, Activity, Lock, Unlock, Pencil, Info } from "lucide-react";
import { PartenaireLine } from "./InterventionEditor";
import { NumericInput } from "./NumericInput";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import LockTimerBadge from "./LockTimerBadge";
import CustomDatePicker from "@/components/CustomDatePicker";

interface EditPartenaireModalProps {
  isOpen: boolean;
  onClose: () => void;
  partenaire: PartenaireLine | null;
  onSave: (updated: PartenaireLine) => void;
}

export default function EditPartenaireModal({
  isOpen,
  onClose,
  partenaire,
  onSave
}: EditPartenaireModalProps) {
  // Realtime Entity Lock for partner line
  const partnerEntitiesToLock = React.useMemo(() => {
    if (!partenaire?.id) return [];
    return [{ entityType: "inter_presta", entityId: partenaire.id }];
  }, [partenaire?.id]);

  const { isLockedByOther, lockedByEmail, remainingSeconds, formattedCountdown } = useEntityLock({
    entities: partnerEntitiesToLock,
    enabled: Boolean(isOpen && partenaire?.id),
    onSessionExpired: () => {
      showSessionExpiredModal("la prestation partenaire");
      onClose();
    }
  });

  const [form, setForm] = useState({
    titre: "",
    motif: "",
    cout: 0,
    tarif_ht: 0,
    devis: "",
    session: false,
    date_depot_presta: "",
    date_recup_estimee: "",
    date_recup_presta: "",
    status: "En cours"
  });

  const [isUnlocked, setIsUnlocked] = useState(false);

  useEffect(() => {
    if (partenaire) {
      setForm({
        titre: partenaire.titre || "",
        motif: partenaire.motif || "",
        cout: partenaire.cout || 0,
        tarif_ht: partenaire.tarif_ht !== undefined ? partenaire.tarif_ht : (partenaire.cout || 0),
        devis: partenaire.devis || "",
        session: !!partenaire.session,
        date_depot_presta: partenaire.date_depot_presta || "",
        date_recup_estimee: partenaire.date_recup_estimee || "",
        date_recup_presta: partenaire.date_recup_presta || "",
        status: partenaire.status || "En cours"
      });
      setIsUnlocked(false);
    }
  }, [partenaire]);

  if (!isOpen || !partenaire) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...partenaire,
      titre: form.titre.trim(),
      motif: form.motif.trim(),
      cout: Math.max(0, form.cout),
      tarif_ht: Math.max(0, form.tarif_ht),
      devis: form.devis.trim(),
      session: form.session,
      date_depot_presta: form.date_depot_presta,
      date_recup_estimee: form.date_recup_estimee,
      date_recup_presta: form.date_recup_presta,
      status: form.status,
      has_unread: false
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-indigo-600 to-indigo-500 rounded-lg text-white shadow-lg relative">
              <Briefcase className="w-5 h-5" />
              {partenaire.has_unread && (
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border-2 border-[#0d1117]"></span>
                </span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-white text-base">
                  Sous-traitance : {partenaire.prestataire_nom}
                </h3>
                {partenaire.has_unread && (
                  <span className="text-[10px] bg-red-950 text-red-400 border border-red-800 px-2 py-0.5 rounded-full font-bold animate-pulse">
                    Mise à jour prestataire non lue
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8b949e]">
                Suivi de correspondance & détails de l'intervention partenaire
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
              onClick={onClose}
              className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          
          {/* Realtime Entity Lock Warning Banner */}
          <LockWarningBanner
            isLocked={isLockedByOther}
            lockedByEmail={lockedByEmail}
            entityLabel="Cette ligne sous-traitance / partenaire"
          />

          {/* Unlock / Lock Toggle Banner */}
          <div className="bg-indigo-950/30 border border-indigo-800/40 p-3 rounded-xl flex items-center justify-between text-xs text-indigo-300 font-semibold">
            <div className="flex items-center gap-2">
              {isUnlocked ? (
                <Unlock className="w-4 h-4 text-amber-400" />
              ) : (
                <Lock className="w-4 h-4 text-indigo-400" />
              )}
              <div>
                <span>{isUnlocked ? "Mode édition manuelle débloqué" : "Champs du prestataire verrouillés"}</span>
                <p className="text-[10px] text-[#8b949e] font-normal">
                  {isUnlocked
                    ? "Vous pouvez désormais forcer la modification des champs prestataire (Coût, Devis, Statut)."
                    : "Renseignés par le logiciel du partenaire extérieur."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsUnlocked(!isUnlocked)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                isUnlocked
                  ? "bg-amber-950/80 text-amber-300 border-amber-700 hover:bg-amber-900"
                  : "bg-indigo-900/60 text-indigo-300 border-indigo-700 hover:bg-indigo-800"
              }`}
            >
              {isUnlocked ? <Lock className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
              <span>{isUnlocked ? "Verrouiller" : "Débloquer"}</span>
            </button>
          </div>

          {/* Section 1: Champs renseignés par NOUS (Entreprise) */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Titre / Intitulé de l'Intervention (Nous)
                </label>
                <input
                  type="text"
                  required
                  value={form.titre}
                  onChange={e => setForm({ ...form, titre: e.target.value })}
                  placeholder="Ex: Réparation écran Mac..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Tarif Facturé au Client HT (€) *
                </label>
                <NumericInput
                  value={form.tarif_ht}
                  onChange={val => setForm({ ...form, tarif_ht: val })}
                  placeholder="0.00"
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm font-bold text-emerald-400 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Date de Dépôt chez le Partenaire
                </label>
                <CustomDatePicker
                  value={form.date_depot_presta}
                  onChange={val => setForm({ ...form, date_depot_presta: val })}
                  showTime={false}
                  className="w-full"
                />
              </div>

              <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-2.5 flex flex-col justify-center">
                <span className="text-[10px] text-[#8b949e] uppercase font-bold tracking-wider">Marge / CA Dégagé</span>
                {(() => {
                  const marge = (form.tarif_ht || 0) - (form.cout || 0);
                  const margePct = form.tarif_ht > 0 ? (marge / form.tarif_ht) * 100 : 0;
                  return (
                    <span className={`text-xs font-bold font-mono ${marge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {marge.toFixed(2)} € ({margePct.toFixed(0)}%)
                    </span>
                  );
                })()}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                Motif / Consignes pour le Partenaire
              </label>
              <textarea
                rows={2}
                value={form.motif}
                onChange={e => setForm({ ...form, motif: e.target.value })}
                placeholder="Ex: Changement batterie d'origine, garantie conservée..."
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
          </div>

          {/* Section 2: Champs remplis par le PRESTATAIRE (Verrouillés sauf déblocage) */}
          <div className={`p-4 rounded-xl border space-y-3 transition-all ${
            isUnlocked ? "bg-amber-950/20 border-amber-800/40" : "bg-[#0d1117] border-[#30363d]"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Informations du Prestataire {isUnlocked ? "(Mode Édition Forcée)" : "(Lecture seule / Correspondance)"}
              </span>
              {!isUnlocked && (
                <span className="text-[10px] text-[#8b949e] flex items-center gap-1 font-mono">
                  <Lock className="w-3 h-3 text-indigo-400" /> Verrouillé
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">
                  Coût HT Prestataire (€)
                </label>
                <NumericInput
                  disabled={!isUnlocked}
                  value={form.cout}
                  onChange={val => setForm({ ...form, cout: val })}
                  placeholder="0.00"
                  className={`w-full rounded-xl px-3 py-2 text-sm font-bold font-mono focus:outline-none ${
                    isUnlocked
                      ? "bg-[#161b22] border border-amber-600 text-amber-300"
                      : "bg-[#161b22]/50 border border-[#30363d] text-[#8b949e] cursor-not-allowed"
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">
                  Référence / N° Devis
                </label>
                <input
                  type="text"
                  disabled={!isUnlocked}
                  value={form.devis}
                  onChange={e => setForm({ ...form, devis: e.target.value })}
                  placeholder="DEV-2026-XXXX..."
                  className={`w-full rounded-xl px-3 py-2 text-xs font-mono focus:outline-none ${
                    isUnlocked
                      ? "bg-[#161b22] border border-amber-600 text-amber-300"
                      : "bg-[#161b22]/50 border border-[#30363d] text-[#8b949e] cursor-not-allowed"
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">
                  Statut du Suivi (Logiciel Prestataire)
                </label>
                <select
                  disabled={!isUnlocked}
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                  className={`w-full rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none ${
                    isUnlocked
                      ? "bg-[#161b22] border border-amber-600 text-amber-300"
                      : "bg-[#161b22]/50 border border-[#30363d] text-[#8b949e] cursor-not-allowed"
                  }`}
                >
                  <option value="En cours">En cours</option>
                  <option value="Attente devis">Attente devis</option>
                  <option value="Déposé">Déposé chez le partenaire</option>
                  <option value="Prêt pour récupération">Prêt pour récupération</option>
                  <option value="Terminé">Terminé / Récupéré</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8b949e] mb-1">
                  Date Récupération Estimée
                </label>
                <CustomDatePicker
                  value={form.date_recup_estimee}
                  onChange={val => setForm({ ...form, date_recup_estimee: val })}
                  showTime={false}
                  readOnly={!isUnlocked}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                Date Récupération Effective (Nous)
              </label>
              <CustomDatePicker
                value={form.date_recup_presta}
                onChange={val => setForm({ ...form, date_recup_presta: val })}
                showTime={false}
                className="w-full"
              />
            </div>

            <div className="flex items-end">
              <label className="w-full flex items-center gap-2 text-xs font-bold text-indigo-400 bg-indigo-950/30 border border-indigo-800 px-3 py-2.5 rounded-xl cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.session}
                  onChange={e => setForm({ ...form, session: e.target.checked })}
                  className="rounded bg-[#0d1117] border-[#30363d] text-indigo-500 focus:ring-0"
                />
                Session Transmise (Pass/Identifiants)
              </label>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl text-xs font-bold shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Enregistrer et Marquer comme Lu</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
