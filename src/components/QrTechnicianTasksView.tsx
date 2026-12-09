"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Info,
  Laptop,
  Loader2,
  User,
  Wrench,
  XCircle
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatParisDate } from "@/lib/dateUtils";
import {
  computeHierarchicalNumbers,
  decodeTaskDescription,
  InterventionTaskItem,
  saveInterventionTasks
} from "@/lib/taskService";
import InterventionTasksChecklist from "./InterventionTasksChecklist";
import TechnicianRoleHint from "./TechnicianRoleHint";
import NetbiosLogo from "./NetbiosLogo";

interface TechnicienInfo {
  id: string;
  prenom: string;
  nom: string;
  email?: string | null;
  couleur?: string | null;
}

interface QrTechnicianTasksViewProps {
  material: {
    id: string;
    reference: string;
    marque?: string | null;
    modele?: string | null;
    emc?: string | null;
    annee?: string | null;
    taille_ecran?: string | null;
  };
  client: {
    id?: string;
    nom?: string | null;
    prenom?: string | null;
    societe?: string | null;
  } | null;
  activeIntervention: any;
  currentTech: TechnicienInfo | null;
  technicians: TechnicienInfo[];
  onOpenDeviceSheet: () => void;
  onTasksChanged?: () => void;
}

interface AssignedInterventionRow {
  id: string;
  date_du_bon: string | null;
  created_at: string;
  is_urgent: boolean | null;
  clients?: {
    id: string;
    nom: string | null;
    prenom: string | null;
    societe: string | null;
  } | null;
  interventions_materiels?: Array<{
    materiel_id: string;
    materiels?: {
      id: string;
      reference: string;
      marque: string | null;
      modele: string | null;
    } | null;
  }>;
  intervention_taches?: Array<{
    id: string;
    is_completed: boolean;
  }>;
}

export default function QrTechnicianTasksView({
  material,
  client,
  activeIntervention,
  currentTech,
  technicians,
  onOpenDeviceSheet,
  onTasksChanged
}: QrTechnicianTasksViewProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<InterventionTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasAcceptedOverride, setHasAcceptedOverride] = useState(false);

  const [myInterventions, setMyInterventions] = useState<AssignedInterventionRow[]>([]);
  const [loadingMyInters, setLoadingMyInters] = useState(false);

  // Reset override whenever the active intervention changes
  useEffect(() => {
    setHasAcceptedOverride(false);
  }, [activeIntervention?.id]);

  const getTechDisplayName = useCallback(
    (techId?: string | null) => {
      if (!techId) return null;
      const found = technicians.find(t => t.id === techId);
      if (!found) return null;
      return `${found.prenom || ""} ${found.nom || ""}`.trim() || found.email || null;
    },
    [technicians]
  );

  const assignedTechName = useMemo(
    () => getTechDisplayName(activeIntervention?.technicien_id),
    [activeIntervention?.technicien_id, getTechDisplayName]
  );

  const vendeurName = useMemo(
    () => getTechDisplayName(activeIntervention?.vendeur_id),
    [activeIntervention?.vendeur_id, getTechDisplayName]
  );

  const beneficiaireName = useMemo(
    () => getTechDisplayName(activeIntervention?.beneficiaire_id),
    [activeIntervention?.beneficiaire_id, getTechDisplayName]
  );

  const currentTechFullName = useMemo(() => {
    if (!currentTech) return null;
    return `${currentTech.prenom || ""} ${currentTech.nom || ""}`.trim() || currentTech.email || null;
  }, [currentTech]);

  const isAssignedToOther = Boolean(
    activeIntervention?.technicien_id &&
      currentTech?.id &&
      activeIntervention.technicien_id !== currentTech.id
  );

  const shouldShowWarning = isAssignedToOther && !hasAcceptedOverride;

  // Load tasks for the active intervention
  const loadTasks = useCallback(async () => {
    if (!activeIntervention?.id) return;
    setLoadingTasks(true);
    setErrorMsg(null);
    try {
      const { data, error } = await (supabase
        .from("intervention_taches" as any)
        .select(`
          *,
          techniciens:technicien_id ( id, nom, prenom, email )
        `)
        .eq("intervention_id", activeIntervention.id)
        .order("ordre", { ascending: true }) as any);

      if (error) {
        throw new Error(error.message || "Impossible de charger les tâches de l'intervention.");
      }

      const rawList: InterventionTaskItem[] = (data || []).map((d: any, idx: number) => {
        const tech = d.techniciens;
        const techNom = tech
          ? `${tech.prenom || ""} ${tech.nom || ""}`.trim() || tech.email || null
          : null;
        const { cleanDescription, imageUrl, videoUrl, level, hNumber } = decodeTaskDescription(
          d.description,
          d.image_url,
          d.lien
        );

        return {
          id: d.id,
          intervention_id: d.intervention_id,
          prestation_ligne_id: d.prestation_ligne_id || null,
          produit_ligne_id: d.produit_ligne_id || null,
          catalogue_item_id: d.catalogue_item_id,
          catalogue_type: d.catalogue_type,
          source_line_id: d.source_line_id,
          nom: d.nom,
          description: cleanDescription,
          lien: d.lien || null,
          image_url: imageUrl,
          video_url: videoUrl,
          ordre: d.ordre ?? idx,
          is_completed: !!d.is_completed,
          completed_at: d.completed_at,
          technicien_id: d.technicien_id || null,
          technicien_nom: techNom,
          level,
          h_number: hNumber
        };
      });

      setTasks(computeHierarchicalNumbers(rawList));
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors du chargement des tâches.");
    } finally {
      setLoadingTasks(false);
    }
  }, [activeIntervention?.id]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // Load current technician's own active interventions when warning is shown
  useEffect(() => {
    if (!shouldShowWarning || !currentTech?.id) return;

    let cancelled = false;
    const loadMyInterventions = async () => {
      setLoadingMyInters(true);
      setErrorMsg(null);
      try {
        const { data, error } = await (supabase
          .from("interventions_sur_site" as any)
          .select(`
            id,
            date_du_bon,
            created_at,
            is_urgent,
            clients ( id, nom, prenom, societe ),
            interventions_materiels (
              materiel_id,
              materiels ( id, reference, marque, modele )
            ),
            intervention_taches ( id, is_completed )
          `)
          .eq("technicien_id", currentTech.id)
          .eq("is_termine", false)
          .is("date_retrait", null)
          .neq("id", activeIntervention.id)
          .order("is_urgent", { ascending: false })
          .order("date_du_bon", { ascending: false }) as any);

        if (error) {
          throw new Error(error.message || "Impossible de charger vos interventions assignées.");
        }

        if (!cancelled) {
          setMyInterventions((data as AssignedInterventionRow[]) || []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(err?.message || "Erreur lors du chargement de vos interventions.");
        }
      } finally {
        if (!cancelled) setLoadingMyInters(false);
      }
    };

    loadMyInterventions();
    return () => {
      cancelled = true;
    };
  }, [shouldShowWarning, currentTech?.id, activeIntervention?.id]);

  const handleTasksChange = async (updatedTasks: InterventionTaskItem[]) => {
    if (!activeIntervention?.id) return;
    const previousTasks = tasks;
    setErrorMsg(null);
    setTasks(updatedTasks);

    try {
      const isPureToggleUpdate =
        updatedTasks.length === previousTasks.length &&
        updatedTasks.every((t, idx) => Boolean(t.id) && t.id === previousTasks[idx]?.id);

      if (isPureToggleUpdate) {
        const changedTasks = updatedTasks.filter(
          (t, idx) => t.is_completed !== previousTasks[idx]?.is_completed
        );

        if (changedTasks.length > 0) {
          const results = await Promise.all(
            changedTasks.map(t =>
              (supabase
                .from("intervention_taches" as any)
                .update({
                  is_completed: t.is_completed,
                  completed_at: t.is_completed ? t.completed_at || new Date().toISOString() : null,
                  technicien_id: t.is_completed ? (t.technicien_id || currentTech?.id || null) : null
                })
                .eq("id", t.id) as any)
            )
          );

          const failed = results.find((r: any) => r?.error);
          if (failed?.error) {
            throw new Error(failed.error.message || "Erreur lors de la mise à jour de la tâche.");
          }
        }
      } else {
        await saveInterventionTasks(activeIntervention.id, updatedTasks);
        await loadTasks();
      }

      if (onTasksChanged) {
        onTasksChanged();
      }
    } catch (err: any) {
      setTasks(previousTasks);
      setErrorMsg(err?.message || "Impossible d'enregistrer les modifications des tâches.");
    }
  };

  const clientDisplayName = client
    ? client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client"
    : "Client non renseigné";

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-12 animate-in fade-in duration-200">
      {/* Explicit Error Banner (No Silent Fallback) */}
      {errorMsg && (
        <div className="p-4 bg-red-950/90 border border-red-500/80 rounded-2xl text-red-200 flex items-start justify-between gap-3 shadow-xl">
          <div className="flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-white">Erreur</p>
              <p className="text-xs text-red-200 mt-0.5">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold text-red-300 hover:text-white px-2 py-1 rounded-lg hover:bg-red-900/50 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* WARNING SCREEN: Intervention assigned to another technician           */}
      {/* ===================================================================== */}
      {shouldShowWarning ? (
        <div className="bg-[#161b22] border border-amber-500/50 rounded-3xl shadow-2xl shadow-amber-950/20 overflow-hidden">
          {/* Warning Header */}
          <div className="bg-gradient-to-r from-amber-950/80 via-[#1b1915] to-[#161b22] border-b border-amber-500/30 p-5 sm:p-6 flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0 shadow-lg shadow-amber-950/40">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300">
                  Intervention assignée à un collègue
                </span>
                {activeIntervention.is_urgent && (
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-950/80 border border-red-500/60 text-red-300">
                    URGENT
                  </span>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                Attention, cette intervention a été assignée à{" "}
                <span className="text-amber-300">{assignedTechName || "un autre technicien"}</span>.
              </h1>
              <p className="text-xs text-[#c9d1d9] flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-blue-300">
                  <NetbiosLogo
                    typeOrNetbios={material.reference}
                    marque={material.marque}
                    size={16}
                    fallback={<Laptop className="w-3.5 h-3.5 text-blue-400" />}
                  />
                  {material.reference}
                </span>
                {(material.marque || material.modele) && (
                  <span className="text-[#8b949e]">
                    ({[material.marque, material.modele].filter(Boolean).join(" ")})
                  </span>
                )}
                <span className="text-[#8b949e]">•</span>
                <span className="font-semibold text-white">{clientDisplayName}</span>
              </p>
            </div>
          </div>

          {/* Assigned Interventions List for Current Technician */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-cyan-400" />
                <span>Voici les interventions qui vous ont été assignées à vous</span>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-800/70 text-cyan-300">
                  {myInterventions.length}
                </span>
              </h2>
              {currentTechFullName && (
                <span className="text-xs text-[#8b949e]">
                  Connecté : <strong className="text-cyan-300">{currentTechFullName}</strong>
                </span>
              )}
            </div>

            {loadingMyInters ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#8b949e] bg-[#0d1117] border border-[#30363d] rounded-2xl">
                <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                <span>Chargement de vos interventions en cours...</span>
              </div>
            ) : myInterventions.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {myInterventions.map(inter => {
                  const interClientName = inter.clients
                    ? inter.clients.societe ||
                      [inter.clients.nom?.toUpperCase(), inter.clients.prenom]
                        .filter(Boolean)
                        .join(" ") ||
                      "Client"
                    : "Client non renseigné";
                  const firstMat = inter.interventions_materiels?.find(im => im.materiels)?.materiels;
                  const interTasks = inter.intervention_taches || [];
                  const doneCount = interTasks.filter(t => t.is_completed).length;
                  const totalCount = interTasks.length;
                  const targetHref = firstMat?.id
                    ? `/materiel/${firstMat.id}`
                    : `/interventions/${inter.id}`;

                  return (
                    <button
                      key={inter.id}
                      type="button"
                      onClick={() => router.push(targetHref)}
                      className="text-left p-4 bg-[#0d1117] hover:bg-[#1c2128] border border-[#30363d] hover:border-cyan-500/60 rounded-2xl transition-all group cursor-pointer shadow-sm space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {inter.is_urgent && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-red-950/90 border border-red-700 text-red-300">
                                URGENT
                              </span>
                            )}
                            <span className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors truncate">
                              {interClientName}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8b949e] flex items-center gap-1.5 mt-1">
                            <Calendar className="w-3 h-3 text-blue-400 shrink-0" />
                            <span>
                              {formatParisDate(inter.date_du_bon || inter.created_at)}
                            </span>
                          </div>
                        </div>

                        <ArrowRight className="w-4 h-4 text-[#8b949e] group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#30363d]/60 text-[11px]">
                        <span className="font-mono font-semibold text-blue-300 truncate flex items-center gap-1.5">
                          <Laptop className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span>
                            {firstMat
                              ? `${firstMat.reference}${firstMat.modele ? ` • ${firstMat.modele}` : ""}`
                              : `Inter #${inter.id.slice(0, 8)}`}
                          </span>
                        </span>

                        {totalCount > 0 ? (
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono font-bold text-[10px] border shrink-0 ${
                              doneCount === totalCount
                                ? "bg-emerald-950/70 border-emerald-700 text-emerald-300"
                                : "bg-blue-950/70 border-blue-800 text-blue-300"
                            }`}
                          >
                            {doneCount}/{totalCount} tâches
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#8b949e] italic shrink-0">
                            0 tâche
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center bg-[#0d1117] border border-dashed border-[#30363d] rounded-2xl space-y-1">
                <CheckCircle2 className="w-6 h-6 text-[#8b949e]/60 mx-auto" />
                <p className="text-xs font-semibold text-gray-300">
                  Aucune autre intervention en cours ne vous est actuellement assignée.
                </p>
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-3 border-t border-[#30363d] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={onOpenDeviceSheet}
                className="px-4 py-2.5 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all border border-[#30363d] cursor-pointer"
              >
                <Laptop className="w-4 h-4 text-blue-400" />
                <span>Voir la fiche appareil</span>
              </button>

              <button
                type="button"
                onClick={() => setHasAcceptedOverride(true)}
                className="px-5 py-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-amber-950/40 transition-all cursor-pointer"
              >
                <ClipboardList className="w-4 h-4" />
                <span>Je souhaite quand même travailler sur cette intervention</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ===================================================================== */
        /* TASK CHECKLIST VIEW (Assigned to self, unassigned, or override)       */
        /* ===================================================================== */
        <>
          {/* Compact Top Card */}
          <div className="bg-[#161b22] border border-[#30363d] rounded-3xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-blue-950/70 border border-blue-800/70 rounded-2xl text-blue-400 shrink-0">
                  <NetbiosLogo
                    typeOrNetbios={material.reference}
                    marque={material.marque}
                    size={22}
                    fallback={<Laptop className="w-5 h-5 text-blue-400" />}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base sm:text-lg font-black text-white font-mono">
                      {material.reference}
                    </span>
                    {(material.marque || material.modele) && (
                      <span className="text-xs text-[#8b949e] truncate">
                        {[material.marque, material.modele].filter(Boolean).join(" ")}
                      </span>
                    )}
                    {activeIntervention.is_urgent && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-950/90 border border-red-700 text-red-300">
                        URGENT
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#8b949e] mt-0.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-gray-200 font-semibold">
                      <User className="w-3.5 h-3.5 text-blue-400" />
                      {clientDisplayName}
                    </span>
                    <span>•</span>
                    <span>
                      Bon du {formatParisDate(activeIntervention.date_du_bon || activeIntervention.created_at)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
                <button
                  type="button"
                  onClick={onOpenDeviceSheet}
                  className="px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border border-[#30363d] cursor-pointer"
                >
                  <Laptop className="w-3.5 h-3.5 text-blue-400" />
                  <span>Voir la fiche appareil</span>
                </button>
                <Link
                  href={`/interventions/${activeIntervention.id}`}
                  className="px-3.5 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border border-blue-500/40"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Fiche intervention complète</span>
                </Link>
              </div>
            </div>

            {/* 3 Roles Summary */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#30363d]/70 text-xs">
              <TechnicianRoleHint role="technicien" showInlineIcon>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-800/60 text-cyan-200 font-semibold">
                  <span className="text-[10px] font-mono uppercase text-cyan-400">Technicien :</span>
                  <span>{assignedTechName || "Non assigné"}</span>
                </span>
              </TechnicianRoleHint>

              <TechnicianRoleHint role="vendeur" showInlineIcon>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-950/40 border border-purple-800/60 text-purple-200 font-semibold">
                  <span className="text-[10px] font-mono uppercase text-purple-400">Vendeur :</span>
                  <span>{vendeurName || "Non assigné"}</span>
                </span>
              </TechnicianRoleHint>

              <TechnicianRoleHint role="beneficiaire" showInlineIcon>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 font-semibold">
                  <span className="text-[10px] font-mono uppercase text-emerald-400">Bénéficiaire :</span>
                  <span>{beneficiaireName || "Non assigné"}</span>
                </span>
              </TechnicianRoleHint>
            </div>

            {/* Discrete Override Banner */}
            {hasAcceptedOverride && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-950/40 border border-amber-600/40 text-amber-200 text-xs flex items-center gap-2">
                <Info className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Intervention assignée à <strong>{assignedTechName}</strong> — ouverte en intervention libre
                  {currentTechFullName ? ` (${currentTechFullName})` : ""}.
                </span>
              </div>
            )}
          </div>

          {/* Checklist */}
          {loadingTasks ? (
            <div className="bg-[#161b22] border border-[#30363d] rounded-3xl p-10 flex flex-col items-center justify-center gap-3 text-xs text-[#8b949e]">
              <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
              <span>Chargement de la checklist des tâches...</span>
            </div>
          ) : (
            <InterventionTasksChecklist
              tasks={tasks}
              currentTechId={currentTech?.id || null}
              currentTechName={currentTechFullName}
              onTasksChange={handleTasksChange}
            />
          )}
        </>
      )}
    </div>
  );
}

