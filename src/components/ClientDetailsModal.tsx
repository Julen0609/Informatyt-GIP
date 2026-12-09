"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatParisDateTime, formatParisDate } from "@/lib/dateUtils";
import { formatPrenom } from "@/lib/stringUtils";
import { syncInterventionPayments } from "@/lib/paymentService";
import {
  Users,
  Phone,
  Mail,
  MapPin,
  Building,
  FileText,
  Calendar,
  Key,
  Plus,
  Trash2,
  Edit2,
  Save,
  X,
  Laptop,
  ShieldCheck,
  CheckCircle,
  Eye,
  GitMerge,
  AlertTriangle,
  BarChart3,
  Globe,
  ExternalLink,
  Search,
  Wrench,
  User,
  DollarSign,
  Lock,
  Monitor,
  Cpu,
  QrCode,
  ArrowRight,
  Copy,
  Check,
  Loader2
} from "lucide-react";
import ClientVCardQrModal from "@/components/ClientVCardQrModal";
import { isAppleBrand } from "@/lib/netbiosUtils";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import CustomDatePicker from "@/components/CustomDatePicker";
import CustomDateRangePicker from "@/components/CustomDateRangePicker";
import { formatClientInfoForClipboard } from "@/lib/clientContactUtils";
import { getGranularityForRange, generateDateBuckets, Granularity } from "@/lib/stats/granularity";
import { aggregateClientStats, AggregatedClientStat } from "@/lib/stats/presential-aggregator";
import { fetchCitiesByPostalCode, EUROPEAN_COUNTRIES } from "@/lib/geo";
import { ClientMergeModal } from "@/components/ClientMergeModal";
import CreateMaterielModal from "@/components/CreateMaterielModal";
import EquipementModal from "@/components/EquipementModal";
import EquipementQrModal from "@/components/EquipementQrModal";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";
import { Equipement, ETAT_CONFIG } from "@/types/equipement";
import CustomSelect from "@/components/CustomSelect";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "@/components/LockWarningBanner";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import LockTimerBadge from "@/components/LockTimerBadge";
import UnsavedChangesModal from "@/components/UnsavedChangesModal";
import { EnLienAvecTagsInput } from "@/components/EnLienAvecTagsInput";
import { normalizeEnLienAvec } from "@/lib/clientSearchUtils";
import { ClientAccountsSection } from "@/components/ClientAccountsSection";
import { ClientAccountsBadgeList } from "@/components/ClientAccountsBadgeList";
import { CompteClient } from "@/types/compteClient";
import InterventionEditor, {
  PrestationLine,
  ProduitLine,
  VenteAbonnementLine,
  AbonnementLine,
  TicketLine,
  PartenaireLine,
  AssignedMaterial,
  MagicInterventionLine
} from "@/components/InterventionEditor";
import { processInterventionRecurrence } from "@/lib/recurrenceUtils";

export interface ClientTelephone {
  id?: string;
  client_id?: string;
  titre: string;
  numero: string;
  nom?: string | null;
  prenom?: string | null;
}

export interface ClientModalData {
  id: string;
  nom: string | null;
  prenom: string | null;
  email: string | null;
  phone?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  pays?: string | null;
  societe?: string | null;
  siren?: string | null;
  siret?: string | null;
  numero_tva?: string | null;
  note?: string | null;
  date_acquisition?: string | null;
  point_de_vente_id?: string | null;
  group_id?: string | null;
  catalogue_group_id?: string | null;
  pass?: string | null;
  memo_pass?: string | null;
  date_anniversaire?: string | null;
  en_lien_avec?: any;
  telephones_client?: ClientTelephone[];
}

interface ClientGroup {
  id: string;
  nom: string;
  couleur: string;
}

interface CatalogueGroupModalItem {
  id: string;
  nom: string;
  color?: string | null;
  is_default: boolean;
}

export interface Materiel {
  id: string;
  reference: string;
  authenticator: boolean;
  notes: string | null;
  client_id: string | null;
  modele: string | null;
  marque: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  reference_apple?: string | null;
  sessions_materiel?: { login_session: string; pass_session: string }[];
}

interface PointDeVente {
  id: string;
  nom: string;
}

export function ClientDetailsModal({
  client,
  isOpen,
  onClose,
  onClientUpdated,
  onClientDeleted,
  allClients = []
}: {
  client: ClientModalData | null;
  isOpen: boolean;
  onClose: () => void;
  onClientUpdated?: (updatedClient: ClientModalData) => void;
  onClientDeleted?: (clientId: string) => void;
  allClients?: ClientModalData[];
}) {
  // Form State
  const [editClientForm, setEditClientForm] = useState<ClientModalData | null>(null);
  const [editClientTelephones, setEditClientTelephones] = useState<ClientTelephone[]>([]);
  const [editClientAccounts, setEditClientAccounts] = useState<CompteClient[]>([]);
  const [editCitySuggestions, setEditCitySuggestions] = useState<string[]>([]);
  const [pointsDeVente, setPointsDeVente] = useState<PointDeVente[]>([]);
  const [clientGroups, setClientGroups] = useState<ClientGroup[]>([]);
  const [catalogueGroups, setCatalogueGroups] = useState<CatalogueGroupModalItem[]>([]);
  const [initialClientSnapshot, setInitialClientSnapshot] = useState<string>("");
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
  const [isClientQrModalOpen, setIsClientQrModalOpen] = useState(false);
  const [isSavingClient, setIsSavingClient] = useState(false);

  // Sub-items of client
  const [clientDevices, setClientDevices] = useState<Materiel[]>([]);
  const [clientEquipements, setClientEquipements] = useState<Equipement[]>([]);
  const [clientInterventions, setClientInterventions] = useState<any[]>([]);
  const [clientModalTab, setClientModalTab] = useState<"info" | "equipements" | "interventions" | "stats">("info");

  // Equipment modal & deletion state
  const [isEquipementModalOpen, setIsEquipementModalOpen] = useState(false);
  const [selectedEquipementForEdit, setSelectedEquipementForEdit] = useState<Equipement | null>(null);
  const [equipementToDelete, setEquipementToDelete] = useState<Equipement | null>(null);
  const [isDeletingEquipement, setIsDeletingEquipement] = useState(false);
  const [qrEquipement, setQrEquipement] = useState<Equipement | null>(null);

  const isDirty = useMemo(() => {
    if (!initialClientSnapshot || !editClientForm) return false;
    const currentSnap = JSON.stringify({
      nom: editClientForm.nom || "",
      prenom: editClientForm.prenom || "",
      email: editClientForm.email || "",
      adresse: editClientForm.adresse || "",
      code_postal: editClientForm.code_postal || "",
      ville: editClientForm.ville || "",
      pays: editClientForm.pays || "France",
      societe: editClientForm.societe || "",
      siren: editClientForm.siren || "",
      siret: editClientForm.siret || "",
      numero_tva: editClientForm.numero_tva || "",
      point_de_vente_id: editClientForm.point_de_vente_id || "",
      group_id: editClientForm.group_id || "",
      catalogue_group_id: editClientForm.catalogue_group_id || "",
      pass: editClientForm.pass || "",
      memo_pass: editClientForm.memo_pass || "",
      date_anniversaire: editClientForm.date_anniversaire || "",
      note: editClientForm.note || "",
      en_lien_avec: normalizeEnLienAvec(editClientForm.en_lien_avec),
      telephones: editClientTelephones.map(t => ({ titre: t.titre, numero: t.numero, nom: t.nom || "", prenom: t.prenom || "" })),
      accounts: editClientAccounts.map(a => ({ type: a.type, nom_boite: a.nom_boite || "", email: a.email, password: a.password || "" }))
    });
    return currentSnap !== initialClientSnapshot;
  }, [editClientForm, editClientTelephones, editClientAccounts, initialClientSnapshot]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  const backdropHandlers = useBackdropDismiss(handleRequestClose, { enableEscape: false });
  const readOnlyBackdropHandlers = useBackdropDismiss(
    useCallback(() => setReadOnlyDeviceModal({ isOpen: false, device: null, sessions: [], mails: [], browsers: [] }), []),
    { enableEscape: false }
  );

  // Entity lock for client edition
  const clientEntitiesToLock = useMemo(() => {
    if (!client?.id) return [];
    return [{ entityType: "client", entityId: client.id }];
  }, [client?.id]);

  const handleSessionExpired = useCallback(() => {
    showSessionExpiredModal("la fiche client");
    onClose();
  }, [onClose]);

  const {
    isLockedByOther: isClientLockedByOther,
    lockedByEmail: clientLockedByEmail,
    activeLocks,
    currentTechEmail,
    remainingSeconds,
    formattedCountdown
  } = useEntityLock({
    entities: clientEntitiesToLock,
    enabled: Boolean(isOpen && client?.id),
    onSessionExpired: handleSessionExpired
  });

  // Lock Warning Confirmation Modal State
  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    entityLabel: string;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  // Stats in modal
  const [clientDateFrom, setClientDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().substring(0, 10);
  });
  const [clientDateTo, setClientDateTo] = useState(() => new Date().toISOString().substring(0, 10));
  const [clientGranularity, setClientGranularity] = useState<Granularity>("day");
  const [clientChartData, setClientChartData] = useState<AggregatedClientStat[]>([]);
  const [loadingClientStats, setLoadingClientStats] = useState(false);

  // Sub-modals inside client details
  const [isCreateMaterielOpen, setIsCreateMaterielOpen] = useState(false);
  const [readOnlyDeviceModal, setReadOnlyDeviceModal] = useState<{
    isOpen: boolean;
    device: Materiel | null;
    sessions: { login_session: string; pass_session: string }[];
    mails: { login: string; password?: string }[];
    browsers: { navigateur: string; login: string; pass: string }[];
  }>({
    isOpen: false,
    device: null,
    sessions: [],
    mails: [],
    browsers: []
  });

  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [isEditDeviceModalOpen, setIsEditDeviceModalOpen] = useState(false);
  const [selectedDeviceForEdit, setSelectedDeviceForEdit] = useState<Materiel | null>(null);
  const [editDeviceForm, setEditDeviceForm] = useState<{
    reference: string;
    marque: string;
    modele: string;
    authenticator: boolean;
    notes: string;
  } | null>(null);
  const [editDeviceSessions, setEditDeviceSessions] = useState<{ login_session: string; pass_session: string }[]>([]);
  const [editDeviceBrowsers, setEditDeviceBrowsers] = useState<{ navigateur: string; login: string; pass: string }[]>([]);
  const [editDeviceMails, setEditDeviceMails] = useState<{ login: string; password?: string }[]>([]);

  const [mergeSourceClient, setMergeSourceClient] = useState<ClientModalData | null>(null);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {}
  });

  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Technicians state & helpers
  const [technicians, setTechnicians] = useState<any[]>([]);

  const getTechName = (techId?: string | null) => {
    if (!techId) return "Non assigné";
    const found = technicians.find(t => t.id === techId);
    if (!found) return "Non assigné";
    return [found.prenom, found.nom].filter(Boolean).join(" ") || found.nom || "Technicien";
  };

  const getTechInfo = (techId?: string | null) => {
    if (!techId) return null;
    return technicians.find(t => t.id === techId) || null;
  };

  // Interventions Search & Editor Modal State
  const [interSearchQuery, setInterSearchQuery] = useState("");
  const [isInterventionModalOpen, setIsInterventionModalOpen] = useState(false);
  const [isNewInterventionModalOpen, setIsNewInterventionModalOpen] = useState(false);
  const [activeInterventionId, setActiveInterventionId] = useState<string | null>(null);
  const [savingIntervention, setSavingIntervention] = useState(false);

  const [interMeta, setInterMeta] = useState<any>({
    id: "",
    date_du_bon: "",
    notes: "",
    vendeur_id: null,
    beneficiaire_id: null,
    is_trsh: false,
    is_sans_tva: false,
    total_ca_ht: 0
  });
  const [interClient, setInterClient] = useState<any>(null);
  const [interAssignedMaterials, setInterAssignedMaterials] = useState<AssignedMaterial[]>([]);
  const [interPrestations, setInterPrestations] = useState<PrestationLine[]>([]);
  const [interProduits, setInterProduits] = useState<ProduitLine[]>([]);
  const [interVentesAbonnements, setInterVentesAbonnements] = useState<VenteAbonnementLine[]>([]);
  const [interAbonnements, setInterAbonnements] = useState<AbonnementLine[]>([]);
  const [interTickets, setInterTickets] = useState<TicketLine[]>([]);
  const [interMagic, setInterMagic] = useState<MagicInterventionLine[]>([]);
  const [interPartenaires, setInterPartenaires] = useState<PartenaireLine[]>([]);

  // Load points de vente, client groups and technicians on mount
  useEffect(() => {
    async function loadPDVAndGroups() {
      const { data: pdvData } = await supabase.from("points_de_vente" as any).select("*").order("nom", { ascending: true });
      if (pdvData) setPointsDeVente(pdvData as any);

      const { data: groupsData } = await supabase.from("client_groups" as any).select("*").order("nom", { ascending: true });
      if (groupsData) setClientGroups(groupsData as any);

      const { data: catGroupsData } = await supabase.from("catalogue_groupes" as any).select("*").order("nom", { ascending: true });
      if (catGroupsData) setCatalogueGroups(catGroupsData as any);

      const { data: techData } = await supabase.from("techniciens" as any).select("id, nom, prenom, email, role, avatar_url, couleur");
      if (techData) setTechnicians(techData as any[]);
    }
    loadPDVAndGroups();
  }, []);

  // Ref to track initialized client to avoid wiping user form on parent re-renders
  const initializedClientIdRef = useRef<string | null>(null);

  // When modal opens or client ID changes, initialize state
  useEffect(() => {
    if (!isOpen || !client?.id) {
      initializedClientIdRef.current = null;
      return;
    }

    // Prevent re-initialization if already initialized for this client during the current open session
    if (initializedClientIdRef.current === client.id) {
      return;
    }
    initializedClientIdRef.current = client.id;

    setEditClientForm({
      ...client,
      nom: client.nom || "",
      prenom: client.prenom || "",
      email: client.email || "",
      adresse: client.adresse || "",
      code_postal: client.code_postal || "",
      ville: client.ville || "",
      pays: client.pays || "France",
      societe: client.societe || "",
      siren: client.siren || "",
      siret: client.siret || "",
      numero_tva: client.numero_tva || "",
      point_de_vente_id: client.point_de_vente_id || "",
      group_id: client.group_id || "",
      catalogue_group_id: client.catalogue_group_id || "",
      pass: client.pass || "",
      memo_pass: client.memo_pass || "",
      date_anniversaire: client.date_anniversaire || "",
      note: client.note || "",
      en_lien_avec: normalizeEnLienAvec(client.en_lien_avec)
    });

    setClientModalTab("info");
    loadClientDevices(client.id);
    loadClientEquipements(client.id);
    loadClientInterventions(client.id);
    loadClientTelephones(client.id);
    loadClientAccounts(client.id);

    // Fetch fresh full client record from Supabase so partial parent props (e.g., from InterventionEditor)
    // never leave memo_pass, pass, adresse, etc. empty or wipe them on save.
    let cancelled = false;
    supabase
      .from("clients" as any)
      .select("*")
      .eq("id", client.id)
      .single()
      .then(({ data: freshClient, error: freshErr }) => {
        if (cancelled) return;
        if (freshErr) {
          console.error("Error refreshing client details:", freshErr);
          return;
        }
        if (freshClient) {
          const fc = freshClient as any;
          setEditClientForm(prev => {
            if (!prev || prev.id !== fc.id) return prev;
            return {
              ...prev,
              ...fc,
              nom: fc.nom || "",
              prenom: fc.prenom || "",
              email: fc.email || "",
              adresse: fc.adresse || "",
              code_postal: fc.code_postal || "",
              ville: fc.ville || "",
              pays: fc.pays || "France",
              societe: fc.societe || "",
              siren: fc.siren || "",
              siret: fc.siret || "",
              numero_tva: fc.numero_tva || "",
              point_de_vente_id: fc.point_de_vente_id || "",
              group_id: fc.group_id || "",
              catalogue_group_id: fc.catalogue_group_id || "",
              pass: fc.pass || "",
              memo_pass: fc.memo_pass || "",
              date_anniversaire: fc.date_anniversaire || "",
              note: fc.note || "",
              en_lien_avec: normalizeEnLienAvec(fc.en_lien_avec)
            };
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, client]);

  // Options for custom dropdowns
  const groupOptions = useMemo(() => [
    { value: "", label: "Sans groupe", color: "#64748b" },
    ...clientGroups.map(g => ({
      value: g.id,
      label: g.nom,
      color: g.couleur || "#3b82f6"
    }))
  ], [clientGroups]);

  const catalogueGroupOptions = useMemo(() => [
    { value: "", label: "Catalogue par défaut", color: "#64748b" },
    ...catalogueGroups.map(g => ({
      value: g.id,
      label: g.nom,
      color: g.color || "#3b82f6"
    }))
  ], [catalogueGroups]);

  const pdvOptions = useMemo(() => [
    { value: "", label: "Aucun point de vente" },
    ...pointsDeVente.map(pdv => ({
      value: pdv.id,
      label: pdv.nom
    }))
  ], [pointsDeVente]);

  const countryOptions = useMemo(() => EUROPEAN_COUNTRIES.map(c => ({
    value: c.name,
    label: c.name
  })), []);

  const phoneTypeOptions = [
    { value: "Perso", label: "Perso", color: "#10b981" },
    { value: "Pro", label: "Pro", color: "#3b82f6" },
    { value: "Whats'app", label: "Whats'app", color: "#22c55e" },
    { value: "Autre", label: "Autre", color: "#a855f7" }
  ];

  const loadClientAccounts = async (clientId: string) => {
    try {
      const { data: accsData } = await supabase
        .from("comptes_client" as any)
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true });

      setEditClientAccounts((accsData as any[]) || []);
    } catch (err) {
      console.warn("Could not load comptes_client:", err);
      setEditClientAccounts([]);
    }
  };

  const loadClientTelephones = async (clientId: string) => {
    try {
      const { data: telsData } = await supabase
        .from("telephones_client" as any)
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true });

      const seen = new Set<string>();
      let loadedTels: ClientTelephone[] = [];
      if (telsData && (telsData as any[]).length > 0) {
        for (const t of (telsData as any[])) {
          const norm = (t.numero || "").replace(/[\s.-]/g, "");
          if (norm && !seen.has(norm)) {
            seen.add(norm);
            loadedTels.push({
              id: t.id,
              client_id: t.client_id,
              titre: t.titre || "Portable",
              numero: t.numero || "",
              nom: t.nom || "",
              prenom: t.prenom || ""
            });
          }
        }
      }
      if (loadedTels.length === 0) {
        loadedTels = [{ titre: "Portable", numero: "", nom: "", prenom: "" }];
      }
      setEditClientTelephones(loadedTels);

      if (client) {
        setInitialClientSnapshot(JSON.stringify({
          nom: client.nom || "",
          prenom: client.prenom || "",
          email: client.email || "",
          adresse: client.adresse || "",
          code_postal: client.code_postal || "",
          ville: client.ville || "",
          pays: client.pays || "France",
          societe: client.societe || "",
          siren: client.siren || "",
          siret: client.siret || "",
          numero_tva: client.numero_tva || "",
          point_de_vente_id: client.point_de_vente_id || "",
          group_id: client.group_id || "",
          pass: client.pass || "",
          date_anniversaire: client.date_anniversaire || "",
          note: client.note || "",
          en_lien_avec: normalizeEnLienAvec(client.en_lien_avec),
          telephones: loadedTels.map(t => ({ titre: t.titre, numero: t.numero, nom: t.nom || "", prenom: t.prenom || "" }))
        }));
      }
    } catch {
      const fallbackTels = [{ titre: "Portable", numero: "", nom: "", prenom: "" }];
      setEditClientTelephones(fallbackTels);
      if (client) {
        setInitialClientSnapshot(JSON.stringify({
          nom: client.nom || "",
          prenom: client.prenom || "",
          email: client.email || "",
          adresse: client.adresse || "",
          code_postal: client.code_postal || "",
          ville: client.ville || "",
          pays: client.pays || "France",
          societe: client.societe || "",
          siren: client.siren || "",
          siret: client.siret || "",
          numero_tva: client.numero_tva || "",
          point_de_vente_id: client.point_de_vente_id || "",
          group_id: client.group_id || "",
          pass: client.pass || "",
          date_anniversaire: client.date_anniversaire || "",
          note: client.note || "",
          en_lien_avec: normalizeEnLienAvec(client.en_lien_avec),
          telephones: fallbackTels.map(t => ({ titre: t.titre, numero: t.numero, nom: t.nom || "", prenom: t.prenom || "" }))
        }));
      }
    }
  };

  const loadClientDevices = async (clientId: string) => {
    try {
      const { data, error } = await supabase
        .from("materiels")
        .select("*, sessions_materiel(login_session, pass_session)")
        .eq("client_id", clientId)
        .order("reference", { ascending: true });

      if (!error && data) {
        setClientDevices(data as any);
      }
    } catch (err) {
      console.error("Error loading client devices:", err);
    }
  };

  const loadClientEquipements = async (clientId: string) => {
    try {
      const { data, error } = await supabase
        .from("equipements")
        .select("*, clients(id, nom, prenom, societe, telephone, email)")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        setClientEquipements(data as unknown as Equipement[]);
      }
    } catch (err) {
      console.error("Error loading client equipements:", err);
    }
  };

  const handleDeleteEquipement = async () => {
    if (!equipementToDelete) return;
    setIsDeletingEquipement(true);
    try {
      const { error } = await supabase
        .from("equipements")
        .delete()
        .eq("id", equipementToDelete.id);

      if (error) throw error;

      setClientEquipements(prev => prev.filter(e => e.id !== equipementToDelete.id));
      setToastMessage({
        text: "Équipement supprimé avec succès.",
        type: "success"
      });
      setTimeout(() => setToastMessage(null), 3000);
      setEquipementToDelete(null);
    } catch (err: any) {
      console.error("Error deleting equipement:", err);
      setToastMessage({
        text: err.message || "Erreur lors de la suppression de l'équipement.",
        type: "error"
      });
      setTimeout(() => setToastMessage(null), 4000);
    } finally {
      setIsDeletingEquipement(false);
    }
  };

  const loadClientInterventions = async (clientId: string) => {
    try {
      // First get client material IDs
      const { data: clientMats } = await supabase
        .from("materiels" as any)
        .select("id")
        .eq("client_id", clientId);
      const matIds = (clientMats || []).map((m: any) => m.id);

      // Get all intervention IDs linked to the client's materials via interventions_materiels
      let linkedInterIdsFromMats: string[] = [];
      if (matIds.length > 0) {
        const { data: linkRows } = await supabase
          .from("interventions_materiels" as any)
          .select("intervention_id")
          .in("materiel_id", matIds);
        linkedInterIdsFromMats = (linkRows || []).map((r: any) => r.intervention_id);
      }

      let query = supabase
        .from("interventions_sur_site" as any)
        .select(`
          id,
          date_du_bon,
          date_retour_estimee,
          created_at,
          vendeur_id,
          beneficiaire_id,
          notes,
          total_ca_ht,
          total_charges_ht,
          total_marge_ht,
          is_trsh,
          client_id,
          interventions_materiels (
            materiel_id,
            materiels (id, reference, marque, emc, annee, taille_ecran, modele)
          ),
          interventions_lignes_sur_site (nom_prestation)
        `);

      if (linkedInterIdsFromMats.length > 0) {
        query = query.or(`client_id.eq.${clientId},id.in.(${linkedInterIdsFromMats.join(",")})`);
      } else {
        query = query.eq("client_id", clientId);
      }

      const { data: interData, error } = await query.order("created_at", { ascending: false });

      if (error) {
        console.error("Error loading client interventions:", error);
        return;
      }

      if (interData && interData.length > 0) {
        const interIds = interData.map((i: any) => i.id);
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

        const formatted = interData.map((i: any) => ({
          ...i,
          lignes_articles: artMap[i.id] || []
        }));
        setClientInterventions(formatted);
      } else {
        setClientInterventions([]);
      }
    } catch (err) {
      console.error("Error loading client interventions:", err);
    }
  };

  // Filtered interventions based on interSearchQuery
  const filteredClientInterventions = useMemo(() => {
    if (!interSearchQuery.trim()) return clientInterventions;
    const q = interSearchQuery.toLowerCase();
    return clientInterventions.filter((inter: any) => {
      const dateStr = formatParisDate(inter.date_du_bon || inter.created_at).toLowerCase();
      const notes = (inter.notes || "").toLowerCase();
      const techV = getTechName(inter.vendeur_id).toLowerCase();
      const techB = getTechName(inter.beneficiaire_id).toLowerCase();
      const matRef = (inter.interventions_materiels || []).map((im: any) => im.materiels?.reference || "").join(" ").toLowerCase();
      const prestations = (inter.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation.toLowerCase()).join(" ");
      const articles = (inter.lignes_articles || []).map((a: any) => a.nom_produit.toLowerCase()).join(" ");
      return (
        dateStr.includes(q) ||
        notes.includes(q) ||
        techV.includes(q) ||
        techB.includes(q) ||
        matRef.includes(q) ||
        prestations.includes(q) ||
        articles.includes(q)
      );
    });
  }, [clientInterventions, interSearchQuery, technicians]);

  // Open existing intervention in full editor modal
  const proceedOpenInterventionModal = async (interId: string) => {
    setActiveInterventionId(interId);
    try {
      const { data: inter, error: interErr } = (await supabase
        .from("interventions_sur_site" as any)
        .select(`
          *,
          clients (
            id,
            nom,
            prenom,
            email,
            societe,
            adresse,
            code_postal,
            ville,
            note,
            telephones_client (
              id,
              titre,
              numero,
              nom,
              prenom
            )
          ),
          interventions_materiels (
            materiel_id,
            materiels (
              id,
              reference,
              modele,
              marque,
              emc,
              annee,
              taille_ecran,
              notes,
              authenticator
            )
          )
        `)
        .eq("id", interId)
        .single()) as any;

      if (interErr) throw interErr;

      setInterMeta({
        id: inter.id,
        date_du_bon: inter.date_du_bon || inter.created_at,
        notes: inter.notes || "",
        vendeur_id: inter.vendeur_id || null,
        beneficiaire_id: inter.beneficiaire_id || null,
        numero_facture: inter.numero_facture || "",
        is_trsh: !!inter.is_trsh,
        is_sans_tva: !!inter.is_sans_tva,
        total_ca_ht: inter.total_ca_ht || 0
      });

      setInterClient(inter.clients || (client ? {
        id: client.id,
        nom: client.nom || "",
        prenom: client.prenom || "",
        email: client.email || "",
        societe: client.societe || "",
        telephones_client: editClientTelephones || []
      } : null));

      let assignedMats: AssignedMaterial[] = [];
      if (Array.isArray(inter.interventions_materiels) && inter.interventions_materiels.length > 0) {
        assignedMats = inter.interventions_materiels
          .map((im: any) => im.materiels)
          .filter(Boolean)
          .map((m: any) => ({
            id: m.id,
            reference: m.reference,
            modele: m.modele,
            marque: m.marque,
            notes: m.notes,
            authenticator: m.authenticator
          }));
      } else if (inter.materiels) {
        assignedMats = [
          {
            id: inter.materiels.id,
            reference: inter.materiels.reference,
            modele: inter.materiels.modele,
            marque: inter.materiels.marque,
            notes: inter.materiels.notes,
            authenticator: inter.materiels.authenticator
          }
        ];
      }
      setInterAssignedMaterials(assignedMats);

      // Fetch Prestations Lines
      const { data: prestaData } = await supabase
        .from("interventions_lignes_sur_site" as any)
        .select("*")
        .eq("intervention_id", interId);
      setInterPrestations(
        (prestaData || []).map((p: any) => ({
          id: p.id,
          typeId: p.inter_type_id || "",
          nom: p.nom_prestation || "Prestation",
          prix_ht: Number(p.prix_ht) || 0,
          quantite_heures: Number(p.quantite) || (p.duree_minutes ? p.duree_minutes / 60 : 1),
          is_hourly: !!p.is_hourly,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          is_aligned: !!p.is_aligned
        }))
      );

      // Fetch Products Lines
      const { data: artData } = await supabase
        .from("produits_intervention" as any)
        .select("*")
        .eq("intervention_sur_site_id", interId);
      setInterProduits(
        (artData || []).map((a: any) => ({
          id: a.id,
          produit_type_id: a.produit_type_id || null,
          nom_produit: a.nom_produit || "",
          type_transaction: (a.type_transaction || "vente") as "vente" | "reprise",
          prix_unitaire: Number(a.prix_unitaire) || 0,
          quantite: Number(a.quantite) || 1,
          materiel_id: a.materiel_id || "",
          remise: Number(a.remise) || 0,
          prix_achat: Number(a.prix_achat) || 0,
          is_offert: !!a.is_offert,
          is_aligned: !!a.is_aligned
        }))
      );

      // Fetch Ventes Abonnements Lines
      const { data: vaData } = await supabase
        .from("abonnements_vente_intervention" as any)
        .select("*")
        .eq("intervention_sur_site_id", interId);
      setInterVentesAbonnements(
        (vaData || []).map((av: any) => ({
          id: av.id,
          abonnement_vente_type_id: av.abonnement_vente_type_id || null,
          nom_abonnement: av.nom_abonnement || "",
          description: av.description || "",
          prix_unitaire: Number(av.prix_unitaire) || 0,
          prix_achat: Number(av.prix_achat) || 0,
          quantite: Number(av.quantite) || 1,
          remise: Number(av.remise) || 0,
          frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
          date_debut: av.date_debut || "",
          date_fin: av.date_fin || "",
          is_offert: !!av.is_offert,
          is_aligned: !!av.is_aligned
        }))
      );

      // Fetch Abonnements Lines
      const { data: abosData } = await supabase
        .from("abonnements" as any)
        .select("*, abonnement_status:status_id(*), packs(id, nom, date_creation, date_end)")
        .eq("intervention_id", interId);
      setInterAbonnements(
        (abosData || []).map((a: any) => ({
          id: a.id,
          pack_id: a.pack_id,
          pack_nom: a.packs?.nom || a.nom_abonnement || "AntiVirus BDF",
          slot_index: a.slot_index || 0,
          status_id: a.status_id,
          status_libelle: a.abonnement_status?.libelle || "Abonnement",
          date_creation: a.packs?.date_creation || a.created_at,
          date_end: a.packs?.date_end,
          nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
          prix_client: Number(a.prix_client) || 0,
          is_offert: !!a.is_gift,
          is_aligned: !!a.is_aligned,
          remise: Number(a.remise) || 0
        }))
      );

      // Fetch Tickets Lines
      const { data: ticketsData } = await supabase
        .from("magic_tickets" as any)
        .select("*")
        .eq("intervention_id", interId);
      setInterTickets(
        (ticketsData || []).map((t: any) => ({
          id: t.id,
          nom: `Ticket ${t.minutes_achetees || 60} min`,
          minutes: Number(t.minutes_achetees) || 60,
          prix_ht: Number(t.prix) || (Number(t.minutes_achetees) || 60),
          is_offert: !!t.is_offert,
          is_aligned: !!t.is_aligned,
          remise: Number(t.remise) || 0,
          date_ticket: t.date_achat || t.created_at || null
        }))
      );

      // Fetch Magic Interventions Lines
      const { data: magicData } = await supabase
        .from("magic_interventions" as any)
        .select("*")
        .eq("intervention_id", interId);
      setInterMagic(
        (magicData || []).map((m: any) => ({
          id: m.id,
          titre: m.titre || "Intervention Télémaintenance",
          description: m.description || "",
          duree_minutes: Number(m.duree_minutes) || 0,
          tech_id: m.tech_id || "",
          date_inter: m.date_inter || m.created_at,
          est_offerte: !!m.est_offerte
        }))
      );

      // Fetch Partenaires Lines
      const { data: prestasExData } = await supabase
        .from("inter_presta" as any)
        .select("*, prestataire(*)")
        .eq("intervention_sur_site_id", interId);
      setInterPartenaires(
        (prestasExData || []).map((p: any) => ({
          id: p.id,
          prestataire_id: p.prestataire_id,
          prestataire_nom: p.prestataire?.nom || "Partenaire",
          titre: p.titre_intervention || "",
          cout: Number(p.cout_prestation) || 0,
          tarif_ht: p.prix_vente !== undefined && p.prix_vente !== null ? Number(p.prix_vente) : (Number(p.cout_prestation) || 0),
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          motif: p.motif || "",
          session: !!p.session,
          date_depot_presta: p.date_depot_presta ? p.date_depot_presta.split("T")[0] : "",
          date_recup_presta: p.date_recup_presta ? p.date_recup_presta.split("T")[0] : "",
          devis: p.devis || "",
          date_recup_estimee: p.date_recup_estimee || "",
          status: p.status || "En attente"
        }))
      );

      setIsInterventionModalOpen(true);
    } catch (err: any) {
      console.error("Error fetching intervention for modal:", err);
      showToast(`Impossible de charger l'intervention : ${err.message}`, "error");
    }
  };

  // Open existing intervention with warning confirmation if locked
  const handleOpenInterventionModal = (interId: string) => {
    const lk = activeLocks[`intervention sur site:${interId}`] || activeLocks[`intervention:${interId}`];
    const isLocked = Boolean(lk && lk.technicien_nom);
    if (isLocked) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: lk?.technicien_nom || null,
        entityLabel: `L'intervention #${interId.slice(0, 8)}`,
        lockCreatedAt: lk?.created_at || lk?.last_activity_at || null,
        onConfirm: () => proceedOpenInterventionModal(interId)
      });
      return;
    }
    proceedOpenInterventionModal(interId);
  };

  // Open New Intervention Modal with this client pre-selected
  const handleOpenNewInterventionModal = () => {
    if (!client) return;
    setInterMeta({
      date_du_bon: new Date().toISOString(),
      notes: "",
      vendeur_id: null,
      beneficiaire_id: null,
      is_trsh: false
    });
    setInterClient({
      id: client.id,
      nom: client.nom || "",
      prenom: client.prenom || "",
      email: client.email || "",
      societe: client.societe || "",
      telephones_client: editClientTelephones || []
    });
    setInterAssignedMaterials([]);
    setInterPrestations([]);
    setInterProduits([]);
    setInterVentesAbonnements([]);
    setInterAbonnements([]);
    setInterTickets([]);
    setInterMagic([]);
    setInterPartenaires([]);
    setIsNewInterventionModalOpen(true);
  };

  // Handle Save from Intervention Modal
  const handleSaveInterventionFromModal = async (data?: any) => {
    setSavingIntervention(true);
    try {
      const nowIso = new Date().toISOString();
      const isNew = !activeInterventionId || isNewInterventionModalOpen;
      let interId = activeInterventionId;

      const prestasToSave = data?.prestationsList || interPrestations || [];
      const prodsToSave = data?.produitsList || interProduits || [];
      const ventesAbosToSave = data?.ventesAbonnementsList || interVentesAbonnements || [];
      const abosToSave = data?.abonnementsList || interAbonnements || [];
      const ticketsToSave = data?.ticketsList || interTickets || [];
      const magicToSave = data?.magicInterventionsList || interMagic || [];
      const prestasExToSave = data?.partenairesList || interPartenaires || [];

      // Calculate category CAs
      const caPrestations = prestasToSave.reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const u = (Number(p.prix_ht) || 0) - (Number(p.remise) || 0);
        return acc + u * (Number(p.quantite_heures) || 1);
      }, 0);

      const caProduits = prodsToSave.reduce((acc: number, pr: any) => {
        if (pr.is_offert) return acc;
        const u = (Number(pr.prix_unitaire) || 0) - (Number(pr.remise) || 0);
        const l = Math.max(0, u) * (Number(pr.quantite) || 1);
        return acc + (pr.type_transaction === "reprise" ? -l : l);
      }, 0);

      const caAntivirus = abosToSave.reduce((acc: number, a: any) => {
        if (a.is_offert) return acc;
        const u = (Number(a.prix_client) || 0) - (Number(a.remise) || 0);
        return acc + Math.max(0, u);
      }, 0);

      const caTickets = ticketsToSave.reduce((acc: number, t: any) => {
        if (t.is_offert) return acc;
        const u = (Number(t.prix_ht) || Number(t.minutes) || 0) - (Number(t.remise) || 0);
        return acc + Math.max(0, u);
      }, 0);

      const totalCa = caPrestations + caProduits + caAntivirus + caTickets;
      const finalTotalHT = data?.totalHT !== undefined ? data.totalHT : totalCa;

      const chargesPrestations = prestasExToSave.reduce((acc: number, p: any) => acc + (Number(p.cout) || Number(p.cout_prestation) || 0), 0);
      const chargesMateriel = prodsToSave.reduce((acc: number, pr: any) => acc + ((Number(pr.prix_achat) || 0) * (Number(pr.quantite) || 1)), 0);
      const totalCharges = chargesPrestations + chargesMateriel;
      const totalMarge = finalTotalHT - totalCharges;

      const invoiceNumToSync = data?.numero_facture !== undefined ? data.numero_facture : (interMeta.numero_facture || null);
      const payload: any = {
        client_id: data?.client_id || interClient?.id || client?.id || null,
        date_du_bon: data?.date_du_bon ? new Date(data.date_du_bon).toISOString() : (interMeta.date_du_bon ? new Date(interMeta.date_du_bon).toISOString() : new Date().toISOString()),
        date_retour_estimee: data?.date_retour_estimee ? new Date(data.date_retour_estimee).toISOString() : null,
        notes: data?.notes !== undefined ? data.notes : (interMeta.notes || ""),
        vendeur_id: data?.vendeur_id !== undefined ? data.vendeur_id : (interMeta.vendeur_id || null),
        beneficiaire_id: data?.beneficiaire_id !== undefined ? data.beneficiaire_id : (interMeta.beneficiaire_id || null),
        is_trsh: data?.is_trsh !== undefined ? !!data.is_trsh : !!interMeta.is_trsh,
        is_sans_tva: data?.is_sans_tva !== undefined ? !!data.is_sans_tva : !!interMeta.is_sans_tva,
        ca_prestations_ht: caPrestations,
        ca_produits_ht: caProduits,
        ca_antivirus_ht: caAntivirus,
        ca_tickets_ht: caTickets,
        total_ca_ht: finalTotalHT,
        charges_prestations_ht: chargesPrestations,
        charges_materiel_ht: chargesMateriel,
        total_charges_ht: totalCharges,
        total_marge_ht: totalMarge
      };

      if (isNew) {
        const { data: newInter, error: createErr } = (await supabase
          .from("interventions_sur_site" as any)
          .insert([payload])
          .select()
          .single()) as any;
        if (createErr) throw createErr;
        interId = newInter.id;
      }

      // Synchronize Assigned Devices in interventions_materiels
      const assignedMatList = data?.assignedMaterials || [];
      const matIds = assignedMatList.map((m: any) => typeof m === "string" ? m : m.id).filter(Boolean);
      const { error: delMatErr } = await supabase.from("interventions_materiels" as any).delete().eq("intervention_id", interId);
      if (delMatErr) throw delMatErr;
      if (matIds.length > 0) {
        const { error: insMatErr } = await supabase.from("interventions_materiels" as any).insert(
          matIds.map((mid: string) => ({
            intervention_id: interId,
            materiel_id: mid
          }))
        );
        if (insMatErr) throw insMatErr;
      }

      // 1. Save Prestations Lines
      const { error: delPrestaLinesErr } = await supabase.from("interventions_lignes_sur_site" as any).delete().eq("intervention_id", interId);
      if (delPrestaLinesErr) throw delPrestaLinesErr;
      if (prestasToSave.length > 0) {
        const pPayload = prestasToSave.map((p: any) => {
          const qty = Number(p.quantite_heures) || 1;
          let typeIdToSave = p.typeId;
          if (!typeIdToSave || typeIdToSave.startsWith("temp_")) typeIdToSave = null;
          return {
            intervention_id: interId,
            inter_type_id: typeIdToSave,
            nom_prestation: (p.nom || p.nom_prestation || "Prestation").trim(),
            prix_ht: p.is_offert ? 0 : Number(p.prix_ht) || 0,
            quantite: qty,
            duree_minutes: p.is_hourly ? Math.round(qty * 60) : 0,
            is_hourly: !!p.is_hourly,
            is_temp: !typeIdToSave,
            remise: Number(p.remise) || 0,
            is_offert: !!p.is_offert,
            is_aligned: !!p.is_aligned
          };
        });
        const { error: insPrestaLinesErr } = await supabase.from("interventions_lignes_sur_site" as any).insert(pPayload);
        if (insPrestaLinesErr) throw insPrestaLinesErr;
      }

      // 2. Save Products Lines
      const { error: delProdErr } = await supabase.from("produits_intervention" as any).delete().eq("intervention_sur_site_id", interId);
      if (delProdErr) throw delProdErr;
      if (prodsToSave.length > 0) {
        const aPayload = prodsToSave.map((a: any) => ({
          intervention_sur_site_id: interId,
          nom_produit: (a.nom_produit || "").trim(),
          type_transaction: a.type_transaction || "vente",
          prix_unitaire: Number(a.prix_unitaire) || 0,
          quantite: Number(a.quantite) || 1,
          materiel_id: a.materiel_id || (matIds[0] || null),
          remise: Number(a.remise) || 0,
          prix_achat: Number(a.prix_achat) || 0,
          produit_type_id: a.produit_type_id || null,
          is_offert: !!a.is_offert,
          is_aligned: !!a.is_aligned
        }));
        const { error: insProdErr } = await supabase.from("produits_intervention" as any).insert(aPayload);
        if (insProdErr) throw insProdErr;
      }

      // 2b. Save Ventes Abonnements Lines
      const { error: delVaErr } = await supabase.from("abonnements_vente_intervention" as any).delete().eq("intervention_sur_site_id", interId);
      if (delVaErr) throw delVaErr;
      if (ventesAbosToSave.length > 0) {
        const vaPayload = ventesAbosToSave.map((av: any) => ({
          intervention_sur_site_id: interId,
          abonnement_vente_type_id: av.abonnement_vente_type_id || null,
          nom_abonnement: (av.nom_abonnement || "").trim(),
          description: av.description ? av.description.trim() : null,
          prix_unitaire: Number(av.prix_unitaire) || 0,
          prix_achat: Number(av.prix_achat) || 0,
          quantite: Number(av.quantite) || 1,
          remise: Number(av.remise) || 0,
          frequence: av.frequence === "mensuel" ? "mensuel" : "annuel",
          date_debut: av.date_debut,
          date_fin: av.date_fin,
          is_offert: !!av.is_offert,
          is_aligned: !!av.is_aligned
        }));
        const { error: insVaErr } = await supabase.from("abonnements_vente_intervention" as any).insert(vaPayload);
        if (insVaErr) throw insVaErr;
      }

      // 3. Save Abonnements Lines
      if (data?.deletedAboIds && data.deletedAboIds.length > 0) {
        const { error: delAboErr } = await supabase.from("abonnements" as any).delete().in("id", data.deletedAboIds);
        if (delAboErr) throw delAboErr;
      }
      if (data?.unlinkedAboIds && data.unlinkedAboIds.length > 0) {
        const { error: unlAboErr } = await supabase.from("abonnements" as any).update({ intervention_id: null }).in("id", data.unlinkedAboIds);
        if (unlAboErr) throw unlAboErr;
      }
      if (abosToSave.length > 0) {
        const usedSlotsInPack = new Set<string>();
        for (const ab of abosToSave) {
          const currentCl = interClient || client;
          const formattedAboName = (() => {
            if (!currentCl) return "ABONNEMENT";
            const nom = (currentCl.nom || currentCl.societe || "").trim().toUpperCase();
            const prenomLetter = (currentCl.prenom || "").trim().charAt(0).toUpperCase();
            if (nom && prenomLetter) return `${nom}_${prenomLetter}`;
            if (nom) return nom;
            return "ABONNEMENT";
          })();

          const finalAboName = (ab.nom_abonnement && !ab.nom_abonnement.startsWith("AntiVirus BDF"))
            ? ab.nom_abonnement
            : formattedAboName;

          let finalSlotIndex = ab.slot_index !== undefined && ab.slot_index !== null ? Number(ab.slot_index) : 0;
          if (ab.pack_id) {
            let slotKey = `${ab.pack_id}:${finalSlotIndex}`;
            while (usedSlotsInPack.has(slotKey)) {
              finalSlotIndex++;
              slotKey = `${ab.pack_id}:${finalSlotIndex}`;
            }
            usedSlotsInPack.add(slotKey);
          }

          const aboPayload: any = {
            intervention_id: interId,
            client_id: payload.client_id,
            tech_revenu_id: payload.beneficiaire_id || null,
            tech_action_id: payload.vendeur_id || null,
            nom_abonnement: finalAboName,
            prix_client: Number(ab.prix_client) || 0,
            status_id: ab.status_id,
            is_gift: !!ab.is_offert,
            is_aligned: !!ab.is_aligned,
            remise: Number(ab.remise) || 0,
            is_trsh: !!payload.is_trsh
          };

          if (ab.id && !String(ab.id).startsWith("temp_")) {
            const { error: updAboErr } = await supabase.from("abonnements" as any).update(aboPayload).eq("id", ab.id);
            if (updAboErr) throw updAboErr;
          } else {
            if (ab.pack_id && ab.status_id) {
              aboPayload.pack_id = ab.pack_id;
              aboPayload.slot_index = finalSlotIndex;
            }
            const { error: insAboErr } = await supabase.from("abonnements" as any).insert([aboPayload]);
            if (insAboErr) throw insAboErr;
          }
        }
      }

      // 4. Save Magic Tickets Lines
      if (data?.deletedTicketIds && data.deletedTicketIds.length > 0) {
        const { error: delTkErr } = await supabase.from("magic_tickets" as any).delete().in("id", data.deletedTicketIds);
        if (delTkErr) throw delTkErr;
      }
      if (data?.unlinkedTicketIds && data.unlinkedTicketIds.length > 0) {
        const { error: unlTkErr } = await supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("id", data.unlinkedTicketIds);
        if (unlTkErr) throw unlTkErr;
      }
      if (ticketsToSave.length > 0 && payload.client_id) {
        for (const tk of ticketsToSave) {
          const isExistingTk = tk.id && !String(tk.id).startsWith("temp_");
          const ticketPayload: any = {
            intervention_id: interId,
            client_id: payload.client_id,
            tech_id: payload.vendeur_id || payload.beneficiaire_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
            tech_revenu_id: payload.beneficiaire_id || null,
            minutes_achetees: Number(tk.minutes) || 60,
            prix: Number(tk.prix_ht) || Number(tk.minutes) || 60,
            is_paid: true,
            is_offert: !!tk.is_offert,
            is_aligned: !!tk.is_aligned,
            remise: Number(tk.remise) || 0,
            is_trsh: !!payload.is_trsh
          };
          if (isExistingTk) {
            const { error: updTkErr } = await supabase.from("magic_tickets" as any).update(ticketPayload).eq("id", tk.id);
            if (updTkErr) throw updTkErr;
          } else {
            ticketPayload.minutes_restantes = Number(tk.minutes) || 60;
            ticketPayload.date_achat = tk.date_ticket || new Date().toISOString();
            const { error: insTkErr } = await supabase.from("magic_tickets" as any).insert([ticketPayload]);
            if (insTkErr) throw insTkErr;
          }
        }
      }

      // 4.1. Save Magic Interventions Lines
      if (data?.deletedMagicInterventionIds && data.deletedMagicInterventionIds.length > 0) {
        const { error: delMgErr } = await supabase.from("magic_interventions" as any).delete().in("id", data.deletedMagicInterventionIds);
        if (delMgErr) throw delMgErr;
      }
      if (data?.unlinkedMagicInterventionIds && data.unlinkedMagicInterventionIds.length > 0) {
        const { error: unlMgErr } = await supabase.from("magic_interventions" as any).update({ intervention_id: null }).in("id", data.unlinkedMagicInterventionIds);
        if (unlMgErr) throw unlMgErr;
      }
      if (magicToSave.length > 0 && payload.client_id) {
        for (const mg of magicToSave) {
          const magicPayload: any = {
            intervention_id: interId,
            client_id: payload.client_id,
            tech_id: mg.tech_id || payload.beneficiaire_id || payload.vendeur_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
            titre: mg.titre || "Intervention Télémaintenance",
            description: mg.description || null,
            duree_minutes: Number(mg.duree_minutes) || 0,
            est_offerte: !!mg.est_offerte,
            date_inter: mg.date_inter || new Date().toISOString(),
            revenu_ht: 0
          };
          if (mg.id && !String(mg.id).startsWith("temp_")) {
            const { error: updMgErr } = await supabase.from("magic_interventions" as any).update(magicPayload).eq("id", mg.id);
            if (updMgErr) throw updMgErr;
          } else {
            const { error: insMgErr } = await supabase.from("magic_interventions" as any).insert([magicPayload]);
            if (insMgErr) throw insMgErr;
          }
        }
      };

      // 5. Synchronize Partenaires Lines (inter_presta)
      const { data: dbPrestas } = await supabase
        .from("inter_presta" as any)
        .select("id")
        .eq("intervention_sur_site_id", interId);
      const existingPrestaIds = ((dbPrestas as any[]) || []).map((p: any) => p.id);

      const keptPrestaIds: string[] = [];
      const pePayload = prestasExToSave.map((p: any) => {
        const payload: any = {
          intervention_sur_site_id: interId,
          prestataire_id: p.prestataire_id,
          titre_intervention: (p.titre || "").trim(),
          cout_prestation: Number(p.cout) || 0,
          prix_vente: Number(p.tarif_ht !== undefined ? p.tarif_ht : (p.prix_vente !== undefined ? p.prix_vente : p.cout)) || 0,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          motif: p.motif || "",
          session: !!p.session,
          date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
          date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
          devis: p.devis || "",
          date_recup_estimee: p.date_recup_estimee || "",
          status: p.status || "En attente"
        };
        if (p.id && !p.id.startsWith("temp_")) {
          payload.id = p.id;
          keptPrestaIds.push(p.id);
        }
        return payload;
      });

      const prestasToDelete = existingPrestaIds.filter(id => !keptPrestaIds.includes(id));
      if (prestasToDelete.length > 0) {
        const { error: delPrestaErr } = await supabase.from("inter_presta" as any).delete().in("id", prestasToDelete);
        if (delPrestaErr) throw delPrestaErr;
      }
      if (pePayload.length > 0) {
        const { error: upsertPrestaErr } = await supabase.from("inter_presta" as any).upsert(pePayload);
        if (upsertPrestaErr) {
          console.error("Error upserting inter_presta:", upsertPrestaErr);
          throw upsertPrestaErr;
        }
      }

      // Finalize header after all child tables so DB triggers do not leave stale totals before payment sync
      if (!isNew && interId) {
        const { error: updateErr } = await supabase
          .from("interventions_sur_site" as any)
          .update(payload)
          .eq("id", interId);
        if (updateErr) throw updateErr;
      }

      // Sync payment installments
      if (interId) {
        const finalTotalTTC = data?.totalTTC !== undefined
          ? data.totalTTC
          : (payload.is_sans_tva ? finalTotalHT : Math.round(finalTotalHT * 1.2 * 100) / 100);
        await syncInterventionPayments(
          interId,
          data?.paymentInstallments || [],
          payload.date_du_bon,
          finalTotalTTC,
          finalTotalHT,
          payload.is_paye,
          invoiceNumToSync
        );

        // Process Recurrence (if enabled)
        await processInterventionRecurrence({
          interventionId: interId,
          data,
          headerPayload: payload,
          nowIso
        });
      }

      showToast(isNew ? "Intervention créée avec succès !" : "Intervention mise à jour !", "success");
      setIsInterventionModalOpen(false);
      setIsNewInterventionModalOpen(false);
      setActiveInterventionId(null);
      if (client) {
        loadClientInterventions(client.id);
      }
    } catch (err: any) {
      console.error("Error saving intervention from modal:", err);
      showToast(`Erreur lors de la sauvegarde : ${err.message}`, "error");
    } finally {
      setSavingIntervention(false);
    }
  };

  // Automatically update client stats granularity when dates change
  useEffect(() => {
    const from = new Date(clientDateFrom);
    const to = new Date(clientDateTo);
    if (!isNaN(from.getTime()) && !isNaN(to.getTime())) {
      const autoGran = getGranularityForRange(from, to, true);
      setClientGranularity(autoGran);
    }
  }, [clientDateFrom, clientDateTo]);

  // Load client stats
  useEffect(() => {
    async function loadClientStatsData() {
      if (!client || clientModalTab !== "stats") return;
      setLoadingClientStats(true);
      try {
        const from = new Date(clientDateFrom);
        const to = new Date(clientDateTo);
        if (isNaN(from.getTime()) || isNaN(to.getTime())) return;

        const { data, error } = await supabase
          .from("magic_dashboard_client_stats" as any)
          .select("*")
          .eq("client_id", client.id)
          .gte("date_stat", clientDateFrom)
          .lte("date_stat", clientDateTo)
          .order("date_stat", { ascending: true });

        if (error) throw error;

        const buckets = generateDateBuckets(from, to, clientGranularity);
        const aggregated = aggregateClientStats(data || [], buckets);
        setClientChartData(aggregated);
      } catch (err) {
        console.error("Error loading client chart data:", err);
      } finally {
        setLoadingClientStats(false);
      }
    }
    loadClientStatsData();
  }, [client, clientModalTab, clientDateFrom, clientDateTo, clientGranularity]);

  const handleUpdateClient = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSavingClient) return;
    if (!editClientForm) return;

    setIsSavingClient(true);
    try {
      const seen = new Set<string>();
      const validTels = editClientTelephones.filter(t => {
        const norm = (t.numero || "").replace(/[\s.-]/g, "");
        if (!norm || seen.has(norm)) return false;
        seen.add(norm);
        return true;
      });
      const primaryPhone = validTels.length > 0 ? validTels[0].numero.trim() : (editClientForm.phone || null);

      const payload: any = {
        nom: editClientForm.nom ? editClientForm.nom.trim() : (editClientForm.societe ? editClientForm.societe.trim() : (editClientForm.prenom ? editClientForm.prenom.trim() : "")),
        prenom: editClientForm.prenom ? editClientForm.prenom.trim() : "",
        email: editClientForm.email || null,
        adresse: editClientForm.adresse || null,
        code_postal: editClientForm.code_postal || null,
        ville: editClientForm.ville || null,
        pays: editClientForm.pays || "France",
        societe: editClientForm.societe || null,
        siren: editClientForm.siren || null,
        siret: editClientForm.siret || null,
        numero_tva: editClientForm.numero_tva ? editClientForm.numero_tva.trim() : null,
        note: editClientForm.note || null,
        point_de_vente_id: editClientForm.point_de_vente_id || null,
        group_id: editClientForm.group_id || null,
        catalogue_group_id: editClientForm.catalogue_group_id || null,
        pass: editClientForm.pass || null,
        memo_pass: editClientForm.memo_pass || null,
        date_anniversaire: editClientForm.date_anniversaire || null,
        en_lien_avec: normalizeEnLienAvec(editClientForm.en_lien_avec)
      };

      const { error } = await supabase
        .from("clients")
        .update(payload)
        .eq("id", editClientForm.id);

      if (error) throw error;

      // Save multiple phones to telephones_client
      try {
        await supabase
          .from("telephones_client" as any)
          .delete()
          .eq("client_id", editClientForm.id);

        if (validTels.length > 0) {
          const telPayloads = validTels.map(t => ({
            client_id: editClientForm.id,
            titre: t.titre || "Portable",
            numero: t.numero.trim(),
            nom: t.nom ? t.nom.trim() : null,
            prenom: t.prenom ? t.prenom.trim() : null
          }));
          await supabase.from("telephones_client" as any).insert(telPayloads);
        }
      } catch (telErr) {
        console.warn("Could not save to telephones_client:", telErr);
      }

      // Save client accounts to comptes_client
      try {
        await supabase
          .from("comptes_client" as any)
          .delete()
          .eq("client_id", editClientForm.id);

        const seenAcc = new Set<string>();
        const validAccounts = editClientAccounts.filter(a => {
          const e = a.email.trim();
          const p = (a.password || "").trim();
          const isOnlySuffix = e === "@gmail.com" || e === "@icloud.com";
          const isValid = (!isOnlySuffix && e.length > 0) || p.length > 0;
          if (!isValid) return false;
          const key = `${a.type}|${e}|${p}|${a.nom_boite || ""}`;
          if (seenAcc.has(key)) return false;
          seenAcc.add(key);
          return true;
        });
        if (validAccounts.length > 0) {
          const accPayloads = validAccounts.map(a => ({
            client_id: editClientForm.id,
            type: a.type,
            nom_boite: a.type === "Mail" ? (a.nom_boite?.trim() || null) : null,
            email: a.email.trim(),
            password: a.password ? a.password.trim() : null
          }));
          await supabase.from("comptes_client" as any).insert(accPayloads);
        }
      } catch (accErr) {
        console.warn("Could not save to comptes_client:", accErr);
      }

      showToast("Client mis à jour avec succès !");
      if (onClientUpdated) {
        onClientUpdated({
          ...editClientForm,
          ...payload,
          telephones_client: validTels
        });
      }
      onClose();
    } catch (err: any) {
      showToast(`Erreur : ${err.message}`, "error");
    } finally {
      setIsSavingClient(false);
    }
  };

  const handleDeleteClient = (clientId: string) => {
    setDeleteConfirmModal({
      isOpen: true,
      title: "Supprimer / Archiver le client",
      message: "Êtes-vous sûr de vouloir supprimer ce client ? Il sera déplacé dans les clients supprimés (archivé) et masqué des vues principales.",
      onConfirm: () => executeDeleteClient(clientId)
    });
  };

  const executeDeleteClient = async (clientId: string) => {
    try {
      const { error } = await supabase
        .from("clients")
        .update({ is_archived: true } as any)
        .eq("id", clientId);

      if (error) throw error;

      showToast("Client supprimé / archivé avec succès !");
      if (onClientDeleted) {
        onClientDeleted(clientId);
      }
      onClose();
    } catch (err: any) {
      showToast(`Erreur : ${err.message}`, "error");
    }
  };

  // Device inspection
  const handleOpenReadOnlyDeviceModal = async (device: Materiel) => {
    try {
      const { data: sessionsData } = await supabase
        .from("sessions_materiel" as any)
        .select("login_session, pass_session")
        .eq("materiel_id", device.id);

      setReadOnlyDeviceModal({
        isOpen: true,
        device,
        sessions: (sessionsData as any) || [],
        mails: [],
        browsers: []
      });
    } catch (err) {
      console.error("Error opening read-only device modal:", err);
    }
  };

  const handleDeleteDevice = (deviceId: string) => {
    setDeleteConfirmModal({
      isOpen: true,
      title: "Supprimer l'appareil",
      message: "Voulez-vous vraiment supprimer cet appareil du client ?",
      onConfirm: async () => {
        try {
          const { error } = await supabase.from("materiels").delete().eq("id", deviceId);
          if (error) throw error;
          showToast("Appareil supprimé.");
          if (client) loadClientDevices(client.id);
          setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          showToast(`Erreur : ${err.message}`, "error");
        }
      }
    });
  };

  if (!isOpen || !client || !editClientForm) return null;

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200"
        {...backdropHandlers}
      >
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-5xl shadow-2xl text-left max-h-[92vh] flex flex-col overflow-hidden">
          
          {/* Header & Tabs (Fixed Top) */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 pt-5 pb-0 shrink-0 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-white text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-500" />
                  Détails du Client : {editClientForm.societe || [editClientForm.prenom, editClientForm.nom].filter(Boolean).join(" ") || "Client sans nom"}
                </h3>
                <p className="text-xs text-[#8b949e]">Modifiez les informations ou gérez ses appareils enregistrés</p>
              </div>
              <div className="flex items-center gap-3">
                {isOpen && client?.id && (
                  <LockTimerBadge
                    remainingSeconds={remainingSeconds}
                    formattedCountdown={formattedCountdown}
                    isLockedByOther={isClientLockedByOther}
                    lockedByEmail={clientLockedByEmail}
                  />
                )}
                <button 
                  type="button" 
                  onClick={handleRequestClose}
                  className="text-[#8b949e] hover:text-white p-1 transition-colors cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Realtime Entity Lock Warning Banner */}
            <LockWarningBanner
              isLocked={isClientLockedByOther}
              lockedByEmail={clientLockedByEmail}
              entityLabel="Cette fiche client"
            />

            {/* Tabs Header */}
            <div className="flex border-b border-[#30363d]/50 gap-6 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setClientModalTab("info")}
                className={`pb-2.5 transition-all cursor-pointer ${
                  clientModalTab === "info"
                    ? "text-blue-400 border-b-2 border-blue-500 font-bold"
                    : "text-[#8b949e] hover:text-white"
                }`}
              >
                Informations & Appareils
              </button>
              <button
                type="button"
                onClick={() => setClientModalTab("equipements")}
                className={`pb-2.5 transition-all cursor-pointer flex items-center gap-1.5 ${
                  clientModalTab === "equipements"
                    ? "text-blue-400 border-b-2 border-blue-500 font-bold"
                    : "text-[#8b949e] hover:text-white"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Équipements</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  clientModalTab === "equipements" ? "bg-blue-500/20 text-blue-300" : "bg-[#21262d] text-[#8b949e]"
                }`}>
                  {clientEquipements.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setClientModalTab("interventions")}
                className={`pb-2.5 transition-all cursor-pointer ${
                  clientModalTab === "interventions"
                    ? "text-blue-400 border-b-2 border-blue-500 font-bold"
                    : "text-[#8b949e] hover:text-white"
                }`}
              >
                Interventions ({clientInterventions.length})
              </button>
              <button
                type="button"
                onClick={() => setClientModalTab("stats")}
                className={`pb-2.5 transition-all cursor-pointer ${
                  clientModalTab === "stats"
                    ? "text-blue-400 border-b-2 border-blue-500 font-bold"
                    : "text-[#8b949e] hover:text-white"
                }`}
              >
                Statistiques de Performance
              </button>
            </div>
          </div>

          {/* Scrollable Modal Content */}
          <div className="p-6 overflow-y-auto flex-1 space-y-6">
            {clientModalTab === "info" ? (
              <div className="space-y-6">
                {/* Top: Client Form Details */}
                <form id="client-edit-form" onSubmit={handleUpdateClient} className="space-y-5">
                
                {/* SECTION 1: IDENTITÉ & AFFECTATION */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                  <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-400" />
                      <span>Identité & Affectation</span>
                    </h4>
                    <div className="flex items-center gap-2">
                      {editClientForm.group_id && (
                        <span 
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5"
                          style={{
                            backgroundColor: (clientGroups.find(g => g.id === editClientForm.group_id)?.couleur || "#3b82f6") + "20",
                            color: clientGroups.find(g => g.id === editClientForm.group_id)?.couleur || "#3b82f6",
                            border: `1px solid ${(clientGroups.find(g => g.id === editClientForm.group_id)?.couleur || "#3b82f6")}50`
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: clientGroups.find(g => g.id === editClientForm.group_id)?.couleur || "#3b82f6" }} />
                          {clientGroups.find(g => g.id === editClientForm.group_id)?.nom || "Groupe"}
                        </span>
                      )}
                      {editClientForm.catalogue_group_id && (
                        <span 
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5"
                          style={{
                            backgroundColor: (catalogueGroups.find(g => g.id === editClientForm.catalogue_group_id)?.color || "#3b82f6") + "20",
                            color: catalogueGroups.find(g => g.id === editClientForm.catalogue_group_id)?.color || "#3b82f6",
                            border: `1px solid ${(catalogueGroups.find(g => g.id === editClientForm.catalogue_group_id)?.color || "#3b82f6")}50`
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: catalogueGroups.find(g => g.id === editClientForm.catalogue_group_id)?.color || "#3b82f6" }} />
                          {catalogueGroups.find(g => g.id === editClientForm.catalogue_group_id)?.nom || "Catalogue"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Nom *</label>
                      <input
                        type="text"
                        value={editClientForm.nom || ""}
                        placeholder="Nom de famille"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, nom: e.target.value.toUpperCase() }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Prénom</label>
                      <input
                        type="text"
                        value={editClientForm.prenom || ""}
                        placeholder="Prénom"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, prenom: formatPrenom(e.target.value) }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Société</label>
                      <input
                        type="text"
                        value={editClientForm.societe || ""}
                        placeholder="Nom de l'entreprise"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, societe: e.target.value.toUpperCase() }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Groupe Client</label>
                      <CustomSelect
                        value={editClientForm.group_id || ""}
                        options={groupOptions}
                        placeholder="Sans groupe"
                        onChange={(val) => setEditClientForm(prev => prev ? ({ ...prev, group_id: val || null }) : null)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Groupe Catalogue</label>
                      <CustomSelect
                        value={editClientForm.catalogue_group_id || ""}
                        options={catalogueGroupOptions}
                        placeholder="Catalogue par défaut"
                        onChange={(val) => setEditClientForm(prev => prev ? ({ ...prev, catalogue_group_id: val || null }) : null)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Point de Vente</label>
                      <CustomSelect
                        value={editClientForm.point_de_vente_id || ""}
                        options={pdvOptions}
                        placeholder="Aucun point de vente"
                        onChange={(val) => setEditClientForm(prev => prev ? ({ ...prev, point_de_vente_id: val || null }) : null)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-amber-400 uppercase mb-1 flex items-center gap-1">
                        <Key className="w-3.5 h-3.5 text-amber-400" />
                        <span>Pass Session Client</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: 6464, TIT000..."
                        value={editClientForm.pass || ""}
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, pass: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-amber-500/40 rounded-xl text-amber-300 font-mono font-bold text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-cyan-400 uppercase mb-1 flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Memo Pass</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Code, MP-1234..."
                        value={editClientForm.memo_pass || ""}
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, memo_pass: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-cyan-500/40 rounded-xl text-cyan-300 font-mono font-bold text-xs focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-400" />
                        <span>Date d'anniversaire</span>
                      </label>
                      <CustomDatePicker
                        value={editClientForm.date_anniversaire || ""}
                        onChange={(val) => setEditClientForm(prev => prev ? ({ ...prev, date_anniversaire: val }) : null)}
                        showTime={false}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: COORDONNÉES & CONTACT */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                  <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-400" />
                      <span>Coordonnées & Contact</span>
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsClientQrModalOpen(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-950/40 hover:bg-purple-900/60 border border-purple-800/50 text-purple-300 hover:text-white transition-all cursor-pointer"
                        title="Afficher le QR code vCard pour smartphone"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR Code vCard</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-[#8b949e] uppercase flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-blue-400" />
                          <span>Adresse Email</span>
                        </label>
                        {editClientForm.email && <CopyButton value={editClientForm.email} title="Copier l'email" iconSize={12} />}
                      </div>
                      <input
                        type="email"
                        value={editClientForm.email || ""}
                        placeholder="email@exemple.com"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, email: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Pays</label>
                      <CustomSelect
                        value={editClientForm.pays || "France"}
                        options={countryOptions}
                        placeholder="Sélectionner le pays"
                        onChange={async (newPays) => {
                          setEditClientForm(prev => prev ? ({ ...prev, pays: newPays }) : null);
                          if (editClientForm.code_postal && editClientForm.code_postal.trim().length >= 2) {
                            const cities = await fetchCitiesByPostalCode(editClientForm.code_postal, newPays);
                            setEditCitySuggestions(cities);
                            if (cities.length === 1) {
                              setEditClientForm(prev => prev ? ({ ...prev, pays: newPays, ville: cities[0] }) : null);
                            }
                          }
                        }}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Code Postal</label>
                      <input
                        type="text"
                        value={editClientForm.code_postal || ""}
                        placeholder="Ex: 64100"
                        onChange={async (e) => {
                          const cp = e.target.value;
                          setEditClientForm(prev => prev ? ({ ...prev, code_postal: cp }) : null);
                          if (cp.trim().length >= 2) {
                            const cities = await fetchCitiesByPostalCode(cp, editClientForm.pays || "France");
                            setEditCitySuggestions(cities);
                            if (cities.length === 1) {
                              setEditClientForm(prev => prev ? ({ ...prev, ville: cities[0] }) : null);
                            }
                          } else {
                            setEditCitySuggestions([]);
                          }
                        }}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Adresse (Rue, Voie...)</label>
                      <input
                        type="text"
                        value={editClientForm.adresse || ""}
                        placeholder="123 Rue Exemple"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, adresse: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Ville</label>
                      <input
                        type="text"
                        value={editClientForm.ville || ""}
                        placeholder="Ville"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, ville: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500"
                      />
                      {editCitySuggestions.length > 1 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {editCitySuggestions.map(cityName => (
                            <button
                              key={cityName}
                              type="button"
                              onClick={() => {
                                setEditClientForm(prev => prev ? ({ ...prev, ville: cityName }) : null);
                                setEditCitySuggestions([]);
                              }}
                              className="px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[10px] text-blue-400 font-medium cursor-pointer"
                            >
                              {cityName}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multiple Phone Numbers Subsection */}
                  <div className="space-y-2 border-t border-[#30363d]/60 pt-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Numéros de Téléphone ({editClientTelephones.length})</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditClientTelephones(prev => [...prev, { titre: "Perso", numero: "", nom: "", prenom: "" }])}
                        className="px-3 py-1.5 bg-emerald-950/40 border border-emerald-800/50 hover:bg-emerald-900/60 text-emerald-300 text-xs font-semibold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter un numéro</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {editClientTelephones.map((tel, idx) => {
                        const isPreset = ["Perso", "Pro", "Whats'app"].includes(tel.titre);
                        const selectVal = isPreset ? tel.titre : "Autre";

                        return (
                          <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 p-2.5 bg-[#161b22] border border-[#30363d] rounded-xl">
                            <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                              <CustomSelect
                                value={selectVal}
                                options={phoneTypeOptions}
                                className="min-w-[125px]"
                                onChange={(selected) => {
                                  setEditClientTelephones(prev => prev.map((t, i) => {
                                    if (i !== idx) return t;
                                    return { ...t, titre: selected === "Autre" ? (isPreset ? "" : t.titre) : selected };
                                  }));
                                }}
                              />

                              {selectVal === "Autre" && (
                                <input
                                  type="text"
                                  placeholder="Préciser..."
                                  value={tel.titre === "Autre" ? "" : tel.titre}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditClientTelephones(prev => prev.map((t, i) => i === idx ? { ...t, titre: val } : t));
                                  }}
                                  className="w-28 bg-[#0d1117] border border-[#30363d] rounded-xl px-2.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-purple-500 animate-in fade-in"
                                />
                              )}
                            </div>
                            <div className="w-full sm:w-40 shrink-0">
                              <input
                                type="tel"
                                placeholder="Numéro"
                                value={tel.numero}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditClientTelephones(prev => prev.map((t, i) => i === idx ? { ...t, numero: val } : t));
                                }}
                                className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-mono font-medium placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="w-full sm:flex-1">
                              <input
                                type="text"
                                placeholder="Prénom (contact)"
                                value={tel.prenom || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditClientTelephones(prev => prev.map((t, i) => i === idx ? { ...t, prenom: val } : t));
                                }}
                                className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="w-full sm:flex-1">
                              <input
                                type="text"
                                placeholder="Nom (contact)"
                                value={tel.nom || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditClientTelephones(prev => prev.map((t, i) => i === idx ? { ...t, nom: val } : t));
                                }}
                                className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {tel.numero && <WhatsAppButton phone={tel.numero} size="icon-only" />}
                              {tel.numero && <CopyButton value={tel.numero} title="Copier ce numéro" iconSize={13} />}
                              {editClientTelephones.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setEditClientTelephones(prev => prev.filter((_, i) => i !== idx))}
                                  className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer shrink-0"
                                  title="Supprimer ce numéro"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* SECTION: COMPTES CLIENTS (GOOGLE, APPLE, MAIL) */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 shadow-md">
                  <ClientAccountsSection
                    accounts={editClientAccounts}
                    onChange={setEditClientAccounts}
                  />
                </div>

                {/* SECTION: EN LIEN AVEC / CONTACTS ASSOCIÉS */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 shadow-md">
                  <EnLienAvecTagsInput
                    tags={normalizeEnLienAvec(editClientForm.en_lien_avec)}
                    onChange={(newTags) => {
                      setEditClientForm(prev => prev ? ({ ...prev, en_lien_avec: newTags }) : null);
                    }}
                  />
                </div>

                {/* SECTION 3: DONNÉES FISCALES & SOCIÉTÉ */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-md">
                  <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Building className="w-4 h-4 text-purple-400" />
                      <span>Informations Fiscales & Facturation</span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">SIREN</label>
                      <input
                        type="text"
                        value={editClientForm.siren || ""}
                        placeholder="123 456 789"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, siren: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">SIRET</label>
                      <input
                        type="text"
                        value={editClientForm.siret || ""}
                        placeholder="123 456 789 00012"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, siret: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#8b949e] uppercase mb-1">Numéro de TVA</label>
                      <input
                        type="text"
                        value={editClientForm.numero_tva || ""}
                        placeholder="FR 12 345678901"
                        onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, numero_tva: e.target.value }) : null)}
                        className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 4: NOTES & CONSIGNES */}
                <div className="bg-[#0d1117]/80 border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-md">
                  <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-400" />
                      <span>Notes & Consignes Client</span>
                    </h4>
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      value={editClientForm.note || ""}
                      placeholder="Ajoutez des notes ou consignes particulières concernant ce client..."
                      onChange={(e) => setEditClientForm(prev => prev ? ({ ...prev, note: e.target.value }) : null)}
                      className="w-full p-3 bg-[#161b22] border border-[#30363d] rounded-xl text-white text-xs focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                    />
                  </div>
                </div>
              </form>

              {/* Bottom Full-Width: Linked Materials List */}
              <div className="space-y-3 bg-[#0d1117]/40 border border-[#30363d] rounded-xl p-5">
                <div className="flex justify-between items-center border-b border-[#30363d]/50 pb-2">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-emerald-400" />
                    <span>Appareils Associés ({clientDevices.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsCreateMaterielOpen(true)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-md shadow-emerald-600/20"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter un appareil
                  </button>
                </div>
                
                {clientDevices.length === 0 ? (
                  <div className="text-center py-8 text-[#8b949e] border border-dashed border-[#30363d] rounded-xl text-xs bg-[#161b22]/30">
                    Aucun appareil enregistré pour ce client.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {clientDevices.map(device => {
                      const firstSession = device.sessions_materiel && device.sessions_materiel.length > 0 ? device.sessions_materiel[0] : null;

                      return (
                        <div 
                          key={device.id} 
                          onClick={() => {
                            setEditingDeviceId(device.id);
                            setIsEditDeviceModalOpen(true);
                          }}
                          className="p-3.5 bg-[#161b22] border border-[#30363d] rounded-xl space-y-2.5 text-xs relative hover:border-emerald-500/70 transition-all cursor-pointer group shadow-sm flex flex-col justify-between"
                        >
                          <div className="flex justify-between items-start">
                            <div className="space-y-0.5">
                              <div className="font-bold text-white text-sm group-hover:text-emerald-400 transition-colors flex items-center gap-1.5">
                                <Laptop className="w-3.5 h-3.5 text-emerald-400" />
                                <span>{device.reference}</span>
                              </div>
                              <div className="text-[#8b949e] font-medium text-[11px] truncate">
                                {[device.marque, device.annee ? `(${device.annee})` : null, device.taille_ecran ? `${device.taille_ecran}` : null, device.modele, device.emc ? `EMC ${device.emc}` : null].filter(Boolean).join(" ")}
                              </div>
                            </div>
                            <div className="flex gap-1 z-10" onClick={(e) => e.stopPropagation()}>
                              <Link
                                href={`/materiel/${device.id}`}
                                className="text-[#8b949e] hover:text-emerald-400 p-1 hover:bg-[#21262d] rounded transition-colors cursor-pointer"
                                title="Consulter la fiche complète de l'appareil"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenReadOnlyDeviceModal(device);
                                }}
                                className="text-[#8b949e] hover:text-white p-1 hover:bg-[#21262d] rounded transition-colors cursor-pointer"
                                title="Aperçu rapide"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingDeviceId(device.id);
                                  setIsEditDeviceModalOpen(true);
                                }}
                                className="text-[#8b949e] hover:text-white p-1 hover:bg-[#21262d] rounded transition-colors cursor-pointer"
                                title="Modifier"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteDevice(device.id);
                                }}
                                className="text-red-400 hover:text-red-300 p-1 hover:bg-red-950/40 rounded transition-colors cursor-pointer"
                                title="Supprimer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {firstSession ? (
                            <div className="bg-[#0d1117] p-2 rounded-lg border border-[#30363d]/60 text-gray-300 font-mono text-[11px] space-y-0.5">
                              <div className="text-[10px] text-amber-400 font-sans font-bold uppercase tracking-wider">1ère Session :</div>
                              <div className="truncate">User: <span className="text-white font-semibold">{firstSession.login_session || "User"}</span></div>
                              <div className="truncate">Pass: <span className="text-white font-semibold">{firstSession.pass_session || "-"}</span></div>
                            </div>
                          ) : (
                            <div className="text-[#8b949e] italic text-[11px] py-1">Aucune session configurée</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : clientModalTab === "equipements" ? (
            /* EQUIPEMENTS TAB */
            <div className="space-y-4">
              {/* Header toolbar */}
              <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-blue-400" />
                    <span>Équipements du client</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-950 border border-blue-800 text-blue-300 font-mono">
                      {clientEquipements.length}
                    </span>
                  </h4>
                  <p className="text-xs text-[#8b949e]">
                    Équipements, périphériques et matériels inventoriés pour ce client
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedEquipementForEdit(null);
                    setIsEquipementModalOpen(true);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-900/30 cursor-pointer self-start md:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nouvel Équipement</span>
                </button>
              </div>

              {clientEquipements.length === 0 ? (
                <div className="text-center py-12 px-4 text-[#8b949e] border border-dashed border-[#30363d] rounded-2xl bg-[#0d1117] space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mx-auto">
                    <Cpu className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Aucun équipement enregistré</p>
                    <p className="text-xs text-[#8b949e] mt-0.5">
                      Ce client n'a aucun équipement inventorié pour le moment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEquipementForEdit(null);
                      setIsEquipementModalOpen(true);
                    }}
                    className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-blue-400 hover:text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajouter un premier équipement</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {clientEquipements.map((eq) => {
                    const conf = ETAT_CONFIG[eq.etat] || ETAT_CONFIG["Fonctionnel"];
                    return (
                      <div
                        key={eq.id}
                        className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4.5 space-y-3.5 shadow-md transition-all group"
                      >
                        {/* Header: Type, Nom & État */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded-lg bg-[#161b22] border border-[#30363d] text-[#8b949e] text-[11px] font-semibold">
                                {eq.type}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 ${conf.bg} ${conf.border} ${conf.text}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
                                <span>{conf.label}</span>
                              </span>
                            </div>
                            <h5 className="font-bold text-white text-sm">{eq.nom}</h5>
                          </div>

                          {/* Action buttons */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setQrEquipement(eq)}
                              className="p-1.5 bg-[#161b22] hover:bg-purple-950/40 text-[#8b949e] hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-lg transition-colors cursor-pointer"
                              title="Imprimer étiquette QR"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEquipementForEdit(eq);
                                setIsEquipementModalOpen(true);
                              }}
                              className="p-1.5 bg-[#161b22] hover:bg-[#21262d] text-blue-400 hover:text-blue-300 border border-[#30363d] rounded-lg transition-colors cursor-pointer"
                              title="Modifier l'équipement"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <Link
                              href={`/equipements/${eq.id}`}
                              className="p-1.5 bg-[#161b22] hover:bg-purple-950/40 text-purple-400 hover:text-purple-300 border border-[#30363d] hover:border-purple-800/60 rounded-lg transition-colors cursor-pointer"
                              title="Voir la fiche détaillée"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setEquipementToDelete(eq)}
                              className="p-1.5 bg-[#161b22] hover:bg-red-950/60 text-red-400 hover:text-red-300 border border-[#30363d] hover:border-red-800/60 rounded-lg transition-colors cursor-pointer"
                              title="Supprimer l'équipement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Date d'équipement & Notes */}
                        <div className="bg-[#161b22]/60 rounded-xl p-3 border border-[#30363d]/50 space-y-2 text-xs">
                          <div className="flex items-center gap-2 text-[#8b949e]">
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>
                              Date d'équipement :{" "}
                              <strong className="text-white font-medium">
                                {formatParisDate(eq.date_equipement)}
                              </strong>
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
                    );
                  })}
                </div>
              )}
            </div>
          ) : clientModalTab === "interventions" ? (
            /* INTERVENTIONS TAB */
            <div className="space-y-4">
              {/* Header toolbar */}
              <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-400" />
                    <span>Interventions du client</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-950 border border-blue-800 text-blue-300 font-mono">
                      {clientInterventions.length}
                    </span>
                  </h4>
                  <p className="text-xs text-[#8b949e]">
                    Historique chronologique des interventions effectuées pour ce client
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {/* Search bar inside interventions */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#8b949e]" />
                    <input
                      type="text"
                      placeholder="Filtrer date, technicien, prestation..."
                      value={interSearchQuery}
                      onChange={e => setInterSearchQuery(e.target.value)}
                      className="bg-[#161b22] border border-[#30363d] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 w-52"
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
                    onClick={handleOpenNewInterventionModal}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouvelle Intervention</span>
                  </button>

                  <a
                    href={`/interventions?clientId=${client.id}&clientName=${encodeURIComponent(client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client")}`}
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1 transition-colors pl-1"
                    title="Ouvrir dans la page Interventions"
                  >
                    <span>Pleine page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {filteredClientInterventions.length === 0 ? (
                <div className="text-center py-10 text-[#8b949e] border border-dashed border-[#30363d] rounded-2xl text-xs space-y-1 bg-[#0d1117]">
                  <p className="font-semibold text-white">
                    {interSearchQuery ? "Aucune intervention ne correspond à votre recherche" : "Aucune intervention enregistrée"}
                  </p>
                  <p className="text-[11px] text-[#8b949e]">
                    {interSearchQuery ? "Essayez de modifier vos filtres" : "Ce client n'a pas encore d'intervention liée."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* MOBILE CARDS VIEW (< md) */}
                  <div className="block md:hidden space-y-3">
                    {filteredClientInterventions.map((inter: any) => {
                      const techVendeur = getTechName(inter.vendeur_id);
                      const techVendeurInfo = getTechInfo(inter.vendeur_id);
                      const prestations = (inter.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation);
                      const produits = (inter.lignes_articles || []).map((p: any) => p.nom_produit);
                      const totalItems = [...prestations, ...produits];

                      return (
                        <div
                          key={inter.id}
                          onClick={() => handleOpenInterventionModal(inter.id)}
                          className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4 space-y-3 shadow-md transition-all active:scale-[0.99] cursor-pointer"
                        >
                          {/* Header: Date, TRSH & Amount */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#161b22] border border-[#30363d] text-white font-bold text-xs">
                                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                              </span>
                              {inter.is_trsh ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800">
                                  TRSH
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                                  Standard
                                </span>
                              )}
                              {inter.materiels && (
                                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-full">
                                  {inter.materiels.reference}
                                </span>
                              )}
                              {(() => {
                                const lk = activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`];
                                if (!lk || !lk.technicien_nom) return null;
                                return (
                                  <span title={`En cours d'édition par ${lk.technicien_nom}`} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-950/90 text-rose-300 border border-rose-600 flex items-center gap-1 animate-pulse shadow-sm">
                                    <Lock className="w-2.5 h-2.5 text-rose-400" />
                                    <span>{lk.technicien_nom}</span>
                                  </span>
                                );
                              })()}
                            </div>

                            <span className="font-mono font-black text-emerald-400 text-sm">
                              {(Number(inter.total_ca_ht) || Number(inter.prix) || 0).toFixed(2)} € HT
                            </span>
                          </div>

                          {/* Items Preview */}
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

                          {/* Footer: Technician & Actions */}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#30363d]/60">
                            <div className="flex items-center gap-1.5 text-xs text-gray-300 font-medium">
                              {techVendeurInfo?.couleur && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-sm"
                                  style={{ backgroundColor: techVendeurInfo.couleur }}
                                />
                              )}
                              <User className="w-3 h-3 text-[#8b949e]" />
                              <span className="truncate">{techVendeur}</span>
                            </div>

                            <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleOpenInterventionModal(inter.id)}
                                className="px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 border border-[#30363d]"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Détails</span>
                              </button>
                              <a
                                href={`/interventions/${inter.id}`}
                                className="p-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-lg border border-[#30363d]"
                                title="Ouvrir en pleine page"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* DESKTOP TABLE VIEW (>= md) */}
                  <div className="hidden md:block overflow-hidden border border-[#30363d] rounded-2xl bg-[#0d1117]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#161b22] text-[#8b949e] uppercase font-bold border-b border-[#30363d] text-[10px]">
                        <tr>
                          <th className="py-3 px-4">Date / Réf</th>
                          <th className="py-3 px-4">Appareil</th>
                          <th className="py-3 px-4">Prestations & Articles</th>
                          <th className="py-3 px-4">Technicien</th>
                          <th className="py-3 px-4 text-right">Montant HT</th>
                          <th className="py-3 px-4 text-center">Type</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#30363d]/50">
                        {filteredClientInterventions.map((inter: any) => {
                          const techVendeur = getTechName(inter.vendeur_id);
                          const techVendeurInfo = getTechInfo(inter.vendeur_id);
                          const prestations = (inter.interventions_lignes_sur_site || []).map((p: any) => p.nom_prestation);
                          const produits = (inter.lignes_articles || []).map((p: any) => p.nom_produit);
                          const totalItems = [...prestations, ...produits];

                          return (
                            <tr
                              key={inter.id}
                              onClick={() => handleOpenInterventionModal(inter.id)}
                              className="hover:bg-blue-600/10 transition-colors cursor-pointer group"
                            >
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-white flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                  <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                                  <span className="text-[10px] font-mono text-[#8b949e]">ID: {inter.id.slice(0, 8)}</span>
                                  {(() => {
                                    const lk = activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`];
                                    if (!lk || !lk.technicien_nom) return null;
                                    return (
                                      <span title={`En cours d'édition par ${lk.technicien_nom}`} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-950/90 text-rose-300 border border-rose-600 flex items-center gap-1 animate-pulse shadow-sm">
                                        <Lock className="w-2.5 h-2.5 text-rose-400" />
                                        <span>{lk.technicien_nom}</span>
                                      </span>
                                    );
                                  })()}
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                {inter.materiels ? (
                                  <div className="space-y-0.5">
                                    <span className="font-bold text-emerald-400 flex items-center gap-1">
                                      <Laptop className="w-3 h-3" />
                                      {inter.materiels.reference}
                                    </span>
                                    <span className="text-[10px] text-[#8b949e] block">
                                      {[inter.materiels.marque, inter.materiels.annee ? `(${inter.materiels.annee})` : null, inter.materiels.taille_ecran ? `${inter.materiels.taille_ecran}` : null, inter.materiels.modele, inter.materiels.emc ? `EMC ${inter.materiels.emc}` : null].filter(Boolean).join(" ")}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[#8b949e] italic text-[11px]">-</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 max-w-xs">
                                {totalItems.length > 0 ? (
                                  <div className="space-y-0.5">
                                    <span className="text-white font-medium truncate block">{totalItems[0]}</span>
                                    {totalItems.length > 1 && (
                                      <span className="text-[10px] text-[#8b949e]">
                                        + {totalItems.length - 1} autre{totalItems.length > 2 ? "s" : ""} élément{totalItems.length > 2 ? "s" : ""}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[#8b949e] italic">Intervention générale</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="text-gray-200 font-semibold flex items-center gap-1.5">
                                  {techVendeurInfo?.couleur && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-sm"
                                      style={{ backgroundColor: techVendeurInfo.couleur }}
                                    />
                                  )}
                                  <span>{techVendeur}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-right">
                                <div className="font-mono font-bold text-emerald-400 text-sm">
                                  {(Number(inter.total_ca_ht) || Number(inter.prix) || 0).toFixed(2)} €
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-center">
                                {inter.is_trsh ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800">
                                    TRSH
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                                    Standard
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenInterventionModal(inter.id)}
                                    className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 border border-[#30363d] cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Ouvrir</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lk = activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`];
                                      if (lk && lk.technicien_nom) {
                                        setLockConfirmData({
                                          isOpen: true,
                                          lockedByEmail: lk.technicien_nom,
                                          entityLabel: `L'intervention #${inter.id.slice(0, 8)}`,
                                          onConfirm: () => window.location.href = `/interventions/${inter.id}`
                                        });
                                        return;
                                      }
                                      window.location.href = `/interventions/${inter.id}`;
                                    }}
                                    className="p-1 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-lg border border-[#30363d] cursor-pointer"
                                    title="Pleine page"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* STATS TAB */
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#0d1117] p-4 rounded-xl border border-[#30363d]">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-500" />
                  Période d'Analyse Client
                </h4>
                <CustomDateRangePicker
                  startDate={clientDateFrom}
                  endDate={clientDateTo}
                  onChange={(start, end) => {
                    setClientDateFrom(start);
                    setClientDateTo(end);
                  }}
                />
              </div>

              {loadingClientStats ? (
                <div className="text-center py-12 text-[#8b949e] text-xs">Chargement des statistiques du client...</div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-[#0d1117] p-4 rounded-xl border border-[#30363d]">
                      <div className="text-[10px] text-[#8b949e] uppercase font-bold">Chiffre d'Affaires HT</div>
                      <div className="text-2xl font-bold text-emerald-400 mt-1">
                        {clientChartData.reduce((acc, curr) => acc + curr.caSurSite, 0).toFixed(2)} €
                      </div>
                    </div>
                    <div className="bg-[#0d1117] p-4 rounded-xl border border-[#30363d]">
                      <div className="text-[10px] text-[#8b949e] uppercase font-bold">Interventions sur site</div>
                      <div className="text-2xl font-bold text-blue-400 mt-1">
                        {clientChartData.reduce((acc, curr) => acc + curr.interventionsCount, 0)}
                      </div>
                    </div>
                    <div className="bg-[#0d1117] p-4 rounded-xl border border-[#30363d]">
                      <div className="text-[10px] text-[#8b949e] uppercase font-bold">Appareils Associés</div>
                      <div className="text-2xl font-bold text-amber-400 mt-1">{clientDevices.length}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Bar at Bottom */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3.5 flex flex-wrap gap-3 items-center justify-between shrink-0 shadow-2xl">
          <div className="flex items-center gap-2">
            <button 
              type="button" 
              onClick={() => handleDeleteClient(client.id)}
              className="bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-800/50 px-4 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-2 shadow-sm"
            >
              <Trash2 className="w-4 h-4" /> Supprimer
            </button>
            <button 
              type="button" 
              onClick={() => setMergeSourceClient(client)}
              className="bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-700/50 px-4 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-2 shadow-sm"
            >
              <GitMerge className="w-4 h-4" /> Fusionner
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] border border-[#30363d] hover:bg-[#30363d] text-xs font-semibold text-gray-300 hover:text-white rounded-xl transition-all cursor-pointer"
            >
              Fermer
            </button>
            <button 
              type="submit"
              form="client-edit-form"
              disabled={isSavingClient}
              className={`px-6 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center gap-2 shadow-lg ${
                isSavingClient
                  ? "opacity-60 cursor-not-allowed bg-blue-600 text-white"
                  : isClientLockedByOther
                  ? "bg-gradient-to-r from-rose-700 to-amber-700 hover:from-rose-600 hover:to-amber-600 text-white shadow-rose-950/40 cursor-pointer"
                  : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/25 active:scale-[0.98] cursor-pointer"
              }`}
            >
              {isSavingClient ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : isClientLockedByOther ? (
                <>
                  <Lock className="w-4 h-4 text-rose-200" />
                  <span>Enregistrer malgré le verrou ({clientLockedByEmail})</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Enregistrer les modifications</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>

      {/* CREATE MATERIEL MODAL */}
      {isCreateMaterielOpen && client && (
        <CreateMaterielModal
          clientId={client.id}
          clientName={[client.prenom, client.nom].filter(Boolean).join(" ") || client.societe || "Client"}
          isOpen={isCreateMaterielOpen}
          onClose={() => setIsCreateMaterielOpen(false)}
          onCreated={() => {
            setIsCreateMaterielOpen(false);
            loadClientDevices(client.id);
          }}
        />
      )}

      {/* READ-ONLY DEVICE MODAL */}
      {readOnlyDeviceModal.isOpen && readOnlyDeviceModal.device && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-60 flex items-center justify-center p-4 overflow-y-auto"
          {...readOnlyBackdropHandlers}
        >
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-2xl shadow-2xl p-6 space-y-6 my-8 text-left">
            <div className="flex justify-between items-center border-b border-[#30363d]/50 pb-4">
              <div>
                <h3 className="font-bold text-white text-lg flex items-center gap-2">
                  <Laptop className="w-5 h-5 text-emerald-500" />
                  Fiche Appareil (Lecture Seule) : {readOnlyDeviceModal.device.reference}
                </h3>
                <p className="text-xs text-[#8b949e]">Consultez les détails complets, sessions et identifiants de l'appareil</p>
              </div>
              <button 
                type="button"
                onClick={() => setReadOnlyDeviceModal({ isOpen: false, device: null, sessions: [], mails: [], browsers: [] })}
                className="text-[#8b949e] hover:text-white p-1 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-6 text-xs">
              {(() => {
                const isApple = isAppleBrand(readOnlyDeviceModal.device.marque);
                return (
                  <div className={`grid grid-cols-2 ${isApple ? "sm:grid-cols-6" : "sm:grid-cols-5"} gap-4 bg-[#0d1117] p-4 rounded-xl border border-[#30363d]`}>
                    <div>
                      <div className="text-[10px] font-bold text-[#8b949e] uppercase">Référence</div>
                      <div className="text-sm font-bold text-white mt-0.5">{readOnlyDeviceModal.device.reference}</div>
                    </div>
                    {!isApple && (
                      <div>
                        <div className="text-[10px] font-bold text-[#8b949e] uppercase">Marque</div>
                        <div className="text-sm font-semibold text-white mt-0.5">{readOnlyDeviceModal.device.marque || "-"}</div>
                      </div>
                    )}
                    {isApple && (
                      <div>
                        <div className="text-[10px] font-bold text-blue-400 uppercase">Réf. Apple</div>
                        <div className="text-sm font-semibold font-mono text-blue-300 mt-0.5">{readOnlyDeviceModal.device.reference_apple || "-"}</div>
                      </div>
                    )}
                    {isApple && (
                      <div>
                        <div className="text-[10px] font-bold text-purple-400 uppercase">Année</div>
                        <div className="text-sm font-semibold text-purple-300 mt-0.5">{readOnlyDeviceModal.device.annee || "-"}</div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] font-bold text-[#8b949e] uppercase">Taille écran</div>
                      <div className="text-sm font-semibold text-white mt-0.5">{readOnlyDeviceModal.device.taille_ecran || "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-[#8b949e] uppercase">Modèle</div>
                      <div className="text-sm font-semibold text-white mt-0.5">{readOnlyDeviceModal.device.modele || "-"}</div>
                    </div>
                    {isApple && (
                      <div>
                        <div className="text-[10px] font-bold text-cyan-400 uppercase">EMC</div>
                        <div className="text-sm font-semibold text-cyan-300 mt-0.5">{readOnlyDeviceModal.device.emc || "-"}</div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] font-bold text-[#8b949e] uppercase">Authenticator</div>
                      <div className={`text-xs font-bold mt-1 inline-block px-2 py-0.5 rounded ${readOnlyDeviceModal.device.authenticator ? "bg-emerald-950 text-emerald-400 border border-emerald-800/50" : "bg-[#21262d] text-[#8b949e]"}`}>
                        {readOnlyDeviceModal.device.authenticator ? "Activé" : "Désactivé"}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {readOnlyDeviceModal.device.notes && (
                <div className="bg-[#0d1117] p-3 rounded-lg border border-[#30363d]">
                  <div className="text-[10px] font-bold text-[#8b949e] uppercase mb-1">Notes de l'Appareil</div>
                  <div className="text-gray-300 italic">{readOnlyDeviceModal.device.notes}</div>
                </div>
              )}

              {/* Sessions List */}
              <div className="space-y-2">
                <h4 className="font-bold text-amber-400 text-xs uppercase tracking-wider">Sessions Utilisateurs ({readOnlyDeviceModal.sessions.length})</h4>
                {readOnlyDeviceModal.sessions.length === 0 ? (
                  <div className="text-[#8b949e] italic p-3 bg-[#0d1117] rounded-lg border border-[#30363d]">Aucune session enregistrée</div>
                ) : (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-lg overflow-hidden divide-y divide-[#30363d]/50">
                    {readOnlyDeviceModal.sessions.map((sess, idx) => (
                      <div key={idx} className="p-3 flex justify-between items-center font-mono">
                        <div>
                          <span className="text-[10px] font-sans font-bold text-amber-500 uppercase mr-2">Session {idx + 1}:</span>
                          <span className="text-white font-semibold">{sess.login_session || "User"}</span>
                        </div>
                        <div>
                          <span className="text-[#8b949e] mr-2">Pass:</span>
                          <span className="text-gray-300 font-semibold">{sess.pass_session || "-"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comptes du Client Associé */}
              <div className="space-y-2">
                <h4 className="font-bold text-blue-400 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Comptes du Client Associé ({editClientAccounts.length})</span>
                </h4>
                <ClientAccountsBadgeList accounts={editClientAccounts} />
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[#30363d]/50">
              <button
                type="button"
                onClick={() => setReadOnlyDeviceModal({ isOpen: false, device: null, sessions: [], mails: [], browsers: [] })}
                className="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white px-5 py-2 rounded-lg font-semibold text-xs cursor-pointer transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MATERIEL MODAL (UNIFIED MASTER MODAL) */}
      {isEditDeviceModalOpen && editingDeviceId && client && (
        <CreateMaterielModal
          clientId={client.id}
          clientName={[client.prenom, client.nom].filter(Boolean).join(" ") || client.societe || "Client"}
          materialIdToEdit={editingDeviceId}
          isOpen={isEditDeviceModalOpen}
          onClose={() => {
            setIsEditDeviceModalOpen(false);
            setEditingDeviceId(null);
          }}
          onSaved={() => {
            setIsEditDeviceModalOpen(false);
            setEditingDeviceId(null);
            loadClientDevices(client.id);
          }}
        />
      )}

      {/* CLIENT MERGE MODAL */}
      {mergeSourceClient && (
        <ClientMergeModal
          sourceClient={mergeSourceClient}
          allClients={allClients as any}
          onClose={() => setMergeSourceClient(null)}
          onSuccess={() => {
            setMergeSourceClient(null);
            showToast("Fusion des clients effectuée avec succès !");
            onClose();
            if (onClientUpdated) {
              onClientUpdated(mergeSourceClient);
            }
          }}
        />
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-70 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-red-900/60 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 text-left">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-red-950/80 border border-red-800/80 text-red-400 rounded-2xl shrink-0 shadow-inner">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-white text-base leading-tight">
                  {deleteConfirmModal.title}
                </h4>
                <p className="text-xs text-[#8b949e] leading-relaxed">
                  {deleteConfirmModal.message}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2.5 bg-[#21262d] border border-[#30363d] rounded-xl hover:bg-[#30363d] text-xs font-semibold text-white transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }));
                  deleteConfirmModal.onConfirm();
                }}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl text-xs font-semibold text-white transition-all shadow-lg shadow-red-900/40 cursor-pointer flex items-center gap-1.5 font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTERVENTION FULL EDITOR MODAL */}
      {(isInterventionModalOpen || isNewInterventionModalOpen) && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-70 p-2 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-5xl max-h-[92vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
            
            {/* Modal Header */}
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-600/10 text-blue-400 rounded-xl border border-blue-500/20">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">
                    {isNewInterventionModalOpen ? "Nouvelle Intervention Client" : `Intervention #${activeInterventionId?.slice(0, 8)}`}
                  </h3>
                  <p className="text-xs text-[#8b949e]">
                    {isNewInterventionModalOpen
                      ? "Remplissez les informations et prestations pour ce client"
                      : "Modifiez les prestations, pièces et détails de l'intervention"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeInterventionId && (
                  <a
                    href={`/interventions/${activeInterventionId}`}
                    className="p-2 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all"
                    title="Ouvrir en pleine page"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsInterventionModalOpen(false);
                    setIsNewInterventionModalOpen(false);
                    setActiveInterventionId(null);
                  }}
                  className="p-2 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: InterventionEditor Component */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
              <InterventionEditor
                key={activeInterventionId || (isNewInterventionModalOpen ? "new-inter" : "edit-inter")}
                interventionId={activeInterventionId || undefined}
                readOnly={false}
                client={interClient ? {
                  id: interClient.id,
                  nom: interClient.nom || "",
                  prenom: interClient.prenom || "",
                  email: interClient.email || "",
                  societe: interClient.societe || "",
                  telephones_client: interClient.telephones_client || []
                } : null}
                assignedMaterials={interAssignedMaterials}
                setAssignedMaterials={setInterAssignedMaterials}
                produitsList={interProduits}
                setProduitsList={setInterProduits}
                ventesAbonnementsList={interVentesAbonnements}
                setVentesAbonnementsList={setInterVentesAbonnements}
                abonnementsList={interAbonnements}
                setAbonnementsList={setInterAbonnements}
                ticketsList={interTickets}
                setTicketsList={setInterTickets}
                partenairesList={interPartenaires}
                setPartenairesList={setInterPartenaires}
                magicInterventionsList={interMagic}
                setMagicInterventionsList={setInterMagic}
                initialPrestationsList={interPrestations}
                initialVendeurId={interMeta.vendeur_id || ""}
                initialBeneficiaireId={interMeta.beneficiaire_id || ""}
                initialDateDuBon={interMeta.date_du_bon ? interMeta.date_du_bon.split("T")[0] : ""}
                initialNumeroFacture={interMeta.numero_facture || "F-"}
                initialIsTrsh={!!interMeta.is_trsh}
                initialIsSansTva={!!interMeta.is_sans_tva}
                initialNotes={interMeta.notes || ""}
                hideBottomBar={false}
                onClientChange={(newClient) => setInterClient(newClient as any)}
                onSaveIntervention={handleSaveInterventionFromModal}
              />
            </div>

          </div>
        </div>
      )}

      {/* FLOATING TOAST NOTIFICATION */}
      {toastMessage && (
        <div className={`fixed top-6 right-6 px-5 py-3.5 rounded-2xl border shadow-2xl z-[99999] text-xs font-semibold flex items-center gap-3 animate-in slide-in-from-top-5 duration-300 ${
          toastMessage.type === "error" ? "bg-red-950/95 border-red-700 text-red-200" : "bg-emerald-950/95 border-emerald-700 text-emerald-200"
        }`}>
          {toastMessage.type === "error" ? <AlertTriangle className="w-4 h-4 text-red-400" /> : <CheckCircle className="w-4 h-4 text-emerald-400" />}
          <span>{toastMessage.text}</span>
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
          title="Intervention en cours de modification"
        />
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmDeleteModal
        isOpen={deleteConfirmModal.isOpen}
        title={deleteConfirmModal.title}
        message={deleteConfirmModal.message}
        onConfirm={deleteConfirmModal.onConfirm}
        onClose={() => setDeleteConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />

      {/* EQUIPEMENT MODAL (CREATE / EDIT) */}
      <EquipementModal
        isOpen={isEquipementModalOpen}
        onClose={() => {
          setIsEquipementModalOpen(false);
          setSelectedEquipementForEdit(null);
        }}
        equipement={selectedEquipementForEdit}
        preselectedClientId={client?.id}
        preselectedClientName={client ? (client.societe ? `${client.societe} (${client.nom || ""} ${client.prenom || ""})` : `${client.nom || ""} ${client.prenom || ""}`.trim()) : undefined}
        onSaved={() => {
          if (client?.id) {
            loadClientEquipements(client.id);
          }
          setToastMessage({
            text: selectedEquipementForEdit ? "Équipement mis à jour avec succès !" : "Équipement créé avec succès !",
            type: "success"
          });
          setTimeout(() => setToastMessage(null), 3000);
        }}
      />

      {/* CONFIRM DELETE EQUIPEMENT MODAL */}
      <ConfirmDeleteModal
        isOpen={Boolean(equipementToDelete)}
        title="Supprimer cet équipement ?"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'équipement "${equipementToDelete?.nom}" (${equipementToDelete?.type}) ? Cette action est irréversible.`}
        onConfirm={handleDeleteEquipement}
        onClose={() => setEquipementToDelete(null)}
      />

      {/* UNSAVED CHANGES CONFIRMATION MODAL */}
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        onSaveAndClose={async () => {
          setIsUnsavedModalOpen(false);
          await handleUpdateClient();
          onClose();
        }}
        onDiscardAndClose={() => {
          setIsUnsavedModalOpen(false);
          onClose();
        }}
        onCancel={() => setIsUnsavedModalOpen(false)}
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
        client={editClientForm ? { ...editClientForm, telephones_client: editClientTelephones } : null}
      />
    </>
  );
}
