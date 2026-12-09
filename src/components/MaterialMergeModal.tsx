"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { X, Search, GitMerge, Check, ArrowRight, Laptop, User, ShieldCheck, AlertTriangle } from "lucide-react";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import { dbHistoryManager } from "@/lib/history";
import { MergeMaterielsCommand, MaterialMergeSnapshot } from "@/lib/materielCommands";
import { isAppleBrand } from "@/lib/netbiosUtils";

export interface MaterialItem {
  id: string;
  reference: string;
  marque?: string | null;
  modele?: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  reference_apple?: string | null;
  notes?: string | null;
  authenticator?: boolean;
  client_id?: string | null;
  created_at?: string | null;
  clients?: {
    id: string;
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
  } | null;
}

interface MaterialMergeModalProps {
  sourceMaterial: MaterialItem;
  allMaterials: MaterialItem[];
  onClose: () => void;
  onSuccess: () => void;
}

export function MaterialMergeModal({
  sourceMaterial,
  allMaterials,
  onClose,
  onSuccess
}: {
  sourceMaterial: MaterialItem;
  allMaterials: MaterialItem[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [targetMaterial, setTargetMaterial] = useState<MaterialItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Realtime Entity Locks for merge participants
  const mergeEntitiesToLock = React.useMemo(() => {
    const list: { entityType: string; entityId: string }[] = [];
    if (sourceMaterial?.id) list.push({ entityType: "materiel", entityId: sourceMaterial.id });
    if (targetMaterial?.id) list.push({ entityType: "materiel", entityId: targetMaterial.id });
    return list;
  }, [sourceMaterial?.id, targetMaterial?.id]);

  const { isLockedByOther, lockedByEmail } = useEntityLock({
    entities: mergeEntitiesToLock,
    enabled: Boolean(sourceMaterial?.id),
    onSessionExpired: () => {
      showSessionExpiredModal("la fusion matériel");
      onClose();
    }
  });

  // Field selections
  const [selections, setSelections] = useState<Record<string, "target" | "source">>({
    reference: "target",
    marque: "target",
    annee: "target",
    taille_ecran: "target",
    modele: "target",
    emc: "target",
    reference_apple: "target",
    notes: "target",
    authenticator: "target",
    client_id: "target"
  });

  const getClientDisplay = (m: MaterialItem) => {
    if (!m.clients) return "Non assigné";
    const nomFull = [m.clients.nom?.toUpperCase(), m.clients.prenom].filter(Boolean).join(" ");
    if (m.clients.societe) {
      return nomFull ? `${m.clients.societe} (${nomFull})` : m.clients.societe;
    }
    return nomFull || "Particulier";
  };

  const handleSelectTarget = (target: MaterialItem) => {
    setTargetMaterial(target);

    // Pre-select source if target is empty
    setSelections({
      reference: "target",
      marque: !target.marque && sourceMaterial.marque ? "source" : "target",
      annee: !target.annee && sourceMaterial.annee ? "source" : "target",
      taille_ecran: !target.taille_ecran && sourceMaterial.taille_ecran ? "source" : "target",
      modele: !target.modele && sourceMaterial.modele ? "source" : "target",
      emc: !target.emc && sourceMaterial.emc ? "source" : "target",
      reference_apple: !target.reference_apple && sourceMaterial.reference_apple ? "source" : "target",
      notes: !target.notes && sourceMaterial.notes ? "source" : "target",
      authenticator: target.authenticator || sourceMaterial.authenticator ? "target" : "target",
      client_id: !target.client_id && sourceMaterial.client_id ? "source" : "target"
    });
    setStep(2);
  };

  const executeMerge = async () => {
    if (!targetMaterial) return;
    setIsMerging(true);
    setErrorMessage(null);

    try {
      const getVal = (field: keyof MaterialItem) =>
        (selections[field] === "target" ? targetMaterial[field] : sourceMaterial[field]) || null;

      const mergedReference = (selections.reference === "target" ? targetMaterial.reference : sourceMaterial.reference) || targetMaterial.reference;
      const mergedMarque = getVal("marque");
      const mergedAnnee = getVal("annee");
      const mergedTailleEcran = getVal("taille_ecran");
      const mergedModele = getVal("modele");
      const mergedEmc = getVal("emc");
      const mergedReferenceApple = getVal("reference_apple");
      const mergedClientId = selections.client_id === "target" ? targetMaterial.client_id : sourceMaterial.client_id;
      const mergedAuthenticator = selections.authenticator === "target" ? !!targetMaterial.authenticator : !!sourceMaterial.authenticator;

      // Combine Notes if both have notes
      let mergedNotes = targetMaterial.notes || "";
      if (sourceMaterial.notes && sourceMaterial.notes !== targetMaterial.notes) {
        mergedNotes = mergedNotes ? `${mergedNotes}\n[Note fusionnée]: ${sourceMaterial.notes}` : sourceMaterial.notes;
      }

      // Pre-capture relationships before merge to allow instant CTRL+Z undo
      const [{ data: sInterventions }, { data: sSessions }] = await Promise.all([
        supabase.from("interventions_materiels" as any).select("intervention_id").eq("materiel_id", sourceMaterial.id),
        supabase.from("sessions_materiel" as any).select("id").eq("materiel_id", sourceMaterial.id),
      ]);

      const mergeSnapshot: MaterialMergeSnapshot = {
        sourceMaterial: { ...sourceMaterial },
        targetMaterialPrevious: { ...targetMaterial },
        targetMaterialUpdated: {
          id: targetMaterial.id,
          reference: mergedReference,
          marque: mergedMarque,
          annee: mergedAnnee,
          taille_ecran: mergedTailleEcran,
          modele: mergedModele,
          emc: mergedEmc,
          reference_apple: mergedReferenceApple,
          authenticator: mergedAuthenticator,
          notes: mergedNotes || null,
          client_id: mergedClientId || targetMaterial.client_id || sourceMaterial.client_id
        },
        reassignedInterventionIds: (sInterventions || []).map((i: any) => i.intervention_id),
        reassignedSessionIds: (sSessions || []).map((s: any) => s.id),
        reassignedNavigateurIds: [],
        reassignedMailIds: [],
      };

      // 1. Update Target Material
      const { error: updateErr } = await supabase
        .from("materiels" as any)
        .update({
          reference: mergedReference,
          marque: mergedMarque,
          annee: mergedAnnee,
          taille_ecran: mergedTailleEcran,
          modele: mergedModele,
          emc: mergedEmc,
          reference_apple: mergedReferenceApple,
          authenticator: mergedAuthenticator,
          notes: mergedNotes || null,
          client_id: mergedClientId || targetMaterial.client_id || sourceMaterial.client_id
        })
        .eq("id", targetMaterial.id);

      if (updateErr) throw updateErr;

      // 2. Transfer Interventions to Target Material in interventions_materiels
      const { data: sourceLinks } = await supabase
        .from("interventions_materiels" as any)
        .select("intervention_id")
        .eq("materiel_id", sourceMaterial.id);

      if (sourceLinks && sourceLinks.length > 0) {
        for (const link of (sourceLinks as any[])) {
          await supabase
            .from("interventions_materiels" as any)
            .upsert({
              intervention_id: link.intervention_id,
              materiel_id: targetMaterial.id
            }, { onConflict: "intervention_id,materiel_id" });
        }
        await supabase
          .from("interventions_materiels" as any)
          .delete()
          .eq("materiel_id", sourceMaterial.id);
      }

      // 3. Transfer Sessions
      await supabase
        .from("sessions_materiel" as any)
        .update({ materiel_id: targetMaterial.id })
        .eq("materiel_id", sourceMaterial.id);

      // 4. Delete Source Material
      const { error: deleteErr } = await supabase
        .from("materiels" as any)
        .delete()
        .eq("id", sourceMaterial.id);

      if (deleteErr) throw deleteErr;

      dbHistoryManager.pushExecuted(new MergeMaterielsCommand(mergeSnapshot, onSuccess));
      onSuccess();
    } catch (err: any) {
      console.error("Merge error:", err);
      setErrorMessage(err.message || "Erreur lors de la fusion de l'appareil.");
    } finally {
      setIsMerging(false);
    }
  };

  const filteredTargets = allMaterials
    .filter((m) => {
      if (m.id === sourceMaterial.id) return false;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      const ref = m.reference.toLowerCase();
      const marque = (m.marque || "").toLowerCase();
      const modele = (m.modele || "").toLowerCase();
      const taille_ecran = (m.taille_ecran || "").toLowerCase();
      const client = getClientDisplay(m).toLowerCase();
      return ref.includes(q) || marque.includes(q) || modele.includes(q) || taille_ecran.includes(q) || client.includes(q);
    })
    .sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA;
    });

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl">
              <GitMerge className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">Fusionner des Appareils</h3>
              <p className="text-xs text-[#8b949e]">
                {step === 1
                  ? "Étape 1 : Sélectionnez l'appareil de destination (qui sera conservé)"
                  : "Étape 2 : Choisissez les informations à conserver"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Realtime Entity Lock Warning Banner */}
          <LockWarningBanner
            isLocked={isLockedByOther}
            lockedByEmail={lockedByEmail}
            entityLabel="L'un des équipements à fusionner"
          />

          {errorMessage && (
            <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-red-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-4">
              {/* Source Banner */}
              <div className="bg-amber-950/30 border border-amber-800/60 p-4 rounded-xl space-y-1">
                <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">
                  Appareil source (sera fusionné puis supprimé)
                </span>
                <div className="font-bold text-white text-sm font-mono flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-amber-400" />
                  <span>{sourceMaterial.reference}</span>
                  <span className="text-xs font-normal text-[#8b949e]">
                    ({[sourceMaterial.marque, sourceMaterial.annee ? `(${sourceMaterial.annee})` : null, sourceMaterial.taille_ecran ? `${sourceMaterial.taille_ecran}` : null, sourceMaterial.modele, sourceMaterial.emc ? `EMC ${sourceMaterial.emc}` : null].filter(Boolean).join(" ") || "-"})
                  </span>
                </div>
                <div className="text-xs text-[#8b949e] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-400" />
                  <span>{getClientDisplay(sourceMaterial)}</span>
                </div>
              </div>

              {/* Search Target */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-white">
                  Sélectionner l'appareil cible à conserver :
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#8b949e]" />
                  <input
                    type="text"
                    placeholder="Rechercher par référence, marque, client..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-9 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-white text-xs placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-2.5 text-[#8b949e] hover:text-white cursor-pointer p-0.5"
                      title="Effacer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* List */}
              <div className="border border-[#30363d] rounded-xl divide-y divide-[#30363d]/50 max-h-64 overflow-y-auto bg-[#0d1117]">
                {filteredTargets.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#8b949e]">
                    Aucun autre appareil correspondant.
                  </div>
                ) : (
                  filteredTargets.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => handleSelectTarget(m)}
                      className="p-3 hover:bg-[#21262d] transition-colors cursor-pointer flex items-center justify-between group"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold text-white text-xs font-mono group-hover:text-blue-400 transition-colors flex items-center gap-2">
                          <Laptop className="w-3.5 h-3.5 text-blue-400" />
                          <span>{m.reference}</span>
                          <span className="text-[11px] font-normal text-[#8b949e]">
                            ({[m.marque, m.annee ? `(${m.annee})` : null, m.taille_ecran ? `${m.taille_ecran}` : null, m.modele, m.emc ? `EMC ${m.emc}` : null].filter(Boolean).join(" ") || "-"})
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8b949e] flex items-center gap-1">
                          <User className="w-3 h-3 text-blue-400" />
                          <span>{getClientDisplay(m)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="px-3 py-1.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-lg text-xs font-semibold group-hover:bg-blue-600 group-hover:text-white transition-all flex items-center gap-1"
                      >
                        <span>Choisir</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Visual Flow Banner */}
              <div className="flex items-center justify-between p-4 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs">
                <div className="space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-amber-400 block">Source (Supprimé)</span>
                  <span className="font-bold text-white font-mono">{sourceMaterial.reference}</span>
                  <div className="text-[11px] text-[#8b949e]">{getClientDisplay(sourceMaterial)}</div>
                </div>
                <div className="p-2 bg-[#21262d] rounded-full text-blue-400">
                  <ArrowRight className="w-4 h-4" />
                </div>
                <div className="space-y-0.5 text-right">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block">Cible (Conservé)</span>
                  <span className="font-bold text-white font-mono">{targetMaterial?.reference}</span>
                  <div className="text-[11px] text-[#8b949e]">{targetMaterial && getClientDisplay(targetMaterial)}</div>
                </div>
              </div>

              {/* Field by Field Selection Table */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider block">
                  Données à conserver sur la fiche finale :
                </span>
                <div className="border border-[#30363d] rounded-xl overflow-hidden divide-y divide-[#30363d]/50 text-xs bg-[#0d1117]">
                  
                  {/* Reference */}
                  <div className="p-3 flex items-center justify-between gap-4">
                    <span className="w-28 text-[#8b949e] font-semibold">Référence</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, reference: "target" }))}
                        className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                          selections.reference === "target"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {targetMaterial?.reference} (Cible)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, reference: "source" }))}
                        className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                          selections.reference === "source"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {sourceMaterial.reference} (Source)
                      </button>
                    </div>
                  </div>

                  {/* Marque */}
                  <div className="p-3 flex items-center justify-between gap-4">
                    <span className="w-28 text-[#8b949e] font-semibold">Marque</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, marque: "target" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.marque === "target"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {targetMaterial?.marque || "Vide"} (Cible)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, marque: "source" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.marque === "source"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {sourceMaterial.marque || "Vide"} (Source)
                      </button>
                    </div>
                  </div>

                  {/* Année (Apple ou renseigné) */}
                  {(targetMaterial?.annee || sourceMaterial?.annee || isAppleBrand(targetMaterial?.marque || sourceMaterial?.marque)) && (
                    <div className="p-3 flex items-center justify-between gap-4">
                      <span className="w-28 text-purple-400 font-semibold">Année</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, annee: "target" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.annee === "target"
                              ? "bg-purple-600 text-white border-purple-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {targetMaterial?.annee || "Vide"} (Cible)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, annee: "source" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.annee === "source"
                              ? "bg-purple-600 text-white border-purple-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {sourceMaterial.annee || "Vide"} (Source)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Taille écran */}
                  <div className="p-3 flex items-center justify-between gap-4">
                    <span className="w-28 text-[#8b949e] font-semibold">Taille écran</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, taille_ecran: "target" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.taille_ecran === "target"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {targetMaterial?.taille_ecran || "Vide"} (Cible)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, taille_ecran: "source" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.taille_ecran === "source"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {sourceMaterial.taille_ecran || "Vide"} (Source)
                      </button>
                    </div>
                  </div>

                  {/* Modèle */}
                  <div className="p-3 flex items-center justify-between gap-4">
                    <span className="w-28 text-[#8b949e] font-semibold">Modèle</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, modele: "target" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.modele === "target"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {targetMaterial?.modele || "Vide"} (Cible)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, modele: "source" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer ${
                          selections.modele === "source"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {sourceMaterial.modele || "Vide"} (Source)
                      </button>
                    </div>
                  </div>

                  {/* EMC (Apple ou renseigné) */}
                  {(targetMaterial?.emc || sourceMaterial?.emc || isAppleBrand(targetMaterial?.marque || sourceMaterial?.marque)) && (
                    <div className="p-3 flex items-center justify-between gap-4">
                      <span className="w-28 text-purple-400 font-semibold">EMC</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, emc: "target" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.emc === "target"
                              ? "bg-purple-600 text-white border-purple-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {targetMaterial?.emc || "Vide"} (Cible)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, emc: "source" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.emc === "source"
                              ? "bg-purple-600 text-white border-purple-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {sourceMaterial.emc || "Vide"} (Source)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Référence Apple (Apple ou renseigné) */}
                  {(targetMaterial?.reference_apple || sourceMaterial?.reference_apple || isAppleBrand(targetMaterial?.marque || sourceMaterial?.marque)) && (
                    <div className="p-3 flex items-center justify-between gap-4">
                      <span className="w-28 text-blue-400 font-semibold">Réf. Apple</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, reference_apple: "target" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.reference_apple === "target"
                              ? "bg-blue-600 text-white border-blue-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {targetMaterial?.reference_apple || "Vide"} (Cible)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelections(prev => ({ ...prev, reference_apple: "source" }))}
                          className={`px-3 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                            selections.reference_apple === "source"
                              ? "bg-blue-600 text-white border-blue-500 font-bold"
                              : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                          }`}
                        >
                          {sourceMaterial.reference_apple || "Vide"} (Source)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Client Assigné */}
                  <div className="p-3 flex items-center justify-between gap-4">
                    <span className="w-28 text-[#8b949e] font-semibold">Client</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, client_id: "target" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer truncate max-w-[180px] ${
                          selections.client_id === "target"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {targetMaterial ? getClientDisplay(targetMaterial) : "Cible"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, client_id: "source" }))}
                        className={`px-3 py-1 rounded-lg border text-xs transition-all cursor-pointer truncate max-w-[180px] ${
                          selections.client_id === "source"
                            ? "bg-blue-600 text-white border-blue-500 font-bold"
                            : "bg-[#161b22] text-[#8b949e] border-[#30363d]"
                        }`}
                      >
                        {getClientDisplay(sourceMaterial)}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Automatic Transfer Summary Notice */}
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-xl space-y-1 text-xs text-blue-200">
                <div className="font-bold flex items-center gap-1.5 text-blue-300">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Transferts automatiques :</span>
                </div>
                <ul className="list-disc list-inside text-[11px] text-blue-300/80 space-y-0.5 ml-1">
                  <li>Toutes les interventions liées à l'appareil source seront réassignées à la cible.</li>
                  <li>Toutes les sessions, comptes navigateurs et emails seront rattachés à la cible.</li>
                  <li>La fiche source ({sourceMaterial.reference}) sera définitivement supprimée.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#30363d] bg-[#0d1117] flex items-center justify-between">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Retour à l'étape 1
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Annuler
            </button>

            {step === 2 && (
              <button
                type="button"
                onClick={executeMerge}
                disabled={isMerging}
                className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-900/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <GitMerge className="w-4 h-4" />
                <span>{isMerging ? "Fusion en cours..." : "Confirmer et Fusionner"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
