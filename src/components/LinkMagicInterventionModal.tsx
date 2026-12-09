"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Sparkles, X, Search, Link2, Clock, User, Filter, AlertCircle, AlertTriangle, Check, Lock, Unlock } from "lucide-react";
import { MagicInterventionLine } from "./InterventionEditor";
import { matchClientWithPriority } from "@/lib/clientSearchUtils";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "./EntityLockBadge";
import ForceLockConfirmModal from "./ForceLockConfirmModal";

interface LinkMagicInterventionModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
  clientName: string;
  onMagicSelected?: (magic: MagicInterventionLine) => void;
  onMagicsSelected?: (magics: MagicInterventionLine[]) => void;
  alreadyLinkedIds?: string[];
  interventionParams?: {
    is_trsh?: boolean;
    beneficiaire_id?: string | null;
    vendeur_id?: string | null;
  };
  techniciens?: Array<{ id: string; nom?: string; prenom?: string; }>;
}

const EMPTY_ARRAY: any[] = [];

export default function LinkMagicInterventionModal({
  isOpen,
  onClose,
  clientId,
  clientName,
  onMagicSelected,
  onMagicsSelected,
  alreadyLinkedIds = EMPTY_ARRAY,
  interventionParams,
  techniciens = EMPTY_ARRAY
}: LinkMagicInterventionModalProps) {
  const [magicList, setMagicList] = useState<any[]>([]);
  const [selectedMagicIds, setSelectedMagicIds] = useState<Set<string>>(new Set());
  const [forcedLockIds, setForcedLockIds] = useState<Set<string>>(new Set());
  const [pendingLockConfirm, setPendingLockConfirm] = useState<{ id: string; name: string; lockedBy?: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCurrentClientOnly, setFilterCurrentClientOnly] = useState(true);
  const [localTechs, setLocalTechs] = useState<any[]>(techniciens);

  const { activeLocks, currentTechEmail } = useEntityLock({
    entities: EMPTY_ARRAY,
    enabled: isOpen
  });

  // 1. Fetch magic interventions when modal opens or clientId changes
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setSelectedMagicIds(new Set());
      setForcedLockIds(new Set());
      setPendingLockConfirm(null);
      setFilterCurrentClientOnly(!!clientId);
      loadMagicInterventions();
    }
  }, [isOpen, clientId]);

  // 2. Synchronize techniciens list without re-triggering loadMagicInterventions
  useEffect(() => {
    if (!isOpen) return;
    if (techniciens && techniciens.length > 0) {
      setLocalTechs(techniciens);
    } else {
      supabase
        .from("techniciens" as any)
        .select("id, nom, prenom")
        .then(({ data }) => {
          if (data) setLocalTechs(data as any[]);
        });
    }
  }, [isOpen, techniciens]);

  const getTechName = (id: string | null) => {
    if (!id) return "Non assigné";
    const allTechs = localTechs && localTechs.length > 0 ? localTechs : techniciens;
    const t = allTechs.find(x => x.id === id);
    return t ? (t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom) : "Inconnu";
  };

  const getMagicConflicts = (m: any) => {
    if (!interventionParams) return [];
    const diffs: { label: string; currentVal: string; itemVal: string }[] = [];
    const mTechId = m.tech_id || null;
    const interBenefId = interventionParams.beneficiaire_id || null;
    if (mTechId && interBenefId && mTechId !== interBenefId) {
      diffs.push({
        label: "Technicien",
        currentVal: getTechName(interBenefId),
        itemVal: getTechName(mTechId)
      });
    }
    return diffs;
  };

  const loadMagicInterventions = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("magic_interventions" as any)
        .select(`
          *,
          clients (
            id,
            nom,
            prenom,
            societe,
            en_lien_avec
          )
        `)
        .is("intervention_id", null);

      if (clientId) {
        query = query.eq("client_id", clientId);
      }

      const { data, error } = await query;
      if (error) throw error;
      const rawList = ((data as any[]) || []).slice();
      rawList.sort((a, b) => {
        const dateA = new Date(a.date_inter || a.created_at || 0).getTime();
        const dateB = new Date(b.date_inter || b.created_at || 0).getTime();
        return dateB - dateA;
      });
      setMagicList(rawList);
    } catch (err) {
      console.error("Error loading magic interventions:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredList = magicList.filter(m => {
    if (alreadyLinkedIds.includes(m.id)) return false;

    if (filterCurrentClientOnly && clientId && m.client_id !== clientId) {
      return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const clientMatches = m.clients ? matchClientWithPriority(m.clients, q).matches : false;
    const title = (m.titre || "").toLowerCase();
    const desc = (m.description || "").toLowerCase();

    return clientMatches || title.includes(q) || desc.includes(q);
  });

  const mapToMagicLine = (m: any): MagicInterventionLine => ({
    id: m.id,
    titre: m.titre || "Intervention Ticket",
    description: m.description || "",
    duree_minutes: Number(m.duree_minutes) || 0,
    date_inter: m.date_inter || new Date().toISOString(),
    tech_id: m.tech_id || "",
    est_offerte: !!m.est_offerte
  });

  const toggleSelectMagic = (id: string) => {
    setSelectedMagicIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleAttemptToggle = (m: any) => {
    if (alreadyLinkedIds.includes(m.id)) return;
    const itemLock = activeLocks[`magic_intervention:${m.id}`];
    const isLocked = Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());

    if (isLocked && !forcedLockIds.has(m.id) && !selectedMagicIds.has(m.id)) {
      setPendingLockConfirm({
        id: m.id,
        name: m.titre || "Intervention Ticket",
        lockedBy: itemLock.technicien_nom
      });
      return;
    }

    toggleSelectMagic(m.id);
  };

  const handleSelectAll = () => {
    setSelectedMagicIds(new Set(filteredList.map(m => m.id)));
    const lockedIds = filteredList
      .filter(m => {
        const itemLock = activeLocks[`magic_intervention:${m.id}`];
        return Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());
      })
      .map(m => m.id);
    if (lockedIds.length > 0) {
      setForcedLockIds(prev => {
        const next = new Set(prev);
        lockedIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  const handleDeselectAll = () => {
    setSelectedMagicIds(new Set());
  };

  const handleConfirmSave = () => {
    const selectedLines = filteredList
      .filter(m => selectedMagicIds.has(m.id))
      .map(mapToMagicLine);

    if (selectedLines.length === 0) return;

    if (onMagicsSelected) {
      onMagicsSelected(selectedLines);
    } else if (onMagicSelected) {
      selectedLines.forEach(line => onMagicSelected(line));
    }
    onClose();
  };

  const formatMinutes = (min: number) => {
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#30363d] flex items-center justify-between bg-gradient-to-r from-purple-950/40 via-[#161b22] to-indigo-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-950/60 border border-purple-800/80 text-purple-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Lier une Intervention Ticket
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-950/60 text-purple-400 border border-purple-800/50">
                  Historique BDD
                </span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                {clientId ? (
                  <>Client actuel : <span className="font-semibold text-white">{clientName || "Client sélectionné"}</span></>
                ) : (
                  "Sélectionnez une ou plusieurs interventions tickets non rattachées"
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-[#21262d] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="p-4 border-b border-[#30363d] space-y-3 bg-[#0d1117]/50 shrink-0">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher par titre, description, client..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-white rounded cursor-pointer transition-colors"
                  title="Effacer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {clientId && (
              <button
                type="button"
                onClick={() => setFilterCurrentClientOnly(!filterCurrentClientOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                  filterCurrentClientOnly
                    ? "bg-purple-950/60 border-purple-700/80 text-purple-300 shadow-sm"
                    : "bg-[#21262d] border-[#30363d] text-gray-400 hover:text-white"
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>{filterCurrentClientOnly ? "Ce client" : "Tous"}</span>
              </button>
            )}
          </div>

          {/* Quick Selection Sub-bar */}
          <div className="flex items-center justify-between text-xs pt-1 px-1">
            <div className="text-[#8b949e]">
              <strong className="text-white">{filteredList.length}</strong> disponible(s)
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-purple-400 hover:text-purple-300 font-semibold hover:underline cursor-pointer"
              >
                Tout cocher
              </button>
              <span className="text-[#30363d]">•</span>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="text-[#8b949e] hover:text-white font-medium hover:underline cursor-pointer"
              >
                Tout décocher
              </button>
            </div>
          </div>
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center text-gray-400 text-sm flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
              Chargement des interventions magic...
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-12 text-center text-gray-500 text-sm space-y-2">
              <Sparkles className="w-8 h-8 text-gray-600 mx-auto" />
              <p>Aucune intervention magic disponible pour ce client.</p>
              <p className="text-xs text-[#8b949e]">
                Vous pouvez en créer une nouvelle directement via le bouton « Nouvelle Intervention Magic ».
              </p>
            </div>
          ) : (
            filteredList.map(m => {
              const clientDisplay = m.clients
                ? (m.clients.societe || `${m.clients.prenom || ""} ${m.clients.nom || ""}`.trim())
                : "Client inconnu";

              const itemLock = activeLocks[`magic_intervention:${m.id}`];
              const isItemLockedByOther = Boolean(
                itemLock &&
                itemLock.technicien_nom &&
                itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase()
              );

              const isSelected = selectedMagicIds.has(m.id);
              const conflicts = getMagicConflicts(m);

              return (
                <div
                  key={m.id}
                  onClick={() => handleAttemptToggle(m)}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-4 group cursor-pointer select-none ${
                    isSelected
                      ? "border-purple-500 bg-purple-950/40 ring-2 ring-purple-500/40 shadow-lg shadow-purple-950/40"
                      : isItemLockedByOther
                      ? "bg-amber-950/15 border-amber-800/50 hover:border-amber-500/70"
                      : "border-[#30363d] bg-[#161b22] hover:border-purple-500/60"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Checkbox button */}
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleAttemptToggle(m);
                      }}
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-all ${
                        isSelected
                          ? "bg-purple-500 border-purple-400 text-white shadow-sm cursor-pointer"
                          : isItemLockedByOther
                          ? "border-amber-500/60 bg-[#0d1117] hover:border-amber-400 cursor-pointer"
                          : "border-[#30363d] bg-[#0d1117] hover:border-purple-500/60 cursor-pointer"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white group-hover:text-purple-300 transition-colors">
                          {m.titre || "Intervention Ticket"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-950/80 text-purple-300 border border-purple-800/80 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-purple-400" />
                          {formatMinutes(Number(m.duree_minutes) || 0)}
                        </span>
                        {m.est_offerte && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                            Offerte
                          </span>
                        )}
                        {isItemLockedByOther && <EntityLockBadge lock={itemLock} />}

                        {/* Conflict Badge with Tooltip on Hover */}
                        {interventionParams && (
                          <div className="relative group/conflict inline-flex items-center">
                            {conflicts.length > 0 ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-700/80 font-bold flex items-center gap-1 cursor-help shadow-sm hover:bg-amber-900 transition-colors">
                                <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                                <span>{conflicts.length} conflit{conflicts.length > 1 ? "s" : ""}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/40 text-emerald-300 border border-emerald-800/40 font-semibold flex items-center gap-1 cursor-help">
                                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                <span>0 conflit</span>
                              </span>
                            )}

                            {/* Floating Tooltip Encadré */}
                            <div className="absolute top-full left-0 mt-2 hidden group-hover/conflict:flex flex-col z-[60] p-3 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl min-w-[240px] max-w-[320px] text-xs pointer-events-none animate-in fade-in zoom-in-95 duration-150">
                              <div className="text-[10px] font-bold text-[#8b949e] uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-[#30363d] pb-1.5">
                                <AlertCircle className={`w-3.5 h-3.5 ${conflicts.length > 0 ? "text-amber-400" : "text-emerald-400"}`} />
                                <span className={conflicts.length > 0 ? "text-amber-300 font-bold" : "text-emerald-300 font-bold"}>
                                  {conflicts.length > 0 ? `${conflicts.length} conflit(s) détecté(s)` : "Paramètres synchronisés"}
                                </span>
                              </div>

                              {conflicts.length > 0 ? (
                                <div className="space-y-1.5">
                                  {conflicts.map((c, i) => (
                                    <div key={i} className="text-[11px] flex items-center justify-between gap-3 bg-[#0d1117]/80 p-1.5 rounded-lg border border-[#30363d]/50">
                                      <span className="font-semibold text-gray-300">{c.label} :</span>
                                      <span className="font-mono text-[10px] flex items-center gap-1">
                                        <span className="px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40">{c.currentVal}</span>
                                        <span className="text-[#8b949e]">≠</span>
                                        <span className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 font-bold">{c.itemVal}</span>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-[#8b949e] leading-snug">
                                  Le technicien correspond parfaitement à l'intervention.
                                </p>
                              )}
                              <div className="absolute -top-1 left-4 w-2 h-2 bg-[#161b22] border-t border-l border-[#30363d] rotate-45" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-[#8b949e] flex-wrap">
                        {(!clientId || !filterCurrentClientOnly) && (
                          <span className="flex items-center gap-1 text-gray-300">
                            <User className="w-3 h-3 text-gray-400" />
                            {clientDisplay}
                          </span>
                        )}
                        <span>Technicien : <strong className="text-white">{getTechName(m.tech_id)}</strong></span>
                        {m.date_inter && (
                          <span>Date : {new Date(m.date_inter).toLocaleDateString("fr-FR")}</span>
                        )}
                      </div>

                      {m.description && (
                        <p className="text-xs text-gray-400 line-clamp-1 italic">
                          {m.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      handleAttemptToggle(m);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shrink-0 ${
                      isSelected
                        ? "bg-purple-600 text-white hover:bg-purple-500 shadow-purple-900/40 ring-1 ring-purple-400"
                        : isItemLockedByOther
                        ? "bg-gradient-to-r from-amber-900/50 to-orange-950/60 text-amber-200 border border-amber-600/70 hover:border-amber-400 hover:text-white"
                        : "bg-[#21262d] text-white hover:bg-[#30363d] border border-[#30363d] hover:border-purple-500/50"
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-white" />
                        Sélectionné
                      </>
                    ) : isItemLockedByOther ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-amber-400" />
                        Forcer l'accès
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 text-purple-400" />
                        Sélectionner
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3 flex items-center justify-between text-xs text-[#8b949e] shrink-0">
          <div className="flex items-center gap-2">
            <span>{filteredList.length} intervention(s) au total</span>
            {selectedMagicIds.size > 0 && (
              <span className="text-purple-400 font-semibold">• {selectedMagicIds.size} sélectionnée(s)</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl font-semibold transition-all cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={selectedMagicIds.size === 0}
              onClick={handleConfirmSave}
              className={`px-5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg ${
                selectedMagicIds.size > 0
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-900/40 cursor-pointer"
                  : "bg-[#21262d] text-[#8b949e] border border-[#30363d] cursor-not-allowed opacity-50"
              }`}
            >
              <Link2 className="w-4 h-4" />
              <span>Sauvegarder & lier ({selectedMagicIds.size})</span>
            </button>
          </div>
        </div>

      </div>

      {/* Confirmation Modal to Force Concurrent Access */}
      <ForceLockConfirmModal
        isOpen={pendingLockConfirm !== null}
        onClose={() => setPendingLockConfirm(null)}
        itemTitle={pendingLockConfirm?.name || "Intervention Ticket"}
        lockedByName={pendingLockConfirm?.lockedBy}
        entityTypeLabel="Cette intervention ticket"
        onConfirm={() => {
          if (pendingLockConfirm) {
            setForcedLockIds(prev => new Set(prev).add(pendingLockConfirm.id));
            toggleSelectMagic(pendingLockConfirm.id);
          }
        }}
      />
    </div>
  );
}
