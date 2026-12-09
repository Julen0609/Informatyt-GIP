"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Laptop, X, Save, Plus, Trash2, ShieldCheck, Lock, AlertTriangle } from "lucide-react";
import { AssignedMaterial } from "./InterventionEditor";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import UnsavedChangesModal from "./UnsavedChangesModal";
import NetbiosTypeChips from "./NetbiosTypeChips";
import NetbiosLogo from "./NetbiosLogo";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";
import {
  sanitizeNetbios,
  changeNetbiosType,
  isAppleBrand
} from "@/lib/netbiosUtils";

interface EditMaterielModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: AssignedMaterial | null;
  onSave: (updatedMat: AssignedMaterial) => void;
}

export default function EditMaterielModal({
  isOpen,
  onClose,
  material,
  onSave
}: EditMaterielModalProps) {
  // Realtime Entity Lock for material editing
  const materialEntitiesToLock = React.useMemo(() => {
    if (!material?.id) return [];
    return [{ entityType: "materiel", entityId: material.id }];
  }, [material?.id]);

  const { isLockedByOther, lockedByEmail } = useEntityLock({
    entities: materialEntitiesToLock,
    enabled: Boolean(isOpen && material?.id),
    onSessionExpired: () => {
      showSessionExpiredModal("le matériel");
      onClose();
    }
  });

  const [form, setForm] = useState({
    reference: "",
    marque: "",
    modele: "",
    emc: "",
    annee: "",
    taille_ecran: "",
    reference_apple: "",
    notes: "",
    authenticator: false
  });

  const [sessionsList, setSessionsList] = useState<{ login_session: string; pass_session: string }[]>([
    { login_session: "User", pass_session: "" }
  ]);

  const [clientInfo, setClientInfo] = useState<{ nom: string | null; prenom: string | null; societe: string | null } | null>(null);

  const [loading, setLoading] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (material && material.id && isOpen) {
      loadFullMaterialData(material.id);
      setIsUnsavedModalOpen(false);
      setErrorMsg(null);
    }
  }, [material, isOpen]);

  const isDirty = React.useMemo(() => {
    if (!initialSnapshot) return false;
    const currentSnap = JSON.stringify({ form, sessions: sessionsList });
    return currentSnap !== initialSnapshot;
  }, [form, sessionsList, initialSnapshot]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  const backdropHandlers = useBackdropDismiss(handleRequestClose);

  const loadFullMaterialData = async (matId: string) => {
    setLoadingInitial(true);
    try {
      // 1. Fetch main material details with client
      const { data: matData } = await supabase
        .from("materiels" as any)
        .select("*, clients(id, nom, prenom, societe)")
        .eq("id", matId)
        .single();

      let loadedForm = {
        reference: "",
        marque: "",
        modele: "",
        emc: "",
        annee: "",
        taille_ecran: "",
        reference_apple: "",
        notes: "",
        authenticator: false
      };

      if (matData) {
        if ((matData as any).clients) {
          setClientInfo((matData as any).clients);
        }
        loadedForm = {
          reference: sanitizeNetbios((matData as any).reference || ""),
          marque: (matData as any).marque || "",
          modele: (matData as any).modele || "",
          emc: (matData as any).emc || "",
          annee: (matData as any).annee || "",
          taille_ecran: (matData as any).taille_ecran || "",
          reference_apple: (matData as any).reference_apple
            ? String((matData as any).reference_apple).replace(/[^0-9]/g, "").slice(0, 4)
            : "",
          notes: (matData as any).notes || "",
          authenticator: !!(matData as any).authenticator
        };
        setForm(loadedForm);
      }

      // 2. Fetch Sessions
      let loadedSessions = [{ login_session: "User", pass_session: "" }];
      const { data: sessData } = await supabase
        .from("sessions_materiel" as any)
        .select("*")
        .eq("materiel_id", matId);

      if (sessData && (sessData as any[]).length > 0) {
        loadedSessions = (sessData as any[]).map(s => ({
          login_session: s.login_session || "User",
          pass_session: s.pass_session || ""
        }));
      }
      setSessionsList(loadedSessions);

      setInitialSnapshot(JSON.stringify({
        form: loadedForm,
        sessions: loadedSessions
      }));
    } catch (err) {
      console.error("Error loading full material data:", err);
    } finally {
      setLoadingInitial(false);
    }
  };

  if (!isOpen || !material) return null;

  const isApple = isAppleBrand(form.marque);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.reference.trim()) return;

    setLoading(true);
    try {
      // 1. Update main materiels record directly in Supabase
      const { data: matResult, error: matErr } = await supabase
        .from("materiels" as any)
        .update({
          reference: sanitizeNetbios(form.reference.trim()),
          marque: form.marque.trim() || null,
          modele: form.modele.trim() || null,
          emc: isApple ? (form.emc.trim() || null) : null,
          annee: isApple ? (form.annee.trim() || null) : null,
          taille_ecran: form.taille_ecran.trim() || null,
          reference_apple: isApple && form.reference_apple.trim() ? `A${form.reference_apple.trim()}` : null,
          notes: form.notes.trim() || null,
          authenticator: form.authenticator
        })
        .eq("id", material.id)
        .select("*")
        .single();

      if (matErr) throw matErr;

      // 2. Delete and recreate sessions_materiel
      await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", material.id);
      const validSessions = sessionsList
        .filter(s => s.login_session.trim() || s.pass_session.trim())
        .map(s => ({
          materiel_id: material.id,
          login_session: s.login_session.trim() || "User",
          pass_session: s.pass_session.trim() || ""
        }));

      if (validSessions.length > 0) {
        const { error: sessErr } = await supabase.from("sessions_materiel" as any).insert(validSessions);
        if (sessErr) throw sessErr;
      }

      const updatedMat: AssignedMaterial = {
        id: material.id,
        reference: (matResult as any)?.reference || form.reference.trim(),
        marque: (matResult as any)?.marque,
        modele: (matResult as any)?.modele,
        emc: (matResult as any)?.emc,
        annee: (matResult as any)?.annee,
        taille_ecran: (matResult as any)?.taille_ecran,
        reference_apple: (matResult as any)?.reference_apple,
        notes: (matResult as any)?.notes,
        authenticator: (matResult as any)?.authenticator
      };

      onSave(updatedMat);
      onClose();
    } catch (err: any) {
      console.error("Error saving full material:", err);
      setErrorMsg("Erreur lors de la sauvegarde de l'appareil: " + (err.message || err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4"
        {...backdropHandlers}
      >
        <div className="bg-[#161b22] border border-[#30363d] w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-tr from-blue-600 to-blue-500 rounded-lg text-white shadow-lg">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Fiche Complète Appareil : {form.reference || material.reference}</h3>
                <p className="text-xs text-[#8b949e]">
                  Mise à jour directe de la fiche et des identifiants dans Supabase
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

          {/* Form Body (Scrollable) */}
          {loadingInitial ? (
            <div className="py-16 text-center text-[#8b949e] space-y-2">
              <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold">Chargement de la fiche appareil et des comptes...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto flex-1 text-left">
              {/* Realtime Entity Lock Warning Banner */}
              <LockWarningBanner
                isLocked={isLockedByOther}
                lockedByEmail={lockedByEmail}
                entityLabel={`L'appareil ${form.reference || material.reference}`}
              />

              {errorMsg && (
                <div className="p-3 bg-rose-950/40 border border-rose-800/60 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

            {/* General Info */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Laptop className="w-4 h-4 text-blue-400" />
                Informations Principales
              </h4>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#8b949e] flex items-center gap-1.5">
                      <span>Netbios *</span>
                      <NetbiosLogo typeOrNetbios={form.reference} size={15} />
                    </label>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      value={form.reference}
                      onChange={e => setForm({ ...form, reference: sanitizeNetbios(e.target.value) })}
                      placeholder="Ex: GIACOMONI-J-PC01"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3 pr-9 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono font-bold"
                    />
                    <div className="absolute right-3 pointer-events-none flex items-center">
                      <NetbiosLogo typeOrNetbios={form.reference} size={18} />
                    </div>
                  </div>
                  <NetbiosTypeChips
                    currentNetbios={form.reference}
                    onSelectType={t => {
                      const next = changeNetbiosType(form.reference, t.code, clientInfo || undefined);
                      setForm(prev => ({
                        ...prev,
                        reference: next,
                        marque: t.marque || "",
                        modele: t.modele || ""
                      }));
                    }}
                    isCreateMode={false}
                  />
                </div>

                <div className={`grid grid-cols-1 ${isApple ? "md:grid-cols-3" : "md:grid-cols-2"} gap-3 pt-1`}>
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      Marque
                    </label>
                    <input
                      type="text"
                      value={form.marque}
                      onChange={e => setForm({ ...form, marque: e.target.value })}
                      placeholder="Ex: Apple, Asus..."
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* 2. Année (Conditionnel Apple) */}
                  {isApple && (
                    <div>
                      <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                        Année <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                      </label>
                      <input
                        type="text"
                        value={form.annee}
                        onChange={e => setForm({ ...form, annee: e.target.value })}
                        placeholder="Ex: 2020, Début 2021..."
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  {/* 3. Taille écran */}
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      Taille écran
                    </label>
                    <input
                      type="text"
                      value={form.taille_ecran}
                      onChange={e => setForm({ ...form, taille_ecran: e.target.value })}
                      placeholder='Ex: 13", 15.6", 27"...'
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* 4. Modèle */}
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                      Modèle
                    </label>
                    <input
                      type="text"
                      value={form.modele}
                      onChange={e => setForm({ ...form, modele: e.target.value })}
                      placeholder="Ex: MacBook Pro, ZenBook..."
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* 5. EMC (Conditionnel Apple) */}
                  {isApple && (
                    <div>
                      <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                        EMC <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                      </label>
                      <input
                        type="text"
                        value={form.emc}
                        onChange={e => setForm({ ...form, emc: e.target.value })}
                        placeholder="Ex: 3194, 2805..."
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                  )}

                  {/* 6. Référence Apple (Conditionnel Apple) */}
                  {isApple && (
                    <div>
                      <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                        Réf. Apple <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-mono font-bold text-blue-400 select-none pointer-events-none">
                          A
                        </span>
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="1234"
                          value={form.reference_apple}
                          onChange={e => setForm({ ...form, reference_apple: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })}
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-7 pr-3 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 font-mono font-bold"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>        

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  Notes & Remarques Réf Appareil
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={e => setForm({ ...form, notes: e.target.value })}
                  placeholder="Remarques sur l'appareil, état physique, codes d'accès physiques..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-bold text-blue-400 bg-blue-950/30 border border-blue-800 px-3 py-2.5 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.authenticator}
                    onChange={e => setForm({ ...form, authenticator: e.target.checked })}
                    className="rounded bg-[#0d1117] border-[#30363d] text-blue-500 focus:ring-0"
                  />
                  Double Authentification (2FA / Authenticator) active sur cet appareil
                </label>
              </div>
            </div>

            {/* Section 2: Sessions Utilisateur */}
            <div className="space-y-3 bg-[#0d1117] border border-[#30363d] rounded-2xl p-4">
              <div className="flex justify-between items-center border-b border-[#30363d] pb-2">
                <span className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-2">
                  <Lock className="w-4 h-4 text-purple-400" />
                  Sessions de la Machine (OS / Windows / Mac)
                </span>
                <button
                  type="button"
                  onClick={() => setSessionsList(prev => [...prev, { login_session: `Session ${prev.length + 1}`, pass_session: "" }])}
                  className="text-xs bg-[#21262d] hover:bg-[#30363d] text-purple-300 border border-[#30363d] px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter une session
                </button>
              </div>

              <div className="space-y-2.5">
                {sessionsList.map((s, idx) => (
                  <div key={idx} className="flex gap-3 items-center">
                    <input
                      type="text"
                      placeholder="Nom de session (ex: User)"
                      value={s.login_session}
                      onChange={eVal => setSessionsList(prev => prev.map((item, i) => i === idx ? { ...item, login_session: eVal.target.value } : item))}
                      className="flex-1 px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-medium focus:outline-none focus:border-purple-500"
                    />
                    <input
                      type="text"
                      placeholder="Mot de passe session"
                      value={s.pass_session || ""}
                      onChange={eVal => setSessionsList(prev => prev.map((item, i) => i === idx ? { ...item, pass_session: eVal.target.value } : item))}
                      className="flex-1 px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                    />
                    {sessionsList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSessionsList(prev => prev.filter((_, i) => i !== idx))}
                        className="text-red-400 hover:text-red-300 p-1.5 hover:bg-red-950/40 rounded-lg transition-all"
                        title="Supprimer la session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#30363d]">
              <button
                type="button"
                onClick={handleRequestClose}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white rounded-xl text-xs font-bold shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Enregistrer les comptes & la fiche en base de données</span>
              </button>
            </div>
          </form>
        )}

      </div>
    </div>

    {/* Unsaved Changes Confirmation Modal */}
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
