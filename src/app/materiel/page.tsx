"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Plus,
  Search,
  CheckCircle,
  Laptop,
  ShieldCheck,
  Tag,
  Building,
  ArrowRight,
  User,
  GitMerge,
  Trash2,
  Edit,
  Eye,
  ExternalLink,
  QrCode,
  Lock,
  X,
  Monitor,
  Cpu,
  ChevronDown,
  ChevronRight,
  Filter,
  Users,
  Calendar,
  FileText,
  AlertCircle,
  Layers,
  Edit2
} from "lucide-react";
import CreateMaterielModal from "@/components/CreateMaterielModal";
import { MaterialMergeModal } from "@/components/MaterialMergeModal";
import MaterialQrModal from "@/components/MaterialQrModal";
import NetbiosLogo from "@/components/NetbiosLogo";
import MaterielGridSkeleton from "@/components/MaterielGridSkeleton";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import EquipementModal from "@/components/EquipementModal";
import EquipementQrModal from "@/components/EquipementQrModal";
import { Equipement, EquipementEtat, ETAT_CONFIG, COMMON_EQUIPEMENT_TYPES } from "@/types/equipement";
import { formatParisDate } from "@/lib/dateUtils";
import { useDbHistory, dbHistoryManager } from "@/lib/history";
import {
  DeleteMaterielCommand,
  DeleteEquipementCommand
} from "@/lib/materielCommands";
import { HistoryShortcuts, HistoryFloatingButtons } from "@/components/UndoRedoWidget";
import { matchClientWithPriority } from "@/lib/clientSearchUtils";

interface Client {
  id: string;
  nom: string;
  prenom: string;
  telephone: string | null;
  societe?: string | null;
  en_lien_avec?: any;
}

interface Materiel {
  id: string;
  reference: string;
  navigateur_utilise: string | null;
  authenticator: boolean;
  notes: string | null;
  client_id: string | null;
  modele: string | null;
  marque: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  numero_serie?: string | null;
  created_at?: string | null;
  clients?: Client;
}

export default function MaterielPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);

  // Active Main Tab: "appareils" (PCs, Laptops, 2FA, credentials) or "equipements" (Monitors, Keyboards, Printers, State-tracked devices)
  const [activeMainTab, setActiveMainTab] = useState<"appareils" | "equipements">("appareils");

  // Notifications
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // ---------------------------------------------
  // 1. APPAREILS (MATERIEL) STATE
  // ---------------------------------------------
  const [materiels, setMateriels] = useState<Materiel[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [mergeSourceMaterial, setMergeSourceMaterial] = useState<Materiel | null>(null);
  const [qrMaterial, setQrMaterial] = useState<Materiel | null>(null);
  const [matToDelete, setMatToDelete] = useState<Materiel | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Realtime Entity Locks for Materiel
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

  // ---------------------------------------------
  // 2. EQUIPEMENTS STATE
  // ---------------------------------------------
  const [equipements, setEquipements] = useState<Equipement[]>([]);
  const [equipementSearchQuery, setEquipementSearchQuery] = useState("");
  const [equipementEtatFilter, setEquipementEtatFilter] = useState<"Tous" | EquipementEtat>("Tous");
  const [equipementTypeFilter, setEquipementTypeFilter] = useState<string>("Tous");
  const [equipementGroupByClient, setEquipementGroupByClient] = useState(true);
  const [collapsedClients, setCollapsedClients] = useState<Record<string, boolean>>({});

  const [isEquipementModalOpen, setIsEquipementModalOpen] = useState(false);
  const [selectedEquipementForEdit, setSelectedEquipementForEdit] = useState<Equipement | null>(null);
  const [preselectedClientForEquipement, setPreselectedClientForEquipement] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [equipementToDelete, setEquipementToDelete] = useState<Equipement | null>(null);
  const [isDeletingEquipement, setIsDeletingEquipement] = useState(false);
  const [qrEquipement, setQrEquipement] = useState<Equipement | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const { undo, redo, canUndo, canRedo, pushExecuted } = useDbHistory();

  useEffect(() => {
    dbHistoryManager.setToastNotifier((msg, type) => showToast(msg, type === "error" ? "error" : "success"));
    return () => dbHistoryManager.setToastNotifier(null);
  }, []);

  // Load Materiels (Appareils)
  const loadMateriels = async () => {
    try {
      const { data: matData, error: matErr } = await supabase
        .from("materiels" as any)
        .select(`
          *,
          clients (*)
        `)
        .order("created_at", { ascending: false });

      if (matErr) throw matErr;
      setMateriels((matData as any) || []);
    } catch (err: any) {
      console.error("Error loading materiel:", err);
      showToast("Erreur lors du chargement des appareils: " + (err.message || err), "error");
    }
  };

  // Load Equipements
  const loadEquipements = async () => {
    try {
      const { data, error } = await supabase
        .from("equipements")
        .select(`
          *,
          clients (
            id,
            nom,
            prenom,
            societe,
            email,
            en_lien_avec,
            telephones_client (numero)
          )
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setEquipements((data as unknown as Equipement[]) || []);
    } catch (err: any) {
      console.error("Error loading equipements:", err);
    }
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([loadMateriels(), loadEquipements()]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // ---------------------------------------------
  // APPAREILS ACTIONS & FILTERING
  // ---------------------------------------------
  const handleOpenEditMaterial = (m: Materiel) => {
    const lk = activeLocks[`materiel:${m.id}`];
    if (lk && lk.technicien_nom) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: lk.technicien_nom,
        entityLabel: `L'appareil ${m.reference}`,
        lockCreatedAt: lk.created_at || lk.last_activity_at || null,
        onConfirm: () => {
          setEditingMaterialId(m.id);
          setIsEditModalOpen(true);
        }
      });
      return;
    }
    setEditingMaterialId(m.id);
    setIsEditModalOpen(true);
  };

  const handleDeleteMaterial = (m: Materiel, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setMatToDelete(m);
  };

  const handleConfirmDeleteMaterial = async () => {
    if (!matToDelete) return;
    setIsDeleting(true);
    try {
      const [
        { data: linkedInterventions },
        { data: linkedSessions }
      ] = await Promise.all([
        supabase.from("interventions_materiels" as any).select("*").eq("materiel_id", matToDelete.id),
        supabase.from("sessions_materiel" as any).select("*").eq("materiel_id", matToDelete.id),
      ]);

      await supabase.from("interventions_materiels" as any).delete().eq("materiel_id", matToDelete.id);
      await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", matToDelete.id);
      const { error } = await supabase.from("materiels" as any).delete().eq("id", matToDelete.id);
      if (error) throw error;

      pushExecuted(new DeleteMaterielCommand(
        matToDelete,
        linkedInterventions || [],
        linkedSessions || [],
        loadMateriels
      ));

      showToast(`Appareil "${matToDelete.reference}" supprimé.`);
      setMatToDelete(null);
      await loadMateriels();
    } catch (err: any) {
      console.error("Error deleting material:", err);
      showToast("Erreur lors de la suppression de l'appareil: " + (err.message || err), "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredMats = useMemo(() => {
    return materiels
      .filter((m) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        const clientMatch = m.clients ? matchClientWithPriority(m.clients, q).matches : false;
        const searchTarget = `${m.reference} ${m.numero_serie || ""} ${m.marque || ""} ${m.modele || ""} ${m.emc || ""}`.toLowerCase();
        return searchTarget.includes(q) || clientMatch;
      })
      .sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
  }, [materiels, searchQuery]);

  // ---------------------------------------------
  // EQUIPEMENTS ACTIONS & GROUPING
  // ---------------------------------------------
  const handleConfirmDeleteEquipement = async () => {
    if (!equipementToDelete) return;
    setIsDeletingEquipement(true);
    try {
      const { error } = await supabase.from("equipements").delete().eq("id", equipementToDelete.id);
      if (error) throw error;

      pushExecuted(new DeleteEquipementCommand(equipementToDelete, loadEquipements));

      showToast(`Équipement "${equipementToDelete.nom}" supprimé.`);
      setEquipementToDelete(null);
      await loadEquipements();
    } catch (err: any) {
      console.error("Error deleting equipement:", err);
      showToast("Erreur lors de la suppression de l'équipement: " + (err.message || err), "error");
    } finally {
      setIsDeletingEquipement(false);
    }
  };

  // Filtered Equipements
  const filteredEquipements = useMemo(() => {
    return equipements.filter((eq) => {
      // Etat Filter
      if (equipementEtatFilter !== "Tous" && eq.etat !== equipementEtatFilter) {
        return false;
      }
      // Type Filter
      if (equipementTypeFilter !== "Tous" && eq.type.toLowerCase() !== equipementTypeFilter.toLowerCase()) {
        return false;
      }
      // Search Query
      if (equipementSearchQuery.trim()) {
        const q = equipementSearchQuery.toLowerCase().trim();
        const clientMatch = eq.clients ? matchClientWithPriority(eq.clients, q).matches : false;
        const target = `${eq.nom} ${eq.type} ${eq.etat} ${eq.notes || ""}`.toLowerCase();
        if (!target.includes(q) && !clientMatch) return false;
      }
      return true;
    });
  }, [equipements, equipementEtatFilter, equipementTypeFilter, equipementSearchQuery]);

  // Grouped by Client
  const groupedEquipementsByClient = useMemo(() => {
    const map = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        clientSociete?: string | null;
        clientTelephone?: string | null;
        items: Equipement[];
        countFonctionnel: number;
        countATester: number;
        countHS: number;
      }
    >();

    for (const eq of filteredEquipements) {
      const cId = eq.client_id || "unassigned";
      let group = map.get(cId);
      if (!group) {
        let name = "Non assigné (Sans client)";
        let societe = null;
        let telephone = null;

        if (eq.clients) {
          name = [eq.clients.nom?.toUpperCase(), eq.clients.prenom].filter(Boolean).join(" ") || "Client sans nom";
          societe = eq.clients.societe;
          telephone = eq.clients.telephones_client?.[0]?.numero || null;
        }

        group = {
          clientId: cId,
          clientName: name,
          clientSociete: societe,
          clientTelephone: telephone,
          items: [],
          countFonctionnel: 0,
          countATester: 0,
          countHS: 0
        };
        map.set(cId, group);
      }

      group.items.push(eq);
      if (eq.etat === "Fonctionnel") group.countFonctionnel++;
      else if (eq.etat === "A tester") group.countATester++;
      else if (eq.etat === "HS") group.countHS++;
    }

    // Convert map to sorted array (Unassigned at the end, clients sorted by name)
    return Array.from(map.values()).sort((a, b) => {
      if (a.clientId === "unassigned") return 1;
      if (b.clientId === "unassigned") return -1;
      return a.clientName.localeCompare(b.clientName);
    });
  }, [filteredEquipements]);

  // Count breakdowns
  const totalEquipementsCount = equipements.length;
  const countFonctionnelTotal = equipements.filter((e) => e.etat === "Fonctionnel").length;
  const countATesterTotal = equipements.filter((e) => e.etat === "A tester").length;
  const countHSTotal = equipements.filter((e) => e.etat === "HS").length;

  const toggleClientCollapse = (clientId: string) => {
    setCollapsedClients((prev) => ({
      ...prev,
      [clientId]: !prev[clientId]
    }));
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold animate-in slide-in-from-top-3 ${
            notification.type === "success"
              ? "bg-emerald-950/90 border-emerald-800 text-emerald-300"
              : "bg-red-950/90 border-red-800 text-red-300"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* TOP NAVIGATION / MAIN TABS SELECTOR */}
      <div className="bg-[#161b22] border border-[#30363d] p-1.5 rounded-2xl flex items-center gap-2 max-w-md shadow-lg">
        <button
          type="button"
          onClick={() => setActiveMainTab("appareils")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeMainTab === "appareils"
              ? "bg-blue-600 text-white shadow-md shadow-blue-900/40"
              : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
          }`}
        >
          <Laptop className="w-4 h-4" />
          <span>Appareils</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeMainTab === "appareils" ? "bg-blue-500/30 text-white" : "bg-[#0d1117] text-[#8b949e]"
            }`}
          >
            {materiels.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMainTab("equipements")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeMainTab === "equipements"
              ? "bg-blue-600 text-white shadow-md shadow-blue-900/40"
              : "text-[#8b949e] hover:text-white hover:bg-[#21262d]"
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Équipements</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeMainTab === "equipements" ? "bg-blue-500/30 text-white" : "bg-[#0d1117] text-[#8b949e]"
            }`}
          >
            {equipements.length}
          </span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 1. APPAREILS VIEW (ORIGINAL COMPLETE VIEW) */}
      {/* ========================================================================= */}
      {activeMainTab === "appareils" && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#161b22] border border-[#30363d] p-6 rounded-2xl shadow-xl">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-600/10 border border-blue-500/20 rounded-xl">
                  <Laptop className="w-6 h-6 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">Gestion des Appareils</h2>
                  <p className="text-xs text-[#8b949e]">
                    Consultez, ajoutez et configurez l'ensemble des machines et accès de vos clients
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-md hover:shadow-blue-500/20 cursor-pointer self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvel Appareil</span>
            </button>
          </div>

          {/* Search Bar & Total count */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8b949e]" />
              <input
                type="text"
                placeholder="Rechercher par Netbios, Marque, Modèle, Client..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 bg-[#161b22] border border-[#30363d] rounded-xl text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 text-xs transition-all shadow-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-3 text-[#8b949e] hover:text-white cursor-pointer p-0.5"
                  title="Effacer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="px-3.5 py-2.5 bg-[#161b22] border border-[#30363d] rounded-xl text-xs text-[#8b949e] font-semibold whitespace-nowrap">
              <span className="text-white font-bold">{filteredMats.length}</span> appareil(s)
            </div>
          </div>

          {/* EQUIPMENT LIST: MOBILE CARDS & DESKTOP TABLE */}
          {loading ? (
            <MaterielGridSkeleton />
          ) : (
            <div className="bg-[#161b22] rounded-2xl border border-[#30363d] overflow-hidden shadow-xl">
              
              {/* MOBILE CARDS VIEW (< md) */}
            <div className="block md:hidden p-3.5 space-y-3.5">
              {filteredMats.map((m) => {
                const clientFullName = m.clients
                  ? [m.clients.nom?.toUpperCase(), m.clients.prenom].filter(Boolean).join(" ")
                  : null;
                const companyName = m.clients?.societe;

                return (
                  <div
                    key={m.id}
                    onClick={() => router.push(`/materiel/${m.id}`)}
                    className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/60 rounded-2xl p-4 shadow-md flex flex-col justify-between space-y-3 transition-all active:scale-[0.99] cursor-pointer"
                  >
                    {/* Header: Ref & 2FA Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30 shrink-0">
                          <NetbiosLogo
                            typeOrNetbios={m.reference}
                            marque={m.marque}
                            size={18}
                            fallback={<Laptop className="w-4 h-4" />}
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-white font-mono text-sm truncate flex items-center gap-2">
                            <span>{m.reference}</span>
                            <EntityLockBadge lock={activeLocks[`materiel:${m.id}`]} />
                          </h3>
                          {(m.marque || m.modele || m.annee || m.taille_ecran || m.emc) && (
                            <p className="text-[11px] text-[#8b949e] truncate">
                              {[m.marque, m.annee ? `(${m.annee})` : null, m.taille_ecran ? `${m.taille_ecran}` : null, m.modele, m.emc ? `EMC ${m.emc}` : null].filter(Boolean).join(" - ")}
                            </p>
                          )}
                        </div>
                      </div>

                      {m.authenticator && (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                          <ShieldCheck className="w-3 h-3" />
                          <span>2FA</span>
                        </span>
                      )}
                    </div>

                    {/* Client Info */}
                    <div className="bg-[#161b22]/70 rounded-xl p-2.5 border border-[#30363d]/40 flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        {m.clients ? (
                          <div className="truncate">
                            <span className="font-semibold text-white">{clientFullName || "Client sans nom"}</span>
                            {companyName && (
                              <span className="text-[#8b949e] text-[11px] block truncate">
                                🏢 {companyName}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8b949e] italic text-[11px]">Non assigné</span>
                        )}
                      </div>
                      {m.numero_serie && (
                        <span className="text-[10px] font-mono bg-[#0d1117] text-[#8b949e] px-2 py-0.5 rounded border border-[#30363d]">
                          S/N: {m.numero_serie}
                        </span>
                      )}
                    </div>

                    {/* Actions Toolbar */}
                    <div className="flex items-center justify-between border-t border-[#30363d]/50 pt-2.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrMaterial(m)}
                          className="p-2 bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded-lg border border-[#30363d] transition-colors"
                          title="QR Code"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMergeSourceMaterial(m)}
                          className="p-2 bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded-lg border border-[#30363d] transition-colors"
                          title="Fusionner"
                        >
                          <GitMerge className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteMaterial(m, e)}
                          className="p-2 bg-[#161b22] hover:bg-red-950/60 text-red-400 hover:text-red-300 rounded-lg border border-[#30363d] hover:border-red-800/60 transition-colors"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditMaterial(m)}
                          className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-[#30363d]"
                        >
                          <Edit className="w-3.5 h-3.5 text-blue-400" />
                          <span>Modifier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push(`/materiel/${m.id}`)}
                          className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-xl text-xs font-bold flex items-center gap-1 border border-blue-500/30"
                        >
                          <span>Fiche</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredMats.length === 0 && (
                <div className="text-center py-12 text-[#8b949e]">
                  <Laptop className="w-8 h-8 mx-auto text-[#8b949e]/50 mb-2" />
                  <p className="font-semibold text-sm">Aucun appareil trouvé</p>
                  <p className="text-xs text-[#8b949e]/80 mt-1">
                    {searchQuery ? "Essayez de modifier votre recherche." : "Cliquez sur 'Nouveau' pour en créer un."}
                  </p>
                </div>
              )}
            </div>

            {/* DESKTOP TABLE VIEW (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#30363d] bg-[#0d1117] text-[#8b949e] uppercase font-bold tracking-wider text-[11px]">
                    <th className="py-3 px-4">Netbios</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Modèle & Marque</th>
                    <th className="py-3 px-4 text-center">Sécurité (2FA)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#30363d]/50">
                  {filteredMats.map((m) => {
                    const clientFullName = m.clients
                      ? [m.clients.nom?.toUpperCase(), m.clients.prenom].filter(Boolean).join(" ")
                      : null;
                    const companyName = m.clients?.societe;

                    return (
                      <tr
                        key={m.id}
                        onClick={() => router.push(`/materiel/${m.id}`)}
                        className="hover:bg-blue-600/5 transition-colors cursor-pointer group"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-white">
                          <div className="flex items-center gap-2">
                            <NetbiosLogo
                              typeOrNetbios={m.reference}
                              marque={m.marque}
                              size={16}
                              fallback={<Laptop className="w-4 h-4 text-blue-400 group-hover:scale-110 transition-transform" />}
                            />
                            <span>{m.reference}</span>
                            <EntityLockBadge lock={activeLocks[`materiel:${m.id}`]} />
                          </div>
                        </td>

                        <td className="py-3 px-4 text-gray-300">
                          {m.clients ? (
                            <div>
                              <div className="font-semibold text-white">{clientFullName || "Client sans nom"}</div>
                              {companyName && (
                                <div className="text-[#8b949e] text-[11px] flex items-center gap-1 mt-0.5">
                                  <Building className="w-3 h-3 text-[#8b949e]" />
                                  <span>{companyName}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#8b949e] italic">Non assigné</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-gray-300">
                          <div>
                            <div className="font-medium text-white">{m.modele || "-"}</div>
                            <div className="text-[#8b949e] text-[11px] flex items-center gap-2 mt-0.5">
                              {m.marque && <span>Marque: {m.marque}</span>}
                              {m.emc && <span>• EMC {m.emc}</span>}
                              {m.numero_serie && <span>• S/N: {m.numero_serie}</span>}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center">
                          {m.authenticator ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/60 text-emerald-400 border border-emerald-800">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Actif</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-[#8b949e] bg-[#0d1117] border border-[#30363d]">
                              Inactif
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQrMaterial(m)}
                              className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer"
                              title="Générer QR Code"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMergeSourceMaterial(m)}
                              className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer"
                              title="Fusionner avec un autre matériel"
                            >
                              <GitMerge className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditMaterial(m)}
                              className="p-1.5 text-blue-400 hover:text-blue-300 hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer"
                              title="Modifier"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteMaterial(m, e)}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <Link
                              href={`/materiel/${m.id}`}
                              className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer"
                              title="Voir la fiche détaillée"
                            >
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredMats.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-12 text-[#8b949e]">
                        <Laptop className="w-8 h-8 mx-auto text-[#8b949e]/50 mb-2" />
                        <p className="font-semibold text-sm">Aucun appareil trouvé</p>
                        <p className="text-xs text-[#8b949e]/80 mt-1">
                          {searchQuery ? "Essayez de modifier votre recherche." : "Cliquez sur 'Nouvel Appareil' pour en créer un."}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    )}

      {/* ========================================================================= */}
      {/* 2. EQUIPEMENTS VIEW (GROUPED BY CLIENT & FILTERED BY STATE) */}
      {/* ========================================================================= */}
      {activeMainTab === "equipements" && (
        <div className="space-y-6">
          
          {/* Header */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#161b22] border border-[#30363d] p-6 rounded-2xl shadow-xl">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-600/10 border border-blue-500/20 rounded-xl">
                  <Cpu className="w-6 h-6 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">Gestion des Équipements</h2>
                  <p className="text-xs text-[#8b949e]">
                    Inventaire complet des périphériques et équipements clients triés par client et état de fonctionnement
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedEquipementForEdit(null);
                setPreselectedClientForEquipement(null);
                setIsEquipementModalOpen(true);
              }}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-md hover:shadow-blue-500/20 cursor-pointer self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvel Équipement</span>
            </button>
          </div>

          {/* Quick Metrics Breakdown Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => setEquipementEtatFilter("Tous")}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                equipementEtatFilter === "Tous"
                  ? "bg-blue-600/15 border-blue-500 text-white ring-2 ring-blue-500/30"
                  : "bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider text-[#8b949e]">Total Équipements</div>
              <div className="text-2xl font-bold text-white mt-1 font-mono">{totalEquipementsCount}</div>
            </button>

            <button
              type="button"
              onClick={() => setEquipementEtatFilter("Fonctionnel")}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                equipementEtatFilter === "Fonctionnel"
                  ? "bg-emerald-500/15 border-emerald-500 text-white ring-2 ring-emerald-500/30"
                  : "bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>Fonctionnel</span>
              </div>
              <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{countFonctionnelTotal}</div>
            </button>

            <button
              type="button"
              onClick={() => setEquipementEtatFilter("A tester")}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                equipementEtatFilter === "A tester"
                  ? "bg-amber-500/15 border-amber-500 text-white ring-2 ring-amber-500/30"
                  : "bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider text-amber-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span>À tester</span>
              </div>
              <div className="text-2xl font-bold text-amber-400 mt-1 font-mono">{countATesterTotal}</div>
            </button>

            <button
              type="button"
              onClick={() => setEquipementEtatFilter("HS")}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                equipementEtatFilter === "HS"
                  ? "bg-red-500/15 border-red-500 text-white ring-2 ring-red-500/30"
                  : "bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider text-red-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                <span>HS</span>
              </div>
              <div className="text-2xl font-bold text-red-400 mt-1 font-mono">{countHSTotal}</div>
            </button>
          </div>

          {/* Filters & View Toggle Bar */}
          <div className="bg-[#161b22] border border-[#30363d] p-4 rounded-2xl space-y-3 shadow-md">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              
              {/* Search input */}
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#8b949e]" />
                <input
                  type="text"
                  placeholder="Rechercher équipement par nom, type, client, notes..."
                  value={equipementSearchQuery}
                  onChange={(e) => setEquipementSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-9 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 text-xs transition-all"
                />
                {equipementSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setEquipementSearchQuery("")}
                    className="absolute right-3 top-2.5 text-[#8b949e] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Type Filter dropdown */}
              <div className="flex items-center gap-2">
                <select
                  value={equipementTypeFilter}
                  onChange={(e) => setEquipementTypeFilter(e.target.value)}
                  className="bg-[#0d1117] border border-[#30363d] text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="Tous">Tous les types d'équipements</option>
                  {COMMON_EQUIPEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                {/* Group by Client vs Flat List Toggle */}
                <button
                  type="button"
                  onClick={() => setEquipementGroupByClient(!equipementGroupByClient)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                    equipementGroupByClient
                      ? "bg-blue-600/20 border-blue-500 text-blue-400"
                      : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                  }`}
                  title="Activer/Désactiver le regroupement par client"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{equipementGroupByClient ? "Groupé par Client" : "Vue Liste à plat"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* GROUPED BY CLIENT VIEW (FEATURE MAT015) */}
          {loading ? (
            <MaterielGridSkeleton />
          ) : equipementGroupByClient ? (
            <div className="space-y-4">
              {groupedEquipementsByClient.map((group) => {
                const isCollapsed = Boolean(collapsedClients[group.clientId]);

                return (
                  <div
                    key={group.clientId}
                    className="bg-[#161b22] border border-[#30363d] rounded-2xl overflow-hidden shadow-lg transition-all"
                  >
                    {/* Client Group Header Accordion */}
                    <div
                      onClick={() => toggleClientCollapse(group.clientId)}
                      className="p-4 bg-[#161b22] hover:bg-[#21262d]/50 border-b border-[#30363d]/60 flex items-center justify-between gap-4 cursor-pointer transition-colors select-none"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-xl shrink-0">
                          {group.clientId === "unassigned" ? (
                            <Layers className="w-5 h-5 text-gray-400" />
                          ) : group.clientSociete ? (
                            <Building className="w-5 h-5 text-blue-400" />
                          ) : (
                            <User className="w-5 h-5 text-blue-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-white text-sm truncate">{group.clientName}</h3>
                            {group.clientSociete && (
                              <span className="px-2 py-0.5 rounded-md bg-[#0d1117] border border-[#30363d] text-[#8b949e] text-[10px] font-semibold">
                                🏢 {group.clientSociete}
                              </span>
                            )}
                            {group.clientTelephone && (
                              <span className="text-[11px] text-[#8b949e] font-mono">
                                📞 {group.clientTelephone}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#8b949e] mt-0.5">
                            {group.items.length} équipement{group.items.length > 1 ? "s" : ""} rattaché{group.items.length > 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>

                      {/* Right Status Badges & Add Action */}
                      <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold">
                          {group.countFonctionnel > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                              {group.countFonctionnel} Fonctionnel
                            </span>
                          )}
                          {group.countATester > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400">
                              {group.countATester} À tester
                            </span>
                          )}
                          {group.countHS > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-red-400">
                              {group.countHS} HS
                            </span>
                          )}
                        </div>

                        {group.clientId !== "unassigned" && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEquipementForEdit(null);
                              setPreselectedClientForEquipement({
                                id: group.clientId,
                                name: group.clientSociete ? `${group.clientSociete} (${group.clientName})` : group.clientName
                              });
                              setIsEquipementModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1 border border-[#30363d] cursor-pointer transition-colors"
                            title="Ajouter un équipement pour ce client"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">Ajouter</span>
                          </button>
                        )}

                        <div
                          onClick={() => toggleClientCollapse(group.clientId)}
                          className="p-1.5 text-[#8b949e] hover:text-white rounded-lg cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-5 h-5" />
                          ) : (
                            <ChevronDown className="w-5 h-5" />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Group Items Grid */}
                    {!isCollapsed && (
                      <div className="p-4 bg-[#0d1117]/60">
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                          {group.items.map((eq) => {
                            const conf = ETAT_CONFIG[eq.etat] || ETAT_CONFIG["Fonctionnel"];

                            return (
                              <div
                                key={eq.id}
                                className="bg-[#161b22] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4 space-y-3 shadow-md transition-all group flex flex-col justify-between"
                              >
                                <div className="space-y-2">
                                  {/* Header: Type & State */}
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-1">
                                      <span className="px-2 py-0.5 rounded-md bg-[#0d1117] border border-[#30363d] text-[#8b949e] text-[10px] font-semibold">
                                        {eq.type}
                                      </span>
                                      <h4 className="font-bold text-white text-sm leading-snug">{eq.nom}</h4>
                                    </div>

                                    <span
                                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 ${conf.bg} ${conf.border} ${conf.text}`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                                      <span>{conf.label}</span>
                                    </span>
                                  </div>

                                  {/* Date & Notes Box */}
                                  <div className="bg-[#0d1117]/80 rounded-xl p-2.5 border border-[#30363d]/50 space-y-1.5 text-xs">
                                    <div className="flex items-center gap-2 text-[#8b949e] text-[11px]">
                                      <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                      <span>Date : <strong className="text-white font-medium">{formatParisDate(eq.date_equipement)}</strong></span>
                                    </div>
                                    {eq.notes && (
                                      <div className="flex items-start gap-1.5 pt-1 border-t border-[#30363d]/40 text-[11px] text-[#8b949e]">
                                        <FileText className="w-3 h-3 text-[#8b949e] shrink-0 mt-0.5" />
                                        <span className="line-clamp-2">{eq.notes}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Actions Footer */}
                                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#30363d]/40">
                                  <button
                                    type="button"
                                    onClick={() => setQrEquipement(eq)}
                                    className="p-1.5 bg-[#0d1117] hover:bg-purple-950/40 text-[#8b949e] hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-lg transition-colors cursor-pointer"
                                    title="Imprimer étiquette QR"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                  </button>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedEquipementForEdit(eq);
                                        setPreselectedClientForEquipement(null);
                                        setIsEquipementModalOpen(true);
                                      }}
                                      className="px-2.5 py-1 bg-[#0d1117] hover:bg-[#21262d] text-blue-400 hover:text-blue-300 border border-[#30363d] rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                      title="Modifier"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                      <span>Modifier</span>
                                    </button>
                                    <Link
                                      href={`/equipements/${eq.id}`}
                                      className="px-2.5 py-1 bg-purple-950/40 hover:bg-purple-900/50 text-purple-300 hover:text-purple-200 border border-purple-800/60 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                      title="Voir la fiche détaillée"
                                    >
                                      <span>Fiche</span>
                                      <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => setEquipementToDelete(eq)}
                                      className="p-1.5 bg-[#0d1117] hover:bg-red-950/60 text-red-400 hover:text-red-300 border border-[#30363d] hover:border-red-800/60 rounded-lg transition-colors cursor-pointer"
                                      title="Supprimer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {groupedEquipementsByClient.length === 0 && (
                <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-12 text-center text-[#8b949e] space-y-3">
                  <Cpu className="w-10 h-10 mx-auto text-[#8b949e]/40" />
                  <div>
                    <p className="font-bold text-white text-base">Aucun équipement correspondant</p>
                    <p className="text-xs text-[#8b949e] mt-1">
                      {equipementSearchQuery || equipementEtatFilter !== "Tous" || equipementTypeFilter !== "Tous"
                        ? "Essayez de modifier vos critères de recherche ou de filtre."
                        : "Cliquez sur 'Nouvel Équipement' pour commencer l'inventaire de vos périphériques."}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* FLAT LIST / TABLE VIEW */
            <div className="bg-[#161b22] rounded-2xl border border-[#30363d] overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#30363d] bg-[#0d1117] text-[#8b949e] uppercase font-bold tracking-wider text-[11px]">
                      <th className="py-3 px-4">Équipement</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4 text-center">État</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Notes</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]/50">
                    {filteredEquipements.map((eq) => {
                      const conf = ETAT_CONFIG[eq.etat] || ETAT_CONFIG["Fonctionnel"];
                      const clientName = eq.clients
                        ? [eq.clients.nom?.toUpperCase(), eq.clients.prenom].filter(Boolean).join(" ")
                        : null;

                      return (
                        <tr key={eq.id} className="hover:bg-blue-600/5 transition-colors">
                          <td className="py-3 px-4 font-bold text-white">
                            <div className="flex items-center gap-2">
                              <Cpu className="w-4 h-4 text-blue-400 shrink-0" />
                              <span>{eq.nom}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-md bg-[#0d1117] border border-[#30363d] text-[#8b949e] font-semibold text-[11px]">
                              {eq.type}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            {eq.clients ? (
                              <div>
                                <div className="font-semibold text-white">{clientName}</div>
                                {eq.clients.societe && (
                                  <div className="text-[10px] text-[#8b949e]">🏢 {eq.clients.societe}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#8b949e] italic">Non assigné</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${conf.bg} ${conf.border} ${conf.text}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                              <span>{conf.label}</span>
                            </span>
                          </td>

                          <td className="py-3 px-4 text-[#8b949e] font-mono">
                            {formatParisDate(eq.date_equipement)}
                          </td>

                          <td className="py-3 px-4 text-[#8b949e] max-w-xs truncate">
                            {eq.notes || "-"}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQrEquipement(eq)}
                                className="p-1.5 bg-[#0d1117] hover:bg-purple-950/40 text-[#8b949e] hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-lg transition-colors cursor-pointer"
                                title="Imprimer étiquette QR"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEquipementForEdit(eq);
                                  setPreselectedClientForEquipement(null);
                                  setIsEquipementModalOpen(true);
                                }}
                                className="p-1.5 bg-[#0d1117] hover:bg-[#21262d] text-blue-400 hover:text-blue-300 border border-[#30363d] rounded-lg transition-colors cursor-pointer"
                                title="Modifier"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <Link
                                href={`/equipements/${eq.id}`}
                                className="p-1.5 bg-[#0d1117] hover:bg-purple-950/40 text-purple-400 hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-lg transition-colors cursor-pointer"
                                title="Voir la fiche détaillée"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => setEquipementToDelete(eq)}
                                className="p-1.5 bg-[#0d1117] hover:bg-red-950/60 text-red-400 hover:text-red-300 border border-[#30363d] hover:border-red-800/60 rounded-lg transition-colors cursor-pointer"
                                title="Supprimer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredEquipements.length === 0 && (
                      <tr>
                        <td colSpan={7} className="text-center py-12 text-[#8b949e]">
                          <Cpu className="w-8 h-8 mx-auto text-[#8b949e]/50 mb-2" />
                          <p className="font-semibold text-sm">Aucun équipement trouvé</p>
                          <p className="text-xs text-[#8b949e]/80 mt-1">
                            {equipementSearchQuery ? "Essayez de modifier votre recherche." : "Cliquez sur 'Nouvel Équipement' pour en créer un."}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ALL MODALS */}
      {/* ========================================================================= */}

      {/* UNIFIED CREATE MATERIEL MODAL */}
      {isCreateModalOpen && (
        <CreateMaterielModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={async () => {
            setIsCreateModalOpen(false);
            showToast("Nouvel appareil créé avec succès !");
            await loadMateriels();
          }}
        />
      )}

      {/* UNIFIED EDIT MATERIEL MODAL */}
      {isEditModalOpen && editingMaterialId && (
        <CreateMaterielModal
          isOpen={isEditModalOpen}
          materialIdToEdit={editingMaterialId}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingMaterialId(null);
          }}
          onSaved={async () => {
            setIsEditModalOpen(false);
            setEditingMaterialId(null);
            showToast("Appareil et comptes associés enregistrés !");
            await loadMateriels();
          }}
          onDeleted={async () => {
            setIsEditModalOpen(false);
            setEditingMaterialId(null);
            showToast("Appareil supprimé avec succès !");
            await loadMateriels();
          }}
        />
      )}

      {/* MERGE MATERIEL MODAL */}
      {mergeSourceMaterial && (
        <MaterialMergeModal
          sourceMaterial={mergeSourceMaterial as any}
          allMaterials={materiels as any}
          onClose={() => setMergeSourceMaterial(null)}
          onSuccess={async () => {
            setMergeSourceMaterial(null);
            showToast("Appareils fusionnés avec succès !");
            await loadMateriels();
          }}
        />
      )}

      {/* QR CODE MODAL */}
      {qrMaterial && (
        <MaterialQrModal
          isOpen={!!qrMaterial}
          onClose={() => setQrMaterial(null)}
          material={qrMaterial}
        />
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
          title="Élément en cours de modification"
        />
      )}

      {/* CONFIRM DELETE MATERIEL MODAL */}
      <ConfirmDeleteModal
        isOpen={!!matToDelete}
        title="Supprimer l'appareil"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'appareil "${matToDelete?.reference}" ?\n\nToutes les interventions liées seront conservées mais déliées de cet appareil.`}
        confirmLabel="Supprimer l'appareil"
        isDeleting={isDeleting}
        onConfirm={handleConfirmDeleteMaterial}
        onClose={() => setMatToDelete(null)}
      />

      {/* EQUIPEMENT MODAL (CREATE & EDIT) */}
      <EquipementModal
        isOpen={isEquipementModalOpen}
        onClose={() => {
          setIsEquipementModalOpen(false);
          setSelectedEquipementForEdit(null);
          setPreselectedClientForEquipement(null);
        }}
        equipement={selectedEquipementForEdit}
        preselectedClientId={preselectedClientForEquipement?.id}
        preselectedClientName={preselectedClientForEquipement?.name}
        onSaved={async () => {
          await loadEquipements();
          showToast(selectedEquipementForEdit ? "Équipement mis à jour avec succès !" : "Nouvel équipement créé avec succès !");
        }}
      />

      {/* CONFIRM DELETE EQUIPEMENT MODAL */}
      <ConfirmDeleteModal
        isOpen={!!equipementToDelete}
        title="Supprimer l'équipement"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'équipement "${equipementToDelete?.nom}" (${equipementToDelete?.type}) ? Cette action est irréversible.`}
        confirmLabel="Supprimer l'équipement"
        isDeleting={isDeletingEquipement}
        onConfirm={handleConfirmDeleteEquipement}
        onClose={() => setEquipementToDelete(null)}
      />

      {/* EQUIPEMENT QR MODAL */}
      <EquipementQrModal
        isOpen={!!qrEquipement}
        onClose={() => setQrEquipement(null)}
        equipement={qrEquipement}
        clientName={
          qrEquipement?.clients
            ? (qrEquipement.clients.societe?.trim()
              ? qrEquipement.clients.societe.trim()
              : [qrEquipement.clients.prenom, qrEquipement.clients.nom].filter(Boolean).join(" "))
            : null
        }
      />

      {/* Undo/Redo (CTRL+Z / CTRL+Y) on Materiel Operations */}
      <HistoryShortcuts
        undo={undo}
        redo={redo}
        enabled={
          !isCreateModalOpen &&
          !isEditModalOpen &&
          !mergeSourceMaterial &&
          !qrMaterial &&
          !matToDelete &&
          !isEquipementModalOpen &&
          !equipementToDelete &&
          !qrEquipement &&
          !lockConfirmData?.isOpen
        }
      />
      {!isCreateModalOpen &&
        !isEditModalOpen &&
        !mergeSourceMaterial &&
        !qrMaterial &&
        !matToDelete &&
        !isEquipementModalOpen &&
        !equipementToDelete &&
        !qrEquipement &&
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
