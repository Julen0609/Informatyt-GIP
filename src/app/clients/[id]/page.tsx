"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatParisDate, formatParisDateTime } from "@/lib/dateUtils";
import { handleSmartBack } from "@/lib/navigationHistory";
import {
  User,
  ArrowLeft,
  Building,
  Phone,
  Mail,
  MapPin,
  Laptop,
  Plus,
  Edit,
  ExternalLink,
  Calendar,
  Wrench,
  CheckCircle,
  Clock,
  Trash2,
  Lock,
  Eye,
  Briefcase,
  TrendingUp,
  Tag,
  Shield,
  FileText,
  AlertTriangle,
  Search,
  X,
  Monitor,
  Cpu,
  QrCode,
  Copy,
  Check,
  ShieldCheck
} from "lucide-react";
import { ClientDetailsModal, ClientModalData, Materiel } from "@/components/ClientDetailsModal";
import CreateMaterielModal from "@/components/CreateMaterielModal";
import EquipementModal from "@/components/EquipementModal";
import EquipementQrModal from "@/components/EquipementQrModal";
import ClientVCardQrModal from "@/components/ClientVCardQrModal";
import WhatsAppButton from "@/components/WhatsAppButton";
import PhoneLink from "@/components/PhoneLink";
import CopyButton from "@/components/CopyButton";
import ClientAccountsBadgeList from "@/components/ClientAccountsBadgeList";
import NetbiosLogo from "@/components/NetbiosLogo";
import { CompteClient } from "@/types/compteClient";
import { formatClientInfoForClipboard } from "@/lib/clientContactUtils";
import { normalizeEnLienAvec } from "@/lib/clientSearchUtils";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import LockTimerBadge from "@/components/LockTimerBadge";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import { useEntityLock } from "@/lib/useEntityLock";
import { Equipement, ETAT_CONFIG } from "@/types/equipement";

interface ClientGroup {
  id: string;
  nom: string;
  couleur: string;
}

interface PointDeVente {
  id: string;
  nom: string;
}

export default function ClientPage() {
  const params = useParams();
  const router = useRouter();
  const clientId = params?.id as string;

  // Data states
  const [client, setClient] = useState<any>(null);
  const [clientGroup, setClientGroup] = useState<ClientGroup | null>(null);
  const [pointDeVente, setPointDeVente] = useState<PointDeVente | null>(null);
  const [devices, setDevices] = useState<Materiel[]>([]);
  const [equipements, setEquipements] = useState<Equipement[]>([]);
  const [clientAccounts, setClientAccounts] = useState<CompteClient[]>([]);
  const [interventions, setInterventions] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<{ id: string; nom: string; prenom?: string; couleur?: string | null }[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<"info" | "materiel" | "equipements" | "interventions" | "stats">("info");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam && ["info", "materiel", "equipements", "interventions", "stats"].includes(tabParam)) {
        setActiveTab(tabParam as any);
      }
    }
  }, []);

  const [interSearchQuery, setInterSearchQuery] = useState("");

  // Sub-modals
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isCreateDeviceOpen, setIsCreateDeviceOpen] = useState<boolean>(false);
  const [isEquipementModalOpen, setIsEquipementModalOpen] = useState<boolean>(false);
  const [selectedEquipementForEdit, setSelectedEquipementForEdit] = useState<Equipement | null>(null);
  const [equipementToDelete, setEquipementToDelete] = useState<Equipement | null>(null);
  const [isDeletingEquipement, setIsDeletingEquipement] = useState<boolean>(false);
  const [qrEquipement, setQrEquipement] = useState<Equipement | null>(null);
  const [isClientQrModalOpen, setIsClientQrModalOpen] = useState<boolean>(false);

  // Realtime Entity Locks (Consultation page: listens to locks without holding)
  const {
    activeLocks
  } = useEntityLock({
    entities: [],
    enabled: false
  });

  // Lock Confirmation State
  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    entityLabel: string;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  // Notes Client Inline Edit State
  const [noteText, setNoteText] = useState<string>("");
  const [isSavingNote, setIsSavingNote] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    if (client) {
      setNoteText(client.note || "");
    }
  }, [client]);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const handleSaveNote = async () => {
    if (!clientId) return;
    try {
      setIsSavingNote(true);
      const cleaned = noteText.trim();
      const { error } = await supabase
        .from("clients" as any)
        .update({ note: cleaned || null })
        .eq("id", clientId);

      if (error) throw error;
      setClient((prev: any) => prev ? { ...prev, note: cleaned || null } : prev);
      showToast("Notes client enregistrées avec succès !");
    } catch (err: any) {
      console.error(err);
      showToast("Erreur lors de l'enregistrement des notes : " + err.message, "error");
    } finally {
      setIsSavingNote(false);
    }
  };

  // Fetch all client information
  const fetchClientDetails = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);

    try {
      const { data: clientData, error: clientErr } = await supabase
        .from("clients" as any)
        .select(`
          *,
          telephones_client (*)
        `)
        .eq("id", clientId)
        .single();

      if (clientErr) throw clientErr;
      setClient(clientData);

      if ((clientData as any)?.group_id) {
        const { data: grp } = await supabase.from("client_groups" as any).select("*").eq("id", (clientData as any).group_id).single();
        setClientGroup((grp as any) || null);
      }

      if ((clientData as any)?.point_de_vente_id) {
        const { data: pdv } = await supabase.from("points_de_vente" as any).select("*").eq("id", (clientData as any).point_de_vente_id).single();
        setPointDeVente((pdv as any) || null);
      }

      const { data: devicesData } = await supabase
        .from("materiels" as any)
        .select(`
          *,
          sessions_materiel (*)
        `)
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });

      setDevices((devicesData as any) || []);

      const { data: equipData } = await supabase
        .from("equipements")
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });

      setEquipements((equipData as unknown as Equipement[]) || []);

      const { data: comptesData } = await supabase
        .from("comptes_client" as any)
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true });

      setClientAccounts((comptesData as any) || []);

      const { data: intersData } = await supabase
        .from("interventions_sur_site" as any)
        .select(`
          *,
          interventions_materiels (
            materiel_id,
            materiels (*)
          ),
          interventions_lignes_sur_site (*)
        `)
        .eq("client_id", clientId)
        .order("date_du_bon", { ascending: false });

      if (intersData && intersData.length > 0) {
        const interIds = intersData.map((i: any) => i.id);
        const { data: artData } = await supabase
          .from("produits_intervention" as any)
          .select("intervention_sur_site_id, nom_produit")
          .in("intervention_sur_site_id", interIds);

        const artMap: Record<string, { nom_produit: string }[]> = {};
        (artData || []).forEach((a: any) => {
          const k = a.intervention_sur_site_id;
          if (k) {
            if (!artMap[k]) artMap[k] = [];
            artMap[k].push({ nom_produit: a.nom_produit });
          }
        });

        const formatted = intersData.map((i: any) => ({
          ...i,
          lignes_articles: artMap[i.id] || []
        }));
        setInterventions(formatted);
      } else {
        setInterventions([]);
      }

      const { data: techData } = await supabase
        .from("techniciens" as any)
        .select("id, nom, prenom, couleur")
        .order("created_at", { ascending: true });
      setTechnicians((techData as any) || []);

    } catch (err: any) {
      console.error("Error fetching client details:", err);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    fetchClientDetails();
  }, [fetchClientDetails]);

  const handleDeleteEquipement = async () => {
    if (!equipementToDelete) return;
    setIsDeletingEquipement(true);
    try {
      const { error } = await supabase.from("equipements").delete().eq("id", equipementToDelete.id);
      if (error) throw error;
      setEquipementToDelete(null);
      await fetchClientDetails();
    } catch (err: any) {
      console.error("Error deleting equipement:", err);
    } finally {
      setIsDeletingEquipement(false);
    }
  };

  const clientName = client
    ? (client.societe
      ? (client.nom || client.prenom ? `${client.societe} (${[client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ")})` : client.societe)
      : [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client sans nom")
    : "Chargement...";

  const primaryPhone = client?.telephones_client?.[0]?.numero || client?.phone || null;
  const fullAddress = [
    client?.adresse,
    [client?.code_postal, client?.ville].filter(Boolean).join(" ")
  ].filter(Boolean).join(", ");

  const getTechName = (techId?: string | null) => {
    if (!techId) return "Non assigné";
    const t = technicians.find(tc => tc.id === techId);
    return t ? `${t.prenom || ""} ${t.nom || ""}`.trim() : "Non assigné";
  };

  const getTechInfo = (techId?: string | null) => {
    if (!techId) return null;
    return technicians.find(tc => tc.id === techId) || null;
  };

  const filteredInterventions = useMemo(() => {
    const query = interSearchQuery.toLowerCase().trim();
    if (!query) return interventions;
    return interventions.filter(i => {
      const dateStr = formatParisDate(i.date_du_bon || i.created_at);
      const techName = getTechName(i.vendeur_id);
      const matRef = i.materiels?.reference || "";
      const prestaNames = (i.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation).join(" ");
      const prodNames = (i.lignes_articles || []).map((p: any) => p.nom_produit).join(" ");
      return `${dateStr} ${techName} ${matRef} ${prestaNames} ${prodNames}`.toLowerCase().includes(query);
    });
  }, [interventions, interSearchQuery, technicians]);

  const getMonthYearKey = (dateStr: string | null) => {
    if (!dateStr) return "Date non renseignée";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Date non renseignée";
    const label = d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const groupedInterventions = useMemo(() => {
    const groups: { month: string; items: typeof filteredInterventions }[] = [];
    const map = new Map<string, typeof filteredInterventions>();
    filteredInterventions.forEach(inter => {
      const key = getMonthYearKey(inter.date_du_bon || inter.created_at);
      if (!map.has(key)) {
        const arr: typeof filteredInterventions = [];
        map.set(key, arr);
        groups.push({ month: key, items: arr });
      }
      map.get(key)!.push(inter);
    });
    return groups;
  }, [filteredInterventions]);

  const activeClientLock = activeLocks[`client:${clientId}`];

  const handleOpenEditClient = () => {
    if (activeClientLock && activeClientLock.technicien_nom) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: activeClientLock.technicien_nom,
        entityLabel: `Le client ${clientName}`,
        lockCreatedAt: activeClientLock.created_at || activeClientLock.last_activity_at || null,
        onConfirm: () => setIsEditModalOpen(true)
      });
      return;
    }
    setIsEditModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d13] text-white flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-semibold text-[#8b949e]">Chargement de la fiche client...</p>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="min-h-screen bg-[#090d13] text-white flex flex-col items-center justify-center space-y-4">
        <User className="w-12 h-12 text-[#8b949e]" />
        <h2 className="text-xl font-bold">Client introuvable</h2>
        <button
          type="button"
          onClick={() => handleSmartBack(router, "/clients")}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-bold transition-all"
        >
          Retour aux clients
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d13] text-white p-3.5 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto pb-16">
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

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#161b22] border border-[#30363d] rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => handleSmartBack(router, "/clients")}
            className="p-2.5 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl border border-[#30363d] transition-all cursor-pointer shadow-sm shrink-0"
            title="Retour à la page précédente"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-start gap-2 flex-wrap">
              <div className="flex items-start gap-2 min-w-0">
                <User className="w-5 h-5 sm:w-6 sm:h-6 text-blue-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex flex-col">
                  {/* Line 1: NOM */}
                  <span
                    className="text-base sm:text-2xl font-black text-white tracking-tight uppercase truncate max-w-[210px] sm:max-w-none"
                    title={client?.nom ? client.nom.toUpperCase() : client?.societe || "CLIENT"}
                  >
                    {client?.nom ? client.nom.toUpperCase() : client?.societe || "CLIENT"}
                  </span>
                  {/* Line 2: Prénom */}
                  {(client?.prenom || (client?.societe && client?.nom)) && (
                    <span
                      className="text-sm sm:text-lg font-bold text-gray-300 tracking-tight truncate max-w-[210px] sm:max-w-none"
                      title={client?.prenom || client?.nom || ""}
                    >
                      {client?.prenom || client?.nom}
                    </span>
                  )}
                </div>
              </div>

              {clientGroup && (
                <span
                  className="text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full self-start mt-0.5"
                  style={{
                    backgroundColor: `${clientGroup.couleur}20`,
                    color: clientGroup.couleur,
                    border: `1px solid ${clientGroup.couleur}40`
                  }}
                >
                  {clientGroup.nom}
                </span>
              )}
              <EntityLockBadge lock={activeClientLock} />
            </div>
            <p className="text-xs text-[#8b949e] mt-1 flex items-center gap-2">
              <span>Enregistré le {formatParisDate(client.created_at)}</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline font-mono text-gray-400">ID: {client.id.slice(0, 8)}...</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
          <button
            type="button"
            onClick={() => setIsClientQrModalOpen(true)}
            className="flex items-center gap-2 bg-[#21262d] hover:bg-[#30363d] text-purple-400 hover:text-white border border-[#30363d] px-3.5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
            title="Afficher le QR code vCard pour smartphone"
          >
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline">QR Contact</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedEquipementForEdit(null);
              setIsEquipementModalOpen(true);
            }}
            className="flex items-center gap-2 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white border border-[#30363d] px-3.5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            <Cpu className="w-4 h-4" />
            <span>Nouvel Équipement</span>
          </button>
          <button
            type="button"
            onClick={handleOpenEditClient}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs shadow-lg transition-all cursor-pointer ${
              activeClientLock
                ? "bg-gradient-to-r from-amber-700 to-rose-700 hover:from-amber-600 hover:to-rose-600 text-white border border-rose-500 shadow-rose-950/40"
                : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-900/30"
            }`}
          >
            <Edit className="w-4 h-4" />
            <span>Modifier la Fiche</span>
          </button>
          <button
            type="button"
            onClick={() => router.push(`/interventions?clientId=${clientId}&clientName=${encodeURIComponent(clientName)}`)}
            className="hidden sm:flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle Intervention</span>
          </button>
        </div>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2 border-b border-[#30363d] pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("info")}
          className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "info" ? "bg-blue-600 text-white shadow-md shadow-blue-900/30" : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
          }`}
          title="Fiche Client"
        >
          <User className="w-4 h-4" />
          <span className="hidden sm:inline">Fiche Client</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("materiel")}
          className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "materiel" ? "bg-blue-600 text-white shadow-md shadow-blue-900/30" : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
          }`}
          title="Appareils"
        >
          <Laptop className="w-4 h-4" />
          <span className="hidden sm:inline">Appareils</span>
          <span className={`text-[10px] sm:text-[11px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeTab === "materiel" ? "bg-white/20 text-white" : "bg-[#21262d] text-gray-300"}`}>
            {devices.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("equipements")}
          className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "equipements" ? "bg-blue-600 text-white shadow-md shadow-blue-900/30" : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
          }`}
          title="Équipements"
        >
          <Cpu className="w-4 h-4" />
          <span className="hidden sm:inline">Équipements</span>
          <span className={`text-[10px] sm:text-[11px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeTab === "equipements" ? "bg-white/20 text-white" : "bg-[#21262d] text-gray-300"}`}>
            {equipements.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("interventions")}
          className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "interventions" ? "bg-blue-600 text-white shadow-md shadow-blue-900/30" : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
          }`}
          title="Interventions"
        >
          <Wrench className="w-4 h-4" />
          <span className="hidden sm:inline">Interventions</span>
          <span className={`text-[10px] sm:text-[11px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeTab === "interventions" ? "bg-white/20 text-white" : "bg-[#21262d] text-gray-300"}`}>
            {interventions.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("stats")}
          className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "stats" ? "bg-blue-600 text-white shadow-md shadow-blue-900/30" : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
          }`}
          title="Statistiques"
        >
          <TrendingUp className="w-4 h-4" />
          <span className="hidden sm:inline">Statistiques</span>
        </button>
      </div>

      {activeTab === "info" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-lg">
            <h3 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2 text-blue-400">
              <Building className="w-4 h-4" />
              <span>Identité & Affectation</span>
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[#8b949e] block text-[11px]">Société / Raison sociale</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{client.societe || "Particulier"}</span>
                  {client.societe && <CopyButton value={client.societe} title="Copier la société" />}
                </div>
              </div>
              {(client.nom || client.prenom) && (
                <div>
                  <span className="text-[#8b949e] block text-[11px]">Nom & Prénom</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{[client.prenom, client.nom?.toUpperCase()].filter(Boolean).join(" ")}</span>
                    <CopyButton value={[client.prenom, client.nom?.toUpperCase()].filter(Boolean).join(" ")} title="Copier le nom complet" />
                  </div>
                </div>
              )}
              {pointDeVente && (
                <div>
                  <span className="text-[#8b949e] block text-[11px]">Point de Vente de rattachement</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{pointDeVente.nom}</span>
                    <CopyButton value={pointDeVente.nom} title="Copier le point de vente" />
                  </div>
                </div>
              )}
              {client.pass && (
                <div className="p-3 bg-[#0d1117] border border-amber-900/40 rounded-xl flex items-center justify-between gap-2">
                  <div>
                    <span className="text-amber-400 block text-[10px] uppercase font-bold tracking-wider">Pass Session Client</span>
                    <span className="font-mono font-bold text-amber-300 text-sm select-all">{client.pass}</span>
                  </div>
                  <CopyButton value={client.pass} title="Copier le pass" className="text-amber-400 hover:text-amber-300 hover:bg-amber-950/40" />
                </div>
              )}
              {normalizeEnLienAvec(client.en_lien_avec).length > 0 && (
                <div className="pt-2 border-t border-[#30363d]/60">
                  <span className="text-[#8b949e] block text-[11px] mb-1.5 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-blue-400" />
                    <span>En lien avec (Contacts associés)</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {normalizeEnLienAvec(client.en_lien_avec).map((t: string, idx: number) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-950/40 border border-blue-800/40 text-blue-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
              <h3 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2 text-emerald-400">
                <Phone className="w-4 h-4" />
                <span>Coordonnées & Contact</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsClientQrModalOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-950/40 hover:bg-purple-900/60 border border-purple-800/50 text-purple-300 hover:text-white transition-all cursor-pointer"
                title="Afficher le QR code vCard"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR Code</span>
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[#8b949e] block text-[11px]">Email</span>
                {client.email ? (
                  <div className="flex items-center justify-between gap-2">
                    <a href={`mailto:${client.email}`} className="text-blue-400 hover:underline flex items-center gap-1.5 font-medium truncate">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{client.email}</span>
                    </a>
                    <CopyButton value={client.email} title="Copier l'email" />
                  </div>
                ) : (
                  <span className="text-[#8b949e] italic">Non renseigné</span>
                )}
              </div>
              <div>
                <span className="text-[#8b949e] block text-[11px] mb-1">Téléphone(s)</span>
                {client.telephones_client && client.telephones_client.length > 0 ? (
                  <div className="space-y-1.5">
                    {client.telephones_client.map((tel: any) => {
                      const contactName = [tel.prenom, tel.nom].filter(Boolean).join(" ").trim();
                      const label = tel.titre || (!contactName ? "Principal" : "");
                      return (
                        <div key={tel.id} className="flex items-center justify-between gap-2 p-2 bg-[#0d1117] rounded-xl border border-[#30363d]">
                          <div className="flex items-center gap-2 min-w-0">
                            <PhoneLink phone={tel.numero} className="font-mono text-emerald-400 hover:underline font-semibold text-xs shrink-0" />
                            <WhatsAppButton phone={tel.numero} size="icon-only" />
                            <CopyButton value={tel.numero} title="Copier ce numéro" />
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0 justify-end">
                            {contactName && (
                              <span className="text-[11px] font-medium text-white truncate max-w-[140px]" title={contactName}>
                                {contactName}
                              </span>
                            )}
                            {label && (
                              <span className="text-[10px] text-[#8b949e] shrink-0">
                                {contactName ? `(${label})` : label}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {primaryPhone ? (
                        <PhoneLink phone={primaryPhone} className="font-mono text-emerald-300 hover:underline font-semibold text-xs" />
                      ) : (
                        <span className="font-mono text-emerald-300">Non renseigné</span>
                      )}
                      {primaryPhone && <WhatsAppButton phone={primaryPhone} size="icon-only" />}
                    </div>
                    {primaryPhone && <CopyButton value={primaryPhone} title="Copier ce numéro" />}
                  </div>
                )}
              </div>
              <div>
                <span className="text-[#8b949e] block text-[11px]">Adresse</span>
                {fullAddress ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 text-gray-200">
                      <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{fullAddress}</span>
                    </div>
                    <CopyButton value={fullAddress} title="Copier l'adresse complète" />
                  </div>
                ) : (
                  <span className="text-[#8b949e] italic">Non renseignée</span>
                )}
              </div>
            </div>
          </div>

          {/* COMPTES DU CLIENT (GOOGLE, APPLE, MAIL) */}
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-lg md:col-span-2">
            <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
              <h3 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2 text-purple-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Comptes du Client</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-purple-950/60 text-purple-300 border border-purple-800/40">
                  {clientAccounts.length}
                </span>
              </h3>
              <button
                type="button"
                onClick={handleOpenEditClient}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-950/40 hover:bg-purple-900/60 border border-purple-800/50 text-purple-300 hover:text-white transition-all cursor-pointer"
                title="Gérer les comptes du client"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Gérer les comptes</span>
              </button>
            </div>
            <ClientAccountsBadgeList
              accounts={clientAccounts}
              emptyMessage="Aucun compte client (Google, Apple, Mail) enregistré. Cliquez sur 'Gérer les comptes' ou 'Modifier la Fiche' pour en ajouter."
            />
          </div>
          {/* NOTES & MÉMOS DU CLIENT (ÉDITION DIRECTE) */}
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-lg md:col-span-2">
            <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
              <h3 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2 text-amber-400">
                <FileText className="w-4 h-4" />
                <span>Notes & Informations Client</span>
              </h3>
              <div className="flex items-center gap-2">
                {noteText && <CopyButton value={noteText} title="Copier les notes" />}
                <button
                  type="button"
                  onClick={handleSaveNote}
                  disabled={isSavingNote || noteText === (client.note || "")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    noteText !== (client.note || "")
                      ? "bg-amber-500 hover:bg-amber-400 text-black shadow-lg shadow-amber-500/25"
                      : "bg-[#21262d] text-[#8b949e] border border-[#30363d] opacity-60 cursor-not-allowed"
                  }`}
                >
                  {isSavingNote ? (
                    <span>Enregistrement...</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{noteText !== (client.note || "") ? "Enregistrer la note" : "Enregistré"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Saisissez ici des notes, instructions d'accès, préférences ou particularités concernant ce client..."
              rows={4}
              className="w-full bg-[#0d1117] border border-[#30363d] focus:border-amber-500/80 rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none transition-all leading-relaxed resize-y font-normal"
            />
            <div className="flex items-center justify-between text-[11px] text-[#8b949e] pt-0.5">
              <span>Ces notes sont privées et accessibles par tous les techniciens sur la fiche du client.</span>
              {noteText !== (client.note || "") && (
                <span className="text-amber-400 font-semibold flex items-center gap-1">
                  ● Modifications non enregistrées
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "materiel" && (
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl overflow-hidden animate-in fade-in duration-200">
          <div className="bg-[#0d1117] border-b border-[#30363d] p-3.5 sm:px-6 sm:py-4 flex items-center justify-between gap-3">
            <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
              <Laptop className="w-4 h-4 text-emerald-400" />
              <span>Appareils Enregistrés</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 font-mono">
                {devices.length}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setIsCreateDeviceOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-emerald-400 hover:text-white rounded-xl text-xs font-semibold border border-[#30363d] transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ajouter un Appareil</span>
              <span className="inline sm:hidden">Nouveau</span>
            </button>
          </div>
          {devices.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <Laptop className="w-10 h-10 text-[#8b949e] mx-auto opacity-40" />
              <p className="text-sm font-semibold text-gray-300">Aucun appareil enregistré pour ce client</p>
              <p className="text-xs text-[#8b949e]">Ajoutez un ordinateur ou un équipement pour suivre ses accès et interventions.</p>
            </div>
          ) : (
            <div className="p-3.5 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {devices.map(device => {
                const deviceLock = activeLocks[`materiel:${device.id}`];
                const sessionCount = (device as any).sessions_materiel?.length || 0;
                return (
                  <Link
                    key={device.id}
                    href={`/materiel/${device.id}`}
                    className="bg-[#0d1117] border border-[#30363d] hover:border-emerald-500/60 hover:bg-[#161b22] rounded-2xl px-5 sm:px-6 py-7 sm:py-8 min-h-[140px] shadow-md transition-all cursor-pointer group flex items-center justify-between gap-4"
                  >
                    {/* Left: Brand Icon + Shifted Text Info */}
                    <div className="flex items-center gap-4 sm:gap-5 min-w-0 flex-1">
                      {/* Brand Logo Container (Doubled / Enlarged) */}
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#161b22] border border-[#30363d] group-hover:border-emerald-500/50 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-105 transition-all">
                        <NetbiosLogo
                          typeOrNetbios={device.reference}
                          marque={device.marque}
                          size={32}
                          fallback={<Laptop className="w-7 h-7 text-emerald-400" />}
                        />
                      </div>

                      {/* Text details shifted to the right of the icon */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-base sm:text-lg group-hover:text-emerald-400 transition-colors truncate">
                            {device.reference}
                          </span>
                          {device.authenticator && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              2FA
                            </span>
                          )}
                          <EntityLockBadge lock={deviceLock} />
                        </div>

                        <p className="text-xs sm:text-sm text-[#8b949e] truncate">
                          {[device.marque, device.modele].filter(Boolean).join(" ")}
                          {[device.marque, device.modele].some(Boolean) ? " • " : ""}
                          {(device as any).produit_type || "Appareil"}
                        </p>
                      </div>
                    </div>

                    {/* Right: Sessions badge */}
                    <span className="text-xs sm:text-sm px-3.5 py-2 rounded-xl bg-[#161b22] border border-[#30363d] text-gray-300 font-medium shrink-0 group-hover:border-[#484f58] transition-colors">
                      Sessions : <span className="font-mono font-bold text-white">{sessionCount}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "equipements" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-blue-400" />
                <span>Équipements & Périphériques</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-950 border border-blue-800 text-blue-300 font-mono">
                  {equipements.length}
                </span>
              </h2>
              <p className="text-xs text-[#8b949e]">
                Inventaire des périphériques et équipements associés à ce client
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedEquipementForEdit(null);
                setIsEquipementModalOpen(true);
              }}
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-lg shadow-blue-900/30 transition-all cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvel Équipement</span>
            </button>
          </div>

          {equipements.length === 0 ? (
            <div className="bg-[#161b22] border border-dashed border-[#30363d] rounded-2xl p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mx-auto">
                <Cpu className="w-6 h-6" />
              </div>
              <div>
                <p className="font-bold text-white text-sm">Aucun équipement enregistré</p>
                <p className="text-xs text-[#8b949e] mt-1">
                  Ce client n'a aucun équipement ou périphérique inventorié pour le moment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEquipementForEdit(null);
                  setIsEquipementModalOpen(true);
                }}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-blue-400 hover:text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un premier équipement</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {equipements.map((eq) => {
                const conf = ETAT_CONFIG[eq.etat] || ETAT_CONFIG["Fonctionnel"];
                return (
                  <div
                    key={eq.id}
                    className="bg-[#161b22] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4.5 space-y-3.5 shadow-md transition-all group flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      {/* Type & Etat */}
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
                      <div className="bg-[#0d1117]/80 rounded-xl p-3 border border-[#30363d]/50 space-y-2 text-xs">
                        <div className="flex items-center gap-2 text-[#8b949e]">
                          <Calendar className="w-3.5 h-3.5 text-blue-400" />
                          <span>
                            Date d'équipement : <strong className="text-white font-medium">{formatParisDate(eq.date_equipement)}</strong>
                          </span>
                        </div>
                        {eq.notes ? (
                          <div className="flex items-start gap-2 pt-1 border-t border-[#30363d]/40">
                            <FileText className="w-3.5 h-3.5 text-[#8b949e] shrink-0 mt-0.5" />
                            <span className="text-[#8b949e] text-[11px] leading-relaxed line-clamp-3">
                              {eq.notes}
                            </span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#8b949e]/60 italic">
                            Aucune note spécifique
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions footer */}
                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#30363d]/40">
                      <button
                        type="button"
                        onClick={() => setQrEquipement(eq)}
                        className="p-1.5 bg-[#0d1117] hover:bg-purple-950/40 text-[#8b949e] hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-xl transition-colors cursor-pointer"
                        title="Imprimer étiquette QR"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEquipementForEdit(eq);
                            setIsEquipementModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-[#0d1117] hover:bg-[#21262d] text-blue-400 hover:text-blue-300 border border-[#30363d] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Modifier"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Modifier</span>
                        </button>
                        <Link
                          href={`/equipements/${eq.id}`}
                          className="p-1.5 bg-[#0d1117] hover:bg-purple-950/40 text-purple-400 hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-xl transition-colors cursor-pointer"
                          title="Voir la fiche détaillée"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setEquipementToDelete(eq)}
                          className="p-1.5 bg-[#0d1117] hover:bg-red-950/60 text-red-400 hover:text-red-300 border border-[#30363d] hover:border-red-800/60 rounded-xl transition-colors cursor-pointer"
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
          )}
        </div>
      )}

      {activeTab === "interventions" && (
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl overflow-hidden animate-in fade-in duration-200">
          <div className="bg-[#0d1117] border-b border-[#30363d] p-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-400" />
                <span>Interventions</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-950 border border-blue-800 text-blue-300 font-mono">
                  {filteredInterventions.length}
                </span>
              </h2>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#8b949e]" />
                <input
                  type="text"
                  placeholder="Rechercher..."
                  value={interSearchQuery}
                  onChange={e => setInterSearchQuery(e.target.value)}
                  className="bg-[#161b22] border border-[#30363d] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 w-full"
                />
                {interSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setInterSearchQuery("")}
                    className="absolute right-2.5 top-2 text-[#8b949e] hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => router.push(`/interventions?clientId=${clientId}&clientName=${encodeURIComponent(clientName)}`)}
                className="shrink-0 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Nouvelle Intervention</span>
                <span className="inline sm:hidden">Nouveau</span>
              </button>
            </div>
          </div>
          {groupedInterventions.length > 0 ? (
            <>
              <div className="block md:hidden p-3.5 space-y-4">
                {groupedInterventions.map((group) => (
                  <div key={group.month} className="space-y-3">
                    <div className="flex items-center gap-3 my-2 px-1">
                      <div className="h-[1px] bg-[#30363d] flex-1" />
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-blue-400 px-3.5 py-1 bg-[#161b22] border border-[#30363d] rounded-full shadow-sm flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-400" />
                        <span>{group.month} ({group.items.length})</span>
                      </span>
                      <div className="h-[1px] bg-[#30363d] flex-1" />
                    </div>
                    {group.items.map((inter: any) => {
                      const techName = getTechName(inter.vendeur_id);
                      const techInfo = getTechInfo(inter.vendeur_id);
                      const prestations = (inter.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation);
                      const produits = (inter.lignes_articles || []).map((p: any) => p.nom_produit);
                      const totalItems = [...prestations, ...produits];
                      return (
                        <div
                          key={inter.id}
                          onClick={() => router.push(`/interventions/${inter.id}`)}
                          className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4 space-y-3 shadow-md transition-all active:scale-[0.99] cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#161b22] border border-[#30363d] text-white font-extrabold text-sm sm:text-base">
                                <Calendar className="w-4 h-4 text-blue-400" />
                                <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                              </span>
                              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                                {inter.is_trsh ? "TRSH" : "Standard"}
                              </span>
                            </div>
                            <span className="font-mono font-black text-emerald-400 text-sm sm:text-base">
                              {(Number(inter.total_ca_ht) || Number(inter.prix) || 0).toFixed(2)} € HT
                            </span>
                          </div>
                          {(() => {
                            const devs = (inter.interventions_materiels || []).map((im: any) => im.materiels).filter(Boolean);
                            if (devs.length === 0 && inter.materiels) devs.push(inter.materiels);
                            if (devs.length === 0) return null;
                            return (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {devs.map((d: any) => (
                                  <div key={d.id} className="flex items-center gap-1 text-xs text-blue-300 font-semibold bg-blue-950/40 border border-blue-800/40 px-2 py-0.5 rounded-lg w-fit">
                                    <Laptop className="w-3.5 h-3.5 text-blue-400" />
                                    <span>{d.reference || "Appareil"}</span>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                          <div className="space-y-1 bg-[#161b22]/60 p-2.5 rounded-xl border border-[#30363d]/50">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] block">
                              Prestations & Articles ({totalItems.length})
                            </span>
                            {totalItems.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {totalItems.slice(0, 3).map((item: string, idx: number) => (
                                  <span key={idx} className="text-[11px] font-medium text-gray-200 bg-[#21262d] px-2 py-0.5 rounded-lg truncate max-w-full">
                                    {item}
                                  </span>
                                ))}
                                {totalItems.length > 3 && (
                                  <span className="text-[10px] text-blue-400 font-semibold self-center">
                                    +{totalItems.length - 3} autre(s)
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-[#8b949e] italic">Intervention générale</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[#8b949e] font-medium pt-1 border-t border-[#30363d]/60">
                            {techInfo?.couleur && (
                              <span
                                className="w-2 h-2 rounded-full inline-block shrink-0 shadow-sm"
                                style={{ backgroundColor: techInfo.couleur }}
                              />
                            )}
                            <User className="w-3 h-3 text-[#8b949e]" />
                            <span>Tech : {techName}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* DESKTOP TABLE VIEW (>= md) WITH MONTH SEPARATORS */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0d1117] text-[#8b949e] uppercase font-bold border-b border-[#30363d] text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Date / Réf</th>
                      <th className="py-3 px-4">Appareil</th>
                      <th className="py-3 px-4">Prestations & Articles</th>
                      <th className="py-3 px-4">Technicien</th>
                      <th className="py-3 px-4 text-right">Montant HT</th>
                      <th className="py-3 px-4 text-center">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]/50">
                    {groupedInterventions.map((group) => (
                      <React.Fragment key={group.month}>
                        <tr className="bg-[#161b22]">
                          <td colSpan={6} className="py-2.5 px-4">
                            <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-blue-400 flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-blue-400" />
                              <span>{group.month} ({group.items.length})</span>
                            </span>
                          </td>
                        </tr>
                        {group.items.map((inter: any) => {
                          const prestations = (inter.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation);
                          const produits = (inter.lignes_articles || []).map((p: any) => p.nom_produit);
                          const totalItems = [...prestations, ...produits];
                          return (
                            <tr key={inter.id} onClick={() => router.push(`/interventions/${inter.id}`)} className="hover:bg-blue-600/10 transition-colors cursor-pointer group">
                              <td className="py-3.5 px-4">
                                <div className="font-extrabold text-white text-sm flex items-center gap-2">
                                  <Calendar className="w-4 h-4 text-blue-400" />
                                  <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                                </div>
                                <span className="text-[10px] font-mono text-[#8b949e]">ID: {inter.id.slice(0, 8)}</span>
                              </td>
                              <td className="py-3.5 px-4">
                                {(() => {
                                  const devs = (inter.interventions_materiels || []).map((im: any) => im.materiels).filter(Boolean);
                                  if (devs.length === 0 && inter.materiels) devs.push(inter.materiels);
                                  if (devs.length === 0) return <span className="text-[#8b949e] italic text-[11px]">-</span>;
                                  return (
                                    <div className="flex flex-col gap-1">
                                      {devs.map((d: any) => (
                                        <span key={d.id} className="font-bold text-emerald-400 flex items-center gap-1">
                                          <Laptop className="w-3 h-3 text-emerald-400 shrink-0" />
                                          <span>{d.reference || "Appareil"}</span>
                                        </span>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-3.5 px-4 max-w-xs">
                                {totalItems.length > 0 ? (
                                  <div className="space-y-0.5">
                                    <span className="text-white font-medium truncate block">{totalItems[0]}</span>
                                    {totalItems.length > 1 && <span className="text-[10px] text-[#8b949e]">+ {totalItems.length - 1} autre(s)</span>}
                                  </div>
                                ) : <span className="text-[#8b949e] italic">Intervention générale</span>}
                              </td>
                              <td className="py-3.5 px-4 text-gray-300">{getTechName(inter.vendeur_id)}</td>
                              <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-400">{(Number(inter.total_ca_ht) || Number(inter.prix) || 0).toFixed(2)} €</td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">{inter.is_trsh ? "TRSH" : "Standard"}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="p-8 text-center space-y-3">
              <Wrench className="w-8 h-8 mx-auto text-[#8b949e]/40" />
              <p className="text-xs text-[#8b949e]">{interSearchQuery ? "Aucune intervention ne correspond à votre recherche." : "Aucune intervention enregistrée pour ce client."}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "stats" && (
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-6 space-y-4 shadow-lg animate-in fade-in duration-200">
          <h3 className="font-bold text-white text-sm flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-400" />
            <span>Synthèse du Client</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
              <span className="text-[11px] text-[#8b949e] uppercase font-bold">Total Interventions</span>
              <p className="text-2xl font-black text-blue-400 font-mono">{interventions.length}</p>
            </div>
            <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
              <span className="text-[11px] text-[#8b949e] uppercase font-bold">Appareils Actifs</span>
              <p className="text-2xl font-black text-emerald-400 font-mono">{devices.length}</p>
            </div>
            <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
              <span className="text-[11px] text-[#8b949e] uppercase font-bold">Chiffre d'Affaires HT</span>
              <p className="text-2xl font-black text-teal-400 font-mono">
                {interventions.reduce((sum, i) => sum + (Number(i.total_ca_ht) || Number(i.prix) || 0), 0).toFixed(2)} €
              </p>
            </div>
          </div>
        </div>
      )}

      {isEditModalOpen && client && (
        <ClientDetailsModal
          isOpen={isEditModalOpen}
          client={client}
          onClose={() => {
            setIsEditModalOpen(false);
            fetchClientDetails();
          }}
          onClientUpdated={fetchClientDetails}
        />
      )}

      {/* SUB-MODAL 2: CREATE DEVICE MODAL */}
      {isCreateDeviceOpen && client && (
        <CreateMaterielModal
          isOpen={isCreateDeviceOpen}
          clientId={client.id}
          clientName={clientName}
          onClose={() => setIsCreateDeviceOpen(false)}
          onCreated={() => {
            setIsCreateDeviceOpen(false);
            fetchClientDetails();
          }}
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

      {/* EQUIPEMENT MODAL (CREATE / EDIT) */}
      {isEquipementModalOpen && (
        <EquipementModal
          isOpen={isEquipementModalOpen}
          onClose={() => {
            setIsEquipementModalOpen(false);
            setSelectedEquipementForEdit(null);
          }}
          equipement={selectedEquipementForEdit}
          preselectedClientId={clientId}
          preselectedClientName={clientName}
          onSaved={() => {
            fetchClientDetails();
          }}
        />
      )}

      {/* CONFIRM DELETE EQUIPEMENT MODAL */}
      <ConfirmDeleteModal
        isOpen={Boolean(equipementToDelete)}
        title="Supprimer cet équipement ?"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'équipement "${equipementToDelete?.nom}" (${equipementToDelete?.type}) ? Cette action est irréversible.`}
        confirmLabel="Supprimer l'équipement"
        isDeleting={isDeletingEquipement}
        onConfirm={handleDeleteEquipement}
        onClose={() => setEquipementToDelete(null)}
      />

      {/* EQUIPEMENT QR MODAL */}
      <EquipementQrModal
        isOpen={Boolean(qrEquipement)}
        onClose={() => setQrEquipement(null)}
        equipement={qrEquipement}
        clientName={
          client
            ? (client.societe?.trim()
              ? client.societe.trim()
              : [client.prenom, client.nom].filter(Boolean).join(" "))
            : null
        }
      />

      {/* CLIENT VCARD QR MODAL */}
      <ClientVCardQrModal
        isOpen={isClientQrModalOpen}
        onClose={() => setIsClientQrModalOpen(false)}
        client={client}
      />
    </div>
  );
}
