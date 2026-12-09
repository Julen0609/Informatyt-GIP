"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { ShieldCheck, X, Search, Link2, Check, User, Calendar, Shield, AlertCircle, AlertTriangle, Lock, Unlock } from "lucide-react";
import { AbonnementLine } from "./InterventionEditor";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "./EntityLockBadge";
import { matchClientWithPriority } from "@/lib/clientSearchUtils";
import ForceLockConfirmModal from "./ForceLockConfirmModal";

interface LinkAbonnementModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
  clientName: string;
  onAbonnementSelected?: (abo: AbonnementLine) => void;
  onAbonnementsSelected?: (abos: AbonnementLine[]) => void;
  alreadyLinkedIds?: string[];
  interventionParams?: {
    is_trsh?: boolean;
    beneficiaire_id?: string | null;
    vendeur_id?: string | null;
  };
  techniciens?: Array<{ id: string; nom?: string; prenom?: string; }>;
}

const EMPTY_ARRAY: any[] = [];

export default function LinkAbonnementModal({
  isOpen,
  onClose,
  clientId,
  clientName,
  onAbonnementSelected,
  onAbonnementsSelected,
  alreadyLinkedIds = EMPTY_ARRAY,
  interventionParams,
  techniciens = EMPTY_ARRAY
}: LinkAbonnementModalProps) {
  const [abonnements, setAbonnements] = useState<any[]>([]);
  const [selectedAboIds, setSelectedAboIds] = useState<Set<string>>(new Set());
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

  // 1. Fetch abonnements when modal opens or clientId changes
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setSelectedAboIds(new Set());
      setForcedLockIds(new Set());
      setPendingLockConfirm(null);
      setFilterCurrentClientOnly(!!clientId);
      loadAbonnements();
    }
  }, [isOpen, clientId]);

  // 2. Synchronize techniciens list without re-triggering loadAbonnements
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
    if (!id) return "Non défini";
    const allTechs = localTechs && localTechs.length > 0 ? localTechs : techniciens;
    const t = allTechs.find(x => x.id === id);
    return t ? (t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom) : "Inconnu";
  };

  const getAbonnementConflicts = (a: any) => {
    if (!interventionParams) return [];
    const diffs: { label: string; currentVal: string; itemVal: string }[] = [];

    // 1. TRSH
    const interIsTrsh = Boolean(interventionParams.is_trsh);
    const aboIsTrsh = Boolean(a.is_trsh);
    if (interIsTrsh !== aboIsTrsh) {
      diffs.push({
        label: "TRSH",
        currentVal: interIsTrsh ? "OUI" : "NON",
        itemVal: aboIsTrsh ? "OUI" : "NON"
      });
    }

    // 2. Bénéficiaire
    const aboBenefId = a.tech_revenu_id || null;
    const interBenefId = interventionParams.beneficiaire_id || null;
    if (aboBenefId && interBenefId !== aboBenefId) {
      diffs.push({
        label: "Bénéficiaire",
        currentVal: getTechName(interBenefId),
        itemVal: getTechName(aboBenefId)
      });
    }

    // 3. Vendeur
    const aboVendeurId = a.tech_action_id || null;
    const interVendeurId = interventionParams.vendeur_id || null;
    if (aboVendeurId && interVendeurId !== aboVendeurId) {
      diffs.push({
        label: "Vendeur",
        currentVal: getTechName(interVendeurId),
        itemVal: getTechName(aboVendeurId)
      });
    }

    return diffs;
  };

  const loadAbonnements = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("abonnements" as any)
        .select(`
          id,
          pack_id,
          slot_index,
          status_id,
          client_id,
          intervention_id,
          nom_abonnement,
          prix_client,
          is_gift,
          is_aligned,
          remise,
          is_trsh,
          tech_action_id,
          tech_revenu_id,
          date_deliver,
          created_at,
          abonnement_status:status_id (
            id,
            libelle,
            couleur
          ),
          packs (
            id,
            nom,
            date_creation,
            date_end
          ),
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
      const rawList = ((data as any[]) || []).filter(a => !a.intervention_id);

      // Sort strictly by pack date_creation descending (fallback to abonnement created_at)
      rawList.sort((a, b) => {
        const dateA = new Date(a.packs?.date_creation || a.created_at || 0).getTime();
        const dateB = new Date(b.packs?.date_creation || b.created_at || 0).getTime();
        return dateB - dateA;
      });

      setAbonnements(rawList);
    } catch (err: any) {
      console.error("Error loading abonnements for linking:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const calculateMonthsDuration = (startDateStr?: string | null, endDateStr?: string | null): number => {
    if (!endDateStr) return 12;
    const start = startDateStr ? new Date(startDateStr) : new Date();
    const end = new Date(endDateStr);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return 12;
    const diffTime = end.getTime() - start.getTime();
    if (diffTime <= 0) return 1;
    return Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24 * 30.4375)));
  };

  // Filtered abonnements
  const filteredAbonnements = abonnements.filter(a => {
    if (clientId && a.client_id !== clientId) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();

    const clientMatches = a.clients ? matchClientWithPriority(a.clients, q).matches : false;
    const packStr = (a.packs?.nom || a.nom_abonnement || "").toLowerCase();
    const statusStr = (a.abonnement_status?.libelle || "").toLowerCase();
    const slotStr = `slot ${a.slot_index || 0} #${a.slot_index || 0}`.toLowerCase();
    const aboIdStr = (a.id || "").toLowerCase();

    return (
      clientMatches ||
      packStr.includes(q) ||
      statusStr.includes(q) ||
      slotStr.includes(q) ||
      aboIdStr.includes(q)
    );
  });

  const mapToAbonnementLine = (a: any): AbonnementLine => {
    const packDateCreation = a.packs?.date_creation || a.created_at;
    const packDateEnd = a.packs?.date_end;
    const months = calculateMonthsDuration(packDateCreation, packDateEnd);

    return {
      id: a.id,
      pack_id: a.pack_id,
      pack_nom: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
      slot_index: a.slot_index || 0,
      status_id: a.status_id,
      status_libelle: a.abonnement_status?.libelle || "Abonnement",
      date_creation: packDateCreation,
      date_end: packDateEnd,
      duree_mois: months,
      nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
      prix_client: Number(a.prix_client) || 40,
      is_offert: !!a.is_gift,
      is_aligned: !!a.is_aligned,
      remise: Number(a.remise) || 0,
      is_trsh: !!a.is_trsh,
      vendeur_id: a.tech_action_id || null,
      beneficiaire_id: a.tech_revenu_id || null
    };
  };

  const toggleSelectAbo = (id: string) => {
    setSelectedAboIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleAttemptToggle = (a: any) => {
    if (alreadyLinkedIds.includes(a.id)) return;
    const itemLock = activeLocks[`abonnement:${a.id}`];
    const isLocked = Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());

    // If locked by someone else, not yet forced, and trying to select
    if (isLocked && !forcedLockIds.has(a.id) && !selectedAboIds.has(a.id)) {
      setPendingLockConfirm({
        id: a.id,
        name: a.nom_abonnement || a.packs?.nom || "Abonnement AntiVirus",
        lockedBy: itemLock.technicien_nom
      });
      return;
    }

    toggleSelectAbo(a.id);
  };

  const isAboSelectable = (a: any) => {
    return !alreadyLinkedIds.includes(a.id);
  };

  const selectableAbonnements = filteredAbonnements.filter(isAboSelectable);

  const handleSelectAll = () => {
    setSelectedAboIds(new Set(selectableAbonnements.map(a => a.id)));
    // Auto-authorize all locked items that were selected
    const lockedIds = selectableAbonnements
      .filter(a => {
        const itemLock = activeLocks[`abonnement:${a.id}`];
        return Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());
      })
      .map(a => a.id);
    if (lockedIds.length > 0) {
      setForcedLockIds(prev => {
        const next = new Set(prev);
        lockedIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  const handleDeselectAll = () => {
    setSelectedAboIds(new Set());
  };

  const handleConfirmSave = () => {
    const selectedLines = filteredAbonnements
      .filter(a => selectedAboIds.has(a.id))
      .map(mapToAbonnementLine);

    if (selectedLines.length === 0) return;

    if (onAbonnementsSelected) {
      onAbonnementsSelected(selectedLines);
    } else if (onAbonnementSelected) {
      selectedLines.forEach(line => onAbonnementSelected(line));
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-xl text-white shadow-lg shadow-cyan-900/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                Lier un Abonnement AntiVirus BDF Existant
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-950/60 text-cyan-400 border border-cyan-800/50">
                  Historique BDD
                </span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                Sélectionnez un abonnement de <strong className="text-cyan-300">{clientName || "ce client"}</strong> pour le rattacher à l'intervention
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-4 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Rechercher par pack, statut, slot, ID..."
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-[#8b949e] focus:outline-none focus:border-cyan-500 transition-all font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#8b949e] hover:text-white rounded cursor-pointer transition-colors"
                title="Effacer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {clientName && (
            <div className="flex items-center gap-1.5 px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs font-semibold text-cyan-300 shrink-0">
              <User className="w-3.5 h-3.5 text-cyan-400" />
              <span>{clientName}</span>
            </div>
          )}
        </div>

        {/* Selection Sub-bar */}
        <div className="px-4 py-2 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between text-xs text-[#8b949e] shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">{selectableAbonnements.length}</span> disponible(s)
            {selectedAboIds.size > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 text-[11px] font-bold">
                {selectedAboIds.size} sélectionné{selectedAboIds.size > 1 ? "s" : ""}
              </span>
            )}
          </div>
          {selectableAbonnements.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer transition-colors"
              >
                Tout cocher
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="text-[11px] text-[#8b949e] hover:text-white cursor-pointer transition-colors"
              >
                Tout décocher
              </button>
            </div>
          )}
        </div>

        {/* Abonnements List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="py-16 text-center text-[#8b949e] space-y-2">
              <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs">Chargement des abonnements du client...</p>
            </div>
          ) : filteredAbonnements.length === 0 ? (
            <div className="py-16 text-center text-[#8b949e] space-y-2">
              <Shield className="w-8 h-8 mx-auto text-[#8b949e]/40" />
              <p className="text-xs font-semibold">Aucun abonnement trouvé pour ce client.</p>
              <p className="text-[11px] text-[#8b949e]">
                Ce client n'a aucun abonnement AntiVirus en attente ou disponible dans la base de données.
              </p>
            </div>
          ) : (
            filteredAbonnements.map(a => {
              const isAlreadyLinkedToThisInter = alreadyLinkedIds.includes(a.id);
              const dateVal = a.packs?.date_creation || a.created_at;
              const formattedDate = dateVal
                ? new Date(dateVal).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                  })
                : "Date inconnue";

              const months = calculateMonthsDuration(a.packs?.date_creation || a.created_at, a.packs?.date_end);

              const clientDisplayName = a.clients
                ? `${a.clients.prenom || ""} ${a.clients.nom || ""}`.trim() + (a.clients.societe ? ` (${a.clients.societe})` : "")
                : "Client non spécifié";

              const packName = a.nom_abonnement || a.packs?.nom || "Pack AntiVirus";

              const conflicts = getAbonnementConflicts(a);
              const itemLock = activeLocks[`abonnement:${a.id}`];
              const isItemLockedByOther = Boolean(
                itemLock &&
                itemLock.technicien_nom &&
                itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase()
              );

              const rawEnd = a.packs?.date_end || a.date_end;
              const days = rawEnd
                ? Math.ceil((new Date(rawEnd).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
                : (months ? months * 30 : 365);
              const isExpired = days <= 0;
              const isSelected = selectedAboIds.has(a.id);
              const isClickable = !isAlreadyLinkedToThisInter;

              return (
                <div
                  key={a.id}
                  onClick={() => {
                    if (isClickable) {
                      handleAttemptToggle(a);
                    }
                  }}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-4 relative overflow-hidden select-none ${
                    isAlreadyLinkedToThisInter
                      ? "bg-cyan-950/20 border-cyan-900/40 opacity-70 cursor-not-allowed"
                      : isSelected
                      ? "border-cyan-500 bg-cyan-950/40 ring-2 ring-cyan-500/40 shadow-lg shadow-cyan-950/40 cursor-pointer"
                      : isItemLockedByOther
                      ? "bg-amber-950/15 border-amber-800/50 hover:border-amber-500/70 cursor-pointer"
                      : isExpired
                      ? "bg-[#161b22]/95 border-red-900/50 hover:border-red-500/60 shadow-inner cursor-pointer"
                      : "bg-[#0d1117] border-[#30363d] hover:border-cyan-500/50 hover:bg-[#161b22] cursor-pointer"
                  }`}
                >
                  {/* Effet rayé / hachuré pour abonnement à 0 jour ou moins */}
                  {isExpired && (
                    <div
                      className="absolute inset-0 pointer-events-none rounded-xl z-0"
                      style={{
                        background:
                          "repeating-linear-gradient(-45deg, rgba(239, 68, 68, 0.22) 0px, rgba(239, 68, 68, 0.22) 4px, transparent 4px, transparent 15px)"
                      }}
                      title="Abonnement arrivé à expiration"
                    />
                  )}

                  {/* Left info & checkbox */}
                  <div className="flex items-center gap-3 min-w-0 relative z-10">
                    {/* Checkbox button */}
                    <button
                      type="button"
                      disabled={!isClickable}
                      onClick={e => {
                        e.stopPropagation();
                        if (isClickable) {
                          handleAttemptToggle(a);
                        }
                      }}
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-all ${
                        !isClickable
                          ? "border-[#30363d] bg-[#161b22] opacity-40 cursor-not-allowed"
                          : isSelected
                          ? "bg-cyan-500 border-cyan-400 text-black shadow-sm cursor-pointer"
                          : isItemLockedByOther
                          ? "border-amber-500/60 bg-[#0d1117] hover:border-amber-400 cursor-pointer"
                          : "border-[#30363d] bg-[#0d1117] hover:border-cyan-500/60 cursor-pointer"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>

                    <div className={`p-2 rounded-lg shrink-0 border ${
                      isExpired
                        ? "bg-red-950/50 text-red-400 border-red-800/40"
                        : isSelected
                        ? "bg-cyan-600 text-white border-cyan-400"
                        : "bg-cyan-950/50 text-cyan-400 border-cyan-800/40"
                    }`}>
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white">
                          {packName}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-800/50 font-bold">
                          Slot #{a.slot_index || 0}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold border ${
                            isExpired
                              ? "bg-red-950/60 text-red-300 border-red-800/50"
                              : "bg-amber-950/60 text-amber-300 border-amber-800/50"
                          }`}
                          title={
                            isExpired
                              ? "Abonnement arrivé à expiration (0 jour restant)"
                              : `${days} jour(s) de validité restant(s) avant expiration`
                          }
                        >
                          {isExpired ? "Expiré (0 j)" : `${days} j restants`}
                        </span>
                        {a.abonnement_status && (
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full border font-semibold"
                            style={{
                              backgroundColor: `${a.abonnement_status.couleur || a.abonnement_status.color || "#0284c7"}20`,
                              borderColor: `${a.abonnement_status.couleur || a.abonnement_status.color || "#0284c7"}60`,
                              color: a.abonnement_status.couleur || a.abonnement_status.color || "#38bdf8"
                            }}
                          >
                            {a.abonnement_status.libelle}
                          </span>
                        )}
                        {a.is_gift && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/50 font-semibold">
                            Offert
                          </span>
                        )}

                        {/* Lock Badge if currently locked by another technician */}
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

                            {/* Floating Tooltip Encadré (Positioned below badge) */}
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
                                        <span className="px-1.5 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/40">{c.currentVal}</span>
                                        <span className="text-[#8b949e]">≠</span>
                                        <span className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 font-bold">{c.itemVal}</span>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-[#8b949e] leading-snug">
                                  Tous les paramètres (TRSH, Bénéficiaire, Vendeur) correspondent parfaitement à l'intervention.
                                </p>
                              )}
                              <div className="absolute -top-1 left-4 w-2 h-2 bg-[#161b22] border-t border-l border-[#30363d] rotate-45" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-[#8b949e] mt-1 flex-wrap">
                        <span className="flex items-center gap-1 text-gray-300">
                          <User className="w-3 h-3 text-[#8b949e]" />
                          {clientDisplayName}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#8b949e]" />
                          {formattedDate}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right actions */}
                  <div className="flex items-center gap-3 shrink-0 relative z-10">
                    <div className="text-right">
                      <div className="font-bold text-sm text-cyan-400 font-mono">
                        {a.is_gift ? "0.00 € (Offert)" : `${(Number(a.prix_client) || 40).toFixed(2)} € HT`}
                      </div>
                      <div className="text-[10px] text-[#8b949e]">
                        {a.intervention_id ? (
                          <span className="text-amber-400">Déjà rattaché</span>
                        ) : (
                          <span className="text-emerald-400">Non rattaché</span>
                        )}
                      </div>
                    </div>

                    {isAlreadyLinkedToThisInter ? (
                      <button
                        disabled
                        className="px-3 py-2 bg-[#21262d] text-[#8b949e] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-not-allowed border border-[#30363d]"
                      >
                        <Check className="w-3.5 h-3.5 text-cyan-400" />
                        Déjà lié
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleAttemptToggle(a);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-md ${
                          isSelected
                            ? "bg-cyan-600 text-white hover:bg-cyan-500 shadow-cyan-900/40 ring-1 ring-cyan-400"
                            : isItemLockedByOther
                            ? "bg-gradient-to-r from-amber-900/50 to-orange-950/60 text-amber-200 border border-amber-600/70 hover:border-amber-400 hover:text-white"
                            : "bg-[#21262d] text-white hover:bg-[#30363d] border border-[#30363d] hover:border-cyan-500/50"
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
                            <Link2 className="w-3.5 h-3.5 text-cyan-400" />
                            Sélectionner
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3 flex items-center justify-between text-xs text-[#8b949e] shrink-0">
          <div className="flex items-center gap-2">
            <span>{filteredAbonnements.length} abonnement(s) au total</span>
            {selectedAboIds.size > 0 && (
              <span className="text-cyan-400 font-semibold">• {selectedAboIds.size} sélectionné(s)</span>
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
              disabled={selectedAboIds.size === 0}
              onClick={handleConfirmSave}
              className={`px-5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg ${
                selectedAboIds.size > 0
                  ? "bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-900/40 cursor-pointer"
                  : "bg-[#21262d] text-[#8b949e] border border-[#30363d] cursor-not-allowed opacity-50"
              }`}
            >
              <Link2 className="w-4 h-4" />
              <span>Sauvegarder & lier ({selectedAboIds.size})</span>
            </button>
          </div>
        </div>

      </div>

      {/* Confirmation Modal to Force Concurrent Access */}
      <ForceLockConfirmModal
        isOpen={pendingLockConfirm !== null}
        onClose={() => setPendingLockConfirm(null)}
        itemTitle={pendingLockConfirm?.name || "Abonnement AntiVirus"}
        lockedByName={pendingLockConfirm?.lockedBy}
        entityTypeLabel="Cet abonnement"
        onConfirm={() => {
          if (pendingLockConfirm) {
            setForcedLockIds(prev => new Set(prev).add(pendingLockConfirm.id));
            toggleSelectAbo(pendingLockConfirm.id);
          }
        }}
      />
    </div>
  );
}
