"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatParisDate, formatParisDateTime } from "@/lib/dateUtils";
import { syncInterventionPayments } from "@/lib/paymentService";
import {
  Laptop,
  ArrowLeft,
  User,
  Building,
  Phone,
  Mail,
  Key,
  Globe,
  ShieldCheck,
  FileText,
  Plus,
  Edit,
  ExternalLink,
  Calendar,
  Wrench,
  CheckCircle,
  Clock,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
  UserCheck,
  X,
  Search,
  SlidersHorizontal,
  FolderOpen,
  QrCode,
  Lock,
  ClipboardList
} from "lucide-react";
import CreateMaterielModal from "@/components/CreateMaterielModal";
import { handleSmartBack } from "@/lib/navigationHistory";
import { ClientDetailsModal } from "@/components/ClientDetailsModal";
import MaterialQrModal from "@/components/MaterialQrModal";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import WhatsAppButton from "@/components/WhatsAppButton";
import PhoneLink from "@/components/PhoneLink";
import NetbiosLogo from "@/components/NetbiosLogo";
import { isAppleBrand, getNetbiosLogo } from "@/lib/netbiosUtils";
import { ClientAccountsBadgeList } from "@/components/ClientAccountsBadgeList";
import { CompteClient } from "@/types/compteClient";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import LockWarningBanner from "@/components/LockWarningBanner";
import PublicMaterialSuiviView from "@/components/PublicMaterialSuiviView";
import QrTechnicianTasksView from "@/components/QrTechnicianTasksView";
import TechnicianRoleHint from "@/components/TechnicianRoleHint";
import { processInterventionRecurrence } from "@/lib/recurrenceUtils";
import InterventionEditor, {
  AssignedMaterial,
  PrestationLine,
  ProduitLine,
  VenteAbonnementLine,
  AbonnementLine,
  TicketLine,
  PartenaireLine,
  MagicInterventionLine
} from "@/components/InterventionEditor";

interface TelephoneClient {
  id?: string;
  titre: string;
  numero: string;
  nom?: string | null;
  prenom?: string | null;
}

interface Client {
  id: string;
  nom: string | null;
  prenom: string | null;
  email: string | null;
  societe: string | null;
  adresse: string | null;
  note: string | null;
  pass?: string | null;
  memo_pass?: string | null;
  phone?: string | null;
  telephones_client?: TelephoneClient[];
  comptes_client?: CompteClient[];
}

interface SessionMateriel {
  id: string;
  login_session: string;
  pass_session: string;
}


interface MaterielDetail {
  id: string;
  reference: string;
  marque: string | null;
  modele: string | null;
  emc: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  reference_apple?: string | null;
  numero_serie: string | null;
  notes: string | null;
  authenticator: boolean;
  produit_type: string | null;
  client_id: string | null;
  created_at: string;
  clients?: Client;
}

interface Technicien {
  id: string;
  prenom: string;
  nom: string;
  email?: string | null;
  couleur?: string | null;
  couleur_trsh?: string | null;
}

interface InterventionItem {
  id: string;
  date_du_bon: string | null;
  date_retour_estimee: string | null;
  created_at: string;
  vendeur_id: string | null;
  beneficiaire_id: string | null;
  technicien_id: string | null;
  notes: string | null;
  total_ca_ht: number | null;
  total_charges_ht: number | null;
  total_marge_ht: number | null;
  is_trsh: boolean | null;
  is_sans_tva?: boolean | null;
  client_id: string | null;
  materiel_id: string | null;
  interventions_lignes_sur_site?: { nom_prestation: string }[];
  lignes_articles?: { nom_produit: string }[];
}

export default function MaterielDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = params?.id;
  const materialId = Array.isArray(rawId) ? rawId[0] : rawId;

  // Modal States
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // Realtime Entity Lock for material (only locks when editing)
  const materialEntitiesToLock = React.useMemo(() => {
    if (!materialId) return [];
    return [{ entityType: "materiel", entityId: materialId }];
  }, [materialId]);

  const { isLockedByOther, lockedByEmail, activeLocks, currentTechEmail } = useEntityLock({
    entities: materialEntitiesToLock,
    enabled: isEditModalOpen
  });

  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    entityLabel: string;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<"materiel" | "interventions">("materiel");
  const [showDeviceSheet, setShowDeviceSheet] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      const viewParam = urlParams.get("view");
      if (tabParam === "interventions" || tabParam === "materiel") {
        setActiveTab(tabParam);
        setShowDeviceSheet(true);
      } else if (viewParam === "fiche") {
        setShowDeviceSheet(true);
      }
    }
  }, []);

  const [loading, setLoading] = useState<boolean>(true);
  const [materiel, setMateriel] = useState<MaterielDetail | null>(null);
  const isAppleDevice = isAppleBrand(materiel?.marque) || getNetbiosLogo(materiel?.reference, materiel?.marque)?.type === "apple";
  const [technicians, setTechnicians] = useState<Technicien[]>([]);
  const [currentTech, setCurrentTech] = useState<Technicien | null>(null);
  const [sessions, setSessions] = useState<SessionMateriel[]>([]);
  const [interventions, setInterventions] = useState<InterventionItem[]>([]);
  const [publicInterventions, setPublicInterventions] = useState<any[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [interSearchQuery, setInterSearchQuery] = useState("");
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Password Visibility States
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Intervention Modal Editing States
  const [activeInterventionId, setActiveInterventionId] = useState<string | null>(null);
  const [isInterventionModalOpen, setIsInterventionModalOpen] = useState(false);
  const [isNewInterventionModalOpen, setIsNewInterventionModalOpen] = useState(false);

  // State for Editing Intervention Inside Modal
  const [interClient, setInterClient] = useState<any>(null);
  const [interAssignedMaterials, setInterAssignedMaterials] = useState<AssignedMaterial[]>([]);
  const [interPrestations, setInterPrestations] = useState<PrestationLine[]>([]);
  const [interProduits, setInterProduits] = useState<ProduitLine[]>([]);
  const [interVentesAbonnements, setInterVentesAbonnements] = useState<VenteAbonnementLine[]>([]);
  const [interAbonnements, setInterAbonnements] = useState<AbonnementLine[]>([]);
  const [interTickets, setInterTickets] = useState<TicketLine[]>([]);
  const [interMagic, setInterMagic] = useState<MagicInterventionLine[]>([]);
  const [interPartenaires, setInterPartenaires] = useState<PartenaireLine[]>([]);
  const [interMeta, setInterMeta] = useState<any>({});
  const [savingIntervention, setSavingIntervention] = useState(false);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast("Copié dans le presse-papier !");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const togglePasswordVisibility = (key: string) => {
    setVisiblePasswords(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const loadData = useCallback(async (showSpinner: boolean = false) => {
    if (!materialId) return;
    if (showSpinner) setLoading(true);

    try {
      // 1. Fetch Material details with Client
      const { data: rawMat, error: matErr }: any = await supabase
        .from("materiels" as any)
        .select(`
          *,
          clients (
            *,
            telephones_client (*),
            comptes_client (*)
          )
        `)
        .eq("id", materialId)
        .single();

      if (matErr) throw matErr;
      const matData: any = rawMat;

      // Safe fallback for comptes_client if join cache is pending
      if (matData?.client_id && (!matData.clients?.comptes_client || matData.clients.comptes_client.length === 0)) {
        try {
          const { data: accs } = await supabase
            .from("comptes_client" as any)
            .select("*")
            .eq("client_id", matData.client_id)
            .order("created_at", { ascending: true });
          if (accs && matData.clients) {
            matData.clients.comptes_client = accs as any[];
          }
        } catch {
          // ignore
        }
      }

      setMateriel((matData as any) || null);

      // 1b. Fetch Technicians
      const { data: techData } = await supabase
        .from("techniciens" as any)
        .select("*")
        .order("created_at", { ascending: true });
      const fetchedTechs: Technicien[] = (techData as any) || [];
      setTechnicians(fetchedTechs);

      // 2. Fetch Sessions
      const { data: sessData } = await supabase
        .from("sessions_materiel" as any)
        .select("*")
        .eq("materiel_id", materialId);
      setSessions((sessData as any) || []);

      // 5. Fetch Interventions linked to this material via interventions_materiels
      const { data: linkRows } = await supabase
        .from("interventions_materiels" as any)
        .select("intervention_id")
        .eq("materiel_id", materialId);

      const linkedInterIds = (linkRows || []).map((r: any) => r.intervention_id);

      let interData: any[] = [];
      let pubInterData: any[] = [];

      if (linkedInterIds.length > 0) {
        const { data: idInters, error: interErr } = await supabase
          .from("interventions_sur_site" as any)
          .select(`
            id,
            date_du_bon,
            date_retour_estimee,
            created_at,
            vendeur_id,
            beneficiaire_id,
            technicien_id,
            notes,
            total_ca_ht,
            total_charges_ht,
            total_marge_ht,
            is_trsh,
            client_id,
            interventions_lignes_sur_site (nom_prestation)
          `)
          .in("id", linkedInterIds)
          .order("created_at", { ascending: false });

        if (interErr) throw interErr;
        interData = idInters || [];

        const { data: pubData, error: pubErr } = await supabase
          .from("interventions_sur_site" as any)
          .select("*, interventions_lignes_sur_site(*), intervention_taches(*)")
          .in("id", linkedInterIds)
          .order("created_at", { ascending: false });

        if (pubErr) console.error("Error fetching public interventions:", pubErr);
        pubInterData = pubData || [];
      }

      // Check session
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const authed = Boolean(currentSession?.user);
      setIsAuthenticated(authed);
      const userEmail = currentSession?.user?.email?.toLowerCase().trim();
      const matchedCurrentTech = userEmail
        ? fetchedTechs.find(t => (t.email || "").toLowerCase().trim() === userEmail) || null
        : null;
      setCurrentTech(matchedCurrentTech);

      let formattedPubInters: any[] = [];
      if (pubInterData && pubInterData.length > 0) {
        const interIds = pubInterData.map((i: any) => i.id);
        const [prodsRes, paysRes] = await Promise.all([
          supabase.from("produits_intervention" as any).select("*").in("intervention_sur_site_id", interIds),
          supabase.from("paiement_interventions" as any).select("*").in("intervention_id", interIds)
        ]);

        formattedPubInters = pubInterData.map((i: any) => ({
          ...i,
          produits: (prodsRes.data || []).filter((p: any) => p.intervention_sur_site_id === i.id),
          paiements: (paysRes.data || []).filter((p: any) => p.intervention_id === i.id)
        }));
      }

      setPublicInterventions(formattedPubInters);

      // 6. Fetch linked product lines for technician view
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
        setInterventions(formatted);
      } else {
        setInterventions([]);
      }
    } catch (err: any) {
      console.error("Error loading material details:", err);
      showToast(`Erreur de chargement : ${err.message}`, "error");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [materialId]);

  useEffect(() => {
    loadData(true);
  }, [loadData]);

  // Open existing intervention in full editor modal
  const proceedOpenInterventionModal = async (interId: string) => {
    setActiveInterventionId(interId);
    try {
      const { data: inter, error: interErr } = (await supabase
        .from("interventions_sur_site" as any)
        .select(`
          *,
          clients (
            *,
            telephones_client (*)
          ),
          interventions_materiels (
            materiel_id,
            materiels (
              id,
              reference,
              modele,
              marque,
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
        technicien_id: inter.technicien_id || null,
        numero_facture: inter.numero_facture || "",
        is_trsh: !!inter.is_trsh,
        is_sans_tva: !!inter.is_sans_tva,
        total_ca_ht: inter.total_ca_ht || 0
      });

      setInterClient(inter.clients || null);

      if (Array.isArray(inter.interventions_materiels) && inter.interventions_materiels.length > 0) {
        setInterAssignedMaterials(
          inter.interventions_materiels
            .map((im: any) => im.materiels)
            .filter(Boolean)
            .map((m: any) => ({
              id: m.id,
              reference: m.reference,
              modele: m.modele,
              marque: m.marque,
              notes: m.notes,
              authenticator: m.authenticator
            }))
        );
      } else {
        setInterAssignedMaterials([]);
      }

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
          remise: Number(t.remise) || 0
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
    if (lk && lk.technicien_nom) {
      setLockConfirmData({
        isOpen: true,
        lockedByEmail: lk.technicien_nom,
        entityLabel: `L'intervention #${interId.slice(0, 8)}`,
        lockCreatedAt: lk.created_at || lk.last_activity_at || null,
        onConfirm: () => proceedOpenInterventionModal(interId)
      });
      return;
    }
    proceedOpenInterventionModal(interId);
  };

  // Open New Intervention Modal with this material and its client pre-selected
  const handleOpenNewInterventionModal = () => {
    if (!materiel) return;
    setInterMeta({
      date_du_bon: new Date().toISOString(),
      notes: "",
      vendeur_id: null,
      beneficiaire_id: null,
      technicien_id: currentTech?.id || null,
      is_trsh: false,
      is_sans_tva: false
    });
    setInterClient(materiel.clients || null);
    setInterAssignedMaterials([
      {
        id: materiel.id,
        reference: materiel.reference,
        modele: materiel.modele,
        marque: materiel.marque,
        emc: materiel.emc,
        annee: materiel.annee,
        taille_ecran: materiel.taille_ecran,
        reference_apple: materiel.reference_apple,
        notes: materiel.notes,
        authenticator: materiel.authenticator
      }
    ]);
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
        return acc + Math.max(0, u) * (Number(p.quantite_heures) || 1);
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

      const payload: any = {
        client_id: data?.client_id || interClient?.id || materiel?.client_id || null,
        date_du_bon: data?.date_du_bon ? new Date(data.date_du_bon).toISOString() : (interMeta.date_du_bon ? new Date(interMeta.date_du_bon).toISOString() : new Date().toISOString()),
        date_retour_estimee: data?.date_retour_estimee ? new Date(data.date_retour_estimee).toISOString() : null,
        notes: data?.notes !== undefined ? data.notes : (interMeta.notes || ""),
        vendeur_id: data?.vendeur_id !== undefined ? data.vendeur_id : (interMeta.vendeur_id || null),
        beneficiaire_id: data?.beneficiaire_id !== undefined ? data.beneficiaire_id : (interMeta.beneficiaire_id || null),
        technicien_id: data?.technicien_id !== undefined ? data.technicien_id : (interMeta.technicien_id || null),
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
      const assignedMatList = data?.assignedMaterials && data.assignedMaterials.length > 0
        ? data.assignedMaterials
        : (materiel ? [materiel] : []);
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
              aboPayload.slot_index = ab.slot_index;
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
            ticketPayload.date_achat = new Date().toISOString();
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
      }

      // 5. Synchronize Partenaires Lines (inter_presta)
      const { data: dbPrestas } = await supabase
        .from("inter_presta" as any)
        .select("id")
        .eq("intervention_sur_site_id", interId);
      const existingPrestaIds = ((dbPrestas as any[]) || []).map((p: any) => p.id);

      const validPrestas = prestasExToSave.filter((p: any) => p.prestataire_id);
      const keptPrestaIds: string[] = [];
      const nowIso = new Date().toISOString();
      const prestaPayloads = validPrestas.map((p: any) => {
        const payload: any = {
          intervention_sur_site_id: interId,
          prestataire_id: p.prestataire_id,
          titre_intervention: p.titre || p.titre_intervention || null,
          motif: p.motif || null,
          session: p.session,
          date_depot_presta: p.date_depot_presta ? new Date(p.date_depot_presta).toISOString() : null,
          date_recup_presta: p.date_recup_presta ? new Date(p.date_recup_presta).toISOString() : null,
          status: p.status || "En attente",
          cout_prestation: Number(p.cout) || Number(p.cout_prestation) || 0,
          prix_vente: Number(p.tarif_ht !== undefined ? p.tarif_ht : (p.prix_vente !== undefined ? p.prix_vente : p.cout)) || 0,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          devis: p.devis || null,
          date_recup_estimee: p.date_recup_estimee || null,
          date_derniere_modif: nowIso,
          derniere_modif_by: "entreprise"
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
      if (prestaPayloads.length > 0) {
        const { error: upsertPrestaErr } = await supabase.from("inter_presta" as any).upsert(prestaPayloads);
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
          payload.is_paye
        );

        // Process Recurrence (if enabled)
        await processInterventionRecurrence({
          interventionId: interId,
          data,
          headerPayload: payload,
          nowIso
        });
      }

      showToast(isNew ? "Nouvelle intervention créée !" : "Intervention enregistrée !");
      setIsInterventionModalOpen(false);
      setIsNewInterventionModalOpen(false);
      setActiveInterventionId(null);
      await loadData();
    } catch (err: any) {
      console.error("Error saving intervention:", err);
      showToast(`Erreur d'enregistrement : ${err.message}`, "error");
    } finally {
      setSavingIntervention(false);
    }
  };

  const getTechInfo = (techId?: string | null) => {
    if (!techId) return null;
    return technicians.find(t => t.id === techId) || null;
  };

  const getTechName = (techId?: string | null) => {
    const t = getTechInfo(techId);
    return t ? `${t.prenom} ${t.nom || ""}`.trim() : "Non assigné";
  };

  const client = materiel?.clients;
  const clientFullName = client ? [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") : "Non assigné";

  const filteredInterventions = interventions.filter(i => {
    const query = interSearchQuery.toLowerCase().trim();
    if (!query) return true;
    const dateStr = formatParisDate(i.date_du_bon || i.created_at);
    const techVendeur = getTechName(i.vendeur_id);
    const techBenef = getTechName(i.beneficiaire_id);
    const techExec = getTechName(i.technicien_id);
    const prestaNames = (i.interventions_lignes_sur_site || []).map(p => p.nom_prestation).join(" ");
    const prodNames = (i.lignes_articles || []).map(p => p.nom_produit).join(" ");
    return `${dateStr} ${techVendeur} ${techBenef} ${techExec} ${prestaNames} ${prodNames}`.toLowerCase().includes(query);
  });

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

  if (loading || isAuthenticated === null) {
    return (
      <div className="max-w-6xl mx-auto py-12 flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-semibold text-[#8b949e]">Chargement de la fiche appareil...</p>
      </div>
    );
  }

  if (!materiel) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center space-y-4">
        <Laptop className="w-12 h-12 mx-auto text-[#8b949e]/50" />
        <h2 className="text-lg font-bold text-white">Appareil introuvable</h2>
        <p className="text-xs text-[#8b949e]">Cet équipement n'existe pas ou a été supprimé.</p>
        <button
          type="button"
          onClick={() => handleSmartBack(router, "/materiel")}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-all border border-[#30363d] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>
      </div>
    );
  }

  // PUBLIC CLIENT TRACKING VIEW (UNAUTHENTICATED)
  if (isAuthenticated === false) {
    return (
      <PublicMaterialSuiviView
        material={materiel}
        clientName={client ? `${client.prenom || ""} ${client.nom ? client.nom.charAt(0) + "." : ""}`.trim() : null}
        interventions={publicInterventions}
      />
    );
  }

  // AUTHENTICATED QR CODE TASKS VIEW (when an active unfinished intervention exists)
  const activeUnfinishedIntervention = publicInterventions.find(
    (i: any) => !i.is_termine && !i.date_retrait
  ) || null;

  if (isAuthenticated === true && activeUnfinishedIntervention && !showDeviceSheet) {
    return (
      <QrTechnicianTasksView
        material={materiel}
        client={client || null}
        activeIntervention={activeUnfinishedIntervention}
        currentTech={currentTech}
        technicians={technicians}
        onOpenDeviceSheet={() => setShowDeviceSheet(true)}
        onTasksChanged={() => loadData(false)}
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Quick Return to Active Tasks Checklist when viewing Device Sheet */}
      {activeUnfinishedIntervention && (
        <div className="bg-blue-950/40 border border-blue-500/40 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5 text-xs text-blue-200">
            <ClipboardList className="w-4 h-4 text-blue-400 shrink-0" />
            <span>
              Une intervention est actuellement en cours sur cet appareil.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDeviceSheet(false)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow cursor-pointer shrink-0"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Ouvrir la checklist de tâches en cours</span>
          </button>
        </div>
      )}
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-md transition-all duration-300 ${
            notification.type === "error"
              ? "bg-red-950/90 border-red-800 text-red-200"
              : notification.type === "info"
              ? "bg-blue-950/90 border-blue-800 text-blue-200"
              : "bg-emerald-950/90 border-emerald-800 text-emerald-200"
          }`}
        >
          {notification.type === "error" ? (
            <X className="w-4 h-4 text-red-400" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400" />
          )}
          <span className="text-xs font-medium">{notification.message}</span>
        </div>
      )}

      {/* Realtime Entity Lock Warning Banner */}
      <LockWarningBanner
        isLocked={isLockedByOther}
        lockedByEmail={lockedByEmail}
        entityLabel="Cet équipement / appareil"
      />

      {/* HEADER WITH BREADCRUMB & QUICK ACTIONS */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#161b22] border border-[#30363d] p-5 rounded-2xl shadow-xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => handleSmartBack(router, "/materiel")}
            className="p-2.5 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded-xl transition-all border border-[#30363d] cursor-pointer shadow-sm shrink-0"
            title="Retour à la page précédente"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-black text-white font-mono flex items-center gap-2.5">
                <NetbiosLogo
                  typeOrNetbios={materiel.reference}
                  marque={materiel.marque}
                  size={24}
                  fallback={<Laptop className="w-6 h-6 text-blue-400" />}
                />
                <span>{materiel.reference}</span>
              </h1>
              {!isAppleDevice && materiel.marque && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-950/70 border border-blue-800/80 text-blue-300">
                  {materiel.marque}
                </span>
              )}
              {materiel.modele && (
                <span className="text-xs font-semibold text-[#8b949e] truncate max-w-[280px] sm:max-w-none" title={materiel.modele}>
                  {materiel.modele}
                </span>
              )}
              {materiel.emc && (
                <span className="text-xs font-semibold text-cyan-300 font-mono bg-cyan-950/70 border border-cyan-800/80 px-2 py-0.5 rounded-full">
                  EMC {materiel.emc}
                </span>
              )}
              {materiel.reference_apple && (
                <span className="text-xs font-bold text-blue-300 font-mono bg-blue-950/70 border border-blue-800/80 px-2 py-0.5 rounded-full">
                  Réf. {materiel.reference_apple}
                </span>
              )}
              {materiel.authenticator ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-800/80 text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" /> 2FA Actif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-800/60 border border-gray-700/60 text-gray-400">
                  Pas de 2FA
                </span>
              )}
              <EntityLockBadge lock={activeLocks[`materiel:${materialId}`]} />
            </div>
            <p className="text-xs text-[#8b949e] mt-1 flex items-center gap-2">
              <span>Créé le {formatParisDate(materiel.created_at)}</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline font-mono text-gray-400">ID: {materiel.id.slice(0, 8)}...</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
          {/* 1. Quick icon-only link to Client page */}
          {client ? (
            <Link
              href={`/clients/${client.id}`}
              className="h-10 w-10 bg-[#21262d] hover:bg-[#30363d] text-emerald-400 hover:text-white rounded-xl transition-all border border-[#30363d] cursor-pointer shadow-sm flex items-center justify-center shrink-0"
              title={`Fiche client : ${clientFullName}`}
            >
              <User className="w-4 h-4 text-emerald-400" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="h-10 w-10 bg-[#21262d] hover:bg-[#30363d] text-gray-400 hover:text-white rounded-xl transition-all border border-[#30363d] cursor-pointer shadow-sm flex items-center justify-center shrink-0"
              title="Assigner un client à cet appareil"
            >
              <User className="w-4 h-4" />
            </button>
          )}

          {/* 2. QR Code button */}
          <button
            type="button"
            onClick={() => setIsQrModalOpen(true)}
            className="h-10 w-10 bg-[#21262d] hover:bg-[#30363d] text-cyan-400 hover:text-white rounded-xl transition-all border border-[#30363d] cursor-pointer shadow-sm flex items-center justify-center shrink-0"
            title="Afficher le QR Code de cet appareil"
          >
            <QrCode className="w-4 h-4" />
          </button>

          {/* 3. Modifier la Fiche */}
          <button
            type="button"
            onClick={() => {
              const lk = activeLocks[`materiel:${materialId}`];
              if (lk && lk.technicien_nom) {
                setLockConfirmData({
                  isOpen: true,
                  lockedByEmail: lk.technicien_nom,
                  entityLabel: `L'appareil ${materiel?.reference || ""}`,
                  lockCreatedAt: lk.created_at || lk.last_activity_at || null,
                  onConfirm: () => setIsEditModalOpen(true)
                });
                return;
              }
              setIsEditModalOpen(true);
            }}
            className={`h-10 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all border cursor-pointer shadow-sm shrink-0 ${
              activeLocks[`materiel:${materialId}`]
                ? "bg-gradient-to-r from-amber-700 to-rose-700 hover:from-amber-600 hover:to-rose-600 text-white border-rose-500 shadow-rose-950/40"
                : "bg-[#21262d] hover:bg-[#30363d] text-white border-[#30363d]"
            }`}
          >
            <Edit className="w-4 h-4 text-blue-400" />
            <span>Modifier la Fiche</span>
          </button>

          {/* 4. Desktop Only: Add Intervention Button in Header */}
          <button
            type="button"
            onClick={handleOpenNewInterventionModal}
            className="h-10 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-900/30 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle Intervention</span>
          </button>
        </div>
      </div>

      {/* TABS BAR (Caractéristiques en premier, Interventions en second) */}
      <div className="flex border-b border-[#30363d] overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("materiel")}
          className={`px-3.5 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === "materiel"
              ? "border-blue-500 text-blue-400 bg-blue-500/10 rounded-t-xl"
              : "border-transparent text-[#8b949e] hover:text-white hover:bg-[#21262d]/40 rounded-t-xl"
          }`}
        >
          <Laptop className="w-4 h-4" />
          <span>Caractéristiques</span>
          <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-mono font-bold ${
            activeTab === "materiel"
              ? "bg-blue-900 text-blue-300 border border-blue-700"
              : "bg-[#21262d] text-gray-300"
          }`}>
            {sessions.length + (materiel.clients?.comptes_client?.length || 0)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("interventions")}
          className={`px-3.5 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === "interventions"
              ? "border-blue-500 text-blue-400 bg-blue-500/10 rounded-t-xl"
              : "border-transparent text-[#8b949e] hover:text-white hover:bg-[#21262d]/40 rounded-t-xl"
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Interventions</span>
          <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-mono font-bold ${
            interventions.length > 0 
              ? "bg-blue-900 text-blue-300 border border-blue-700" 
              : "bg-[#21262d] text-gray-300"
          }`}>
            {interventions.length}
          </span>
        </button>
      </div>

      {/* TAB 1: MATERIEL & ACCÈS */}
      {activeTab === "materiel" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* LEFT COLUMN: HARDWARE SPECIFICATIONS & CLIENT */}
          <div className="space-y-6">
            {/* INFORMATIONS APPAREIL */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-blue-400" />
                  Informations Appareil
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Modifier</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase block mb-1">Netbios</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-white text-sm tracking-wide">{materiel.reference}</span>
                    <NetbiosLogo typeOrNetbios={materiel.reference} size={16} />
                  </div>
                </div>

                <div className="p-3 bg-[#0d1117] border border-emerald-800/40 rounded-xl bg-emerald-950/10">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-emerald-400 uppercase">2FA Authenticator</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <span className="font-bold text-white text-xs">
                    {materiel.authenticator ? "Actif / Configuré" : "Non configuré"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-1">
                {isAppleDevice ? (
                  <>
                    {/* 1. Modèle Apple (Prend 3 colonnes pour afficher le nom complet avec aération) */}
                    <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-2 md:col-span-3">
                      <span className="text-[10px] text-[#8b949e] font-bold uppercase tracking-wider block mb-1">Modèle</span>
                      <span className="text-white font-semibold text-sm leading-snug block">
                        {materiel.modele || "Non renseigné"}
                      </span>
                    </div>

                    {/* 2. Réf. Apple (1 colonne dédiée avec accentuation) */}
                    <div className="p-3 bg-[#0d1117] border border-blue-900/40 rounded-xl col-span-2 md:col-span-1 bg-blue-950/15">
                      <span className="text-[10px] text-blue-400 font-bold uppercase tracking-wider block mb-1">Réf. Apple</span>
                      <span className="text-blue-300 font-mono font-bold text-sm tracking-wide block">
                        {materiel.reference_apple || "Non renseignée"}
                      </span>
                    </div>

                    {/* 3. Année */}
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">Année</span>
                      <span className="text-purple-400 font-mono font-semibold">{materiel.annee || "Non renseignée"}</span>
                    </div>

                    {/* 4. Taille écran */}
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">Taille écran</span>
                      <span className="text-white font-semibold">{materiel.taille_ecran || "Non renseignée"}</span>
                    </div>

                    {/* 5. EMC */}
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">EMC</span>
                      <span className="text-cyan-400 font-mono font-semibold">{materiel.emc ? `EMC ${materiel.emc}` : "Non renseigné"}</span>
                    </div>

                    {/* 6. N° de Série */}
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">N° de Série</span>
                      <span className="text-white font-mono">{materiel.numero_serie || "Non renseigné"}</span>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Appareils non-Apple : 4 colonnes régulières */}
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">Marque</span>
                      <span className="text-white font-semibold">{materiel.marque || "Non renseignée"}</span>
                    </div>

                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">Modèle</span>
                      <span className="text-white font-semibold">{materiel.modele || "Non renseigné"}</span>
                    </div>

                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">Taille écran</span>
                      <span className="text-white font-semibold">{materiel.taille_ecran || "Non renseignée"}</span>
                    </div>

                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl col-span-1">
                      <span className="text-[10px] text-[#8b949e] block mb-0.5">N° de Série</span>
                      <span className="text-white font-mono">{materiel.numero_serie || "Non renseigné"}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* CLIENT CARD */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <User className="w-4 h-4 text-blue-400" />
                  Client Propriétaire
                </h3>
                {client && (
                  <button
                    type="button"
                    onClick={() => setIsClientModalOpen(true)}
                    className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>Fiche complète</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              {client ? (
                <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-xl space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-white font-bold text-sm block">{clientFullName}</span>
                      {client.societe && <span className="text-[#8b949e] block text-xs">{client.societe}</span>}
                    </div>
                    <Link
                      href={`/clients/${client.id}`}
                      className="px-3 py-1 bg-[#21262d] hover:bg-blue-600/30 text-blue-300 rounded-lg font-semibold transition-all border border-[#30363d]"
                    >
                      Ouvrir Client
                    </Link>
                  </div>

                  <div className="flex flex-col gap-2 pt-2.5 border-t border-[#30363d]/50">
                    {/* 1. Phone */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-gray-300 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="text-[11px] text-[#8b949e] font-semibold">Téléphone :</span>
                        {client.telephones_client && client.telephones_client.length > 0 ? (
                          <PhoneLink
                            phone={client.telephones_client[0].numero}
                            className="font-mono text-xs font-bold text-white hover:text-emerald-400 hover:underline truncate"
                          />
                        ) : client.phone ? (
                          <PhoneLink
                            phone={client.phone}
                            className="font-mono text-xs font-bold text-white hover:text-emerald-400 hover:underline truncate"
                          />
                        ) : (
                          <span className="font-mono text-xs font-bold text-[#8b949e] italic truncate">Non renseigné</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <WhatsAppButton
                          phone={client.telephones_client && client.telephones_client.length > 0 ? client.telephones_client[0].numero : client.phone}
                          size="icon-only"
                        />
                        {client.telephones_client && client.telephones_client.length > 0 && client.telephones_client[0]?.numero && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(client.telephones_client![0].numero, "client-phone")}
                            className="px-2 py-0.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-white border border-[#30363d] text-[10px] font-mono transition-colors cursor-pointer shrink-0"
                            title="Copier le téléphone"
                          >
                            {copiedKey === "client-phone" ? "Copié !" : "Copier"}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2. Pass Session */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-gray-300 min-w-0">
                        <Key className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="text-[11px] text-[#8b949e] font-semibold">Pass Session :</span>
                        {client.pass && client.pass.trim() ? (
                          <span className="font-mono text-xs font-bold text-amber-300 truncate px-1.5 py-0.5 rounded bg-amber-950/40 border border-amber-800/60">
                            {client.pass}
                          </span>
                        ) : (
                          <span className="text-xs text-[#8b949e] italic">Aucun pass</span>
                        )}
                      </div>
                      {client.pass && client.pass.trim() && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(client.pass || "", "client-pass")}
                          className="px-2 py-0.5 rounded bg-[#161b22] hover:bg-[#21262d] text-amber-400 hover:text-amber-300 border border-amber-800/60 text-[10px] font-mono transition-colors cursor-pointer shrink-0"
                          title="Copier le pass session"
                        >
                          {copiedKey === "client-pass" ? "Copié !" : "Copier"}
                        </button>
                      )}
                    </div>

                    {/* 3. Memo Pass */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-gray-300 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="text-[11px] text-[#8b949e] font-semibold">Memo Pass :</span>
                        {client.memo_pass && client.memo_pass.trim() ? (
                          <span className="font-mono text-xs font-bold text-cyan-300 truncate px-1.5 py-0.5 rounded bg-cyan-950/40 border border-cyan-800/60">
                            {client.memo_pass}
                          </span>
                        ) : (
                          <span className="text-xs text-[#8b949e] italic">Aucun memo pass</span>
                        )}
                      </div>
                      {client.memo_pass && client.memo_pass.trim() && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(client.memo_pass || "", "client-memo-pass")}
                          className="px-2 py-0.5 rounded bg-[#161b22] hover:bg-[#21262d] text-cyan-400 hover:text-cyan-300 border border-cyan-800/60 text-[10px] font-mono transition-colors cursor-pointer shrink-0"
                          title="Copier le memo pass"
                        >
                          {copiedKey === "client-memo-pass" ? "Copié !" : "Copier"}
                        </button>
                      )}
                    </div>

                    {/* 4. Comptes Clients */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-gray-300 min-w-0">
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span className="text-[11px] text-[#8b949e] font-semibold">Comptes Clients :</span>
                        <span className="text-xs font-bold text-blue-300 font-mono">
                          {(client.comptes_client || []).length} compte(s)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-xl text-center text-xs text-[#8b949e]">
                  <p>Aucun client n'est actuellement rattaché à cet équipement.</p>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(true)}
                    className="mt-2 text-blue-400 hover:underline font-semibold cursor-pointer"
                  >
                    Assigner un client
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: ACCESS, PASSWORDS & ACCOUNTS */}
          <div className="space-y-6">
            
            {/* SESSIONS & PASSWORDS */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-400" />
                  <span>Sessions & Mots de Passe Système ({sessions.length})</span>
                </h3>
              </div>

              {sessions.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sessions.map((s, idx) => {
                    const passKey = `session-${s.id || idx}`;
                    const isVisible = !!visiblePasswords[passKey];
                    return (
                      <div
                        key={s.id || idx}
                        className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 space-y-2 relative group hover:border-[#484f58] transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-amber-400" />
                            <span>{s.login_session || "Session utilisateur"}</span>
                          </span>
                          <span className="text-[10px] text-[#8b949e] font-mono">#{idx + 1}</span>
                        </div>

                        <div className="flex items-center justify-between bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono">
                          <span className="text-amber-300 font-semibold tracking-wide">
                            {isVisible ? s.pass_session || "(Aucun)" : s.pass_session ? "••••••••" : "(Aucun)"}
                          </span>
                          <div className="flex items-center gap-1">
                            {s.pass_session && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(passKey)}
                                  className="p-1 text-[#8b949e] hover:text-white rounded hover:bg-[#21262d] transition-all cursor-pointer"
                                  title={isVisible ? "Masquer" : "Afficher"}
                                >
                                  {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(s.pass_session, passKey)}
                                  className="p-1 text-[#8b949e] hover:text-white rounded hover:bg-[#21262d] transition-all cursor-pointer"
                                  title="Copier le mot de passe"
                                >
                                  {copiedKey === passKey ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#8b949e] italic py-2">Aucune session enregistrée pour cet appareil.</p>
              )}
            </div>

            {/* COMPTES CLIENTS (GOOGLE, APPLE, MAIL) */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                  <span>Comptes du Client (Google, Apple, Mail) ({(materiel.clients?.comptes_client || []).length})</span>
                </h3>
                {materiel.client_id && (
                  <button
                    type="button"
                    onClick={() => setIsClientModalOpen(true)}
                    className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 font-semibold transition-colors cursor-pointer"
                    title="Modifier les comptes du client"
                  >
                    <span>Modifier</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              <ClientAccountsBadgeList
                accounts={materiel.clients?.comptes_client || []}
                emptyMessage="Aucun compte client (Google, Apple, Mail) enregistré pour ce client."
              />
            </div>
          </div>
        </div>

        {/* NOTES TECHNIQUES (TOUT EN BAS) */}
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-xl">
          <h3 className="font-bold text-white text-sm flex items-center gap-2 border-b border-[#30363d] pb-3">
            <FileText className="w-4 h-4 text-amber-400" />
            <span>Notes & Configuration</span>
          </h3>
          {materiel.notes ? (
            <p className="text-xs text-gray-300 whitespace-pre-wrap leading-relaxed bg-[#0d1117] p-3.5 rounded-xl border border-[#30363d]">
              {materiel.notes}
            </p>
          ) : (
            <p className="text-xs text-[#8b949e] italic">Aucune note technique enregistrée.</p>
          )}
        </div>
      </div>
    )}

      {/* TAB 2: INTERVENTIONS */}
      {activeTab === "interventions" && (
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl overflow-hidden animate-in fade-in duration-200">
          
          {/* Header toolbar */}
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
              {/* Search bar inside interventions */}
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
                onClick={handleOpenNewInterventionModal}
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
              {/* MOBILE CARDS VIEW (< md) WITH MONTH SEPARATORS */}
              <div className="block md:hidden p-3.5 space-y-4">
                {groupedInterventions.map((group) => (
                  <div key={group.month} className="space-y-3">
                    {/* Month Separator Mobile */}
                    <div className="flex items-center gap-3 my-2 px-1">
                      <div className="h-[1px] bg-[#30363d] flex-1" />
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-blue-400 px-3.5 py-1 bg-[#161b22] border border-[#30363d] rounded-full shadow-sm flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-400" />
                        <span>{group.month} ({group.items.length})</span>
                      </span>
                      <div className="h-[1px] bg-[#30363d] flex-1" />
                    </div>

                    {group.items.map((inter) => {
                      const techVendeur = getTechName(inter.vendeur_id);
                      const techBeneficiaire = getTechName(inter.beneficiaire_id);
                      const techExec = getTechName(inter.technicien_id);
                      const techExecInfo = getTechInfo(inter.technicien_id) || getTechInfo(inter.vendeur_id);
                      const prestations = (inter.interventions_lignes_sur_site || []).map(p => p.nom_prestation);
                      const produits = (inter.lignes_articles || []).map(p => p.nom_produit);
                      const totalItems = [...prestations, ...produits];

                      return (
                        <div
                          key={inter.id}
                          onClick={() => router.push(`/interventions/${inter.id}`)}
                          className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/50 rounded-2xl p-4 space-y-3 shadow-md transition-all active:scale-[0.99] cursor-pointer"
                        >
                          {/* Card Header: Date & Status & Amount */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#161b22] border border-[#30363d] text-white font-extrabold text-sm sm:text-base">
                                <Calendar className="w-4 h-4 text-blue-400" />
                                <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                              </span>
                              {inter.is_trsh ? (
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800">
                                  TRSH
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                                  Standard
                                </span>
                              )}
                              <EntityLockBadge lock={activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`]} />
                            </div>

                            <span className="font-mono font-black text-emerald-400 text-sm sm:text-base">
                              {(inter.total_ca_ht || 0).toFixed(2)} € HT
                            </span>
                          </div>

                          {/* Items preview */}
                          <div className="space-y-1 bg-[#161b22]/60 p-2.5 rounded-xl border border-[#30363d]/50">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] block">
                              Prestations & Articles ({totalItems.length})
                            </span>
                            {totalItems.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {totalItems.slice(0, 3).map((item, idx) => (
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

                          {/* Card Footer: Technician */}
                          <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#8b949e] font-medium pt-1 border-t border-[#30363d]/60">
                            {techExecInfo?.couleur && (
                              <span
                                className="w-2 h-2 rounded-full inline-block shrink-0 shadow-sm"
                                style={{ backgroundColor: techExecInfo.couleur }}
                              />
                            )}
                            <TechnicianRoleHint role="technicien">
                              <span className="inline-flex items-center gap-1 text-cyan-300">
                                <Wrench className="w-3 h-3" />
                                <span>{techExec && techExec !== "Non assigné" ? techExec : (techBeneficiaire && techBeneficiaire !== "Non assigné" ? techBeneficiaire : techVendeur)}</span>
                              </span>
                            </TechnicianRoleHint>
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
                  <thead className="bg-[#161b22] text-[#8b949e] uppercase font-bold border-b border-[#30363d]">
                    <tr>
                      <th className="py-3 px-4">Date / Réf</th>
                      <th className="py-3 px-4">Prestations & Articles</th>
                      <th className="py-3 px-4">Technicien</th>
                      <th className="py-3 px-4 text-right">Montant HT</th>
                      <th className="py-3 px-4 text-center">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]/50">
                    {groupedInterventions.map((group) => (
                      <React.Fragment key={group.month}>
                        <tr className="bg-[#161b22]">
                          <td colSpan={5} className="py-2.5 px-4">
                            <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-blue-400 flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-blue-400" />
                              <span>{group.month} ({group.items.length})</span>
                            </span>
                          </td>
                        </tr>
                        {group.items.map((inter) => {
                          const techVendeur = getTechName(inter.vendeur_id);
                          const techBeneficiaire = getTechName(inter.beneficiaire_id);
                          const techExec = getTechName(inter.technicien_id);
                          const techVendeurInfo = getTechInfo(inter.vendeur_id);
                          const prestations = (inter.interventions_lignes_sur_site || []).map(p => p.nom_prestation);
                          const produits = (inter.lignes_articles || []).map(p => p.nom_produit);
                          const totalItems = [...prestations, ...produits];

                          return (
                            <tr
                              key={inter.id}
                              onClick={() => router.push(`/interventions/${inter.id}`)}
                              className="hover:bg-blue-600/10 transition-colors cursor-pointer group"
                            >
                              <td className="py-3.5 px-4">
                                <div className="font-extrabold text-white text-sm flex items-center gap-2">
                                  <Calendar className="w-4 h-4 text-blue-400" />
                                  <span>{formatParisDate(inter.date_du_bon || inter.created_at)}</span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                                  <span className="text-[10px] font-mono text-[#8b949e]">ID: {inter.id.slice(0, 8)}</span>
                                  <EntityLockBadge lock={activeLocks[`intervention sur site:${inter.id}`] || activeLocks[`intervention:${inter.id}`]} />
                                </div>
                              </td>

                              <td className="py-3.5 px-4 max-w-sm">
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
                                <div className="flex flex-col gap-0.5">
                                  <TechnicianRoleHint role="technicien">
                                    <div className="text-cyan-300 font-semibold flex items-center gap-1.5 text-[11px]">
                                      <Wrench className="w-3 h-3 text-cyan-400 shrink-0" />
                                      <span>Tech : {techExec}</span>
                                    </div>
                                  </TechnicianRoleHint>
                                  <TechnicianRoleHint role="vendeur">
                                    <div className="text-gray-200 font-semibold flex items-center gap-1.5 text-[10px]">
                                      {techVendeurInfo?.couleur && (
                                        <span
                                          className="w-2 h-2 rounded-full inline-block shrink-0 shadow-sm"
                                          style={{ backgroundColor: techVendeurInfo.couleur }}
                                        />
                                      )}
                                      <span>Vendeur : {techVendeur}</span>
                                    </div>
                                  </TechnicianRoleHint>
                                  {inter.beneficiaire_id && inter.beneficiaire_id !== inter.vendeur_id && (
                                    <TechnicianRoleHint role="beneficiaire">
                                      <div className="text-[10px] text-emerald-400 font-medium">
                                        Bénéficiaire : {techBeneficiaire}
                                      </div>
                                    </TechnicianRoleHint>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-400">
                                {(inter.total_ca_ht || 0).toFixed(2)} €
                              </td>

                              <td className="py-3.5 px-4 text-center">
                                {inter.is_trsh ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800">
                                    TRSH
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/60">
                                    Standard
                                  </span>
                                )}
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
              <p className="text-xs text-[#8b949e]">
                {interSearchQuery
                  ? "Essayez de modifier votre terme de recherche."
                  : "Cliquez sur 'Nouvelle Intervention' pour créer une fiche sur cet appareil."}
              </p>
              {!interSearchQuery && (
                <button
                  type="button"
                  onClick={handleOpenNewInterventionModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer mt-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer une intervention</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* EDIT MATERIEL MODAL */}
      {isEditModalOpen && (
        <CreateMaterielModal
          isOpen={isEditModalOpen}
          materialIdToEdit={materiel.id}
          materialToEdit={{
            id: materiel.id,
            reference: materiel.reference,
            marque: materiel.marque,
            modele: materiel.modele,
            emc: materiel.emc,
            annee: materiel.annee,
            taille_ecran: materiel.taille_ecran,
            numero_serie: materiel.numero_serie,
            reference_apple: materiel.reference_apple,
            notes: materiel.notes,
            authenticator: materiel.authenticator,
            sessions_materiel: sessions.map(s => ({ login_session: s.login_session, pass_session: s.pass_session }))
          }}
          clientName={clientFullName}
          clientId={materiel.client_id}
          onClose={() => setIsEditModalOpen(false)}
          onSaved={async () => {
            setIsEditModalOpen(false);
            showToast("Appareil mis à jour !");
            await loadData();
          }}
          onDeleted={async () => {
            setIsEditModalOpen(false);
            showToast("Appareil supprimé.");
            router.push("/materiel");
          }}
        />
      )}

      {/* CLIENT DETAILS MODAL */}
      {isClientModalOpen && client && (
        <ClientDetailsModal
          isOpen={isClientModalOpen}
          client={client as any}
          onClose={() => setIsClientModalOpen(false)}
          onClientUpdated={async () => {
            await loadData();
          }}
        />
      )}

      {/* QR CODE MODAL */}
      {isQrModalOpen && (
        <MaterialQrModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          material={materiel}
        />
      )}

      {/* INTERVENTION FULL MODAL (EDIT OR NEW) */}
      {(isInterventionModalOpen || isNewInterventionModalOpen) && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Modal Header */}
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">
                    {isNewInterventionModalOpen ? "Nouvelle Intervention sur cet Appareil" : "Modifier l'Intervention"}
                  </h3>
                  <p className="text-xs text-[#8b949e]">
                    Appareil : <strong className="text-blue-400">{materiel.reference}</strong> • Client : <strong className="text-white">{clientFullName}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeInterventionId && (
                  <Link
                    href={`/interventions/${activeInterventionId}`}
                    className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border border-[#30363d]"
                    title="Ouvrir la page dédiée"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Pleine page</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsInterventionModalOpen(false);
                    setIsNewInterventionModalOpen(false);
                    setActiveInterventionId(null);
                  }}
                  className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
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
                  catalogue_group_id: interClient.catalogue_group_id || null,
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
                initialTechnicienId={interMeta.technicien_id || ""}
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
    </div>
  );
}
