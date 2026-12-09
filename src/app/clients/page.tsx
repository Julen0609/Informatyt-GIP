"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Users,
  Search,
  Plus,
  Trash2,
  GitMerge,
  RotateCcw,
  Mail,
  Phone,
  MapPin,
  Building,
  CheckCircle,
  X,
  Tag,
  ArrowUpDown,
  Laptop,
  Briefcase,
  AlertTriangle,
  Lock,
  Edit,
  Eye,
  Monitor,
  Cpu,
  QrCode,
  Copy
} from "lucide-react";
import { fetchCitiesByPostalCode, EUROPEAN_COUNTRIES } from "@/lib/geo";
import { ClientDetailsModal, ClientModalData, ClientTelephone } from "@/components/ClientDetailsModal";
import { CreateClientModal } from "@/components/CreateClientModal";
import { ClientMergeModal } from "@/components/ClientMergeModal";
import EquipementModal from "@/components/EquipementModal";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import ClientVCardQrModal from "@/components/ClientVCardQrModal";
import WhatsAppButton from "@/components/WhatsAppButton";
import PhoneLink from "@/components/PhoneLink";
import CopyButton from "@/components/CopyButton";
import { formatClientInfoForClipboard } from "@/lib/clientContactUtils";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import { formatPrenom } from "@/lib/stringUtils";
import { matchClientWithPriority, normalizeEnLienAvec } from "@/lib/clientSearchUtils";
import CustomSelect from "@/components/CustomSelect";
import { useDbHistory, dbHistoryManager } from "@/lib/history";
import {
  ArchiveClientCommand,
  RestoreClientCommand,
  DeleteClientCommand
} from "@/lib/clientCommands";
import { HistoryShortcuts, HistoryFloatingButtons } from "@/components/UndoRedoWidget";
import ClientGridSkeleton, { ClientCardSkeleton } from "@/components/ClientCardSkeleton";

interface ClientGroup {
  id: string;
  nom: string;
  couleur: string;
}

interface PointDeVente {
  id: string;
  nom: string;
}

interface ClientItem extends ClientModalData {
  created_at?: string;
  is_archived?: boolean | null;
}

export default function ClientsPage() {
  const router = useRouter();

  // Data states
  const PAGE_SIZE = 50;
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [clientGroups, setClientGroups] = useState<ClientGroup[]>([]);
  const [pointsDeVente, setPointsDeVente] = useState<PointDeVente[]>([]);
  const [catalogueGroups, setCatalogueGroups] = useState<{ id: string; nom: string; color?: string | null; is_default: boolean }[]>([]);
  const [interventionCounts, setInterventionCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalFilteredCount, setTotalFilteredCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [archivedCount, setArchivedCount] = useState(0);

  // Tab & Filters state
  const [viewTab, setViewTab] = useState<"active" | "archived">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterGroupId, setFilterGroupId] = useState("all");
  const [filterPdvId, setFilterPdvId] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "interventions" | "recent">("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Debounce search query to prevent hammering DB on keystrokes
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Modals state
  const [selectedClientForModal, setSelectedClientForModal] = useState<ClientModalData | null>(null);
  const [isClientDetailsModalOpen, setIsClientDetailsModalOpen] = useState(false);
  const [mergeSourceClient, setMergeSourceClient] = useState<ClientModalData | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [qrClient, setQrClient] = useState<ClientModalData | null>(null);

  // Equipement Modal state
  const [isEquipementModalOpen, setIsEquipementModalOpen] = useState(false);
  const [preselectedClientForEquipement, setPreselectedClientForEquipement] = useState<{ id: string; name: string } | null>(null);

  // Realtime Entity Locks
  const { activeLocks, currentTechEmail } = useEntityLock({
    entities: [],
    enabled: false
  });

  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    entityLabel: string;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  const handleOpenClientModal = (client: ClientModalData) => {
    const lk = activeLocks[`client:${client.id}`];
    if (lk && lk.technicien_nom) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: lk.technicien_nom,
        entityLabel: `La fiche client de ${(client.nom || "")} ${(client.prenom || "")}`.trim(),
        lockCreatedAt: lk.created_at || lk.last_activity_at || null,
        onConfirm: () => {
          setSelectedClientForModal(client);
          setIsClientDetailsModalOpen(true);
        }
      });
      return;
    }
    setSelectedClientForModal(client);
    setIsClientDetailsModalOpen(true);
  };

  // Notifications & Confirmations
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {}
  });

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const { undo, redo, canUndo, canRedo, pushExecuted } = useDbHistory();

  useEffect(() => {
    dbHistoryManager.setToastNotifier((msg, type) => showToast(msg, type === "error" ? "error" : "success"));
    return () => dbHistoryManager.setToastNotifier(null);
  }, []);

  // Memoized options for custom dropdowns
  const filterGroupOptions = useMemo(() => [
    { value: "all", label: "Tous les groupes" },
    { value: "none", label: "Sans groupe", color: "#64748b" },
    ...clientGroups.map(g => ({
      value: g.id,
      label: g.nom,
      color: g.couleur || "#3b82f6"
    }))
  ], [clientGroups]);

  const filterPdvOptions = useMemo(() => [
    { value: "all", label: "Tous les PDV" },
    ...pointsDeVente.map(pdv => ({
      value: pdv.id,
      label: pdv.nom
    }))
  ], [pointsDeVente]);

  const sortOptions = [
    { value: "name", label: "Nom / Société (Alphabétique)" },
    { value: "interventions", label: "Nombre d'interventions" },
    { value: "recent", label: "Date de création" }
  ];

  // 1. Initial Reference Data Load (groups, catalogue groups, points de vente, counts)
  const loadReferenceData = useCallback(async () => {
    try {
      const [
        { data: groupsData },
        { data: catGroupsData },
        { data: pdvData },
        { count: aCount },
        { count: arcCount }
      ] = await Promise.all([
        supabase.from("client_groups" as any).select("*").order("nom", { ascending: true }),
        supabase.from("catalogue_groupes" as any).select("*").order("nom", { ascending: true }),
        supabase.from("points_de_vente" as any).select("id, nom").order("nom", { ascending: true }),
        supabase.from("clients" as any).select("id", { count: "exact", head: true }).or("is_archived.is.null,is_archived.eq.false"),
        supabase.from("clients" as any).select("id", { count: "exact", head: true }).eq("is_archived", true)
      ]);
      setClientGroups((groupsData as any) || []);
      setCatalogueGroups((catGroupsData as any) || []);
      setPointsDeVente((pdvData as any) || []);
      setActiveCount(aCount ?? 0);
      setArchivedCount(arcCount ?? 0);
    } catch (e) {
      console.error("Error loading reference data:", e);
    }
  }, []);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  const isFetchingRef = useRef(false);
  const hasMoreRef = useRef(true);
  hasMoreRef.current = hasMore;
  const latestRequestIdRef = useRef(0);

  // 2. Fetch Clients by 50-item batches
  const fetchClientsBatch = useCallback(async (pageIndex: number, isReset: boolean = false) => {
    // Only drop if it is an infinite-scroll "load more" while another "load more" is already in flight.
    // NEVER block a reset (new search or filter change): subsequent searches must ALWAYS run!
    if (!isReset && isFetchingRef.current) return;
    isFetchingRef.current = true;

    const currentReqId = ++latestRequestIdRef.current;

    if (isReset) {
      setLoading(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const from = pageIndex * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let q = supabase
        .from("clients" as any)
        .select("*, telephones_client(*)", { count: "exact" });

      if (viewTab === "active") {
        q = q.or("is_archived.is.null,is_archived.eq.false");
      } else {
        q = q.eq("is_archived", true);
      }

      if (filterGroupId !== "all") {
        if (filterGroupId === "none") {
          q = q.is("group_id", null);
        } else {
          q = q.eq("group_id", filterGroupId);
        }
      }

      if (filterPdvId !== "all") {
        q = q.eq("point_de_vente_id", filterPdvId);
      }

      const cleanQuery = debouncedSearch.trim();
      if (cleanQuery) {
        q = q.or(`nom.ilike.%${cleanQuery}%,prenom.ilike.%${cleanQuery}%,societe.ilike.%${cleanQuery}%,email.ilike.%${cleanQuery}%,ville.ilike.%${cleanQuery}%,code_postal.ilike.%${cleanQuery}%,adresse.ilike.%${cleanQuery}%`);
      }

      if (sortBy === "name") {
        q = q.order("nom", { ascending: sortOrder === "asc", nullsFirst: false });
      } else if (sortBy === "recent") {
        q = q.order("created_at", { ascending: sortOrder === "asc", nullsFirst: false });
      } else {
        q = q.order("nom", { ascending: true, nullsFirst: false });
      }

      q = q.range(from, to);

      const { data, count, error } = await q;
      if (error) throw error;

      // Discard results if a newer search/filter has started while this request was in flight
      if (currentReqId !== latestRequestIdRef.current) {
        return;
      }

      const newClients: ClientItem[] = (data as any) || [];

      // Fetch intervention counts ONLY for this batch of 50
      if (newClients.length > 0) {
        const clientIds = newClients.map(c => c.id);
        const { data: countsData } = await supabase
          .from("interventions_sur_site" as any)
          .select("id, client_id")
          .in("client_id", clientIds);

        if (countsData && currentReqId === latestRequestIdRef.current) {
          setInterventionCounts(prev => {
            const nextMap = { ...prev };
            countsData.forEach((row: any) => {
              if (row.client_id) {
                nextMap[row.client_id] = (nextMap[row.client_id] || 0) + 1;
              }
            });
            return nextMap;
          });
        }
      }

      // Check again for newer request before applying state
      if (currentReqId !== latestRequestIdRef.current) {
        return;
      }

      const total = count ?? 0;
      setTotalFilteredCount(total);

      if (isReset) {
        setClients(newClients);
      } else {
        setClients(prev => {
          const seen = new Set(prev.map(c => c.id));
          const toAdd = newClients.filter(c => !seen.has(c.id));
          return [...prev, ...toAdd];
        });
      }

      setHasMore(newClients.length === PAGE_SIZE && (from + newClients.length) < total);
      setCurrentPage(pageIndex);
    } catch (err: any) {
      if (currentReqId === latestRequestIdRef.current) {
        console.error("Error loading clients batch:", err);
        showToast("Erreur lors du chargement des clients.", "error");
      }
    } finally {
      if (currentReqId === latestRequestIdRef.current) {
        setLoading(false);
        setIsLoadingMore(false);
        isFetchingRef.current = false;
      }
    }
  }, [viewTab, filterGroupId, filterPdvId, debouncedSearch, sortBy, sortOrder]);

  // Load first batch on filter / tab / sort / debouncedSearch change
  useEffect(() => {
    fetchClientsBatch(0, true);
  }, [viewTab, filterGroupId, filterPdvId, debouncedSearch, sortBy, sortOrder]);

  const loadData = useCallback(() => {
    fetchClientsBatch(0, true);
    loadReferenceData();
  }, [fetchClientsBatch, loadReferenceData]);

  // Load next batch
  const loadMore = useCallback(() => {
    if (isFetchingRef.current || !hasMoreRef.current) return;
    fetchClientsBatch(currentPage + 1, false);
  }, [currentPage, fetchClientsBatch]);

  // Observer targeting the 25th client of the current batch for early transparent prefetch
  const observerRef = useRef<IntersectionObserver | null>(null);
  const triggerIndex = clients.length >= 25 ? clients.length - 26 : -1;

  const triggerCardRef = useCallback((node: HTMLDivElement | null) => {
    if (loading || isLoadingMore || !hasMoreRef.current) return;
    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        loadMore();
      }
    }, {
      rootMargin: "300px" // Anticipates scroll so next batch is ready transparently
    });

    if (node) observerRef.current.observe(node);
  }, [loading, isLoadingMore, loadMore]);

  // Soft Delete (Archive)
  const handleArchiveClient = (client: ClientItem) => {
    const clientName = client.societe || [client.prenom, client.nom].filter(Boolean).join(" ") || "ce client";
    setDeleteConfirmModal({
      isOpen: true,
      title: "Archiver le client",
      message: `Voulez-vous masquer ${clientName} ? Il sera déplacé dans l'onglet "Clients Supprimés" et masqué des recherches sans perte d'historique.`,
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from("clients")
            .update({ is_archived: true } as any)
            .eq("id", client.id);

          if (error) throw error;
          pushExecuted(new ArchiveClientCommand(client.id, clientName, loadData));
          showToast(`Client ${clientName} archivé avec succès.`);
          loadData();
        } catch (err: any) {
          showToast(`Erreur : ${err.message}`, "error");
        }
      }
    });
  };

  // Restore Client
  const handleRestoreClient = async (client: ClientItem) => {
    const clientName = client.societe || [client.prenom, client.nom].filter(Boolean).join(" ") || "ce client";
    try {
      const { error } = await supabase
        .from("clients")
        .update({ is_archived: false } as any)
        .eq("id", client.id);

      if (error) throw error;
      pushExecuted(new RestoreClientCommand(client.id, clientName, loadData));
      showToast(`Client ${clientName} restauré avec succès !`);
      loadData();
    } catch (err: any) {
      showToast(`Erreur : ${err.message}`, "error");
    }
  };

  // Permanent Delete (only from Supprimés tab)
  const handlePermanentDeleteClient = (client: ClientItem) => {
    const clientName = client.societe || [client.prenom, client.nom].filter(Boolean).join(" ") || "ce client";
    setDeleteConfirmModal({
      isOpen: true,
      title: "Suppression définitive",
      message: `Attention : Êtes-vous sûr de vouloir supprimer définitivement ${clientName} ? Cette action est irréversible.`,
      onConfirm: async () => {
        try {
          const { error } = await supabase
            .from("clients")
            .delete()
            .eq("id", client.id);

          if (error) throw error;
          pushExecuted(new DeleteClientCommand(client, loadData));
          showToast(`Client ${clientName} supprimé définitivement.`);
          loadData();
        } catch (err: any) {
          showToast(`Erreur : ${err.message}`, "error");
        }
      }
    });
  };

  // Create Client Submit


  // Helper functions for names, initials and sorting
  const cleanString = (str?: string | null) => {
    if (!str) return "";
    return str.replace(/^[-_\s]+/, "").trim();
  };

  const getClientDisplayName = (client: ClientItem) => {
    const societe = cleanString(client.societe);
    const nom = cleanString(client.nom);
    const prenom = cleanString(client.prenom);

    if (societe) {
      return {
        title: societe,
        contact: nom || prenom ? `${nom.toUpperCase()} ${prenom}`.trim() : null,
        isCompany: true
      };
    }

    const fullName = `${nom.toUpperCase()} ${prenom}`.trim();
    return {
      title: fullName || "Client sans nom",
      contact: null,
      isCompany: false
    };
  };

  const getClientSortKey = (client: ClientItem) => {
    const societe = cleanString(client.societe);
    const nom = cleanString(client.nom);
    const prenom = cleanString(client.prenom);

    if (societe) {
      return societe.toLowerCase();
    }
    return `${nom.toUpperCase()} ${prenom}`.trim().toLowerCase();
  };

  const getClientInitials = (client: ClientItem) => {
    const societe = cleanString(client.societe);
    const nom = cleanString(client.nom);
    const prenom = cleanString(client.prenom);

    if (societe) {
      const parts = societe.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return societe.substring(0, 2).toUpperCase();
    }
    if (nom && prenom) {
      return `${nom[0]}${prenom[0]}`.toUpperCase();
    }
    if (nom) return nom.substring(0, 2).toUpperCase();
    return "CL";
  };


  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium flex items-center gap-2 animate-in slide-in-from-top-2 duration-200 ${
            notification.type === "success"
              ? "bg-emerald-950/90 border-emerald-500/50 text-emerald-200"
              : "bg-red-950/90 border-red-500/50 text-red-200"
          }`}
        >
          {notification.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 text-red-400" />}
          {notification.message}
        </div>
      )}

      {/* 1. MOBILE STREAMLINED HEADER (< md) */}
      <div className="block md:hidden space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-black text-white tracking-tight">Clients</h1>
          <span className="text-[11px] font-mono text-[#8b949e] bg-[#161b22] px-2.5 py-1 rounded-lg border border-[#30363d]">
            {totalFilteredCount} client(s)
          </span>
        </div>

        {/* Compact search bar + Add button on the exact same row */}
        <div className="sticky top-2 z-20 bg-[#0d1117]/95 backdrop-blur-md py-1 flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-3 w-4 h-4 text-[#8b949e]" />
            <input
              type="text"
              placeholder="Rechercher par nom, rue, société, tel..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#161b22] border border-[#30363d] rounded-xl pl-9 pr-8 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2.5 p-1 text-[#8b949e] hover:text-white rounded-lg cursor-pointer"
                title="Effacer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-blue-600/25 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Nouveau</span>
          </button>
        </div>
      </div>

      {/* 2. DESKTOP FULL HEADER & ADVANCED FILTERS (>= md) */}
      <div className="hidden md:block space-y-6">
        {/* TOP HEADER */}
        <div className="flex justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight">Gestion des Clients</h1>
            <p className="text-sm text-[#8b949e] mt-1">Consultez, ajoutez ou supprimez des clients du système</p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPreselectedClientForEquipement(null);
                setIsEquipementModalOpen(true);
              }}
              className="bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white border border-[#30363d] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <Cpu className="w-4 h-4" />
              <span>Nouvel Équipement</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nouveau Client
            </button>
          </div>
        </div>

        {/* VIEW TABS: Clients Actifs vs Clients Supprimés */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewTab("active")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewTab === "active"
                ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                : "bg-[#161b22] text-[#8b949e] hover:text-white border border-[#30363d]"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Clients Actifs ({activeCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewTab("archived")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewTab === "archived"
                ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                : "bg-[#161b22] text-[#8b949e] hover:text-white border border-[#30363d]"
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>Clients Supprimés ({archivedCount})</span>
          </button>
        </div>

        {/* FILTER BAR CONTAINER (STICKY) */}
        <div className="sticky top-4 z-20 bg-[#161b22]/95 backdrop-blur-md border border-[#30363d] p-5 rounded-2xl shadow-xl space-y-4">
          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#8b949e]" />
            <input
              type="text"
              placeholder="Rechercher par nom, prénom, société, rue, email, ville, téléphone (+33 / 06)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-3 text-[#8b949e] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filters and sorting row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              {/* Group Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-medium">Groupe :</span>
                <CustomSelect
                  value={filterGroupId}
                  options={filterGroupOptions}
                  onChange={(val) => setFilterGroupId(val)}
                  className="min-w-[170px]"
                  buttonClassName="bg-[#0d1117] py-1.5"
                />
              </div>

              {/* PDV Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-medium">Point de vente :</span>
                <CustomSelect
                  value={filterPdvId}
                  options={filterPdvOptions}
                  onChange={(val) => setFilterPdvId(val)}
                  className="min-w-[160px]"
                  buttonClassName="bg-[#0d1117] py-1.5"
                />
              </div>
            </div>

            {/* Sort selection */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8b949e] font-medium">Trier par :</span>
                <CustomSelect
                  value={sortBy}
                  options={sortOptions}
                  onChange={(val) => setSortBy(val as any)}
                  className="min-w-[210px]"
                  buttonClassName="bg-[#0d1117] py-1.5"
                />
              </div>

              <button
                type="button"
                onClick={() => setSortOrder(prev => prev === "asc" ? "desc" : "asc")}
                className="flex items-center gap-1 bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] px-3 py-1.5 rounded-xl text-xs text-white font-medium transition-colors cursor-pointer"
                title="Inverser l'ordre de tri"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-blue-400" />
                <span>{sortOrder === "asc" ? "A - Z" : "Z - A"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* CLIENT CARDS GRID */}
      {loading ? (
        <ClientGridSkeleton count={6} />
      ) : clients.length === 0 ? (
        <div className="bg-[#161b22] border border-dashed border-[#30363d] rounded-2xl p-12 text-center space-y-2">
          <Users className="w-8 h-8 text-[#8b949e] mx-auto opacity-50" />
          <div className="text-white font-bold text-sm">Aucun client trouvé</div>
          <p className="text-xs text-[#8b949e]">
            {viewTab === "active"
              ? "Aucun client actif ne correspond à vos filtres actuels."
              : "Aucun client supprimé / archivé dans le système."}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {clients.map((client, idx) => {
              const group = clientGroups.find(g => g.id === client.group_id);
              const groupColor = group?.couleur || (client.group_id ? "#3b82f6" : "#64748b");
              const groupName = group?.nom || (client.group_id ? "Groupe" : "Sans groupe");
              const catGroup = catalogueGroups.find(g => g.id === client.catalogue_group_id);
              const interCount = interventionCounts[client.id] || 0;
              const display = getClientDisplayName(client);
              const initials = getClientInitials(client);
              const fullAddress = [client.adresse, client.code_postal, client.ville].filter(Boolean).join(", ");
              const primaryPhone = (client.telephones_client && client.telephones_client.length > 0)
                ? client.telephones_client[0].numero
                : (client.phone || "");

              const isTrigger = idx === triggerIndex;
              const colIndex = idx % 3;
              const staggerDelay = colIndex * 85;

              return (
                <div
                  key={client.id}
                  ref={isTrigger ? triggerCardRef : undefined}
                  onClick={() => router.push(`/clients/${client.id}`)}
                  className="animate-client-card-enter bg-[#161b22] border border-[#30363d] hover:border-blue-500/60 hover:bg-[#1c2128] rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4 transition-all duration-150 relative group/card cursor-pointer"
                  style={{ animationDelay: `${staggerDelay}ms` }}
                >
                {/* Header Row: Badges */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Group badge */}
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={{
                        backgroundColor: `${groupColor}15`,
                        color: groupColor,
                        border: `1px solid ${groupColor}35`
                      }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: groupColor }} />
                      {groupName}
                    </span>

                    {/* Catalogue Group badge if assigned */}
                    {catGroup && (
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{
                          backgroundColor: `${catGroup.color || "#3b82f6"}15`,
                          color: catGroup.color || "#3b82f6",
                          border: `1px solid ${catGroup.color || "#3b82f6"}35`
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: catGroup.color || "#3b82f6" }} />
                        {catGroup.nom}
                      </span>
                    )}

                    {/* Lock badge if client is being edited */}
                    <EntityLockBadge lock={activeLocks[`client:${client.id}`]} />
                  </div>

                  {/* Interventions badge */}
                  <span className="inline-flex items-center gap-1 bg-blue-950/40 border border-blue-600/30 text-blue-300 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                    <Briefcase className="w-3 h-3 text-blue-400" />
                    <span>{interCount} intervention{interCount > 1 ? "s" : ""}</span>
                  </span>
                </div>

                {/* Middle Row: Avatar, Info, Actions */}
                <div className="flex items-start justify-between gap-3">
                  {/* Avatar + Main Details */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {/* Circle Avatar */}
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 transition-transform group-hover/card:scale-105 font-bold text-xs shadow-inner"
                      style={{
                        backgroundColor: `${groupColor}18`,
                        border: `2px solid ${groupColor}`,
                        color: groupColor
                      }}
                    >
                      {initials}
                    </div>

                    {/* Text Details */}
                    <div className="space-y-1 min-w-0 flex-1">
                      <h3
                        className="font-black text-white text-sm group-hover/card:text-blue-400 transition-colors line-clamp-1 tracking-tight"
                        title={display.title}
                      >
                        {display.title}
                      </h3>

                      {display.contact && (
                        <div className="text-[11px] text-blue-300 font-medium flex items-center gap-1 truncate">
                          <span className="text-[#8b949e]">Contact :</span>
                          <span className="truncate">{display.contact}</span>
                        </div>
                      )}

                      {/* En lien avec tags */}
                      {normalizeEnLienAvec(client.en_lien_avec).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <Tag className="w-3 h-3 text-blue-400 shrink-0" />
                          {normalizeEnLienAvec(client.en_lien_avec).slice(0, 2).map((t, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] px-1.5 py-0.2 rounded bg-blue-950/40 border border-blue-800/40 text-blue-300 font-medium"
                            >
                              {t}
                            </span>
                          ))}
                          {normalizeEnLienAvec(client.en_lien_avec).length > 2 && (
                            <span className="text-[9px] text-[#8b949e]">
                              +{normalizeEnLienAvec(client.en_lien_avec).length - 2}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Contact information rows */}
                      <div className="pt-1 space-y-1">
                        {/* Phone */}
                        <div className="flex items-center justify-between gap-1 text-[11px] min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <Phone className={`w-3.5 h-3.5 flex-shrink-0 ${primaryPhone ? "text-emerald-400" : "text-[#6e7681]"}`} />
                            {primaryPhone ? (
                              <div className="flex items-center gap-1.5 min-w-0" onClick={(e) => e.stopPropagation()}>
                                <PhoneLink
                                  phone={primaryPhone}
                                  className="font-mono text-emerald-300 hover:text-emerald-200 hover:underline font-medium truncate"
                                />
                                {client.telephones_client && client.telephones_client.length > 1 && (
                                  <span className="text-[9px] bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 px-1 py-0.2 rounded-full font-sans shrink-0">
                                    +{client.telephones_client.length - 1}
                                  </span>
                                )}
                                <WhatsAppButton phone={primaryPhone} size="icon-only" />
                              </div>
                            ) : (
                              <span className="text-[#6e7681] italic">Téléphone non renseigné</span>
                            )}
                          </div>
                          {primaryPhone && <CopyButton value={primaryPhone} title="Copier le téléphone" iconSize={12} />}
                        </div>

                        {/* Email */}
                        <div className="flex items-center justify-between gap-1 text-[11px] min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <Mail className={`w-3.5 h-3.5 flex-shrink-0 ${client.email ? "text-blue-400" : "text-[#6e7681]"}`} />
                            {client.email ? (
                              <span className="text-[#8b949e] group-hover/card:text-white transition-colors truncate" title={client.email}>
                                {client.email}
                              </span>
                            ) : (
                              <span className="text-[#6e7681] italic">Email non renseigné</span>
                            )}
                          </div>
                          {client.email && <CopyButton value={client.email} title="Copier l'email" iconSize={12} />}
                        </div>

                        {/* Address / City */}
                        <div className="flex items-center justify-between gap-1 text-[11px] min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <MapPin className={`w-3.5 h-3.5 flex-shrink-0 ${fullAddress ? "text-amber-400" : "text-[#6e7681]"}`} />
                            {fullAddress ? (
                              <span className="text-[#8b949e] group-hover/card:text-white transition-colors truncate" title={fullAddress}>
                                {fullAddress}
                              </span>
                            ) : (
                              <span className="text-[#6e7681] italic">Adresse non renseignée</span>
                            )}
                          </div>
                          {fullAddress && <CopyButton value={fullAddress} title="Copier l'adresse" iconSize={12} />}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Quick Action buttons */}
                  <div className="flex flex-col gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    {viewTab === "active" ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQrClient(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-purple-400 hover:bg-purple-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Afficher le QR code contact vCard"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreselectedClientForEquipement({
                              id: client.id,
                              name: display.contact ? `${display.title} (${display.contact})` : display.title
                            });
                            setIsEquipementModalOpen(true);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-cyan-400 hover:bg-cyan-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Ajouter un équipement pour ce client"
                        >
                          <Cpu className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenClientModal(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-amber-400 hover:bg-amber-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Modifier la fiche client (modale)"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <Link
                          href={`/clients/${client.id}`}
                          className="p-1.5 text-[#8b949e] hover:text-blue-400 hover:bg-blue-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Consulter la fiche client complète"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMergeSourceClient(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-indigo-400 hover:bg-indigo-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Fusionner avec un autre client"
                        >
                          <GitMerge className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleArchiveClient(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Supprimer / Archiver le client"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRestoreClient(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-emerald-400 hover:bg-emerald-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Restaurer le client"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePermanentDeleteClient(client);
                          }}
                          className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/60 rounded-lg transition-colors cursor-pointer"
                          title="Supprimer définitivement"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Bottom Row: View All Interventions Button */}
                <div className="pt-2 border-t border-[#30363d]/50" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/interventions?clientId=${client.id}&clientName=${encodeURIComponent(display.title)}`);
                    }}
                    className="w-full bg-[#0d1117] hover:bg-blue-600/20 hover:border-blue-500/60 border border-[#30363d] text-blue-400 hover:text-blue-300 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Voir toutes les interventions</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

          {/* Loading indicator for next batch */}
          {isLoadingMore && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pt-2">
              <ClientCardSkeleton />
              <ClientCardSkeleton />
              <ClientCardSkeleton />
            </div>
          )}

          {/* End of list confirmation */}
          {!hasMore && clients.length >= PAGE_SIZE && (
            <div className="text-center py-6 text-xs text-[#8b949e] font-mono">
              Tous les clients ont été chargés ({clients.length} affichés sur {totalFilteredCount})
            </div>
          )}
        </div>
      )}

      {/* CLIENT DETAILS MODAL */}
      {isClientDetailsModalOpen && selectedClientForModal && (
        <ClientDetailsModal
          client={selectedClientForModal}
          isOpen={isClientDetailsModalOpen}
          onClose={() => {
            setIsClientDetailsModalOpen(false);
            setSelectedClientForModal(null);
          }}
          onClientUpdated={() => {
            loadData();
          }}
          onClientDeleted={() => {
            loadData();
          }}
          allClients={clients}
        />
      )}

      {/* CLIENT MERGE MODAL */}
      {mergeSourceClient && (
        <ClientMergeModal
          sourceClient={mergeSourceClient}
          allClients={clients}
          onClose={() => setMergeSourceClient(null)}
          onSuccess={() => {
            showToast("Client fusionné avec succès !");
            setMergeSourceClient(null);
            loadData();
          }}
        />
      )}

      {/* CREATE CLIENT MODAL (ISOLATED & HIGH PERFORMANCE) */}
      <CreateClientModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onClientCreated={() => loadData()}
        onReload={loadData}
        clientGroups={clientGroups}
        catalogueGroups={catalogueGroups}
        pointsDeVente={pointsDeVente}
        showToast={showToast}
      />

      {/* CONFIRMATION MODAL */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white">{deleteConfirmModal.title}</h3>
            <p className="text-xs text-[#8b949e] leading-relaxed">{deleteConfirmModal.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteConfirmModal.onConfirm();
                  setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }));
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOCK CONFIRMATION MODAL */}
      {lockConfirmData && (
        <LockConfirmationModal
          isOpen={lockConfirmData.isOpen}
          onClose={() => setLockConfirmData(null)}
          onConfirm={lockConfirmData.onConfirm}
          lockedByEmail={lockConfirmData.lockedByEmail}
          entityLabel={lockConfirmData.entityLabel}
          lockCreatedAt={lockConfirmData.lockCreatedAt}
          title="Fiche client en cours de modification"
        />
      )}

      {/* EQUIPEMENT MODAL */}
      <EquipementModal
        isOpen={isEquipementModalOpen}
        onClose={() => {
          setIsEquipementModalOpen(false);
          setPreselectedClientForEquipement(null);
        }}
        preselectedClientId={preselectedClientForEquipement?.id}
        preselectedClientName={preselectedClientForEquipement?.name}
        onSaved={() => {
          showToast("Équipement créé avec succès !");
        }}
      />

      {/* CLIENT VCARD QR MODAL */}
      <ClientVCardQrModal
        isOpen={Boolean(qrClient)}
        onClose={() => setQrClient(null)}
        client={qrClient}
      />

      {/* Undo/Redo (CTRL+Z / CTRL+Y) on Client Operations */}
      <HistoryShortcuts
        undo={undo}
        redo={redo}
        enabled={
          !isClientDetailsModalOpen &&
          !mergeSourceClient &&
          !showCreateModal &&
          !qrClient &&
          !isEquipementModalOpen &&
          !deleteConfirmModal.isOpen &&
          !lockConfirmData?.isOpen
        }
      />
      {!isClientDetailsModalOpen &&
        !mergeSourceClient &&
        !showCreateModal &&
        !qrClient &&
        !isEquipementModalOpen &&
        !deleteConfirmModal.isOpen &&
        !lockConfirmData?.isOpen && (
          <HistoryFloatingButtons
            undo={undo}
            redo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
          />
        )}
    </div>
  );
}
