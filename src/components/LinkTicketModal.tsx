"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Ticket, X, Search, Link2, Check, Clock, User, Filter, AlertCircle, AlertTriangle, Lock, Unlock } from "lucide-react";
import { TicketLine } from "./InterventionEditor";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "./EntityLockBadge";
import { matchClientWithPriority } from "@/lib/clientSearchUtils";
import ForceLockConfirmModal from "./ForceLockConfirmModal";

interface LinkTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
  clientName: string;
  onTicketSelected?: (ticket: TicketLine) => void;
  onTicketsSelected?: (tickets: TicketLine[]) => void;
  alreadyLinkedIds?: string[];
  interventionParams?: {
    is_trsh?: boolean;
    beneficiaire_id?: string | null;
    vendeur_id?: string | null;
  };
  techniciens?: Array<{ id: string; nom?: string; prenom?: string; }>;
}

const EMPTY_ARRAY: any[] = [];

export default function LinkTicketModal({
  isOpen,
  onClose,
  clientId,
  clientName,
  onTicketSelected,
  onTicketsSelected,
  alreadyLinkedIds = EMPTY_ARRAY,
  interventionParams,
  techniciens = EMPTY_ARRAY
}: LinkTicketModalProps) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicketIds, setSelectedTicketIds] = useState<Set<string>>(new Set());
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

  // 1. Fetch tickets when modal opens or clientId changes
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setSelectedTicketIds(new Set());
      setForcedLockIds(new Set());
      setPendingLockConfirm(null);
      setFilterCurrentClientOnly(!!clientId);
      loadTickets();
    }
  }, [isOpen, clientId]);

  // 2. Synchronize techniciens list without re-triggering loadTickets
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

  const getTicketConflicts = (t: any) => {
    if (!interventionParams) return [];
    const diffs: { label: string; currentVal: string; itemVal: string }[] = [];

    // 1. TRSH
    const interIsTrsh = Boolean(interventionParams.is_trsh);
    const ticketIsTrsh = Boolean(t.is_trsh);
    if (interIsTrsh !== ticketIsTrsh) {
      diffs.push({
        label: "TRSH",
        currentVal: interIsTrsh ? "OUI" : "NON",
        itemVal: ticketIsTrsh ? "OUI" : "NON"
      });
    }

    // 2. Bénéficiaire
    const ticketBenefId = t.tech_beneficiaire_id || null;
    const interBenefId = interventionParams.beneficiaire_id || null;
    if (ticketBenefId && interBenefId !== ticketBenefId) {
      diffs.push({
        label: "Bénéficiaire",
        currentVal: getTechName(interBenefId),
        itemVal: getTechName(ticketBenefId)
      });
    }

    // 3. Vendeur
    const ticketVendeurId = t.tech_vendeur_id || null;
    const interVendeurId = interventionParams.vendeur_id || null;
    if (ticketVendeurId && interVendeurId !== ticketVendeurId) {
      diffs.push({
        label: "Vendeur",
        currentVal: getTechName(interVendeurId),
        itemVal: getTechName(ticketVendeurId)
      });
    }

    return diffs;
  };

  const loadTickets = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("magic_tickets" as any)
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
        const dateA = new Date(a.date_achat || a.created_at || 0).getTime();
        const dateB = new Date(b.date_achat || b.created_at || 0).getTime();
        return dateB - dateA;
      });
      setTickets(rawList);
    } catch (err) {
      console.error("Error loading magic tickets:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredTickets = tickets.filter(t => {
    if (filterCurrentClientOnly && clientId && t.client_id !== clientId) {
      return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const clientMatches = t.clients ? matchClientWithPriority(t.clients, q).matches : false;
    const ticketDesc = (t.description || "").toLowerCase();
    const ticketNom = (t.nom || "").toLowerCase();
    return (
      clientMatches ||
      ticketDesc.includes(q) ||
      ticketNom.includes(q) ||
      t.id.toLowerCase().includes(q)
    );
  });

  const mapToTicketLine = (t: any): TicketLine => {
    const defaultMins = Number(t.minutes_achetees) || 60;
    const defaultPrix = Number(t.prix) || defaultMins;
    return {
      id: t.id,
      nom: t.nom || t.description || `Ticket ${defaultMins} min`,
      minutes: defaultMins,
      prix_ht: defaultPrix,
      is_offert: !!t.is_offert,
      is_aligned: t.is_aligned !== undefined && t.is_aligned !== null ? !!t.is_aligned : true,
      remise: Number(t.remise) || 0,
      is_trsh: !!t.is_trsh,
      vendeur_id: t.tech_vendeur_id || null,
      beneficiaire_id: t.tech_beneficiaire_id || null,
      date_ticket: t.date_achat || t.created_at || null
    };
  };

  const toggleSelectTicket = (id: string) => {
    setSelectedTicketIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleAttemptToggle = (t: any) => {
    if (alreadyLinkedIds.includes(t.id)) return;
    const itemLock = activeLocks[`ticket:${t.id}`] || activeLocks[`magic_ticket:${t.id}`];
    const isLocked = Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());

    // If locked by someone else, not yet forced, and trying to select
    if (isLocked && !forcedLockIds.has(t.id) && !selectedTicketIds.has(t.id)) {
      setPendingLockConfirm({
        id: t.id,
        name: t.nom || t.description || "Ticket",
        lockedBy: itemLock.technicien_nom
      });
      return;
    }

    toggleSelectTicket(t.id);
  };

  const isTicketSelectable = (t: any) => {
    return !alreadyLinkedIds.includes(t.id);
  };

  const selectableTickets = filteredTickets.filter(isTicketSelectable);

  const handleSelectAll = () => {
    setSelectedTicketIds(new Set(selectableTickets.map(t => t.id)));
    // Auto-authorize all locked items that were selected
    const lockedIds = selectableTickets
      .filter(t => {
        const itemLock = activeLocks[`ticket:${t.id}`] || activeLocks[`magic_ticket:${t.id}`];
        return Boolean(itemLock && itemLock.technicien_nom && itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase());
      })
      .map(t => t.id);
    if (lockedIds.length > 0) {
      setForcedLockIds(prev => {
        const next = new Set(prev);
        lockedIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  const handleDeselectAll = () => {
    setSelectedTicketIds(new Set());
  };

  const handleConfirmSave = () => {
    const selectedLines = filteredTickets
      .filter(t => selectedTicketIds.has(t.id))
      .map(mapToTicketLine);

    if (selectedLines.length === 0) return;

    if (onTicketsSelected) {
      onTicketsSelected(selectedLines);
    } else if (onTicketSelected) {
      selectedLines.forEach(line => onTicketSelected(line));
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-950/60 text-purple-400 border border-purple-800/60">
              <Ticket className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>Lier un Ticket existant</span>
              </h3>
              <p className="text-xs text-[#8b949e] mt-0.5">
                Sélectionnez un ticket déjà créé pour le rattacher à cette intervention.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters & Search */}
        <div className="p-4 bg-[#161b22] border-b border-[#30363d] space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8b949e] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher par client, description, ID..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 transition-all placeholder-[#8b949e]"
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

            {clientId && (
              <button
                type="button"
                onClick={() => setFilterCurrentClientOnly(prev => !prev)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all border shrink-0 cursor-pointer ${
                  filterCurrentClientOnly
                    ? "bg-purple-950/70 border-purple-800/80 text-purple-300 shadow-sm"
                    : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Client actuel ({clientName || "Sélectionné"})</span>
                {filterCurrentClientOnly && <Check className="w-3.5 h-3.5 text-purple-400" />}
              </button>
            )}
          </div>
        </div>

        {/* Selection Sub-bar */}
        <div className="px-4 py-2 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between text-xs text-[#8b949e] shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">{selectableTickets.length}</span> disponible(s)
            {selectedTicketIds.size > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-800 text-[11px] font-bold">
                {selectedTicketIds.size} sélectionné{selectedTicketIds.size > 1 ? "s" : ""}
              </span>
            )}
          </div>
          {selectableTickets.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] text-purple-400 hover:text-purple-300 font-semibold cursor-pointer transition-colors"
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

        {/* List of Tickets */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center text-xs text-[#8b949e]">
              <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Chargement des tickets disponibles...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8b949e] bg-[#0d1117] rounded-xl border border-dashed border-[#30363d]">
              <Ticket className="w-8 h-8 mx-auto text-[#8b949e]/50 mb-2" />
              <p className="font-semibold text-gray-300">Aucun ticket disponible trouvé.</p>
              <p className="text-[11px] text-[#8b949e] mt-1">
                {filterCurrentClientOnly
                  ? "Ce client n'a aucun ticket non rattaché en attente."
                  : "Aucun ticket orphelin ne correspond à vos filtres."}
              </p>
            </div>
          ) : (
            filteredTickets.map(t => {
              const isAlreadyLinkedToThisInter = alreadyLinkedIds.includes(t.id);
              const formattedDate = t.date_achat
                ? new Date(t.date_achat).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                  })
                : "Date inconnue";

              const clientDisplayName = t.clients
                ? `${t.clients.prenom || ""} ${t.clients.nom || ""}`.trim() + (t.clients.societe ? ` (${t.clients.societe})` : "")
                : "Client non spécifié";

              const conflicts = getTicketConflicts(t);
              const itemLock = activeLocks[`ticket:${t.id}`] || activeLocks[`magic_ticket:${t.id}`];
              const isItemLockedByOther = Boolean(
                itemLock &&
                itemLock.technicien_nom &&
                itemLock.technicien_nom.toLowerCase() !== currentTechEmail.toLowerCase()
              );

              const isSelected = selectedTicketIds.has(t.id);
              const isClickable = !isAlreadyLinkedToThisInter;

              return (
                <div
                  key={t.id}
                  onClick={() => {
                    if (isClickable) {
                      handleAttemptToggle(t);
                    }
                  }}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-4 select-none ${
                    isAlreadyLinkedToThisInter
                      ? "bg-purple-950/20 border-purple-900/40 opacity-70 cursor-not-allowed"
                      : isSelected
                      ? "border-purple-500 bg-purple-950/40 ring-2 ring-purple-500/40 shadow-lg shadow-purple-950/40 cursor-pointer"
                      : isItemLockedByOther
                      ? "bg-amber-950/15 border-amber-800/50 hover:border-amber-500/70 cursor-pointer"
                      : "bg-[#0d1117] border-[#30363d] hover:border-purple-500/50 hover:bg-[#161b22] cursor-pointer"
                  }`}
                >
                  {/* Left info & checkbox */}
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Checkbox button */}
                    <button
                      type="button"
                      disabled={!isClickable}
                      onClick={e => {
                        e.stopPropagation();
                        if (isClickable) {
                          handleAttemptToggle(t);
                        }
                      }}
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-all ${
                        !isClickable
                          ? "border-[#30363d] bg-[#161b22] opacity-40 cursor-not-allowed"
                          : isSelected
                          ? "bg-purple-500 border-purple-400 text-white shadow-sm cursor-pointer"
                          : isItemLockedByOther
                          ? "border-amber-500/60 bg-[#0d1117] hover:border-amber-400 cursor-pointer"
                          : "border-[#30363d] bg-[#0d1117] hover:border-purple-500/60 cursor-pointer"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>

                    <div className={`p-2 rounded-lg shrink-0 border ${
                      isSelected
                        ? "bg-purple-600 text-white border-purple-400"
                        : "bg-purple-950/50 text-purple-400 border-purple-800/40"
                    }`}>
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white">
                          Ticket {t.minutes_achetees || 60} min
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#21262d] text-[#8b949e] border border-[#30363d]">
                          #{t.id.substring(0, 8)}
                        </span>
                        {t.is_paid ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-800/50 font-semibold">
                            Payé
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-400 border border-amber-800/50 font-semibold">
                            Non payé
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
                        <span>{formattedDate}</span>
                        {t.minutes_restantes !== null && t.minutes_restantes !== undefined && (
                          <>
                            <span>•</span>
                            <span className="text-purple-300 font-semibold">
                              Solde: {t.minutes_restantes} / {t.minutes_achetees} min
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right actions */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-sm text-purple-400 font-mono">
                        {(Number(t.prix) || Number(t.minutes_achetees) || 60).toFixed(2)} € HT
                      </div>
                      <div className="text-[10px] text-[#8b949e]">
                        {t.intervention_id ? (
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
                        <Check className="w-3.5 h-3.5 text-purple-400" />
                        Déjà lié
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleAttemptToggle(t);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-md ${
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
            <span>{filteredTickets.length} ticket(s) au total</span>
            {selectedTicketIds.size > 0 && (
              <span className="text-purple-400 font-semibold">• {selectedTicketIds.size} sélectionné(s)</span>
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
              disabled={selectedTicketIds.size === 0}
              onClick={handleConfirmSave}
              className={`px-5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg ${
                selectedTicketIds.size > 0
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-900/40 cursor-pointer"
                  : "bg-[#21262d] text-[#8b949e] border border-[#30363d] cursor-not-allowed opacity-50"
              }`}
            >
              <Link2 className="w-4 h-4" />
              <span>Sauvegarder & lier ({selectedTicketIds.size})</span>
            </button>
          </div>
        </div>

      </div>

      {/* Confirmation Modal to Force Concurrent Access */}
      <ForceLockConfirmModal
        isOpen={pendingLockConfirm !== null}
        onClose={() => setPendingLockConfirm(null)}
        itemTitle={pendingLockConfirm?.name || "Ticket"}
        lockedByName={pendingLockConfirm?.lockedBy}
        entityTypeLabel="Ce ticket"
        onConfirm={() => {
          if (pendingLockConfirm) {
            setForcedLockIds(prev => new Set(prev).add(pendingLockConfirm.id));
            toggleSelectTicket(pendingLockConfirm.id);
          }
        }}
      />
    </div>
  );
}
