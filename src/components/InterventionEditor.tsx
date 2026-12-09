"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Search,
  Plus,
  Trash2,
  Laptop,
  Wrench,
  Package,
  ShieldCheck,
  Clock,
  Briefcase,
  Users,
  AlertCircle,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Tag,
  DollarSign,
  Printer,
  Save,
  Layers,
  Sparkles,
  Pencil,
  BookOpen,
  Info,
  AlertTriangle,
  ArrowRightLeft,
  Ticket,
  Link2,
  Unlink,
  X,
  FileText,
  Lock,
  Repeat,
  Calendar,
  Layers as LayersIcon,
  CreditCard,
  PenTool,
  User,
  UserCheck,
  ExternalLink,
  Scale
} from "lucide-react";
import InterventionBilanModal from "./InterventionBilanModal";
import {
  RecurrenceConfig,
  RecurrenceFrequencyType,
  getRecurrenceFrequencyLabels,
  calculateRecurringDates
} from "@/lib/recurrenceUtils";
import BDFCalendarModal, { calculateMonthsRemaining, calculateDaysRemaining } from "./BDFCalendarModal";
import CreateMaterielModal from "./CreateMaterielModal";
import NetbiosLogo from "./NetbiosLogo";
import CreatePrestationModal from "./CreatePrestationModal";
import CreateProductModal from "./CreateProductModal";
import EditProductModal, { ProduitLine } from "./EditProductModal";
export type { ProduitLine };
import CreateVenteAbonnementModal from "./CreateVenteAbonnementModal";
import EditVenteAbonnementModal, { VenteAbonnementLine } from "./EditVenteAbonnementModal";
export type { VenteAbonnementLine };
import PaymentInstallmentsDrawer, { PaymentInstallmentLine } from "./PaymentInstallmentsDrawer";
export type { PaymentInstallmentLine };
import EditPrestationModal from "./EditPrestationModal";
import EditPartenaireModal from "./EditPartenaireModal";
import EditCommercialModal from "./EditCommercialModal";
import LinkTicketModal from "./LinkTicketModal";
import LinkAbonnementModal from "./LinkAbonnementModal";
import LinkMagicInterventionModal from "./LinkMagicInterventionModal";
import CreateMagicInterventionModal from "./CreateMagicInterventionModal";
import EditTicketModal from "./EditTicketModal";
import SignaturePadModal from "./SignaturePadModal";
import LinkConflictModal, { LinkConflictData, ConflictDifference, ConflictSelections } from "./LinkConflictModal";
import { ClientDetailsModal } from "./ClientDetailsModal";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import { EntityRef, getCurrentTechnicianInfo } from "@/lib/lockService";
import LockWarningBanner from "./LockWarningBanner";
import TechnicianRoleHint from "./TechnicianRoleHint";
import LockTimerBadge from "./LockTimerBadge";
import CustomDatePicker from "./CustomDatePicker";
import { UniversalSearchBar } from "./UniversalSearchBar";
import { formatParisDateTime, formatParisDate, getParisDateString, addDurationToDateString } from "@/lib/dateUtils";
import { NumericInput } from "./NumericInput";
import InterventionElementCard from "./InterventionElementCard";
import {
  InterventionTaskItem,
  fetchInterventionTasks,
  fetchCatalogueTasks,
  saveCatalogueTasks,
  saveInterventionTasks
} from "@/lib/taskService";
import { searchAndSortClients, matchClientWithPriority } from "@/lib/clientSearchUtils";
import { useHistory, HistoryShortcuts, HistoryFloatingButtons } from "@/components/UndoRedoWidget";

interface InterventionSnapshot {
  assignedMaterials: AssignedMaterial[];
  prestationsList: PrestationLine[];
  produitsList: ProduitLine[];
  ventesAbonnementsList?: VenteAbonnementLine[];
  abonnementsList: AbonnementLine[];
  ticketsList: TicketLine[];
  partenairesList: PartenaireLine[];
  magicInterventionsList: MagicInterventionLine[];
  tasksList: InterventionTaskItem[];
  chargeur: boolean;
  isUrgent: boolean;
  prediagnosticClient: string;
  diagnosticInft: string;
  devisEnvoye: boolean;
  numeroDevis: string;
  isTrsh: boolean;
  isTermine: boolean;
  isSansTva: boolean;
  alignementGlobal: boolean;
  notes: string;
  dateDuBon: string;
  dateRetourEstimee: string;
  vendeurId: string;
  beneficiaireId: string;
  technicienId: string;
  numeroFacture: string;
}

export interface AssignedMaterial {
  id: string;
  reference: string;
  marque?: string | null;
  modele?: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  reference_apple?: string | null;
  notes?: string | null;
  authenticator?: boolean | null;
  created_at?: string | null;
}

export interface PrestationLine {
  id?: string;
  typeId?: string | null;
  nom: string;
  description?: string;
  prix_ht: number;
  base_prix_ht?: number;
  is_hourly: boolean;
  quantite_heures?: number;
  is_offert?: boolean;
  is_aligned?: boolean;
  remise?: number;
}

export interface AbonnementLine {
  id?: string;
  pack_id: string;
  pack_nom?: string;
  slot_index?: number;
  status_id: string;
  status_libelle?: string;
  date_creation?: string;
  date_end?: string;
  duree_mois?: number | null;
  nom_abonnement: string;
  prix_client: number;
  is_offert?: boolean;
  is_aligned?: boolean;
  remise?: number;
  is_trsh?: boolean;
  vendeur_id?: string | null;
  beneficiaire_id?: string | null;
}

export interface TicketLine {
  id?: string;
  preset_id?: string | null;
  nom: string;
  minutes: number;
  prix_ht: number;
  base_prix_ht?: number;
  is_offert?: boolean;
  is_aligned?: boolean;
  remise?: number;
  is_trsh?: boolean;
  vendeur_id?: string | null;
  beneficiaire_id?: string | null;
  date_ticket?: string | null;
}

export interface PartenaireLine {
  id?: string;
  prestataire_id: string;
  prestataire_nom: string;
  titre: string;
  cout: number;
  tarif_ht?: number;
  remise?: number;
  is_aligned?: boolean;
  is_offert?: boolean;
  base_prix_ht?: number;
  motif?: string;
  session?: boolean;
  date_depot_presta?: string;
  date_recup_presta?: string;
  devis?: string;
  date_recup_estimee?: string;
  status?: string;
  derniere_modif_by?: string;
  date_derniere_modif?: string;
  has_unread?: boolean;
}

export interface MagicInterventionLine {
  id?: string;
  titre: string;
  description?: string;
  duree_minutes: number;
  date_inter?: string;
  tech_id?: string;
  est_offerte?: boolean;
}

interface ClientData {
  id: string;
  nom: string;
  prenom: string;
  email?: string;
  societe?: string;
  adresse?: string | null;
  catalogue_group_id?: string | null;
  telephones_client?: { id?: string; titre?: string; numero: string; nom?: string | null; prenom?: string | null }[];
}

interface InterventionEditorProps {
  client: ClientData | null;
  assignedMaterials: AssignedMaterial[];
  setAssignedMaterials: React.Dispatch<React.SetStateAction<AssignedMaterial[]>>;
  produitsList: ProduitLine[];
  setProduitsList: React.Dispatch<React.SetStateAction<ProduitLine[]>>;
  ventesAbonnementsList?: VenteAbonnementLine[];
  setVentesAbonnementsList?: React.Dispatch<React.SetStateAction<VenteAbonnementLine[]>>;
  initialVentesAbonnementsList?: VenteAbonnementLine[];
  abonnementsList: AbonnementLine[];
  setAbonnementsList: React.Dispatch<React.SetStateAction<AbonnementLine[]>>;
  ticketsList: TicketLine[];
  setTicketsList: React.Dispatch<React.SetStateAction<TicketLine[]>>;
  partenairesList: PartenaireLine[];
  setPartenairesList: React.Dispatch<React.SetStateAction<PartenaireLine[]>>;
  magicInterventionsList?: MagicInterventionLine[];
  setMagicInterventionsList?: React.Dispatch<React.SetStateAction<MagicInterventionLine[]>>;
  
  // Optional Edit Mode Props
  interventionId?: string;
  initialMagicInterventionsList?: MagicInterventionLine[];
  initialVendeurId?: string;
  initialBeneficiaireId?: string;
  initialTechnicienId?: string;
  initialDateDuBon?: string;
  initialDateRetourEstimee?: string;
  initialNumeroFacture?: string;
  onNumeroFactureChange?: (num: string) => void;
  initialIsTermine?: boolean | null;
  initialIsTrsh?: boolean;
  initialIsSansTva?: boolean;
  initialIsPaye?: boolean;
  initialIsUrgent?: boolean;
  initialChargeur?: boolean;
  initialPrediagnosticClient?: string;
  initialDiagnosticInft?: string;
  initialDevisEnvoye?: boolean;
  initialNumeroDevis?: string;
  initialSignatureDepot?: string | null;
  initialSignataireDepot?: string | null;
  initialDateDepot?: string | null;
  initialSignatureRetrait?: string | null;
  initialSignataireRetrait?: string | null;
  initialDateRetrait?: string | null;
  initialPaymentInstallments?: PaymentInstallmentLine[];
  initialOpenPaymentDrawer?: boolean;
  initialAlignementGlobal?: boolean;
  initialNotes?: string;
  initialPrestationsList?: PrestationLine[];
  onPrestationsListChange?: (list: PrestationLine[]) => void;
  initialTasksList?: InterventionTaskItem[];
  initialRecurringGroupId?: string | null;
  initialRecurringRule?: string | null;
  submitButtonText?: string;
  readOnly?: boolean;
  hideBottomBar?: boolean;

  // Optional Two-way Synchronization Props
  recurrenceEnabled?: boolean;
  onRecurrenceEnabledChange?: (enabled: boolean) => void;
  frequencyType?: RecurrenceFrequencyType;
  onFrequencyTypeChange?: (freq: RecurrenceFrequencyType) => void;
  customDaysInterval?: number;
  onCustomDaysIntervalChange?: (days: number) => void;
  recurrenceEndDate?: string;
  onRecurrenceEndDateChange?: (date: string) => void;
  isRecurrenceExpanded?: boolean;
  onIsRecurrenceExpandedChange?: (expanded: boolean) => void;

  onClientChange?: (client: ClientData) => void;
  onBeneficiaireIdChange?: (id: string) => void;
  onVendeurIdChange?: (id: string) => void;
  onTechnicienIdChange?: (id: string) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  onRegisterSaveRef?: (saveFn: () => Promise<void>) => void;
  onSaveIntervention?: (data: any) => Promise<void>;
  onClose?: () => void;
}


export default function InterventionEditor(props: InterventionEditorProps) {
  const {
    onDirtyChange,
    onRegisterSaveRef,
    client,
    assignedMaterials,
    setAssignedMaterials,
    produitsList,
    setProduitsList,
    abonnementsList,
    setAbonnementsList,
    ticketsList,
    setTicketsList,
    partenairesList,
    setPartenairesList,
    interventionId,
    initialVendeurId = "",
    initialBeneficiaireId = "",
    initialTechnicienId = "",
    initialDateDuBon,
    initialDateRetourEstimee = "",
    initialNumeroFacture = "F-",
    onNumeroFactureChange,
    initialIsTermine = false,
    initialIsTrsh = false,
    initialIsSansTva = false,
    initialIsPaye = false,
    initialIsUrgent = false,
    initialChargeur = false,
    initialPrediagnosticClient = "",
    initialDiagnosticInft = "",
    initialDevisEnvoye = false,
    initialNumeroDevis = "",
    initialSignatureDepot = null,
    initialSignataireDepot = "",
    initialDateDepot = null,
    initialSignatureRetrait = null,
    initialSignataireRetrait = "",
    initialDateRetrait = null,
    initialPaymentInstallments,
    initialOpenPaymentDrawer = false,
    initialAlignementGlobal = true,
    initialNotes = "",
    initialPrestationsList,
    initialRecurringGroupId = null,
    initialRecurringRule = null,
    submitButtonText = "Enregistrer l'Intervention",
    readOnly = false,
    hideBottomBar = false,
    onClientChange,
    onSaveIntervention,
    onClose
  } = props;
  // Local Client State
  const [localClient, setLocalClient] = useState<ClientData | null>(client);
  useEffect(() => {
    setLocalClient(prev => {
      if (!client && !prev) return prev;
      if (!client || !prev) return client;
      if (
        prev.id === client.id &&
        prev.nom === client.nom &&
        prev.prenom === client.prenom &&
        prev.email === client.email &&
        prev.societe === client.societe &&
        prev.catalogue_group_id === client.catalogue_group_id &&
        prev.telephones_client === client.telephones_client
      ) {
        return prev;
      }
      return client;
    });
  }, [client]);

  const activeClient = localClient || client;

  // Collapsible header states (Détails & Détails Pro - repliés par défaut)
  const [isDetailsExpanded, setIsDetailsExpanded] = useState<boolean>(false);
  const [isProDetailsExpanded, setIsProDetailsExpanded] = useState<boolean>(false);

  // Diagnostic & Devis states
  const [isUrgent, setIsUrgent] = useState<boolean>(!!initialIsUrgent);
  const [chargeur, setChargeur] = useState<boolean>(!!initialChargeur);
  const [prediagnosticClient, setPrediagnosticClient] = useState<string>(initialPrediagnosticClient || "");
  const [diagnosticInft, setDiagnosticInft] = useState<string>(initialDiagnosticInft || initialNotes || "");
  const [devisEnvoye, setDevisEnvoye] = useState<boolean>(!!initialDevisEnvoye);
  const [numeroDevis, setNumeroDevis] = useState<string>(initialNumeroDevis || "");

  useEffect(() => {
    if (initialIsUrgent !== undefined) setIsUrgent(!!initialIsUrgent);
  }, [initialIsUrgent]);
  useEffect(() => {
    if (initialChargeur !== undefined) setChargeur(!!initialChargeur);
  }, [initialChargeur]);
  useEffect(() => {
    if (initialPrediagnosticClient !== undefined) setPrediagnosticClient(initialPrediagnosticClient || "");
  }, [initialPrediagnosticClient]);
  useEffect(() => {
    if (initialDiagnosticInft !== undefined) {
      setDiagnosticInft(initialDiagnosticInft || "");
    } else if (initialNotes !== undefined) {
      setDiagnosticInft(initialNotes || "");
    }
  }, [initialDiagnosticInft, initialNotes]);
  useEffect(() => {
    if (initialDevisEnvoye !== undefined) setDevisEnvoye(!!initialDevisEnvoye);
  }, [initialDevisEnvoye]);
  useEffect(() => {
    if (initialNumeroDevis !== undefined) setNumeroDevis(initialNumeroDevis || "");
  }, [initialNumeroDevis]);

  // Signatures states (Dépôt & Retrait)
  const [signatureDepot, setSignatureDepot] = useState<string | null>(initialSignatureDepot || null);
  const [signataireDepot, setSignataireDepot] = useState<string>(initialSignataireDepot || "");
  const [dateDepot, setDateDepot] = useState<string | null>(initialDateDepot || null);

  const [signatureRetrait, setSignatureRetrait] = useState<string | null>(initialSignatureRetrait || null);
  const [signataireRetrait, setSignataireRetrait] = useState<string>(initialSignataireRetrait || "");
  const [dateRetrait, setDateRetrait] = useState<string | null>(initialDateRetrait || null);

  const [activeSignatureModal, setActiveSignatureModal] = useState<"depot" | "retrait" | null>(null);

  // Tasks state
  const [tasksList, setTasksList] = useState<InterventionTaskItem[]>(props.initialTasksList || []);

  useEffect(() => {
    if (interventionId) {
      fetchInterventionTasks(interventionId).then(tasks => {
        if (tasks && tasks.length > 0) {
          setTasksList(tasks);
        }
      });
    }
  }, [interventionId]);

  useEffect(() => {
    if (props.initialTasksList !== undefined && props.initialTasksList.length > 0) {
      setTasksList(props.initialTasksList);
    }
  }, [props.initialTasksList]);

  // Immediate auto-persistence of tasks (works in both observation and edit mode)
  const handleTasksChange = useCallback(async (newTasks: InterventionTaskItem[]) => {
    setTasksList(newTasks);
    if (interventionId) {
      await saveInterventionTasks(interventionId, newTasks);
    }
  }, [interventionId]);

  useEffect(() => {
    if (initialSignatureDepot !== undefined) setSignatureDepot(initialSignatureDepot);
  }, [initialSignatureDepot]);
  useEffect(() => {
    if (initialSignataireDepot !== undefined) setSignataireDepot(initialSignataireDepot || "");
  }, [initialSignataireDepot]);
  useEffect(() => {
    if (initialDateDepot !== undefined) setDateDepot(initialDateDepot || null);
  }, [initialDateDepot]);

  useEffect(() => {
    if (initialSignatureRetrait !== undefined) setSignatureRetrait(initialSignatureRetrait);
  }, [initialSignatureRetrait]);
  useEffect(() => {
    if (initialSignataireRetrait !== undefined) setSignataireRetrait(initialSignataireRetrait || "");
  }, [initialSignataireRetrait]);
  useEffect(() => {
    if (initialDateRetrait !== undefined) setDateRetrait(initialDateRetrait || null);
  }, [initialDateRetrait]);

  // Catalogue Group name for prediagnostic label
  const [catalogueGroupName, setCatalogueGroupName] = useState<string>("");
  useEffect(() => {
    if (activeClient?.catalogue_group_id) {
      supabase
        .from("catalogue_groupes" as any)
        .select("nom")
        .eq("id", activeClient.catalogue_group_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data && (data as any).nom) {
            setCatalogueGroupName((data as any).nom);
          } else {
            setCatalogueGroupName("");
          }
        });
    } else {
      setCatalogueGroupName("");
    }
  }, [activeClient?.catalogue_group_id]);

  const prediagnosticLabelName = catalogueGroupName
    ? catalogueGroupName.toUpperCase()
    : (activeClient?.societe ? activeClient.societe.toUpperCase() : (activeClient?.nom ? activeClient.nom.toUpperCase() : "CLIENT"));

  // Global Top Intervention State
  const [vendeurId, setVendeurId] = useState<string>(initialVendeurId);
  const [beneficiaireId, setBeneficiaireId] = useState<string>(initialBeneficiaireId);
  const [technicienId, setTechnicienId] = useState<string>(initialTechnicienId);
  const [dateDuBon, setDateDuBon] = useState<string>(initialDateDuBon || new Date().toISOString());
  const [dateRetourEstimee, setDateRetourEstimee] = useState<string>(initialDateRetourEstimee);
  const [numeroFacture, setNumeroFacture] = useState<string>(initialNumeroFacture || "F-");
  const prevInitialNumeroFacture = useRef(initialNumeroFacture);
  useEffect(() => {
    if (initialNumeroFacture !== undefined && initialNumeroFacture !== prevInitialNumeroFacture.current) {
      prevInitialNumeroFacture.current = initialNumeroFacture;
      setNumeroFacture(initialNumeroFacture || "F-");
      const cleanNum = (initialNumeroFacture && initialNumeroFacture.trim() !== "F-") ? initialNumeroFacture.trim() : null;
      setPaymentInstallments(prev => {
        const effectiveDate = initialDateDuBon || dateDuBon || new Date().toISOString();
        if (!prev || prev.length === 0) {
          return [{
            date_paiement: effectiveDate,
            montant_ttc: 0,
            montant_ht: 0,
            statut: "en_attente",
            notes: "Échéance 1/1",
            numero_facture: cleanNum
          }];
        }
        if (prev.length === 1) {
          const updated = [...prev];
          updated[0] = {
            ...updated[0],
            date_paiement: updated[0].date_paiement || effectiveDate,
            numero_facture: cleanNum
          };
          return updated;
        }
        if (!prev.some(p => p.numero_facture && p.numero_facture.trim() !== "F-") && cleanNum) {
          const updated = [...prev];
          updated[0] = {
            ...updated[0],
            numero_facture: cleanNum
          };
          return updated;
        }
        return prev;
      });
    }
  }, [initialNumeroFacture, initialDateDuBon, dateDuBon]);
  const [isTrsh, setIsTrsh] = useState<boolean>(initialIsTrsh);
  const [isTermine, setIsTermine] = useState<boolean>(!!initialIsTermine || !!initialDateRetrait || !!initialSignatureRetrait);
  const [editorTasksWarningOpen, setEditorTasksWarningOpen] = useState<boolean>(false);
  const [editorRetraitChoiceOpen, setEditorRetraitChoiceOpen] = useState<boolean>(false);

  useEffect(() => {
    if (initialIsTermine !== undefined) {
      setIsTermine(!!initialIsTermine);
    } else if (initialDateRetrait || initialSignatureRetrait) {
      setIsTermine(true);
    }
  }, [initialIsTermine, initialDateRetrait, initialSignatureRetrait]);

  const handleToggleTermineInEditor = () => {
    if (isTermine) {
      setIsTermine(false);
      setDateRetrait(null);
      return;
    }

    // Check tasks
    const uncompleted = (tasksList || []).filter(t => !t.is_completed);
    if (tasksList.length > 0 && uncompleted.length > 0) {
      setEditorTasksWarningOpen(true);
      return;
    }

    proceedEditorDateCheck();
  };

  const proceedEditorDateCheck = () => {
    setEditorRetraitChoiceOpen(true);
  };

  const [isSansTva, setIsSansTva] = useState<boolean>(initialIsSansTva);
  useEffect(() => {
    if (initialIsSansTva !== undefined) {
      setIsSansTva(!!initialIsSansTva);
    }
  }, [initialIsSansTva]);
  const [isPaye, setIsPaye] = useState<boolean>(initialIsPaye);
  const [paymentInstallments, setPaymentInstallments] = useState<PaymentInstallmentLine[]>(initialPaymentInstallments || []);
  const hasUserEditedInstallments = useRef<boolean>(false);
  const prevInitialPaymentInstallmentsJson = useRef<string>("");
  const prevInterventionIdForInstallments = useRef<string | undefined>(interventionId);

  useEffect(() => {
    if (interventionId !== prevInterventionIdForInstallments.current) {
      prevInterventionIdForInstallments.current = interventionId;
      hasUserEditedInstallments.current = false;
      prevInitialPaymentInstallmentsJson.current = "";
    }
  }, [interventionId]);

  const [isPaymentDrawerOpen, setIsPaymentDrawerOpen] = useState<boolean>(!!initialOpenPaymentDrawer);

  useEffect(() => {
    if (initialOpenPaymentDrawer) {
      setIsPaymentDrawerOpen(true);
    }
  }, [initialOpenPaymentDrawer]);

  // Synchronize paymentInstallments whenever initialPaymentInstallments prop updates
  useEffect(() => {
    if (initialPaymentInstallments && initialPaymentInstallments.length > 0) {
      const currentJson = JSON.stringify(initialPaymentInstallments);
      if (currentJson === prevInitialPaymentInstallmentsJson.current) return;
      prevInitialPaymentInstallmentsJson.current = currentJson;

      // If user has explicitly edited installments in this session, protect their work and do not overwrite!
      if (hasUserEditedInstallments.current) return;

      setPaymentInstallments(initialPaymentInstallments);
      const allPaid = initialPaymentInstallments.every((m: any) => m.statut === "paye");
      setIsPaye(allPaid);
    }
  }, [initialPaymentInstallments]);

  // Load existing installments if editing an existing intervention
  useEffect(() => {
    if (interventionId && (!initialPaymentInstallments || initialPaymentInstallments.length === 0)) {
      const fetchInstallments = async () => {
        try {
          if (hasUserEditedInstallments.current) return;
          const { data, error } = await supabase
            .from("paiement_interventions" as any)
            .select("*")
            .eq("intervention_id", interventionId)
            .order("date_paiement", { ascending: true });

          if (!error && data && data.length > 0 && !hasUserEditedInstallments.current) {
            const mapped: PaymentInstallmentLine[] = data.map((row: any) => ({
              id: row.id,
              date_paiement: row.date_paiement,
              montant_ttc: Number(row.montant_ttc) || Number(row.montant_ht) || 0,
              montant_ht: Number(row.montant_ht) || 0,
              statut: row.statut || "paye",
              notes: row.notes || "",
              compter_date_intervention: !!row.compter_date_intervention,
              numero_facture: row.numero_facture || ""
            }));
            if (!mapped.some(m => m.numero_facture && m.numero_facture.trim() !== "F-") && initialNumeroFacture && initialNumeroFacture.trim() !== "F-") {
              mapped[0].numero_facture = initialNumeroFacture.trim();
            }
            setPaymentInstallments(mapped);
            const allPaid = mapped.every((m: any) => m.statut === "paye");
            setIsPaye(allPaid);
          }
        } catch (e) {
          console.error("Error fetching payment installments:", e);
        }
      };
      fetchInstallments();
    }
  }, [interventionId, initialPaymentInstallments]);

  // Handler when Date début (dateDuBon) is modified:
  // Automatically shifts any invoice/installment whose date matched the previous start date (same calendar day).
  // Non-matching installments (e.g. 25/10 when start date was 24/10) remain strictly untouched.
  const handleDateDuBonChange = (newDateStr: string) => {
    const oldDateStr = dateDuBon;
    setDateDuBon(newDateStr);

    if (hasUserEditedInstallments.current) return;

    if (oldDateStr && newDateStr) {
      const oldDay = oldDateStr.slice(0, 10);
      const newDay = newDateStr.slice(0, 10);

      if (oldDay && newDay && oldDay !== newDay) {
        setPaymentInstallments(prev => {
          if (!prev || prev.length === 0) return prev;
          return prev.map(inst => {
            const instDay = inst.date_paiement ? inst.date_paiement.slice(0, 10) : "";
            // Only shift if the installment date was on the exact same day as the old start date
            if (instDay === oldDay) {
              const timePart = inst.date_paiement && inst.date_paiement.length >= 16
                ? inst.date_paiement.slice(10)
                : (newDateStr.length >= 16 ? newDateStr.slice(10) : "T00:00:00.000Z");
              return {
                ...inst,
                date_paiement: `${newDay}${timePart}`
              };
            }
            return inst;
          });
        });
      }
    }
  };

  const [alignementGlobal, setAlignementGlobal] = useState<boolean>(initialAlignementGlobal);
  const [notes, setNotes] = useState<string>(initialNotes);
  useEffect(() => {
    if (initialNotes !== undefined) {
      setNotes(initialNotes || "");
    }
  }, [initialNotes]);
  const [techniciens, setTechniciens] = useState<{ id: string; nom: string; prenom?: string; is_auto_entrepreneur?: boolean | null }[]>([]);

  const [recurrenceEnabled, setRecurrenceEnabledState] = useState<boolean>(
    props.recurrenceEnabled !== undefined ? props.recurrenceEnabled : !!initialRecurringGroupId
  );
  const [frequencyType, setFrequencyTypeState] = useState<RecurrenceFrequencyType>(
    props.frequencyType || "day_of_week"
  );
  const [customDaysInterval, setCustomDaysIntervalState] = useState<number>(
    props.customDaysInterval || 14
  );
  const [recurrenceEndDate, setRecurrenceEndDateState] = useState<string>(
    props.recurrenceEndDate || ""
  );
  const [isRecurrenceExpanded, setIsRecurrenceExpandedState] = useState<boolean>(
    props.isRecurrenceExpanded || false
  );

  const setRecurrenceEnabled = (val: boolean) => {
    setRecurrenceEnabledState(val);
    props.onRecurrenceEnabledChange?.(val);
  };

  const setFrequencyType = (val: RecurrenceFrequencyType) => {
    setFrequencyTypeState(val);
    props.onFrequencyTypeChange?.(val);
  };

  const setCustomDaysInterval = (val: number) => {
    setCustomDaysIntervalState(val);
    props.onCustomDaysIntervalChange?.(val);
  };

  const setRecurrenceEndDate = (val: string) => {
    setRecurrenceEndDateState(val);
    props.onRecurrenceEndDateChange?.(val);
  };

  const setIsRecurrenceExpanded = (val: boolean) => {
    setIsRecurrenceExpandedState(val);
    props.onIsRecurrenceExpandedChange?.(val);
  };

  // Sync from props
  useEffect(() => {
    if (props.recurrenceEnabled !== undefined) setRecurrenceEnabledState(props.recurrenceEnabled);
  }, [props.recurrenceEnabled]);
  useEffect(() => {
    if (props.frequencyType !== undefined) setFrequencyTypeState(props.frequencyType);
  }, [props.frequencyType]);
  useEffect(() => {
    if (props.customDaysInterval !== undefined) setCustomDaysIntervalState(props.customDaysInterval);
  }, [props.customDaysInterval]);
  useEffect(() => {
    if (props.recurrenceEndDate !== undefined) setRecurrenceEndDateState(props.recurrenceEndDate);
  }, [props.recurrenceEndDate]);
  useEffect(() => {
    if (props.isRecurrenceExpanded !== undefined) setIsRecurrenceExpandedState(props.isRecurrenceExpanded);
  }, [props.isRecurrenceExpanded]);
  const prevInitialVendeurId = useRef(initialVendeurId);
  useEffect(() => {
    if (initialVendeurId !== undefined && initialVendeurId !== prevInitialVendeurId.current) {
      prevInitialVendeurId.current = initialVendeurId;
      setVendeurId(initialVendeurId);
    }
  }, [initialVendeurId]);

  const prevInitialBeneficiaireId = useRef(initialBeneficiaireId);
  useEffect(() => {
    if (initialBeneficiaireId !== undefined && initialBeneficiaireId !== prevInitialBeneficiaireId.current) {
      prevInitialBeneficiaireId.current = initialBeneficiaireId;
      setBeneficiaireId(initialBeneficiaireId);
    }
  }, [initialBeneficiaireId]);

  const prevInitialTechnicienId = useRef(initialTechnicienId);
  useEffect(() => {
    if (initialTechnicienId !== undefined && initialTechnicienId !== prevInitialTechnicienId.current) {
      prevInitialTechnicienId.current = initialTechnicienId;
      setTechnicienId(initialTechnicienId);
    }
  }, [initialTechnicienId]);

  const prevInitialDateDuBon = useRef(initialDateDuBon);
  useEffect(() => {
    if (initialDateDuBon !== undefined && initialDateDuBon !== prevInitialDateDuBon.current) {
      prevInitialDateDuBon.current = initialDateDuBon;
      const effectiveDate = initialDateDuBon || new Date().toISOString();
      setDateDuBon(effectiveDate);

      setPaymentInstallments(prev => {
        if (!prev || prev.length === 0) {
          return [{
            date_paiement: effectiveDate,
            montant_ttc: 0,
            montant_ht: 0,
            statut: isPaye ? "paye" : "en_attente",
            notes: "Échéance 1/1",
            numero_facture: numeroFacture && numeroFacture.trim() !== "F-" ? numeroFacture.trim() : null
          }];
        }
        if (prev.length === 1) {
          return [{
            ...prev[0],
            date_paiement: prev[0].date_paiement || effectiveDate
          }];
        }
        return prev;
      });
    }
  }, [initialDateDuBon, isPaye, numeroFacture]);

  const prevInitialDateRetourEstimee = useRef(initialDateRetourEstimee);
  useEffect(() => {
    if (initialDateRetourEstimee !== undefined && initialDateRetourEstimee !== prevInitialDateRetourEstimee.current) {
      prevInitialDateRetourEstimee.current = initialDateRetourEstimee;
      setDateRetourEstimee(initialDateRetourEstimee);
    }
  }, [initialDateRetourEstimee]);

  const prevInitialIsTrsh = useRef(initialIsTrsh);
  useEffect(() => {
    if (initialIsTrsh !== undefined && initialIsTrsh !== prevInitialIsTrsh.current) {
      prevInitialIsTrsh.current = initialIsTrsh;
      setIsTrsh(initialIsTrsh);
    }
  }, [initialIsTrsh]);

  const prevInitialIsPaye = useRef(initialIsPaye);
  useEffect(() => {
    if (initialIsPaye !== undefined && initialIsPaye !== prevInitialIsPaye.current) {
      prevInitialIsPaye.current = initialIsPaye;
      setIsPaye(initialIsPaye);
      if (!initialIsPaye) {
        setPaymentInstallments(prev => {
          if (prev && prev.length === 1) {
            return [{
              ...prev[0],
              statut: "en_attente"
            }];
          }
          return prev;
        });
      }
    }
  }, [initialIsPaye]);

  const prevInitialAlignementGlobal = useRef(initialAlignementGlobal);
  useEffect(() => {
    if (initialAlignementGlobal !== undefined && initialAlignementGlobal !== prevInitialAlignementGlobal.current) {
      prevInitialAlignementGlobal.current = initialAlignementGlobal;
      setAlignementGlobal(initialAlignementGlobal);
    }
  }, [initialAlignementGlobal]);

  const prevInitialNotes = useRef(initialNotes);
  useEffect(() => {
    if (initialNotes !== undefined && initialNotes !== prevInitialNotes.current) {
      prevInitialNotes.current = initialNotes;
      setNotes(initialNotes);
    }
  }, [initialNotes]);

  useEffect(() => {
    if (initialRecurringGroupId || initialRecurringRule) {
      setRecurrenceEnabledState(true);
      if (initialRecurringRule) {
        try {
          const parsed = JSON.parse(initialRecurringRule);
          if (parsed.frequencyType) setFrequencyTypeState(parsed.frequencyType);
          if (parsed.customDaysInterval) setCustomDaysIntervalState(parsed.customDaysInterval);
          if (parsed.endDate) setRecurrenceEndDateState(parsed.endDate);
        } catch (e) {
          // ignore
        }
      }
    }
  }, [initialRecurringGroupId, initialRecurringRule]);

  const recurrenceFrequencyLabels = useMemo(() => getRecurrenceFrequencyLabels(dateDuBon), [dateDuBon]);
  const generatedRecurringDates = useMemo(() => {
    if (!recurrenceEnabled || !recurrenceEndDate) return [];
    return calculateRecurringDates(dateDuBon, {
      enabled: recurrenceEnabled,
      frequencyType,
      customDaysInterval,
      endDate: recurrenceEndDate
    }, false);
  }, [dateDuBon, recurrenceEnabled, frequencyType, customDaysInterval, recurrenceEndDate]);

  // Entities to lock: intervention itself + all linked abonnements + all linked tickets (client is NOT locked)
  const entitiesToLock = useMemo(() => {
    const list: EntityRef[] = [];
    if (interventionId) {
      list.push({ entityType: "intervention sur site", entityId: interventionId });
    }
    abonnementsList.forEach(a => {
      if (a.id) list.push({ entityType: "abonnement", entityId: a.id });
    });
    ticketsList.forEach(t => {
      if (t.id) list.push({ entityType: "ticket", entityId: t.id });
    });
    return list;
  }, [interventionId, abonnementsList, ticketsList]);

  const handleSessionExpired = useCallback(() => {
    showSessionExpiredModal("l'intervention");
    if (onClose) onClose();
  }, [onClose]);

  const {
    isLockedByOther,
    lockedByEmail,
    activeLocks,
    currentTechEmail,
    subscribeCountdown
  } = useEntityLock({
    entities: entitiesToLock,
    enabled: Boolean(interventionId) && !readOnly,
    onSessionExpired: handleSessionExpired
  });

  // Local Prestations List
  const [prestationsList, setPrestationsList] = useState<PrestationLine[]>(initialPrestationsList || []);
  const prevInitialPrestationsList = useRef(initialPrestationsList);
  useEffect(() => {
    if (initialPrestationsList !== undefined && initialPrestationsList !== prevInitialPrestationsList.current) {
      prevInitialPrestationsList.current = initialPrestationsList;
      setPrestationsList(initialPrestationsList);
    }
  }, [initialPrestationsList]);

  const { onPrestationsListChange } = props;
  useEffect(() => {
    if (onPrestationsListChange) {
      onPrestationsListChange(prestationsList);
    }
  }, [prestationsList, onPrestationsListChange]);

  // Beneficiary Tech & Auto-Entrepreneur status
  const selectedBeneficiaryTech = useMemo(() => {
    return techniciens.find(t => t.id === beneficiaireId);
  }, [techniciens, beneficiaireId]);

  const isBeneficiaryAutoAE = !!selectedBeneficiaryTech?.is_auto_entrepreneur;
  const isZeroTva = isBeneficiaryAutoAE || isTrsh || isSansTva;

  const [internalVentesAbonnementsList, setInternalVentesAbonnementsList] = useState<VenteAbonnementLine[]>(props.initialVentesAbonnementsList || []);
  const ventesAbonnementsList = props.ventesAbonnementsList !== undefined ? props.ventesAbonnementsList : internalVentesAbonnementsList;
  const setVentesAbonnementsList = props.setVentesAbonnementsList || setInternalVentesAbonnementsList;

  // Compute all alignable items and master alignment state
  const allAlignableItems = useMemo(() => {
    return [
      ...prestationsList.map(p => p.is_aligned),
      ...produitsList.map(p => p.is_aligned),
      ...ventesAbonnementsList.map(av => av.is_aligned),
      ...abonnementsList.map(a => a.is_aligned),
      ...ticketsList.map(t => t.is_aligned)
    ];
  }, [prestationsList, produitsList, ventesAbonnementsList, abonnementsList, ticketsList]);

  const isAllAligned = useMemo(() => {
    if (allAlignableItems.length === 0) {
      return alignementGlobal;
    }
    return allAlignableItems.every(Boolean);
  }, [allAlignableItems, alignementGlobal]);

  const handleToggleMasterAlignment = (newAligned: boolean) => {
    setAlignementGlobal(newAligned);
    setPrestationsList(prev => prev.map(p => {
      const base = (p as any).base_prix_ht !== undefined ? (p as any).base_prix_ht : (p.is_aligned ? (p.prix_ht || 0) / 1.20 : (p.prix_ht || 0));
      return {
        ...p,
        base_prix_ht: base,
        prix_ht: newAligned ? Math.round(base * 1.20 * 100) / 100 : base,
        is_aligned: newAligned
      };
    }));
    setProduitsList(prev => prev.map(p => {
      const base = (p as any).base_prix_ht !== undefined ? (p as any).base_prix_ht : (p.is_aligned ? (p.prix_unitaire || 0) / 1.20 : (p.prix_unitaire || 0));
      return {
        ...p,
        base_prix_ht: base,
        prix_unitaire: newAligned ? Math.round(base * 1.20 * 100) / 100 : base,
        is_aligned: newAligned
      };
    }));
    setVentesAbonnementsList(prev => prev.map(av => {
      const base = av.base_prix_ht !== undefined ? av.base_prix_ht : (av.is_aligned ? (av.prix_unitaire || 0) / 1.20 : (av.prix_unitaire || 0));
      return {
        ...av,
        base_prix_ht: base,
        prix_unitaire: newAligned ? Math.round(base * 1.20 * 100) / 100 : base,
        is_aligned: newAligned
      };
    }));
    setAbonnementsList(prev => prev.map(a => {
      const base = (a as any).base_prix_ht !== undefined ? (a as any).base_prix_ht : (a.is_aligned ? (a.prix_client || 0) / 1.20 : (a.prix_client || 0));
      return {
        ...a,
        base_prix_ht: base,
        prix_client: newAligned ? Math.round(base * 1.20 * 100) / 100 : base,
        is_aligned: newAligned
      };
    }));
    setTicketsList(prev => prev.map(t => {
      const base = (t as any).base_prix_ht !== undefined ? (t as any).base_prix_ht : (t.is_aligned ? (t.prix_ht || 0) / 1.20 : (t.prix_ht || 0));
      return {
        ...t,
        base_prix_ht: base,
        prix_ht: newAligned ? Math.round(base * 1.20 * 100) / 100 : base,
        is_aligned: newAligned
      };
    }));
  };

  // Modals & Status States
  const [isMargeRevealed, setIsMargeRevealed] = useState(false);
  const [isBilanModalOpen, setIsBilanModalOpen] = useState(false);
  const [isBDFModalOpen, setIsBDFModalOpen] = useState(false);
  const [selectedBDFStatusId, setSelectedBDFStatusId] = useState<string | undefined>(undefined);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [conflictData, setConflictData] = useState<LinkConflictData | null>(null);
  const [isClientDetailsModalOpen, setIsClientDetailsModalOpen] = useState(false);
  const [isCreateMatModalOpen, setIsCreateMatModalOpen] = useState(false);
  const [createMatInitialRef, setCreateMatInitialRef] = useState("");
  const [isCreatePrestaModalOpen, setIsCreatePrestaModalOpen] = useState(false);
  const [createPrestaInitialNom, setCreatePrestaInitialNom] = useState("");
  const [isCreateProdModalOpen, setIsCreateProdModalOpen] = useState(false);
  const [createProdInitialNom, setCreateProdInitialNom] = useState("");
  const [isCreateVenteAboModalOpen, setIsCreateVenteAboModalOpen] = useState(false);
  const [createVenteAboInitialNom, setCreateVenteAboInitialNom] = useState("");
  const [isLinkTicketModalOpen, setIsLinkTicketModalOpen] = useState(false);
  const [isLinkAbonnementModalOpen, setIsLinkAbonnementModalOpen] = useState(false);
  const [editingProductIdx, setEditingProductIdx] = useState<number | null>(null);
  const [editingVenteAboIdx, setEditingVenteAboIdx] = useState<number | null>(null);
  const [editingPrestationIdx, setEditingPrestationIdx] = useState<number | null>(null);
  const [editingPartenaireIdx, setEditingPartenaireIdx] = useState<number | null>(null);
  const [editingMaterialIdx, setEditingMaterialIdx] = useState<number | null>(null);
  const [editingAbonnementIdx, setEditingAbonnementIdx] = useState<number | null>(null);
  const [commercialItem, setCommercialItem] = useState<{
    type: "prestation" | "produit" | "abonnement_vente" | "abonnement" | "ticket" | "partenaire";
    index: number;
    title: string;
    basePrixHT: number;
    isOffert: boolean;
    isAligned: boolean;
    remise: number;
  } | null>(null);

  const [internalMagicList, setInternalMagicList] = useState<MagicInterventionLine[]>(props.initialMagicInterventionsList || []);
  const magicInterventionsList = props.magicInterventionsList !== undefined ? props.magicInterventionsList : internalMagicList;
  const setMagicInterventionsList = props.setMagicInterventionsList || setInternalMagicList;

  // Total added elements count (Prestations, Produits, Ventes Abonnements, Abonnements, Tickets, Partenaires, Magic)
  const totalItemsCount =
    prestationsList.length +
    produitsList.length +
    ventesAbonnementsList.length +
    abonnementsList.length +
    ticketsList.length +
    partenairesList.length +
    magicInterventionsList.length;

  // Tracking for unlinked and deleted items to defer DB actions to save
  const [unlinkedTicketIds, setUnlinkedTicketIds] = useState<string[]>([]);
  const [deletedTicketIds, setDeletedTicketIds] = useState<string[]>([]);
  const [unlinkedAboIds, setUnlinkedAboIds] = useState<string[]>([]);
  const [deletedAboIds, setDeletedAboIds] = useState<string[]>([]);
  const [unlinkedMagicInterventionIds, setUnlinkedMagicInterventionIds] = useState<string[]>([]);
  const [deletedMagicInterventionIds, setDeletedMagicInterventionIds] = useState<string[]>([]);

  // Magic & Ticket modals
  const [isLinkMagicModalOpen, setIsLinkMagicModalOpen] = useState<boolean>(false);
  const [isCreateMagicModalOpen, setIsCreateMagicModalOpen] = useState<boolean>(false);
  const [editingMagicIdx, setEditingMagicIdx] = useState<number | null>(null);
  const [editingTicketIdx, setEditingTicketIdx] = useState<number | null>(null);

  // ----------------------------------------------------
  // Dynamic Live Client Magic Time Balance Tracking
  // ----------------------------------------------------
  const [clientDbTickets, setClientDbTickets] = useState<{ id: string; minutes: number; intervention_id: string | null }[]>([]);
  const [clientDbMagicInterventions, setClientDbMagicInterventions] = useState<{ id: string; minutes: number; est_offerte: boolean; intervention_id: string | null }[]>([]);

  useEffect(() => {
    if (!activeClient?.id) {
      setClientDbTickets([]);
      setClientDbMagicInterventions([]);
      return;
    }

    const loadClientMagicBalance = async () => {
      try {
        const [ticketsRes, magicRes] = await Promise.all([
          supabase.from("magic_tickets" as any).select("id, minutes_achetees, intervention_id").eq("client_id", activeClient.id),
          supabase.from("magic_interventions" as any).select("id, duree_minutes, est_offerte, intervention_id").eq("client_id", activeClient.id)
        ]);

        if (ticketsRes.data) {
          setClientDbTickets(ticketsRes.data.map((t: any) => ({
            id: t.id,
            minutes: Number(t.minutes_achetees) || 0,
            intervention_id: t.intervention_id || null
          })));
        }
        if (magicRes.data) {
          setClientDbMagicInterventions(magicRes.data.map((m: any) => ({
            id: m.id,
            minutes: Number(m.duree_minutes) || 0,
            est_offerte: !!m.est_offerte,
            intervention_id: m.intervention_id || null
          })));
        }
      } catch (err) {
        console.error("Error loading client magic balance:", err);
      }
    };

    loadClientMagicBalance();
  }, [activeClient?.id]);

  const clientMagicTimeBalance = useMemo(() => {
    if (!activeClient?.id) return null;

    // Current form ticket IDs (to avoid double counting tickets already in DB)
    const formTicketIds = new Set(ticketsList.map(t => t.id).filter(Boolean));
    const formTicketsTotalMinutes = ticketsList.reduce((acc, t) => acc + (Number(t.minutes) || 0), 0);

    // Other DB tickets (not in current form)
    const dbOtherTicketsMinutes = clientDbTickets
      .filter(t => !formTicketIds.has(t.id))
      .reduce((acc, t) => acc + t.minutes, 0);

    const totalCreditedMinutes = dbOtherTicketsMinutes + formTicketsTotalMinutes;

    // Current form magic intervention IDs
    const formMagicIds = new Set(magicInterventionsList.map(m => m.id).filter(Boolean));
    const formMagicConsumedMinutes = magicInterventionsList
      .filter(m => !m.est_offerte)
      .reduce((acc, m) => acc + (Number(m.duree_minutes) || 0), 0);

    // Other DB magic interventions (not in current form)
    const dbOtherMagicConsumedMinutes = clientDbMagicInterventions
      .filter(m => !formMagicIds.has(m.id) && !m.est_offerte)
      .reduce((acc, m) => acc + m.minutes, 0);

    const totalConsumedMinutes = dbOtherMagicConsumedMinutes + formMagicConsumedMinutes;
    const remainingMinutes = totalCreditedMinutes - totalConsumedMinutes;

    return {
      totalCreditedMinutes,
      totalConsumedMinutes,
      remainingMinutes,
      formDelta: formTicketsTotalMinutes - formMagicConsumedMinutes
    };
  }, [activeClient?.id, clientDbTickets, clientDbMagicInterventions, ticketsList, magicInterventionsList]);

  const formatTimeDisplay = (min: number) => {
    const isNeg = min < 0;
    const absMin = Math.abs(min);
    const h = Math.floor(absMin / 60);
    const m = absMin % 60;
    let str = "";
    if (h > 0 && m > 0) str = `${h}h ${m}m`;
    else if (h > 0) str = `${h}h`;
    else str = `${m} min`;
    return isNeg ? `-${str}` : str;
  };

  const handleUnlinkAbonnement = (idx: number) => {
    const targetAbo = abonnementsList[idx];
    if (targetAbo?.id) {
      setUnlinkedAboIds(prev => [...prev, targetAbo.id as string]);
    }
    setAbonnementsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Abonnement "${targetAbo?.nom_abonnement || "AntiVirus"}" délié de l'intervention (conservé en base à l'enregistrement).`, "info");
  };

  const handleDeleteAbonnement = (idx: number) => {
    const targetAbo = abonnementsList[idx];
    if (targetAbo?.id) {
      setDeletedAboIds(prev => [...prev, targetAbo.id as string]);
    }
    setAbonnementsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Abonnement "${targetAbo?.nom_abonnement || "AntiVirus"}" retiré (sera supprimé définitivement à l'enregistrement).`, "info");
  };

  const handleUnlinkTicket = (idx: number) => {
    const targetTicket = ticketsList[idx];
    if (targetTicket?.id) {
      setUnlinkedTicketIds(prev => [...prev, targetTicket.id as string]);
    }
    setTicketsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Ticket "${targetTicket?.nom || "Ticket"}" délié de l'intervention (conservé en base à l'enregistrement).`, "info");
  };

  const handleDeleteTicket = (idx: number) => {
    const targetTicket = ticketsList[idx];
    if (targetTicket?.id) {
      setDeletedTicketIds(prev => [...prev, targetTicket.id as string]);
    }
    setTicketsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Ticket "${targetTicket?.nom || "Ticket"}" retiré (sera supprimé définitivement à l'enregistrement).`, "info");
  };

  const handleUnlinkMagic = (idx: number) => {
    const targetMagic = magicInterventionsList[idx];
    if (targetMagic?.id) {
      setUnlinkedMagicInterventionIds(prev => [...prev, targetMagic.id as string]);
    }
    setMagicInterventionsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Intervention Ticket "${targetMagic?.titre || "Ticket"}" déliée du bon.`, "info");
  };

  const handleDeleteMagic = (idx: number) => {
    const targetMagic = magicInterventionsList[idx];
    if (targetMagic?.id) {
      setDeletedMagicInterventionIds(prev => [...prev, targetMagic.id as string]);
    }
    setMagicInterventionsList(prev => prev.filter((_, i) => i !== idx));
    showToast(`Intervention Ticket "${targetMagic?.titre || "Ticket"}" retirée.`, "info");
  };

  // Conflict state when linking Ticket or Abonnement
  const [pendingConflict, setPendingConflict] = useState<LinkConflictData | null>(null);

  // Check parameter conflicts between intervention and linked item
  const checkLinkConflicts = (
    type: "ticket" | "abonnement" | "magic_intervention",
    itemTitle: string,
    item: TicketLine | AbonnementLine | MagicInterventionLine
  ): LinkConflictData | null => {
    const itemIsTrsh = (item as any).is_trsh !== undefined ? !!(item as any).is_trsh : undefined;
    const itemBeneficiaireId = type === "magic_intervention" ? ((item as MagicInterventionLine).tech_id || null) : ((item as any).beneficiaire_id || (item as any).tech_id || null);
    const itemVendeurId = (item as any).vendeur_id || null;

    const diffs: ConflictDifference[] = [];

    const getTechName = (id: string | null) => {
      if (!id) return "Non défini";
      const t = techniciens.find(x => x.id === id);
      return t ? (t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom) : "Inconnu";
    };

    // 1. Check TRSH
    if (itemIsTrsh !== undefined && Boolean(isTrsh) !== Boolean(itemIsTrsh)) {
      diffs.push({
        field: "is_trsh",
        label: "TRSH",
        currentValue: isTrsh ? "OUI" : "NON",
        itemValue: itemIsTrsh ? "OUI" : "NON"
      });
    }

    // 2. Check Beneficiaire / Technicien
    if (itemBeneficiaireId && (beneficiaireId || null) !== itemBeneficiaireId) {
      diffs.push({
        field: "beneficiaire",
        label: type === "magic_intervention" ? "Technicien" : "Bénéficiaire",
        currentValue: getTechName(beneficiaireId || null),
        itemValue: getTechName(itemBeneficiaireId)
      });
    }

    // 3. Check Vendeur
    if (itemVendeurId && (vendeurId || null) !== itemVendeurId) {
      diffs.push({
        field: "vendeur",
        label: "Vendeur",
        currentValue: getTechName(vendeurId || null),
        itemValue: getTechName(itemVendeurId)
      });
    }

    if (diffs.length === 0) return null;

    return {
      type,
      itemTitle,
      item,
      itemIsTrsh,
      itemBeneficiaireId,
      itemVendeurId,
      differences: diffs
    };
  };

  const [pendingBatchLink, setPendingBatchLink] = useState<{
    type: "abonnements" | "tickets" | "magics";
    items: any[];
  } | null>(null);

  const checkItemsConflict = (
    items: any[],
    type: "abonnement" | "ticket" | "magic_intervention"
  ): LinkConflictData | null => {
    const diffs: ConflictDifference[] = [];
    const getTechName = (id: string | null) => {
      if (!id) return "Non défini";
      const t = techniciens.find(x => x.id === id);
      return t ? (t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom) : "Inconnu";
    };

    const currentBenef = beneficiaireId || null;
    const currentVend = vendeurId || null;

    // Check TRSH (only for abonnements and tickets)
    if (type !== "magic_intervention") {
      const itemsWithTrshDiff = items.filter(i => Boolean(i.is_trsh) !== Boolean(isTrsh));
      if (itemsWithTrshDiff.length > 0) {
        const altTrsh = Boolean(itemsWithTrshDiff[0].is_trsh);
        diffs.push({
          field: "is_trsh",
          label: "TRSH",
          currentValue: isTrsh ? "OUI" : "NON",
          itemValue: altTrsh ? "OUI" : "NON",
          targetItemTrsh: altTrsh
        });
      }
    }

    // Check Beneficiaire
    const itemsWithBenefDiff = items.filter(i => {
      const bId = i.beneficiaire_id || i.tech_revenu_id || i.tech_beneficiaire_id || i.tech_id || null;
      return Boolean(bId && bId !== currentBenef);
    });
    if (itemsWithBenefDiff.length > 0) {
      const bId = itemsWithBenefDiff[0].beneficiaire_id || itemsWithBenefDiff[0].tech_revenu_id || itemsWithBenefDiff[0].tech_beneficiaire_id || itemsWithBenefDiff[0].tech_id || null;
      diffs.push({
        field: "beneficiaire",
        label: "Bénéficiaire",
        currentValue: getTechName(currentBenef),
        itemValue: getTechName(bId),
        targetItemBeneficiaireId: bId
      });
    }

    // Check Vendeur (not relevant for magic interventions)
    if (type !== "magic_intervention") {
      const itemsWithVendDiff = items.filter(i => {
        const vId = i.vendeur_id || i.tech_action_id || i.tech_vendeur_id || null;
        return Boolean(vId && vId !== currentVend);
      });
      if (itemsWithVendDiff.length > 0) {
        const vId = itemsWithVendDiff[0].vendeur_id || itemsWithVendDiff[0].tech_action_id || itemsWithVendDiff[0].tech_vendeur_id || null;
        diffs.push({
          field: "vendeur",
          label: "Vendeur",
          currentValue: getTechName(currentVend),
          itemValue: getTechName(vId),
          targetItemVendeurId: vId
        });
      }
    }

    if (diffs.length === 0) return null;

    const label = type === "abonnement"
      ? `${items.length} Abonnement${items.length > 1 ? "s" : ""} AntiVirus BDF`
      : type === "ticket"
      ? `${items.length} Ticket${items.length > 1 ? "s" : ""}`
      : `${items.length} Intervention${items.length > 1 ? "s" : ""} Ticket`;

    return {
      type,
      itemTitle: label,
      differences: diffs,
      totalItemsCount: items.length
    };
  };

  const handleRequestLinkAbonnements = (newAbos: AbonnementLine[]) => {
    if (!newAbos || newAbos.length === 0) return;
    const conflict = checkItemsConflict(newAbos, "abonnement");
    if (conflict) {
      setPendingBatchLink({ type: "abonnements", items: newAbos });
      setPendingConflict(conflict);
      setIsLinkAbonnementModalOpen(false);
      return;
    }
    setAbonnementsList(prev => [...prev, ...newAbos]);
    setIsLinkAbonnementModalOpen(false);
    showToast(`${newAbos.length} AntiVirus BDF lié${newAbos.length > 1 ? "s" : ""} à l'intervention.`);
  };

  const handleRequestLinkAbonnement = (newAbo: AbonnementLine) => {
    handleRequestLinkAbonnements([newAbo]);
  };

  const handleRequestLinkTickets = (newTickets: TicketLine[]) => {
    if (!newTickets || newTickets.length === 0) return;
    const conflict = checkItemsConflict(newTickets, "ticket");
    if (conflict) {
      setPendingBatchLink({ type: "tickets", items: newTickets });
      setPendingConflict(conflict);
      setIsLinkTicketModalOpen(false);
      return;
    }
    setTicketsList(prev => [...prev, ...newTickets]);
    setIsLinkTicketModalOpen(false);
    showToast(`${newTickets.length} ticket${newTickets.length > 1 ? "s" : ""} lié${newTickets.length > 1 ? "s" : ""} à l'intervention.`);
  };

  const handleRequestLinkTicket = (newTicket: TicketLine) => {
    handleRequestLinkTickets([newTicket]);
  };

  const handleRequestLinkMagics = (newMagics: MagicInterventionLine[]) => {
    if (!newMagics || newMagics.length === 0) return;
    const conflict = checkItemsConflict(newMagics, "magic_intervention");
    if (conflict) {
      setPendingBatchLink({ type: "magics", items: newMagics });
      setPendingConflict(conflict);
      setIsLinkMagicModalOpen(false);
      return;
    }
    setMagicInterventionsList(prev => [...prev, ...newMagics]);
    setIsLinkMagicModalOpen(false);
    showToast(`${newMagics.length} intervention${newMagics.length > 1 ? "s" : ""} ticket liée${newMagics.length > 1 ? "s" : ""} au bon.`);
  };

  const handleRequestLinkMagic = (newMagic: MagicInterventionLine) => {
    handleRequestLinkMagics([newMagic]);
  };

  // Check all parameter differences across all linked items before final save
  const checkAllLinkedConflicts = (): LinkConflictData | null => {
    const diffs: ConflictDifference[] = [];
    const getTechName = (id: string | null) => {
      if (!id) return "Non défini";
      const t = techniciens.find(x => x.id === id);
      return t ? (t.prenom ? `${t.prenom} ${t.nom || ""}`.trim() : t.nom) : "Inconnu";
    };

    const currentBenef = beneficiaireId || null;
    const currentVend = vendeurId || null;

    const allLinkedItems: Array<{ is_trsh?: boolean; beneficiaire_id?: string | null; vendeur_id?: string | null }> = [
      ...abonnementsList.map(a => ({ is_trsh: a.is_trsh, beneficiaire_id: a.beneficiaire_id, vendeur_id: a.vendeur_id })),
      ...ticketsList.map(t => ({ is_trsh: t.is_trsh, beneficiaire_id: t.beneficiaire_id, vendeur_id: t.vendeur_id })),
      ...magicInterventionsList.map(m => ({ is_trsh: undefined, beneficiaire_id: m.tech_id, vendeur_id: null }))
    ];

    if (allLinkedItems.length === 0) return null;

    // 1. TRSH differences
    const itemsWithTrshDiff = allLinkedItems.filter(item => item.is_trsh !== undefined && Boolean(item.is_trsh) !== Boolean(isTrsh));
    if (itemsWithTrshDiff.length > 0) {
      const altTrsh = Boolean(itemsWithTrshDiff[0].is_trsh);
      diffs.push({
        field: "is_trsh",
        label: "TRSH",
        currentValue: isTrsh ? "OUI" : "NON",
        itemValue: altTrsh ? "OUI" : "NON",
        targetItemTrsh: altTrsh
      });
    }

    // 2. Beneficiaire differences
    const itemsWithBenefDiff = allLinkedItems.filter(item => Boolean(item.beneficiaire_id && item.beneficiaire_id !== currentBenef));
    if (itemsWithBenefDiff.length > 0) {
      const altBenefId = itemsWithBenefDiff[0].beneficiaire_id || null;
      diffs.push({
        field: "beneficiaire",
        label: "Bénéficiaire",
        currentValue: getTechName(currentBenef),
        itemValue: getTechName(altBenefId),
        targetItemBeneficiaireId: altBenefId
      });
    }

    // 3. Vendeur differences
    const itemsWithVendDiff = allLinkedItems.filter(item => Boolean(item.vendeur_id && item.vendeur_id !== currentVend));
    if (itemsWithVendDiff.length > 0) {
      const altVendId = itemsWithVendDiff[0].vendeur_id || null;
      diffs.push({
        field: "vendeur",
        label: "Vendeur",
        currentValue: getTechName(currentVend),
        itemValue: getTechName(altVendId),
        targetItemVendeurId: altVendId
      });
    }

    if (diffs.length === 0) return null;

    const conflictingItemsCount = allLinkedItems.filter(item => {
      const trshDiff = item.is_trsh !== undefined && Boolean(item.is_trsh) !== Boolean(isTrsh);
      const benefDiff = Boolean(item.beneficiaire_id && item.beneficiaire_id !== currentBenef);
      const vendDiff = Boolean(item.vendeur_id && item.vendeur_id !== currentVend);
      return trshDiff || benefDiff || vendDiff;
    }).length;

    return {
      type: "global",
      itemTitle: "Tous les éléments liés",
      differences: diffs,
      abonnementsCount: abonnementsList.length,
      ticketsCount: ticketsList.length,
      totalItemsCount: conflictingItemsCount
    };
  };

  // Resolve Parameter Conflict globally and apply to all linked items + intervention
  const handleConfirmResolveConflict = async (selections: ConflictSelections) => {
    if (!pendingConflict) return;

    let targetIsTrsh = isTrsh;
    let targetBeneficiaireId = beneficiaireId || null;
    let targetVendeurId = vendeurId || null;

    pendingConflict.differences.forEach(diff => {
      const choice = selections[diff.field];
      if (choice === "item") {
        if (diff.field === "is_trsh" && diff.targetItemTrsh !== undefined) {
          targetIsTrsh = diff.targetItemTrsh;
        } else if (diff.field === "beneficiaire" && diff.targetItemBeneficiaireId !== undefined) {
          targetBeneficiaireId = diff.targetItemBeneficiaireId;
        } else if (diff.field === "vendeur" && diff.targetItemVendeurId !== undefined) {
          targetVendeurId = diff.targetItemVendeurId;
        }
      }
    });

    // 1. Update state
    setIsTrsh(targetIsTrsh);
    setBeneficiaireId(targetBeneficiaireId || "");
    setVendeurId(targetVendeurId || "");

    // Auto-entrepreneur alignment adjustments if beneficiaire changed
    if (targetBeneficiaireId !== beneficiaireId) {
      const prevTech = techniciens.find(t => t.id === beneficiaireId);
      const newTech = techniciens.find(t => t.id === targetBeneficiaireId);
      const prevIsAE = !!prevTech?.is_auto_entrepreneur;
      const newIsAE = !!newTech?.is_auto_entrepreneur;
      if (!prevIsAE && newIsAE && !targetIsTrsh) {
        handleToggleMasterAlignment(true);
      } else if (prevIsAE && !newIsAE) {
        handleToggleMasterAlignment(false);
      }
    }

    // IF this conflict was triggered by linking items (Link modal validation):
    if (pendingBatchLink) {
      if (pendingBatchLink.type === "abonnements") {
        const harmonizedAbos: AbonnementLine[] = pendingBatchLink.items.map(a => ({
          ...a,
          is_trsh: targetIsTrsh,
          beneficiaire_id: targetBeneficiaireId,
          vendeur_id: targetVendeurId
        }));
        setAbonnementsList(prev => [...prev, ...harmonizedAbos]);
        showToast(`${harmonizedAbos.length} AntiVirus BDF lié${harmonizedAbos.length > 1 ? "s" : ""} et synchronisé${harmonizedAbos.length > 1 ? "s" : ""}.`);
      } else if (pendingBatchLink.type === "tickets") {
        const harmonizedTickets: TicketLine[] = pendingBatchLink.items.map(t => ({
          ...t,
          is_trsh: targetIsTrsh,
          beneficiaire_id: targetBeneficiaireId,
          vendeur_id: targetVendeurId
        }));
        setTicketsList(prev => [...prev, ...harmonizedTickets]);
        showToast(`${harmonizedTickets.length} ticket${harmonizedTickets.length > 1 ? "s" : ""} lié${harmonizedTickets.length > 1 ? "s" : ""} et synchronisé${harmonizedTickets.length > 1 ? "s" : ""}.`);
      } else if (pendingBatchLink.type === "magics") {
        const harmonizedMagics: MagicInterventionLine[] = pendingBatchLink.items.map(m => ({
          ...m,
          tech_id: targetBeneficiaireId || m.tech_id
        }));
        setMagicInterventionsList(prev => [...prev, ...harmonizedMagics]);
        showToast(`${harmonizedMagics.length} intervention${harmonizedMagics.length > 1 ? "s" : ""} ticket liée${harmonizedMagics.length > 1 ? "s" : ""} et synchronisée${harmonizedMagics.length > 1 ? "s" : ""}.`);
      }

      setPendingBatchLink(null);
      setPendingConflict(null);
      return;
    }

    // Otherwise, this was triggered by handleSave (global save-time conflict resolution):
    // 2. Harmonize ALL linked abonnements
    const updatedAbos = abonnementsList.map(a => ({
      ...a,
      is_trsh: targetIsTrsh,
      beneficiaire_id: targetBeneficiaireId,
      vendeur_id: targetVendeurId
    }));
    setAbonnementsList(updatedAbos);

    // 3. Harmonize ALL linked tickets
    const updatedTickets = ticketsList.map(t => ({
      ...t,
      is_trsh: targetIsTrsh,
      beneficiaire_id: targetBeneficiaireId,
      vendeur_id: targetVendeurId
    }));
    setTicketsList(updatedTickets);

    // 4. Harmonize ALL magic interventions
    const updatedMagics = magicInterventionsList.map(m => ({
      ...m,
      tech_id: targetBeneficiaireId || m.tech_id
    }));
    setMagicInterventionsList(updatedMagics);

    // Close conflict modal
    setPendingConflict(null);

    // 5. Directly proceed to save!
    await handleSave({
      isTrsh: targetIsTrsh,
      beneficiaireId: targetBeneficiaireId,
      vendeurId: targetVendeurId,
      abonnements: updatedAbos,
      tickets: updatedTickets,
      magicInterventions: updatedMagics
    });
  };

  // DB Data for autocomplete
  const [availableMaterials, setAvailableMaterials] = useState<AssignedMaterial[]>([]);
  const [availablePrestations, setAvailablePrestations] = useState<{ id: string; nom: string; description?: string | null; prix_ht: number; is_hourly: boolean; catalogue_group_id?: string | null }[]>([]);
  const [availableProduits, setAvailableProduits] = useState<{ id: string; nom: string; description?: string | null; prix_vente_ht: number; prix_achat_ht: number; catalogue_group_id?: string | null }[]>([]);
  const [availableVentesAbonnements, setAvailableVentesAbonnements] = useState<{ id: string; nom: string; description?: string | null; prix_vente_ht: number; prix_achat_ht: number; frequence: "annuel" | "mensuel"; catalogue_group_id?: string | null }[]>([]);
  const [catalogueGroups, setCatalogueGroups] = useState<{ id: string; nom: string; color?: string | null; is_default: boolean }[]>([]);
  const [availableStatuses, setAvailableStatuses] = useState<{ id: string; libelle: string; couleur: string }[]>([]);
  const [availablePrestataires, setAvailablePrestataires] = useState<{ id: string; nom: string; specialite?: string | null; email?: string | null }[]>([]);

  // Client change states
  const [isChangingClient, setIsChangingClient] = useState<boolean>(false);
  const [clientSearchQuery, setClientSearchQuery] = useState<string>("");
  const [allClients, setAllClients] = useState<ClientData[]>([]);
  const [selectedClientIndex, setSelectedClientIndex] = useState<number>(0);
  const clientInputRef = useRef<HTMLInputElement>(null);

  // Authenticated technician in current session
  const [currentLoggedInTech, setCurrentLoggedInTech] = useState<{ id?: string; email: string; name: string } | null>(null);

  useEffect(() => {
    getCurrentTechnicianInfo().then(info => {
      setCurrentLoggedInTech(info);
    });
  }, []);

  // Load database options for autocomplete & techniciens
  useEffect(() => {
    fetchAutocompleteOptions();
  }, [client?.id]);

  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return allClients.slice(0, 5);
    return searchAndSortClients(allClients, clientSearchQuery).slice(0, 8);
  }, [clientSearchQuery, allClients]);

  const handleSelectClient = async (c: ClientData) => {
    setLocalClient(c);
    if (onClientChange) {
      onClientChange(c);
    }
    // Fetch materials for new client and update assigned materials
    try {
      const { data: newMats } = await supabase
        .from("materiels" as any)
        .select("id, reference, marque, modele, emc, annee, taille_ecran, authenticator, notes, created_at")
        .eq("client_id", c.id)
        .order("created_at", { ascending: false });
      const loaded = (newMats as any) || [];
      setAvailableMaterials(loaded);
      if (loaded.length > 0) {
        setAssignedMaterials([loaded[0]]);
      } else {
        setAssignedMaterials([]);
      }
    } catch (err) {
      console.error("Error fetching client materials:", err);
      setAssignedMaterials([]);
    }
    setIsChangingClient(false);
    setClientSearchQuery("");
    setSelectedClientIndex(0);
    showToast(`Client "${c.nom} ${c.prenom}" assigné.`);
  };

  const handleClientKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!filteredClients || filteredClients.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedClientIndex(prev => (prev + 1) % filteredClients.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedClientIndex(prev => (prev - 1 + filteredClients.length) % filteredClients.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredClients[selectedClientIndex]) {
        handleSelectClient(filteredClients[selectedClientIndex]);
      }
    } else if (e.key === "Escape") {
      setIsChangingClient(false);
      setClientSearchQuery("");
    }
  };

  const fetchAutocompleteOptions = async () => {
    try {
      // Techniciens
      const { data: techData } = await supabase
        .from("techniciens" as any)
        .select("id, nom, prenom, is_auto_entrepreneur")
        .order("prenom");

      const loadedTechs = (techData as any) || [];
      setTechniciens(loadedTechs);

      // Auto-select Christophe LEGLISE by default if empty
      const christophe = loadedTechs.find((t: any) =>
        (t.nom && t.nom.toLowerCase().includes("leglise")) ||
        (t.prenom && t.prenom.toLowerCase().includes("christophe"))
      );
      if (christophe) {
        setVendeurId(prev => prev || christophe.id);
        setBeneficiaireId(prev => prev || christophe.id);
      }

      // Available Client Materials
      if (client?.id) {
        const { data: matData } = await supabase
          .from("materiels" as any)
          .select("id, reference, marque, modele, emc, annee, taille_ecran, authenticator, notes, created_at")
          .eq("client_id", client.id)
          .order("created_at", { ascending: false });
        setAvailableMaterials((matData as any) || []);
      }

      // Groups
      const { data: catGrps } = await supabase
        .from("catalogue_groupes" as any)
        .select("*")
        .order("nom");
      setCatalogueGroups((catGrps as any) || []);

      // Prestations
      const { data: prestaData } = await supabase
        .from("interventions_types_sur_site" as any)
        .select("id, nom, description, prix_ht, is_hourly, catalogue_group_id")
        .eq("is_archived", false)
        .order("nom");
      setAvailablePrestations((prestaData as any) || []);

      // Produits Types
      const { data: prodData } = await supabase
        .from("produits_types" as any)
        .select("id, nom, description, prix_vente_ht, prix_achat_ht, catalogue_group_id")
        .eq("is_archived", false)
        .order("nom");
      setAvailableProduits((prodData as any) || []);

      // Ventes Abonnements Types
      const { data: venteAboData, error: venteAboErr } = await supabase
        .from("abonnements_vente_types" as any)
        .select("id, nom, description, prix_vente_ht, prix_achat_ht, frequence, catalogue_group_id")
        .eq("is_archived", false)
        .order("nom");
      if (venteAboErr) {
        console.error("Error loading abonnements_vente_types:", venteAboErr);
      } else {
        setAvailableVentesAbonnements((venteAboData as any) || []);
      }

      // Status BDF
      const { data: stData } = await supabase
        .from("abonnement_status" as any)
        .select("id, libelle, couleur")
        .order("ordre");
      setAvailableStatuses((stData as any) || []);

      // Prestataires (Partenaires)
      const { data: prestData } = await supabase
        .from("prestataire" as any)
        .select("id, nom, specialite, email")
        .order("nom");
      setAvailablePrestataires((prestData as any) || []);

      // Clients
      const { data: clientsData } = await supabase
        .from("clients" as any)
        .select("*, telephones_client(id, titre, numero, nom, prenom)")
        .order("nom");
      setAllClients((clientsData as any) || []);

    } catch (err) {
      console.error("Error fetching autocomplete options:", err);
    }
  };

  // Toast Notification State
  const [toastNotification, setToastNotification] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToastNotification({ message, type });
    setTimeout(() => setToastNotification(null), 3500);
  };

  // --- Undo/Redo (CTRL+Z / CTRL+Y) History Tracking ---
  const currentSnapshot: InterventionSnapshot = useMemo(() => ({
    assignedMaterials,
    prestationsList,
    produitsList,
    ventesAbonnementsList,
    abonnementsList,
    ticketsList,
    partenairesList,
    magicInterventionsList,
    tasksList,
    chargeur,
    isUrgent,
    prediagnosticClient,
    diagnosticInft,
    devisEnvoye,
    numeroDevis,
    isTrsh,
    isTermine,
    isSansTva,
    alignementGlobal,
    notes,
    dateDuBon,
    dateRetourEstimee,
    vendeurId,
    beneficiaireId,
    technicienId,
    numeroFacture
  }), [
    assignedMaterials,
    prestationsList,
    produitsList,
    ventesAbonnementsList,
    abonnementsList,
    ticketsList,
    partenairesList,
    magicInterventionsList,
    tasksList,
    chargeur,
    isUrgent,
    prediagnosticClient,
    diagnosticInft,
    devisEnvoye,
    numeroDevis,
    isTrsh,
    isTermine,
    isSansTva,
    alignementGlobal,
    notes,
    dateDuBon,
    dateRetourEstimee,
    vendeurId,
    beneficiaireId,
    technicienId,
    numeroFacture
  ]);

  const isApplyingHistoryRef = useRef(false);
  const isInitialSnapshotMountRef = useRef(true);
  const prevSnapshotRef = useRef<InterventionSnapshot>(currentSnapshot);

  const applySnapshot = useCallback((snap: InterventionSnapshot) => {
    isApplyingHistoryRef.current = true;
    setAssignedMaterials(snap.assignedMaterials || []);
    setPrestationsList(snap.prestationsList || []);
    setProduitsList(snap.produitsList || []);
    setVentesAbonnementsList(snap.ventesAbonnementsList || []);
    setAbonnementsList(snap.abonnementsList || []);
    setTicketsList(snap.ticketsList || []);
    setPartenairesList(snap.partenairesList || []);
    if (setMagicInterventionsList) {
      setMagicInterventionsList(snap.magicInterventionsList || []);
    }
    setTasksList(snap.tasksList || []);
    if (interventionId) {
      saveInterventionTasks(interventionId, snap.tasksList || []);
    }
    setChargeur(snap.chargeur);
    setIsUrgent(snap.isUrgent);
    setPrediagnosticClient(snap.prediagnosticClient || "");
    setDiagnosticInft(snap.diagnosticInft || "");
    setDevisEnvoye(snap.devisEnvoye);
    setNumeroDevis(snap.numeroDevis || "");
    setIsTrsh(snap.isTrsh);
    setIsTermine(snap.isTermine);
    setIsSansTva(snap.isSansTva);
    setAlignementGlobal(snap.alignementGlobal);
    setNotes(snap.notes || "");
    setDateDuBon(snap.dateDuBon);
    setDateRetourEstimee(snap.dateRetourEstimee || "");
    setVendeurId(snap.vendeurId || "");
    setBeneficiaireId(snap.beneficiaireId || "");
    setTechnicienId(snap.technicienId || "");
    setNumeroFacture(snap.numeroFacture || "F-");
  }, [
    setAssignedMaterials,
    setProduitsList,
    setVentesAbonnementsList,
    setAbonnementsList,
    setTicketsList,
    setPartenairesList,
    setMagicInterventionsList,
    interventionId
  ]);

  const { undo, redo, canUndo, canRedo, pushState } = useHistory(
    currentSnapshot,
    applySnapshot,
    50
  );

  const handleUndo = useCallback(() => {
    if (!canUndo()) return;
    undo();
    showToast("Action annulée (Ctrl+Z)", "info");
  }, [undo, canUndo]);

  const handleRedo = useCallback(() => {
    if (!canRedo()) return;
    redo();
    showToast("Action rétablie (Ctrl+Y)", "info");
  }, [redo, canRedo]);

  useEffect(() => {
    if (isInitialSnapshotMountRef.current) {
      isInitialSnapshotMountRef.current = false;
      prevSnapshotRef.current = currentSnapshot;
      return;
    }

    if (isApplyingHistoryRef.current) {
      isApplyingHistoryRef.current = false;
      prevSnapshotRef.current = currentSnapshot;
      return;
    }

    // Check if change is text-only (debounce) or structural/discrete (immediate)
    const prev = prevSnapshotRef.current;
    const isTextOnly =
      prev.assignedMaterials === currentSnapshot.assignedMaterials &&
      prev.prestationsList === currentSnapshot.prestationsList &&
      prev.produitsList === currentSnapshot.produitsList &&
      prev.ventesAbonnementsList === currentSnapshot.ventesAbonnementsList &&
      prev.abonnementsList === currentSnapshot.abonnementsList &&
      prev.ticketsList === currentSnapshot.ticketsList &&
      prev.partenairesList === currentSnapshot.partenairesList &&
      prev.magicInterventionsList === currentSnapshot.magicInterventionsList &&
      prev.tasksList === currentSnapshot.tasksList &&
      prev.chargeur === currentSnapshot.chargeur &&
      prev.isUrgent === currentSnapshot.isUrgent &&
      prev.devisEnvoye === currentSnapshot.devisEnvoye &&
      prev.isTrsh === currentSnapshot.isTrsh &&
      prev.isTermine === currentSnapshot.isTermine &&
      prev.isSansTva === currentSnapshot.isSansTva &&
      prev.alignementGlobal === currentSnapshot.alignementGlobal &&
      prev.vendeurId === currentSnapshot.vendeurId &&
      prev.beneficiaireId === currentSnapshot.beneficiaireId &&
      prev.technicienId === currentSnapshot.technicienId;

    pushState(currentSnapshot, !isTextOnly);
    prevSnapshotRef.current = currentSnapshot;
  }, [currentSnapshot, pushState]);

  const isAnyModalActive = Boolean(
    isBilanModalOpen ||
    isBDFModalOpen ||
    isConflictModalOpen ||
    isClientDetailsModalOpen ||
    isCreateMatModalOpen ||
    isCreatePrestaModalOpen ||
    isCreateProdModalOpen ||
    isCreateVenteAboModalOpen ||
    isLinkTicketModalOpen ||
    isLinkAbonnementModalOpen ||
    isLinkMagicModalOpen ||
    isCreateMagicModalOpen ||
    isPaymentDrawerOpen ||
    activeSignatureModal ||
    editorTasksWarningOpen ||
    editorRetraitChoiceOpen ||
    editingProductIdx !== null ||
    editingVenteAboIdx !== null ||
    editingPrestationIdx !== null ||
    editingPartenaireIdx !== null ||
    editingMaterialIdx !== null ||
    editingAbonnementIdx !== null ||
    editingMagicIdx !== null ||
    editingTicketIdx !== null ||
    commercialItem !== null
  );

  // Handle Autocomplete Selection
  const handleSelectSuggestion = (item: any) => {

    if (item.type === "link_ticket") {
      setIsLinkTicketModalOpen(true);
      return;
    } else if (item.type === "link_antivirus") {
      setIsLinkAbonnementModalOpen(true);
      return;
    } else if (item.type === "link_magic") {
      setIsLinkMagicModalOpen(true);
      return;
    } else if (item.type === "create_magic") {
      setIsCreateMagicModalOpen(true);
      return;
    } else if (item.type === "create_materiel") {
      setCreateMatInitialRef(item.payload.name || "");
      setIsCreateMatModalOpen(true);
    } else if (item.type === "create_prestation") {
      setCreatePrestaInitialNom(item.payload.name || "");
      setIsCreatePrestaModalOpen(true);
    } else if (item.type === "create_produit") {
      setCreateProdInitialNom(item.payload.name || "");
      setIsCreateProdModalOpen(true);
    } else if (item.type === "create_abonnement_vente") {
      setCreateVenteAboInitialNom(item.payload.name || "");
      setIsCreateVenteAboModalOpen(true);
    } else if (item.type === "materiel") {
      if (!assignedMaterials.some(m => m.id === item.payload.id)) {
        setAssignedMaterials(prev => [...prev, item.payload]);
        showToast(`Appareil "${item.payload.reference}" lié à l'intervention.`);
      } else {
        showToast(`L'appareil "${item.payload.reference}" est déjà lié.`, "info");
      }
    } else if (item.type === "prestation") {
      const defaultAligned = allAlignableItems.length > 0 ? isAllAligned : (isBeneficiaryAutoAE && alignementGlobal);
      const basePrice = item.payload.prix_ht || 0;
      const effectivePrice = defaultAligned ? Math.round(basePrice * 1.20 * 100) / 100 : basePrice;
      setPrestationsList(prev => [
        ...prev,
        {
          typeId: item.payload.id,
          nom: item.payload.nom,
          description: item.payload.description || undefined,
          prix_ht: effectivePrice,
          base_prix_ht: basePrice,
          is_hourly: item.payload.is_hourly,
          quantite_heures: item.payload.is_hourly ? 1 : 1,
          is_aligned: defaultAligned
        }
      ]);

      // Automatically populate tasks from catalogue template
      const targetLineKey = `presta-${prestationsList.length}`;
      fetchCatalogueTasks(item.payload.id, "prestation").then(catTasks => {
        setTasksList(prev => {
          const cleanPrev = prev.filter(t => t.source_line_id !== targetLineKey);
          const tasksToUse = catTasks && catTasks.length > 0
            ? catTasks
            : [{ nom: item.payload.nom, description: item.payload.description || null, lien: null }];
          const newItems: InterventionTaskItem[] = tasksToUse.map((ct, i) => ({
            intervention_id: interventionId || "",
            catalogue_item_id: item.payload.id,
            catalogue_type: "prestation",
            source_line_id: targetLineKey,
            nom: ct.nom,
            description: ct.description || null,
            lien: ct.lien || null,
            image_url: (ct as any).image_url || null,
            video_url: (ct as any).video_url || null,
            level: (ct as any).level ?? 0,
            h_number: (ct as any).h_number,
            ordre: cleanPrev.length + i,
            is_completed: false
          }));
          return [...cleanPrev, ...newItems];
        });
      });

      showToast(`Service "${item.payload.nom}" ajouté.`);
    } else if (item.type === "produit") {
      const defaultAligned = allAlignableItems.length > 0 ? isAllAligned : (isBeneficiaryAutoAE && alignementGlobal);
      const basePrice = item.payload.prix_vente_ht || 0;
      const effectivePrice = defaultAligned ? Math.round(basePrice * 1.20 * 100) / 100 : basePrice;
      setProduitsList(prev => [
        ...prev,
        {
          produit_type_id: item.payload.id,
          nom_produit: item.payload.nom,
          description: item.payload.description || undefined,
          type_transaction: "vente",
          prix_unitaire: effectivePrice,
          base_prix_ht: basePrice,
          quantite: 1,
          remise: 0,
          prix_achat: item.payload.prix_achat_ht || 0,
          is_aligned: defaultAligned
        }
      ]);

      // Automatically populate tasks from catalogue template
      const targetLineKey = `prod-${produitsList.length}`;
      fetchCatalogueTasks(item.payload.id, "produit").then(catTasks => {
        setTasksList(prev => {
          const cleanPrev = prev.filter(t => t.source_line_id !== targetLineKey);
          const tasksToUse = catTasks && catTasks.length > 0
            ? catTasks
            : [{ nom: item.payload.nom, description: item.payload.description || null, lien: null }];
          const newItems: InterventionTaskItem[] = tasksToUse.map((ct, i) => ({
            intervention_id: interventionId || "",
            catalogue_item_id: item.payload.id,
            catalogue_type: "produit",
            source_line_id: targetLineKey,
            nom: ct.nom,
            description: ct.description || null,
            lien: ct.lien || null,
            image_url: (ct as any).image_url || null,
            video_url: (ct as any).video_url || null,
            level: (ct as any).level ?? 0,
            h_number: (ct as any).h_number,
            ordre: cleanPrev.length + i,
            is_completed: false
          }));
          return [...cleanPrev, ...newItems];
        });
      });
      showToast(`Produit "${item.payload.nom}" ajouté au panier.`);
    } else if (item.type === "abonnement_vente") {
      const defaultAligned = allAlignableItems.length > 0 ? isAllAligned : (isBeneficiaryAutoAE && alignementGlobal);
      const basePrice = item.payload.prix_vente_ht || 0;
      const effectivePrice = defaultAligned ? Math.round(basePrice * 1.20 * 100) / 100 : basePrice;
      const freq: "annuel" | "mensuel" = item.payload.frequence === "mensuel" ? "mensuel" : "annuel";
      const dateDebut = getParisDateString(new Date());
      const dateFin = addDurationToDateString(dateDebut, freq);
      setVentesAbonnementsList(prev => [
        ...prev,
        {
          abonnement_vente_type_id: item.payload.id,
          nom_abonnement: item.payload.nom,
          description: item.payload.description || undefined,
          prix_unitaire: effectivePrice,
          base_prix_ht: basePrice,
          prix_achat: item.payload.prix_achat_ht || 0,
          quantite: 1,
          remise: 0,
          frequence: freq,
          date_debut: dateDebut,
          date_fin: dateFin,
          is_aligned: defaultAligned
        }
      ]);

      const targetLineKey = `vente-abo-${ventesAbonnementsList.length}`;
      fetchCatalogueTasks(item.payload.id, "abonnement_vente").then(catTasks => {
        setTasksList(prev => {
          const cleanPrev = prev.filter(t => t.source_line_id !== targetLineKey);
          const tasksToUse = catTasks && catTasks.length > 0
            ? catTasks
            : [{ nom: item.payload.nom, description: item.payload.description || null, lien: null }];
          const newItems: InterventionTaskItem[] = tasksToUse.map((ct, i) => ({
            intervention_id: interventionId || "",
            catalogue_item_id: item.payload.id,
            catalogue_type: "abonnement_vente",
            source_line_id: targetLineKey,
            nom: ct.nom,
            description: ct.description || null,
            lien: ct.lien || null,
            image_url: (ct as any).image_url || null,
            video_url: (ct as any).video_url || null,
            level: (ct as any).level ?? 0,
            h_number: (ct as any).h_number,
            ordre: cleanPrev.length + i,
            is_completed: false
          }));
          return [...cleanPrev, ...newItems];
        });
      });
      showToast(`Vente abonnement "${item.payload.nom}" ajoutée.`);
    } else if (item.type === "antivirus") {
      setEditingAbonnementIdx(null);
      if (item.payload?.statusId) {
        setSelectedBDFStatusId(item.payload.statusId);
      } else {
        setSelectedBDFStatusId(undefined);
      }
      setIsBDFModalOpen(true);
    } else if (item.type === "ticket") {
      const mins = item.payload.minutes || 60;
      const basePrice = item.payload.prix_ht > 0 ? item.payload.prix_ht : mins * 1.00;
      const defaultAligned = allAlignableItems.length > 0 ? isAllAligned : (isBeneficiaryAutoAE && alignementGlobal);
      const effectivePrice = defaultAligned ? Math.round(basePrice * 1.20 * 100) / 100 : basePrice;
      setTicketsList(prev => [
        ...prev,
        {
          nom: item.payload.nom || `Ticket ${mins} min`,
          minutes: mins,
          prix_ht: effectivePrice,
          base_prix_ht: basePrice,
          is_aligned: defaultAligned,
          date_ticket: new Date().toISOString()
        }
      ]);
      showToast(`Ticket de ${mins} min (${effectivePrice.toFixed(2)} € HT) ajouté.`);
    } else if (item.type === "partenaire") {
      setPartenairesList(prev => [
        ...prev,
        {
          prestataire_id: item.payload.id,
          prestataire_nom: item.payload.nom,
          titre: `Sous-traitance ${item.payload.nom}`,
          cout: 0,
          motif: ""
        }
      ]);
      showToast(`Partenaire "${item.payload.nom}" associé.`);
    }
  };

  // Collapsible Top Client & Materials Accordion
  const [isClientDetailsExpanded, setIsClientDetailsExpanded] = useState(false);

  // Financial Calculations
  const totals = useMemo(() => {
    let totalPrestationsHT = 0;
    prestationsList.forEach(p => {
      const unitHT = p.is_offert ? 0 : ((p.prix_ht || 0) - (p.remise || 0));
      totalPrestationsHT += unitHT * (p.quantite_heures || 1);
    });

    let totalProduitsHT = 0;
    let chargesProduitsHT = 0;
    produitsList.forEach(p => {
      const unitHT = p.is_offert ? 0 : ((p.prix_unitaire || 0) - (p.remise || 0));
      const lineHT = unitHT * (p.quantite || 1);
      totalProduitsHT += (p.type_transaction === "reprise" ? -lineHT : lineHT);

      const cost = (Number(p.prix_achat) || 0) * (Number(p.quantite) || 1);
      if (cost > 0) {
        chargesProduitsHT += cost;
      }
    });

    let totalAbonnementsHT = 0;
    abonnementsList.forEach(a => {
      const unitHT = a.is_offert ? 0 : Math.max(0, (a.prix_client || 0) - (a.remise || 0));
      totalAbonnementsHT += unitHT;
    });

    let totalVentesAbonnementsHT = 0;
    let chargesAbonnementsHT = 0;
    ventesAbonnementsList.forEach(av => {
      const unitHT = av.is_offert ? 0 : Math.max(0, (av.prix_unitaire || 0) - (av.remise || 0));
      totalVentesAbonnementsHT += unitHT * (av.quantite || 1);
      const cost = (Number(av.prix_achat) || 0) * (Number(av.quantite) || 1);
      if (cost > 0) {
        chargesAbonnementsHT += cost;
      }
    });

    let totalTicketsHT = 0;
    ticketsList.forEach(t => {
      const unitHT = t.is_offert ? 0 : Math.max(0, (t.prix_ht || 0) - (t.remise || 0));
      totalTicketsHT += unitHT;
    });

    let totalPartenairesHT = 0;
    let chargesPartenairesHT = 0;
    partenairesList.forEach(pt => {
      const baseTarif = pt.tarif_ht !== undefined ? pt.tarif_ht : pt.cout;
      const unitHT = pt.is_offert ? 0 : Math.max(0, (baseTarif || 0) - (pt.remise || 0));
      totalPartenairesHT += unitHT;

      const cost = Number(pt.cout) || 0;
      if (cost > 0) {
        chargesPartenairesHT += cost;
      }
    });

    const totalHT = totalPrestationsHT + totalProduitsHT + totalVentesAbonnementsHT + totalAbonnementsHT + totalTicketsHT + totalPartenairesHT;
    const tvaRate = isZeroTva ? 0.00 : 0.20;
    const totalTTC = totalHT * (1 + tvaRate);

    const totalChargesHT = chargesProduitsHT + chargesAbonnementsHT + chargesPartenairesHT;
    const resultatNetHT = totalHT - totalChargesHT;
    const tauxMargePercent = totalHT > 0
      ? Math.round(((resultatNetHT / totalHT) * 100) * 10) / 10
      : (resultatNetHT < 0 ? -100 : 0);

    // Marge commerciale stricte sur les produits (prix de vente cumulé - prix d'achat cumulé des produits)
    const margeCommercialeHT = totalProduitsHT - chargesProduitsHT;
    // Taux de marge = (Marge / Prix d'achat HT) * 100 (aligné sur EditProductModal)
    const tauxMargeProduitsPercent = chargesProduitsHT > 0
      ? Math.round(((margeCommercialeHT / chargesProduitsHT) * 100) * 10) / 10
      : (chargesProduitsHT === 0 && totalProduitsHT > 0 ? null : (chargesProduitsHT > 0 ? -100 : null));
    const coefficientMarge = chargesProduitsHT > 0
      ? Math.round((totalProduitsHT / chargesProduitsHT) * 100) / 100
      : null;

    // Marge brute globale de l'intervention = Ventes HT - Charges HT
    const margeBruteHT = totalHT - totalChargesHT;
    const tauxMargeBrutePercent = totalHT > 0
      ? Math.round(((margeBruteHT / totalHT) * 100) * 10) / 10
      : 0;

    return {
      totalHT,
      totalTTC,
      totalPrestationsHT,
      totalProduitsHT,
      totalVentesAbonnementsHT,
      totalAbonnementsHT,
      totalTicketsHT,
      totalPartenairesHT,
      chargesProduitsHT,
      chargesAbonnementsHT,
      chargesPartenairesHT,
      totalChargesHT,
      resultatNetHT,
      tauxMargePercent,
      margeCommercialeHT,
      tauxMargeProduitsPercent,
      coefficientMarge,
      margeBruteHT,
      tauxMargeBrutePercent
    };
  }, [prestationsList, produitsList, ventesAbonnementsList, abonnementsList, ticketsList, partenairesList, isZeroTva]);

  // Form submit handler
  const [submitting, setSubmitting] = useState(false);
  const handleSave = async (overrideParams?: {
    isTrsh?: boolean;
    beneficiaireId?: string | null;
    vendeurId?: string | null;
    abonnements?: AbonnementLine[];
    tickets?: TicketLine[];
    magicInterventions?: MagicInterventionLine[];
  } | React.MouseEvent | any) => {
    // If called directly from an event handler, overrideParams will be a React SyntheticEvent
    const isSyntheticEvent = overrideParams && typeof overrideParams === "object" && ("nativeEvent" in overrideParams || "preventDefault" in overrideParams);
    const overrides = isSyntheticEvent ? undefined : overrideParams;

    const currentClient = localClient || client;
    const hasClientInfo = Boolean(currentClient && (currentClient.id || currentClient.nom?.trim() || currentClient.societe?.trim()));
    if (!hasClientInfo) {
      showToast("Veuillez sélectionner ou renseigner un client.", "error");
      return;
    }

    // Check for parameter conflicts across all linked items before saving
    if (!overrides) {
      const conflict = checkAllLinkedConflicts();
      if (conflict) {
        setPendingConflict(conflict);
        return;
      }
    }

    // Exact amount validation for installments if multi-payments are defined
    if (paymentInstallments && paymentInstallments.length > 1) {
      const sumTtc = Math.round(paymentInstallments.reduce((sum, inst) => sum + (Number(inst.montant_ttc) || 0), 0) * 100) / 100;
      const targetTtc = isZeroTva ? Math.round(totals.totalHT * 100) / 100 : Math.round(totals.totalTTC * 100) / 100;
      if (Math.abs(sumTtc - targetTtc) > 0.05) {
        showToast(
          `Le total des échéances (${sumTtc.toFixed(2)} €) ne correspond pas au montant de l'intervention (${targetTtc.toFixed(2)} €). Veuillez ajuster l'échéancier.`,
          "error"
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      if (onSaveIntervention) {
        const finalIsTrsh = overrides?.isTrsh !== undefined ? overrides.isTrsh : isTrsh;
        const finalBeneficiaireId = overrides?.beneficiaireId !== undefined ? overrides.beneficiaireId : (beneficiaireId || null);
        const finalVendeurId = overrides?.vendeurId !== undefined ? overrides.vendeurId : (vendeurId || null);
        const finalTechnicienId = technicienId || null;
        const finalAbonnementsList = overrides?.abonnements || abonnementsList;
        const finalTicketsList = overrides?.tickets || ticketsList;
        const finalMagicInterventionsList = overrides?.magicInterventions || magicInterventionsList;
        const cleanHeaderInvoice = (numeroFacture && numeroFacture.trim() !== "F-") ? numeroFacture.trim() : null;
        let finalInstallments = (paymentInstallments || []).map(i => ({ ...i }));

        // Ensure that if initialDateDuBon had matching installments and dateDuBon was changed, they are shifted
        // ONLY when the user has not explicitly edited the installments in this session
        if (!hasUserEditedInstallments.current && initialDateDuBon && dateDuBon) {
          const initDay = initialDateDuBon.slice(0, 10);
          const currentDay = dateDuBon.slice(0, 10);
          if (initDay && currentDay && initDay !== currentDay) {
            finalInstallments = finalInstallments.map(inst => {
              const instDay = inst.date_paiement ? inst.date_paiement.slice(0, 10) : "";
              if (instDay === initDay) {
                const timePart = inst.date_paiement && inst.date_paiement.length >= 16
                  ? inst.date_paiement.slice(10)
                  : (dateDuBon.length >= 16 ? dateDuBon.slice(10) : "T00:00:00.000Z");
                return {
                  ...inst,
                  date_paiement: `${currentDay}${timePart}`
                };
              }
              return inst;
            });
          }
        }
        if (cleanHeaderInvoice) {
          if (finalInstallments.length === 0) {
            finalInstallments = [{
              date_paiement: dateDuBon || new Date().toISOString(),
              montant_ttc: isZeroTva ? totals.totalHT : totals.totalTTC,
              montant_ht: totals.totalHT,
              statut: isPaye ? "paye" : "en_attente",
              notes: "Échéance 1/1",
              numero_facture: cleanHeaderInvoice
            }];
          } else if (finalInstallments.length === 1 && (!finalInstallments[0].numero_facture || finalInstallments[0].numero_facture.trim() === "F-")) {
            finalInstallments[0].numero_facture = cleanHeaderInvoice;
          }
        }

        await onSaveIntervention({
          interventionId: interventionId || undefined,
          client_id: currentClient?.id || "",
          vendeur_id: finalVendeurId,
          beneficiaire_id: finalBeneficiaireId,
          technicien_id: finalTechnicienId,
          date_du_bon: dateDuBon,
          date_retour_estimee: (isTermine && dateRetrait) ? dateRetrait : (dateRetourEstimee || null),
          numero_facture: (() => {
            const activeInvoices = (finalInstallments || [])
              .map(i => i.numero_facture)
              .filter((n): n is string => Boolean(n && n.trim() && n.trim() !== "F-"));
            if (activeInvoices.length > 0) return activeInvoices.join(", ");
            return cleanHeaderInvoice;
          })(),
          is_trsh: finalIsTrsh,
          is_termine: isTermine,
          is_sans_tva: isSansTva,
          is_paye: isPaye,
          alignement_global: isAllAligned,
          notes: diagnosticInft || notes || null,
          is_urgent: !!isUrgent,
          chargeur: !!chargeur,
          prediagnostic_client: prediagnosticClient || null,
          diagnostic_inft: diagnosticInft || null,
          devis_envoye: !!devisEnvoye,
          numero_devis: numeroDevis.trim() || null,
          signature_depot: signatureDepot || null,
          signataire_depot: signataireDepot.trim() || null,
          date_depot: dateDepot || null,
          signature_retrait: signatureRetrait || null,
          signataire_retrait: signataireRetrait.trim() || null,
          date_retrait: isTermine ? (dateRetrait || dateRetourEstimee || new Date().toISOString()) : (signatureRetrait ? (dateRetrait || new Date().toISOString()) : null),
          assignedMaterials,
          prestationsList,
          produitsList,
          ventesAbonnementsList,
          abonnementsList: finalAbonnementsList,
          ticketsList: finalTicketsList,
          partenairesList,
          magicInterventionsList: finalMagicInterventionsList,
          tasksList,
          unlinkedTicketIds,
          deletedTicketIds,
          unlinkedAboIds,
          deletedAboIds,
          unlinkedMagicInterventionIds,
          deletedMagicInterventionIds,
          totalHT: totals.totalHT,
          totalTTC: isZeroTva ? totals.totalHT : totals.totalTTC,
          paymentInstallments: finalInstallments,
          recurrenceConfig: recurrenceEnabled ? {
            enabled: true,
            frequencyType,
            customDaysInterval,
            endDate: recurrenceEndDate
          } : null
        });
      }
    } catch (err: any) {
      console.error("Error saving intervention:", err);
      showToast("Erreur lors de l'enregistrement : " + (err.message || err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  // Initial Snapshot for Dirty Tracking
  const initialSnapshotRef = useRef<string | null>(null);

  useEffect(() => {
    const snap = JSON.stringify({
      client_id: client?.id || "",
      vendeur_id: initialVendeurId || "",
      beneficiaire_id: initialBeneficiaireId || "",
      technicien_id: initialTechnicienId || "",
      date_du_bon: initialDateDuBon || "",
      date_retour_estimee: initialDateRetourEstimee || "",
      numero_facture: initialNumeroFacture || "",
      is_trsh: !!initialIsTrsh,
      is_termine: !!initialIsTermine || !!initialDateRetrait,
      is_sans_tva: !!initialIsSansTva,
      is_paye: !!initialIsPaye,
      is_urgent: !!initialIsUrgent,
      chargeur: !!initialChargeur,
      prediagnostic_client: initialPrediagnosticClient || "",
      diagnostic_inft: initialDiagnosticInft || initialNotes || "",
      devis_envoye: !!initialDevisEnvoye,
      numero_devis: initialNumeroDevis || "",
      signature_depot: initialSignatureDepot || null,
      signataire_depot: initialSignataireDepot || "",
      date_depot: initialDateDepot || null,
      signature_retrait: initialSignatureRetrait || null,
      signataire_retrait: initialSignataireRetrait || "",
      date_retrait: initialDateRetrait || null,
      assignedMaterials: (assignedMaterials || []).map(m => m.id),
      prestationsList: (initialPrestationsList || []).map(p => ({ nom: p.nom, prix: p.prix_ht, h: p.quantite_heures, off: p.is_offert, al: p.is_aligned, rem: p.remise })),
      produitsList: (produitsList || []).map(p => ({ nom: p.nom_produit, prix: p.prix_unitaire, q: p.quantite, off: p.is_offert, al: p.is_aligned, rem: p.remise })),
      ventesAbonnementsList: (ventesAbonnementsList || []).map(av => ({ nom: av.nom_abonnement, prix: av.prix_unitaire, q: av.quantite, freq: av.frequence, db: av.date_debut, df: av.date_fin, off: av.is_offert, al: av.is_aligned, rem: av.remise })),
      abonnementsList: (abonnementsList || []).map(a => ({ nom: a.nom_abonnement, pack: a.pack_id, off: a.is_offert, al: a.is_aligned, rem: a.remise })),
      ticketsList: (ticketsList || []).map(t => ({ nom: t.nom, min: t.minutes, off: t.is_offert, al: t.is_aligned, rem: t.remise })),
      partenairesList: (partenairesList || []).map(pt => ({ nom: pt.prestataire_nom, cout: pt.cout, off: pt.is_offert, al: pt.is_aligned, rem: pt.remise })),
      tasksList: (props.initialTasksList || []).map(t => ({ nom: t.nom, is_completed: t.is_completed }))
    });
    initialSnapshotRef.current = snap;
  }, [interventionId]);

  useEffect(() => {
    if (!initialSnapshotRef.current) return;
    const currentSnap = JSON.stringify({
      client_id: (localClient || client)?.id || "",
      vendeur_id: vendeurId || "",
      beneficiaire_id: beneficiaireId || "",
      technicien_id: technicienId || "",
      date_du_bon: dateDuBon || "",
      date_retour_estimee: dateRetourEstimee || "",
      numero_facture: numeroFacture || "",
      is_trsh: !!isTrsh,
      is_termine: !!isTermine,
      is_sans_tva: !!isSansTva,
      is_paye: !!isPaye,
      is_urgent: !!isUrgent,
      chargeur: !!chargeur,
      prediagnostic_client: prediagnosticClient || "",
      diagnostic_inft: diagnosticInft || notes || "",
      devis_envoye: !!devisEnvoye,
      numero_devis: numeroDevis || "",
      signature_depot: signatureDepot || null,
      signataire_depot: signataireDepot || "",
      date_depot: dateDepot || null,
      signature_retrait: signatureRetrait || null,
      signataire_retrait: signataireRetrait || "",
      date_retrait: dateRetrait || null,
      assignedMaterials: (assignedMaterials || []).map(m => m.id),
      prestationsList: (prestationsList || []).map(p => ({ nom: p.nom, prix: p.prix_ht, h: p.quantite_heures, off: p.is_offert, al: p.is_aligned, rem: p.remise })),
      produitsList: (produitsList || []).map(p => ({ nom: p.nom_produit, prix: p.prix_unitaire, q: p.quantite, off: p.is_offert, al: p.is_aligned, rem: p.remise })),
      ventesAbonnementsList: (ventesAbonnementsList || []).map(av => ({ nom: av.nom_abonnement, prix: av.prix_unitaire, q: av.quantite, freq: av.frequence, db: av.date_debut, df: av.date_fin, off: av.is_offert, al: av.is_aligned, rem: av.remise })),
      abonnementsList: (abonnementsList || []).map(a => ({ nom: a.nom_abonnement, pack: a.pack_id, off: a.is_offert, al: a.is_aligned, rem: a.remise })),
      ticketsList: (ticketsList || []).map(t => ({ nom: t.nom, min: t.minutes, off: t.is_offert, al: t.is_aligned, rem: t.remise })),
      partenairesList: (partenairesList || []).map(pt => ({ nom: pt.prestataire_nom, cout: pt.cout, off: pt.is_offert, al: pt.is_aligned, rem: pt.remise })),
      tasksList: (tasksList || []).map(t => ({ nom: t.nom, is_completed: t.is_completed }))
    });
    const isDirty = currentSnap !== initialSnapshotRef.current;
    if (onDirtyChange) {
      onDirtyChange(isDirty);
    }
  }, [
    localClient, client, vendeurId, beneficiaireId, technicienId, dateDuBon, dateRetourEstimee, numeroFacture,
    isTrsh, isSansTva, isPaye, isUrgent, chargeur, prediagnosticClient, diagnosticInft, notes,
    devisEnvoye, numeroDevis, signatureDepot, signataireDepot, dateDepot, signatureRetrait,
    signataireRetrait, dateRetrait, assignedMaterials, prestationsList, produitsList, ventesAbonnementsList, abonnementsList,
    ticketsList, partenairesList, tasksList, onDirtyChange
  ]);

  useEffect(() => {
    if (onRegisterSaveRef) {
      onRegisterSaveRef(handleSave);
    }
  }, [handleSave, onRegisterSaveRef]);

  return (
    <div className="min-h-full flex flex-col justify-between space-y-6 animate-in fade-in duration-300 relative">
      <div className="flex-1 space-y-6">
        {/* 0. REALTIME ENTITY LOCK WARNING BANNER */}
        <LockWarningBanner
          isLocked={isLockedByOther}
          lockedByEmail={lockedByEmail}
          entityLabel="Cette intervention (ou un ticket / antivirus rattaché)"
        />

      {/* 1. TOP CLIENT & HEADER BAR */}
      <div className={`relative ${isChangingClient ? "z-[60]" : "z-10"} bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl transition-all duration-300`}>
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0d1117]/60 rounded-2xl">
          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop: Section Title + Client Pill */}
            <h3 className="hidden sm:flex font-bold text-white text-sm items-center gap-2">
              <Users className="w-4 h-4 text-blue-400" />
              <span>Client & Appareil :</span>
            </h3>

            {activeClient && (() => {
              const clientFullName = [activeClient.nom?.toUpperCase(), activeClient.prenom].filter(Boolean).join(" ");
              const clientDisplayName = activeClient.societe
                ? (clientFullName ? `${activeClient.societe} (${clientFullName})` : activeClient.societe)
                : (clientFullName || "Client sans nom");

              return (
                <button
                  type="button"
                  onClick={() => setIsClientDetailsModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-blue-950/80 hover:bg-blue-900 text-blue-300 hover:text-white border border-blue-800 hover:border-blue-500 transition-all cursor-pointer shadow-sm group"
                  title={`Ouvrir la fiche de ${clientDisplayName}`}
                >
                  <User className="w-3.5 h-3.5 text-blue-400 group-hover:text-blue-300" />
                  <span>{clientDisplayName}</span>
                  <ExternalLink className="w-3 h-3 text-blue-400/80 group-hover:text-white ml-0.5" />
                </button>
              );
            })()}

            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setIsChangingClient(prev => !prev);
                  if (!isChangingClient) {
                    setTimeout(() => clientInputRef.current?.focus(), 100);
                  }
                }}
                className="text-xs font-bold px-2 py-0.5 rounded-lg bg-[#161b22] border border-[#30363d] hover:border-blue-500 hover:text-white text-blue-400 transition-all flex items-center gap-1 cursor-pointer"
                title="Changer de client pour cette intervention"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>{isChangingClient ? "Fermer" : "Changer"}</span>
              </button>
            )}

            {/* Matériel Badge (Mobile & Desktop) - Clickable Link to Material Page */}
            {assignedMaterials.length > 0 ? (
              assignedMaterials[0].id ? (
                <Link
                  href={`/materiel/${assignedMaterials[0].id}`}
                  className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-950/60 hover:bg-blue-900 text-blue-400 hover:text-white border border-blue-800/60 hover:border-blue-500 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  title="Voir la fiche détaillée de cet appareil"
                >
                  <Laptop className="w-3.5 h-3.5" />
                  {assignedMaterials.length === 1 ? (assignedMaterials[0].reference || "1 appareil") : `${assignedMaterials.length} appareils`}
                </Link>
              ) : (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-950/60 text-blue-400 border border-blue-800/60 flex items-center gap-1.5">
                  <Laptop className="w-3.5 h-3.5" />
                  {assignedMaterials.length === 1 ? (assignedMaterials[0].reference || "1 appareil") : `${assignedMaterials.length} appareils`}
                </span>
              )
            ) : (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-950/50 text-amber-400 border border-amber-800/60 flex items-center gap-1.5">
                <AlertTriangle className="w-3 h-3" />
                Aucun appareil lié
              </span>
            )}

            {/* Bénéficiaire Badge */}
            {selectedBeneficiaryTech ? (
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 shadow-sm ${
                  isBeneficiaryAutoAE
                    ? "bg-amber-950/70 text-amber-300 border-amber-600/80"
                    : "bg-indigo-950/70 text-indigo-300 border-indigo-700/80"
                }`}
                title={`Bénéficiaire : ${[selectedBeneficiaryTech.nom?.toUpperCase(), selectedBeneficiaryTech.prenom].filter(Boolean).join(" ")} ${isBeneficiaryAutoAE ? "(Auto-Entrepreneur)" : ""}`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{[selectedBeneficiaryTech.nom?.toUpperCase(), selectedBeneficiaryTech.prenom].filter(Boolean).join(" ")}</span>
                {isBeneficiaryAutoAE && (
                  <span className="text-[9px] bg-amber-900 text-amber-200 border border-amber-700/80 px-1.5 py-0.2 rounded font-mono font-bold">
                    AE
                  </span>
                )}
              </span>
            ) : (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#21262d] text-[#8b949e] border border-[#30363d] flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Sans bénéficiaire</span>
              </span>
            )}
            {/* Live Client Magic Time Credit Badge */}
            {clientMagicTimeBalance && (
              <div
                className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 shadow-sm transition-all ${
                  clientMagicTimeBalance.remainingMinutes > 15
                    ? "bg-purple-950/70 border-purple-700/80 text-purple-300 shadow-purple-950/40"
                    : clientMagicTimeBalance.remainingMinutes >= 0
                    ? "bg-amber-950/70 border-amber-700/80 text-amber-300"
                    : "bg-rose-950/80 border-rose-600 text-rose-300 animate-pulse"
                }`}
                title={`Solde Télémaintenance Magic : ${formatTimeDisplay(clientMagicTimeBalance.remainingMinutes)} (Total acheté: ${clientMagicTimeBalance.totalCreditedMinutes} min | Consommé: ${clientMagicTimeBalance.totalConsumedMinutes} min)`}
              >
                <Clock className="w-3.5 h-3.5 text-purple-400" />
                <span>{formatTimeDisplay(clientMagicTimeBalance.remainingMinutes)}</span>
                {clientMagicTimeBalance.formDelta !== 0 && (
                  <span className="text-[10px] font-normal opacity-80 pl-1 border-l border-current">
                    ({clientMagicTimeBalance.formDelta > 0 ? `+${clientMagicTimeBalance.formDelta}m` : `${clientMagicTimeBalance.formDelta}m`})
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!readOnly && interventionId && (
              <LockTimerBadge
                subscribeCountdown={subscribeCountdown}
                isLockedByOther={isLockedByOther}
                lockedByEmail={lockedByEmail}
              />
            )}
            {isUrgent && (
              <span className="text-xs font-bold text-red-400 bg-red-950/80 border border-red-700 px-2.5 py-1 rounded-xl flex items-center gap-1.5 shadow-sm animate-pulse">
                <AlertCircle className="w-3.5 h-3.5" /> Urgent
              </span>
            )}
            {chargeur && (
              <span className="text-xs font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-700 px-2.5 py-1 rounded-xl flex items-center gap-1.5 shadow-sm">
                <Tag className="w-3.5 h-3.5" /> Chargeur
              </span>
            )}
            {devisEnvoye && (
              <span className="text-xs font-bold text-blue-400 bg-blue-950/80 border border-blue-700 px-2.5 py-1 rounded-xl flex items-center gap-1.5 shadow-sm font-mono">
                <FileText className="w-3.5 h-3.5" /> {numeroDevis ? `Devis ${numeroDevis}` : "Devis"}
              </span>
            )}

            {/* Clickable Shortcut TRSH */}
            {!readOnly && (
              <button
                type="button"
                onClick={() => setIsTrsh(prev => !prev)}
                className={`text-xs font-bold px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  isTrsh
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-black border-amber-400 font-extrabold shadow-[0_0_12px_rgba(245,158,11,0.4)]"
                    : "bg-[#161b22] text-[#8b949e] hover:text-amber-300 border-[#30363d] hover:border-amber-500/60"
                }`}
                title={isTrsh ? "Mode TRSH Actif (Cliquez pour désactiver)" : "Activer le mode TRSH"}
              >
                <span>TRSH</span>
                {isTrsh && <Check className="w-3 h-3 text-black stroke-[3]" />}
              </button>
            )}

            {/* Clickable Payment Status Shortcut */}
            {!readOnly ? (
              <button
                type="button"
                onClick={() => {
                  hasUserEditedInstallments.current = true;
                  const nextPaye = !isPaye;
                  setIsPaye(nextPaye);
                  setPaymentInstallments(prev => {
                    if (prev.length === 0) return prev;
                    return prev.map(inst => ({
                      ...inst,
                      statut: nextPaye ? ("paye" as const) : ("en_attente" as const),
                      date_paiement: inst.date_paiement || new Date().toISOString()
                    }));
                  });
                }}
                className={`text-xs font-bold px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  isPaye
                    ? "bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 hover:text-white border-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                    : "bg-rose-950/70 hover:bg-rose-900 text-rose-300 hover:text-white border-rose-600 shadow-[0_0_10px_rgba(244,63,94,0.3)]"
                }`}
                title={isPaye ? "Statut : Payé (Cliquez pour marquer Non Payé)" : "Statut : Non Payé (Cliquez pour marquer Payé)"}
              >
                {isPaye ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-400" />}
                <span>{isPaye ? "Payé" : "Non payé"}</span>
              </button>
            ) : (
              <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border flex items-center gap-1.5 shadow-sm ${
                isPaye
                  ? "text-emerald-400 bg-emerald-950/50 border-emerald-700"
                  : "text-rose-400 bg-rose-950/60 border border-rose-600"
              }`}>
                {isPaye ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                <span>{isPaye ? "Payé" : "Non payé"}</span>
              </span>
            )}

            {/* Clickable Terminé Status Shortcut */}
            {!readOnly ? (
              <button
                type="button"
                onClick={handleToggleTermineInEditor}
                className={`text-xs font-bold px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  isTermine
                    ? "bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 hover:text-white border-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                    : "bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white border-[#30363d]"
                }`}
                title={isTermine ? "Statut : Terminé (Cliquez pour repasser En cours)" : "Statut : En cours (Cliquez pour marquer Terminé)"}
              >
                {isTermine ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5 text-gray-400" />}
                <span>{isTermine ? "Terminé" : "En cours"}</span>
              </button>
            ) : (
              <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border flex items-center gap-1.5 shadow-sm ${
                isTermine
                  ? "text-emerald-400 bg-emerald-950/50 border-emerald-700"
                  : "text-gray-400 bg-[#21262d] border-[#30363d]"
              }`}>
                {isTermine ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{isTermine ? "Terminé" : "En cours"}</span>
              </span>
            )}

            {/* Button 1: Détails */}
            <button
              type="button"
              onClick={() => setIsDetailsExpanded(prev => !prev)}
              className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                isDetailsExpanded
                  ? "bg-blue-600/30 text-blue-200 border-blue-500/60"
                  : "bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white border-[#30363d]"
              }`}
              title={isDetailsExpanded ? "Masquer les détails" : "Afficher les détails administratifs & appareil"}
            >
              <FileText className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline">{isDetailsExpanded ? "Masquer détails" : "Détails"}</span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isDetailsExpanded ? "rotate-180 text-blue-400" : ""}`} />
            </button>

            {/* Button 2: Détails Pro */}
            <button
              type="button"
              onClick={() => setIsProDetailsExpanded(prev => !prev)}
              className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                isProDetailsExpanded
                  ? "bg-indigo-600/30 text-indigo-200 border-indigo-500/60"
                  : "bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white border-[#30363d]"
              }`}
              title={isProDetailsExpanded ? "Masquer les détails pro" : "Afficher les détails pro (diagnostics, urgence, devis, signatures)"}
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">{isProDetailsExpanded ? "Masquer détails pro" : "Détails Pro"}</span>
              {(isUrgent || chargeur || devisEnvoye || signatureDepot || signatureRetrait) && (
                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              )}
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isProDetailsExpanded ? "rotate-180 text-indigo-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* CLIENT CHANGE SEARCH BAR */}
        {isChangingClient && !readOnly && (
          <div className="p-4 border-t border-[#30363d] bg-[#0d1117] rounded-b-2xl space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-blue-400 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" />
                <span>Rechercher un nouveau client (5 premiers résultats)</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setIsChangingClient(false);
                  setClientSearchQuery("");
                }}
                className="p-1 text-[#8b949e] hover:text-white rounded hover:bg-[#161b22] transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-[#8b949e]" />
              <input
                ref={clientInputRef}
                type="text"
                placeholder="Taper un nom, prénom, société, email, téléphone..."
                value={clientSearchQuery}
                onChange={e => {
                  setClientSearchQuery(e.target.value);
                  setSelectedClientIndex(0);
                }}
                onKeyDown={handleClientKeyDown}
                className="w-full pl-9 pr-9 py-2.5 bg-[#161b22] border border-[#30363d] rounded-xl text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 font-medium transition-all"
              />
              {clientSearchQuery && (
                <button
                  type="button"
                  onClick={() => setClientSearchQuery("")}
                  className="absolute right-2.5 top-2.5 p-1 text-[#8b949e] hover:text-white rounded-lg cursor-pointer transition-colors"
                  title="Effacer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {filteredClients.length > 0 ? (
              <div className="bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl overflow-hidden divide-y divide-[#30363d]/40 mt-2">
                {filteredClients.map((c, idx) => {
                  const isSelected = idx === selectedClientIndex;
                  const matchInfo = clientSearchQuery.trim() ? matchClientWithPriority(c, clientSearchQuery) : null;
                  const clientFullName = [c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ");
                  const mainName = c.societe
                    ? (clientFullName ? `${c.societe} (${clientFullName})` : c.societe)
                    : (clientFullName || "Client sans nom");

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectClient(c)}
                      onMouseEnter={() => setSelectedClientIndex(idx)}
                      className={`w-full text-left px-4 py-2.5 transition-all flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? "bg-blue-600 text-white font-bold ring-1 ring-blue-400"
                          : "hover:bg-blue-600/30 text-gray-200"
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-xs flex items-center gap-2 flex-wrap">
                          <span>{mainName}</span>
                          {c.id === client?.id && (
                            <span className="text-[9px] bg-blue-950 text-blue-300 border border-blue-700 px-1.5 py-0.2 rounded">Actuel</span>
                          )}
                          {matchInfo?.priority === 2 && matchInfo.matchedTag && (
                            <span className="text-[9px] bg-blue-950/80 text-blue-300 border border-blue-700/60 px-1.5 py-0.2 rounded font-normal flex items-center gap-1">
                              <Tag className="w-2.5 h-2.5" />
                              Lié : {matchInfo.matchedTag}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] opacity-75 truncate max-w-sm">
                          {c.email || ((c as any).telephones_client?.[0]?.numero) || "Aucun contact"} {c.adresse ? `• ${c.adresse}` : ""}
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-[10px] bg-blue-900/90 text-blue-200 border border-blue-400 px-2 py-0.5 rounded font-mono font-bold shrink-0">
                          ↵ Entrée
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 text-center text-xs text-[#8b949e] italic bg-[#161b22] rounded-xl border border-[#30363d]">
                Aucun client trouvé pour "{clientSearchQuery}".
              </div>
            )}
          </div>
        )}

        {/* 1. DÉPLIANT STANDARD : DÉTAILS */}
        {isDetailsExpanded && (
          <div className="p-5 border-t border-[#30363d] bg-[#161b22] rounded-b-2xl space-y-5 animate-in fade-in duration-200">
            
            {/* LIGNE 1 : PARAMÈTRES ADMINISTRATIFS & FACTURATION */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" />
                <span>Paramètres administratifs & Facturation</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
                {/* Vendeur */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    <TechnicianRoleHint role="vendeur" showInlineIcon>Vendeur</TechnicianRoleHint>
                  </label>
                  {readOnly ? (
                    <div className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white font-medium">
                      {(() => {
                        const tech = techniciens.find(t => t.id === vendeurId);
                        return tech ? (tech.prenom || tech.nom) : <span className="text-[#8b949e] italic">Non assigné</span>;
                      })()}
                    </div>
                  ) : (
                    <select
                      value={vendeurId}
                      onChange={e => {
                        const newId = e.target.value;
                        setVendeurId(newId);
                        if (props.onVendeurIdChange) {
                          props.onVendeurIdChange(newId);
                        }
                      }}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="">Sélectionner un vendeur...</option>
                      {techniciens.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.prenom || t.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Bénéficiaire */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    <TechnicianRoleHint role="beneficiaire" showInlineIcon>Bénéficiaire</TechnicianRoleHint>
                  </label>
                  {readOnly ? (
                    <div className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white font-medium flex items-center justify-between">
                      <span>
                        {(() => {
                          const tech = techniciens.find(t => t.id === beneficiaireId);
                          return tech ? (tech.prenom || tech.nom) : <span className="text-[#8b949e] italic">Non assigné</span>;
                        })()}
                      </span>
                      {isBeneficiaryAutoAE && (
                        <span className="text-[10px] bg-amber-950 text-amber-400 border border-amber-800 px-1.5 py-0.5 rounded font-mono font-bold">
                          AE
                        </span>
                      )}
                    </div>
                  ) : (
                    <select
                      value={beneficiaireId}
                      onChange={e => {
                        const newId = e.target.value;
                        const prevTech = techniciens.find(t => t.id === beneficiaireId);
                        const newTech = techniciens.find(t => t.id === newId);
                        const prevIsAE = !!prevTech?.is_auto_entrepreneur;
                        const newIsAE = !!newTech?.is_auto_entrepreneur;

                        setBeneficiaireId(newId);
                        if (props.onBeneficiaireIdChange) {
                          props.onBeneficiaireIdChange(newId);
                        }

                        if (!prevIsAE && newIsAE) {
                          handleToggleMasterAlignment(true);
                        } else if (prevIsAE && !newIsAE) {
                          handleToggleMasterAlignment(false);
                        }
                      }}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="">Sélectionner un bénéficiaire...</option>
                      {techniciens.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.prenom || t.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Technicien (Exécutant) */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    <TechnicianRoleHint role="technicien" showInlineIcon>Technicien</TechnicianRoleHint>
                  </label>
                  {readOnly ? (
                    <div className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white font-medium">
                      {(() => {
                        const tech = techniciens.find(t => t.id === technicienId);
                        return tech ? (tech.prenom || tech.nom) : <span className="text-[#8b949e] italic">Non assigné</span>;
                      })()}
                    </div>
                  ) : (
                    <select
                      value={technicienId}
                      onChange={e => {
                        const newId = e.target.value;
                        setTechnicienId(newId);
                        if (props.onTechnicienIdChange) {
                          props.onTechnicienIdChange(newId);
                        }
                      }}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-medium"
                    >
                      <option value="">Sélectionner un technicien...</option>
                      {techniciens.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.prenom || t.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Date début */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">Debut</label>
                  <CustomDatePicker
                    value={dateDuBon}
                    onChange={handleDateDuBonChange}
                    showTime={true}
                    readOnly={readOnly}
                    placeholder="Sélectionner la date et l'heure..."
                  />
                </div>

                {/* Date retour estimée / Date de fin */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                    {isTermine || dateRetrait ? "Fin" : "Date de Retour Estimée"}
                  </label>
                  <CustomDatePicker
                    value={isTermine && dateRetrait ? dateRetrait : dateRetourEstimee}
                    onChange={(val) => {
                      setDateRetourEstimee(val);
                      if (isTermine) setDateRetrait(val);
                    }}
                    readOnly={readOnly}
                    placeholder={isTermine ? "Fin..." : "Sélectionner la date..."}
                    align="right"
                    showTime={true}
                  />
                </div>

                {/* Échelonnage & Facturation (Raccourci vers le tiroir d'échéances) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#8b949e]">Échelonnage</label>
                    <button
                      type="button"
                      onClick={() => setIsPaymentDrawerOpen(true)}
                      className="text-[10px] text-blue-400 hover:text-blue-300 hover:underline font-semibold cursor-pointer"
                    >
                      {readOnly ? "Voir" : "Gérer"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPaymentDrawerOpen(true)}
                    className="w-full bg-[#0d1117] border border-[#30363d] hover:border-blue-500/80 hover:bg-[#161b22] rounded-xl px-3 py-2 text-xs text-left flex items-center justify-between gap-2 transition-all cursor-pointer group shadow-sm hover:shadow-[0_0_15px_rgba(59,130,246,0.15)]"
                    title="Ouvrir l'échelonnage et la gestion des factures"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0 group-hover:bg-blue-500/20 transition-colors">
                        <CreditCard className="w-3.5 h-3.5 text-blue-400" />
                      </div>
                      <div className="truncate flex flex-col min-w-0">
                        <span className="font-semibold text-white group-hover:text-blue-300 transition-colors text-xs truncate">
                          {paymentInstallments.length > 1
                            ? `${paymentInstallments.length} échéances`
                            : "1 échéance"}
                        </span>
                        {(() => {
                          const activeInvoices = paymentInstallments
                            .map(i => i.numero_facture)
                            .filter((n): n is string => Boolean(n && n.trim() && n.trim() !== "F-"));
                          if (activeInvoices.length > 0) {
                            return (
                              <span className="text-[10px] text-cyan-400 font-mono truncate">
                                {activeInvoices.join(", ")}
                              </span>
                            );
                          }
                          return (
                            <span className="text-[10px] text-[#8b949e] truncate">
                              Gérer les échéances
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] bg-blue-950/80 text-blue-300 border border-blue-800/80 px-1.5 py-0.5 rounded font-mono font-bold">
                        {paymentInstallments.length > 1 ? `${paymentInstallments.length}x` : "1x"}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8b949e] group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* LIGNE 2 : OPTIONS FISCALES & ALIGNEMENT */}
            <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-2xl flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs font-bold text-amber-400 bg-amber-950/30 border border-amber-800 px-3 py-1.5 rounded-xl cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isTrsh}
                  onChange={e => setIsTrsh(e.target.checked)}
                  className="rounded bg-[#0d1117] border-[#30363d] text-amber-500 focus:ring-0"
                />
                TRSH
              </label>

              {!isTrsh && !isBeneficiaryAutoAE && (
                <label
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer select-none transition-all ${
                    isSansTva
                      ? "text-teal-300 bg-teal-950/60 border border-teal-600 shadow-[0_0_8px_rgba(20,184,166,0.3)]"
                      : "text-[#8b949e] bg-[#161b22] border border-[#30363d] hover:text-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={isSansTva}
                    onChange={e => setIsSansTva(e.target.checked)}
                    className="rounded bg-[#0d1117] border-[#30363d] text-teal-500 focus:ring-0"
                  />
                  <span>Sans TVA (Exonération 0%)</span>
                </label>
              )}

              {!isTrsh && isBeneficiaryAutoAE && (
                <label className="flex items-center gap-1.5 text-xs font-bold text-amber-400 bg-amber-950/40 border border-amber-600 px-3 py-1.5 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={isAllAligned}
                    onChange={e => handleToggleMasterAlignment(e.target.checked)}
                    className="rounded bg-[#0d1117] border-[#30363d] text-amber-500 focus:ring-0"
                  />
                  <span>Aligné prix entreprise</span>
                </label>
              )}
            </div>

            {/* LIGNE 3 : APPAREIL(S) DE L'INTERVENTION */}
            <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-400">
                  <Laptop className="w-4 h-4" />
                  <span>Appareil(s) de l'Intervention ({assignedMaterials.length})</span>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateMatInitialRef("");
                      setIsCreateMatModalOpen(true);
                    }}
                    className="px-2.5 py-1 bg-blue-600/30 hover:bg-blue-600 text-blue-300 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all border border-blue-500/40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouvel appareil</span>
                  </button>
                )}
              </div>

              {assignedMaterials.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {assignedMaterials.map((mat, idx) => (
                    <div
                      key={mat.id || `mat-${idx}`}
                      onClick={() => !readOnly && setEditingMaterialIdx(idx)}
                      className="bg-[#161b22] border border-blue-800/40 hover:border-blue-500/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-all shadow-sm cursor-pointer group"
                    >
                      <div className="flex items-center gap-2 overflow-hidden">
                        <div className="p-1.5 bg-blue-950/60 border border-blue-800/50 rounded-lg text-blue-400 group-hover:border-blue-500/60 shrink-0">
                          <NetbiosLogo
                            typeOrNetbios={mat.reference}
                            marque={mat.marque}
                            size={14}
                            fallback={<Laptop className="w-3.5 h-3.5" />}
                          />
                        </div>
                        <div className="truncate">
                          <div className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors truncate flex items-center gap-1.5">
                            <span>{mat.reference}</span>
                            {mat.authenticator && (
                              <span className="text-[9px] bg-blue-950 text-blue-300 border border-blue-800 px-1 py-0.2 rounded font-mono">
                                2FA
                              </span>
                            )}
                          </div>
                          {(mat.marque || mat.modele || mat.annee || mat.taille_ecran || mat.emc) && (
                            <div className="text-[10px] text-[#8b949e] truncate">
                              {[mat.marque, mat.annee ? `(${mat.annee})` : null, mat.taille_ecran ? `${mat.taille_ecran}` : null, mat.modele, mat.emc ? `EMC ${mat.emc}` : null].filter(Boolean).join(" ")}
                            </div>
                          )}
                        </div>
                      </div>

                      {!readOnly && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingMaterialIdx(idx);
                            }}
                            className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-600/30 rounded-lg transition-all cursor-pointer"
                            title="Modifier la fiche appareil (Sauvegarde directe BDD)"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAssignedMaterials(prev => prev.filter((_, i) => i !== idx));
                              showToast("Appareil retiré de l'intervention.", "info");
                            }}
                            className="p-1.5 text-red-400 hover:text-white hover:bg-red-950/40 rounded-lg transition-all cursor-pointer"
                            title="Détacher cet appareil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 text-center text-xs text-[#8b949e] italic bg-[#161b22] rounded-xl border border-[#30363d]">
                  Aucun appareil rattaché pour l'instant. Vous pouvez en créer un rapidement.
                </div>
              )}
            </div>

            {/* LIGNE 4 : RÉPÉTITION / RÉCURRENCE */}
            {!readOnly && (
              <div className="bg-[#0d1117] border border-[#30363d] p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={recurrenceEnabled}
                      onChange={(e) => {
                        setRecurrenceEnabled(e.target.checked);
                        if (e.target.checked) setIsRecurrenceExpanded(true);
                      }}
                      className="rounded bg-[#161b22] border-[#30363d] text-purple-500 focus:ring-purple-500/30 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                      <Repeat className="w-4 h-4 text-purple-400" />
                      Répéter cette intervention (Récurrence automatique)
                    </span>
                  </label>

                  {recurrenceEnabled && (
                    <button
                      type="button"
                      onClick={() => setIsRecurrenceExpanded(!isRecurrenceExpanded)}
                      className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>{isRecurrenceExpanded ? "Masquer options" : "Afficher options"}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isRecurrenceExpanded ? "rotate-180 text-purple-400" : ""}`} />
                    </button>
                  )}
                </div>

                {recurrenceEnabled && isRecurrenceExpanded && (
                  <div className="p-4 bg-[#161b22] border border-purple-500/30 rounded-2xl space-y-4 animate-in fade-in duration-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Fréquence de répétition</label>
                        <select
                          value={frequencyType}
                          onChange={(e) => setFrequencyType(e.target.value as RecurrenceFrequencyType)}
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-medium"
                        >
                          <option value="day_of_week">{recurrenceFrequencyLabels.dayOfWeekLabel}</option>
                          <option value="day_of_month">{recurrenceFrequencyLabels.dayOfMonthLabel}</option>
                          <option value="day_of_year">{recurrenceFrequencyLabels.dayOfYearLabel}</option>
                          <option value="daily">{recurrenceFrequencyLabels.dailyLabel}</option>
                          <option value="custom_days">{recurrenceFrequencyLabels.customDaysLabel}</option>
                        </select>
                      </div>

                      {frequencyType === "custom_days" && (
                        <div>
                          <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">Intervalle en jours</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={customDaysInterval}
                              onChange={(e) => setCustomDaysInterval(Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-20 bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-bold text-center"
                            />
                            <span className="text-xs text-[#8b949e]">jours entre chaque date</span>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                          Répéter jusqu'au (Date limite) <span className="text-rose-400">*</span>
                        </label>
                        <CustomDatePicker
                          value={recurrenceEndDate}
                          onChange={(newVal) => setRecurrenceEndDate(newVal ? newVal.split("T")[0] : "")}
                          placeholder="Sélectionner la date limite..."
                          showTime={false}
                        />
                      </div>
                    </div>

                    {recurrenceEndDate && (
                      <div className="p-3 bg-purple-950/30 border border-purple-800/50 rounded-xl flex items-center gap-2 text-xs text-purple-300">
                        <Repeat className="w-4 h-4 text-purple-400 shrink-0" />
                        <span>
                          <strong>{generatedRecurringDates.length + 1} interventions</strong> seront créées et liées automatiquement jusqu'au {recurrenceEndDate}.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* 2. DÉPLIANT PRO : DÉTAILS PRO (DIAGNOSTICS, DEVIS, URGENT, SIGNATURES) */}
        {isProDetailsExpanded && (
          <div className="p-4 sm:p-5 border-t border-[#30363d] bg-[#161b22] rounded-b-2xl space-y-4 animate-in fade-in duration-200">
            
            {/* LIGNE 1 : OPTIONS RAPIDES & DEVIS */}
            <div className="p-3.5 sm:p-4 bg-[#0d1117] border border-[#30363d] rounded-2xl">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                {/* Urgent toggle */}
                <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <AlertCircle className={`w-3.5 h-3.5 ${isUrgent ? "text-red-400" : "text-gray-400"}`} />
                    <span>Urgent :</span>
                  </span>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setIsUrgent(prev => !prev)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isUrgent
                        ? "bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]"
                        : "bg-[#21262d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {isUrgent ? "Oui" : "Non"}
                  </button>
                </div>

                {/* Chargeur toggle */}
                <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Tag className={`w-3.5 h-3.5 ${chargeur ? "text-emerald-400" : "text-gray-400"}`} />
                    <span>Chargeur :</span>
                  </span>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setChargeur(prev => !prev)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      chargeur
                        ? "bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]"
                        : "bg-[#21262d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {chargeur ? "Oui" : "Non"}
                  </button>
                </div>

                {/* Devis envoyé & Numéro de devis */}
                <div className="flex items-center gap-2 bg-[#161b22] border border-[#30363d] px-3 py-1.5 rounded-xl flex-wrap">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <FileText className={`w-3.5 h-3.5 ${devisEnvoye ? "text-blue-400" : "text-gray-400"}`} />
                    <span>Devis envoyé :</span>
                  </span>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setDevisEnvoye(prev => !prev)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      devisEnvoye
                        ? "bg-blue-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]"
                        : "bg-[#21262d] text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {devisEnvoye ? "Oui" : "Non"}
                  </button>
                  {devisEnvoye && (
                    <input
                      type="text"
                      disabled={readOnly}
                      value={numeroDevis}
                      onChange={e => setNumeroDevis(e.target.value)}
                      placeholder="N° devis..."
                      className="w-28 bg-[#0d1117] border border-blue-500/50 rounded-lg px-2.5 py-1 text-xs text-white placeholder-gray-500 font-mono font-bold focus:outline-none focus:border-blue-400"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* LIGNE 2 : DIAGNOSTIC & CONSTATATIONS (RESPONSIVE GRID) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* PRÉDIAGNOSTIC CLIENT */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#8b949e] uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  <span>PRÉDIAGNOSTIC CLIENT</span>
                </label>
                {readOnly ? (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-3 text-xs text-white whitespace-pre-wrap min-h-[75px]">
                    {prediagnosticClient || <span className="text-[#8b949e] italic">Aucun prédiagnostic renseigné</span>}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    spellCheck={true}
                    lang="fr"
                    value={prediagnosticClient}
                    onChange={e => setPrediagnosticClient(e.target.value)}
                    placeholder="Prédiagnostic initial et constatations rapides client..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-2xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none leading-relaxed transition-all font-sans"
                  />
                )}
              </div>

              {/* DIAGNOSTIC IFT */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#8b949e] uppercase tracking-wider flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-white">
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span>DIAGNOSTIC IFT</span>
                  </span>
                  <span className="text-[10px] text-amber-400 font-medium">champ principal</span>
                </label>
                {readOnly ? (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-3 text-xs text-white whitespace-pre-wrap min-h-[75px]">
                    {diagnosticInft || notes || <span className="text-[#8b949e] italic">Aucun diagnostic</span>}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    spellCheck={true}
                    lang="fr"
                    value={diagnosticInft}
                    onChange={e => {
                      setDiagnosticInft(e.target.value);
                      setNotes(e.target.value);
                    }}
                    placeholder="Diagnostic technique IFT, motif de prise en charge, observations panne..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-2xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none leading-relaxed transition-all font-sans"
                  />
                )}
              </div>
            </div>

            {/* LIGNE 3 : SIGNATURES (DÉPÔT & RETRAIT) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              
              {/* DÉPÔT - SIGNATURE 1 */}
              <div className="bg-[#0d1117] border border-[#30363d] p-3.5 sm:p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">
                      DÉPÔT - SIGNATURE 1
                    </span>
                    {signatureDepot ? (
                      <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-700 px-2 py-0.5 rounded-full font-bold">
                        Signé {signataireDepot ? `par ${signataireDepot}` : ""}
                      </span>
                    ) : (
                      <span className="text-[10px] bg-[#21262d] text-[#8b949e] px-2 py-0.5 rounded-full">
                        En attente
                      </span>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-2">
                      {signatureDepot && (
                        <button
                          type="button"
                          onClick={() => {
                            setSignatureDepot(null);
                            setSignataireDepot("");
                            setDateDepot(null);
                          }}
                          className="px-2 py-1 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/40 transition-all cursor-pointer border border-rose-800/40"
                        >
                          Effacer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveSignatureModal("depot")}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-lg shadow-indigo-950/50 cursor-pointer"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{signatureDepot ? "Modifier" : "Signer Dépôt"}</span>
                      </button>
                    </div>
                  )}
                </div>

                {signatureDepot ? (
                  <div className="bg-white rounded-xl p-2 border border-[#30363d] flex items-center justify-center">
                    <img src={signatureDepot} alt="Signature Dépôt" className="max-h-16 object-contain" />
                  </div>
                ) : (
                  <div className="p-2.5 bg-[#161b22] border border-[#30363d] rounded-xl text-center text-xs text-[#8b949e] italic">
                    Aucune signature de dépôt enregistrée.
                  </div>
                )}
              </div>

              {/* RETRAIT - SIGNATURE 2 (DATE DE RETRAIT CLIENT) */}
              <div className="bg-[#0d1117] border border-[#30363d] p-3.5 sm:p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-emerald-400 uppercase tracking-wider">
                      RETRAIT - SIGNATURE 2
                    </span>
                    {signatureRetrait ? (
                      <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded-full font-bold">
                        Signé {signataireRetrait ? `par ${signataireRetrait}` : ""}
                      </span>
                    ) : (
                      <span className="text-[10px] bg-[#21262d] text-[#8b949e] px-2 py-0.5 rounded-full">
                        En attente
                      </span>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-2">
                      {signatureRetrait && (
                        <button
                          type="button"
                          onClick={() => {
                            setSignatureRetrait(null);
                            setSignataireRetrait("");
                            setDateRetrait(null);
                            setIsTermine(false);
                            showToast("Signature de retrait effacée et intervention repassée En cours");
                          }}
                          className="px-2 py-1 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/40 transition-all cursor-pointer border border-rose-800/40"
                        >
                          Effacer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveSignatureModal("retrait")}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-950/50 cursor-pointer"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{signatureRetrait ? "Modifier" : "Signer Retrait"}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Date de Fin */}
                <div>
                  <label className="block text-[10px] font-bold text-[#8b949e] uppercase tracking-wider mb-1">
                    FIN
                  </label>
                  <CustomDatePicker
                    value={dateRetrait || ""}
                    onChange={(val) => {
                      setDateRetrait(val);
                      if (val) setDateRetourEstimee(val);
                    }}
                    showTime={true}
                    readOnly={readOnly}
                    placeholder="Sélectionner la date de fin..."
                  />
                </div>

                {signatureRetrait ? (
                  <div className="bg-white rounded-xl p-2 border border-[#30363d] flex items-center justify-center">
                    <img src={signatureRetrait} alt="Signature Retrait" className="max-h-16 object-contain" />
                  </div>
                ) : (
                  <div className="p-2.5 bg-[#161b22] border border-[#30363d] rounded-xl text-center text-xs text-[#8b949e] italic">
                    Aucune signature de retrait enregistrée.
                  </div>
                )}
              </div>

            </div>

          </div>
        )}
      </div>

      {/* 2. ISOLATED UNIVERSAL SEARCH BAR */}
      <UniversalSearchBar
        readOnly={readOnly}
        totalItemsCount={totalItemsCount}
        client={client}
        assignedMaterials={assignedMaterials}
        availableMaterials={availableMaterials}
        availablePrestations={availablePrestations}
        availableProduits={availableProduits}
        availableVentesAbonnements={availableVentesAbonnements}
        availableStatuses={availableStatuses}
        availablePrestataires={availablePrestataires}
        catalogueGroups={catalogueGroups}
        onSelectSuggestion={handleSelectSuggestion}
        onOpenBDFModal={() => {
          setEditingAbonnementIdx(null);
          setSelectedBDFStatusId(undefined);
          setIsBDFModalOpen(true);
        }}
        onOpenLinkTicketModal={() => setIsLinkTicketModalOpen(true)}
        onOpenLinkAbonnementModal={() => setIsLinkAbonnementModalOpen(true)}
        onOpenCreateMagicModal={() => setIsCreateMagicModalOpen(true)}
        onOpenLinkMagicModal={() => setIsLinkMagicModalOpen(true)}
      />

      {/* 3. LIST OF ADDED ELEMENTS (STREAMLINED ACCORDION CARDS WITH HT PRICE ONLY) */}
      {totalItemsCount > 0 && (
        <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200 relative z-10">
          
          <div className="flex items-center justify-between px-1">
            <h4 className="font-extrabold text-white text-sm sm:text-base flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>Éléments Ajoutés ({totalItemsCount})</span>
            </h4>
            <span className="hidden sm:inline text-xs text-[#8b949e]">
              Cliquez pour déplier les tâches
            </span>
          </div>

          {/* 1. CATEGORY: PRODUITS */}
          {produitsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2 px-1">
                <Package className="w-3.5 h-3.5" />
                <span>Produits ({produitsList.length})</span>
              </div>

              <div className="space-y-2">
                {produitsList.map((prod, idx) => {
                  const qty = Math.max(1, prod.quantite || 1);
                  const isOffert = !!prod.is_offert;
                  const rawBase = (prod.base_prix_ht !== undefined && prod.base_prix_ht !== null && prod.base_prix_ht !== 0)
                    ? prod.base_prix_ht
                    : (prod.prix_unitaire || 0);
                  const isNegative = (prod.prix_unitaire || 0) < 0;
                  const basePrix = isNegative ? Math.abs(prod.prix_unitaire || 0) : rawBase;
                  const remise = isNegative
                    ? (prod.remise || Math.abs(prod.prix_unitaire || 0))
                    : (prod.remise || 0);
                  const unitHT = isOffert ? 0 : (isNegative ? 0 : Math.max(0, (prod.prix_unitaire || 0) - (prod.remise || 0)));
                  const lineHT = unitHT * qty;

                  return (
                    <InterventionElementCard
                      key={`prod-${idx}`}
                      lineKey={`prod-${idx}`}
                      type="produit"
                      produitLigneId={prod.id || null}
                      itemId={prod.produit_type_id}
                      title={prod.nom_produit}
                      description={prod.description || availableProduits.find(ap => ap.id === prod.produit_type_id)?.description || undefined}
                      priceHT={lineHT}
                      basePriceHT={basePrix}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!prod.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      hoursOrQty={qty}
                      onQuantityChange={newQty => {
                        setProduitsList(prev => prev.map((p, i) => i === idx ? { ...p, quantite: newQty } : p));
                      }}
                      onEdit={() => setEditingProductIdx(idx)}
                      onCommercialEdit={() => setCommercialItem({
                        type: "produit",
                        index: idx,
                        title: prod.nom_produit,
                        basePrixHT: Math.abs(Number(prod.base_prix_ht !== undefined && prod.base_prix_ht !== null && prod.base_prix_ht !== 0 ? prod.base_prix_ht : prod.prix_unitaire) || 0),
                        isOffert: !!prod.is_offert,
                        isAligned: !!prod.is_aligned,
                        remise: isNegative ? (prod.remise || Math.abs(prod.prix_unitaire || 0)) : (prod.remise || 0)
                      })}
                      onDelete={() => {
                        setProduitsList(prev => prev.filter((_, i) => i !== idx));
                        setTasksList(prev => prev.filter(t => t.source_line_id !== `prod-${idx}`));
                      }}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      onPropagateCatalogue={async (itemId, type, taskNames) => {
                        await saveCatalogueTasks(itemId, type, taskNames);
                        showToast("Modèle de tâches mis à jour dans le catalogue !");
                      }}
                      readOnly={readOnly}
                      currentTechId={currentLoggedInTech?.id || null}
                      currentTechName={currentLoggedInTech?.name || currentLoggedInTech?.email || "Technicien"}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 1b. CATEGORY: VENTES ABONNEMENTS */}
          {ventesAbonnementsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-violet-400 flex items-center gap-2 px-1">
                <Repeat className="w-3.5 h-3.5" />
                <span>Ventes Abonnements ({ventesAbonnementsList.length})</span>
              </div>

              <div className="space-y-2">
                {ventesAbonnementsList.map((abo, idx) => {
                  const qty = Math.max(1, abo.quantite || 1);
                  const isOffert = !!abo.is_offert;
                  const basePrix = (abo.base_prix_ht !== undefined && abo.base_prix_ht !== null && abo.base_prix_ht !== 0)
                    ? abo.base_prix_ht
                    : (abo.prix_unitaire || 0);
                  const remise = abo.remise || 0;
                  const unitHT = isOffert ? 0 : Math.max(0, (abo.prix_unitaire || 0) - remise);
                  const lineHT = unitHT * qty;
                  const freqLabel = abo.frequence === "mensuel" ? "Mensuel" : "Annuel";
                  const periodSubtitle = `Du ${formatParisDate(abo.date_debut) || abo.date_debut} au ${formatParisDate(abo.date_fin) || abo.date_fin} • ${freqLabel}`;

                  return (
                    <InterventionElementCard
                      key={`vente-abo-${idx}`}
                      lineKey={`vente-abo-${idx}`}
                      type="abonnement_vente"
                      abonnementVenteLigneId={abo.id || null}
                      itemId={abo.abonnement_vente_type_id}
                      title={abo.nom_abonnement}
                      subtitle={periodSubtitle}
                      description={abo.description || availableVentesAbonnements.find(av => av.id === abo.abonnement_vente_type_id)?.description || undefined}
                      priceHT={lineHT}
                      basePriceHT={basePrix}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!abo.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      hoursOrQty={qty}
                      onQuantityChange={newQty => {
                        setVentesAbonnementsList(prev => prev.map((a, i) => i === idx ? { ...a, quantite: newQty } : a));
                      }}
                      onEdit={() => setEditingVenteAboIdx(idx)}
                      onCommercialEdit={() => setCommercialItem({
                        type: "abonnement_vente",
                        index: idx,
                        title: abo.nom_abonnement,
                        basePrixHT: Number(abo.base_prix_ht !== undefined && abo.base_prix_ht !== null && abo.base_prix_ht !== 0 ? abo.base_prix_ht : abo.prix_unitaire) || 0,
                        isOffert: !!abo.is_offert,
                        isAligned: !!abo.is_aligned,
                        remise
                      })}
                      onDelete={() => {
                        setVentesAbonnementsList(prev => prev.filter((_, i) => i !== idx));
                        setTasksList(prev => prev.filter(t => t.source_line_id !== `vente-abo-${idx}`));
                      }}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      onPropagateCatalogue={async (itemId, type, taskNames) => {
                        await saveCatalogueTasks(itemId, type, taskNames);
                        showToast("Modèle de tâches mis à jour dans le catalogue !");
                      }}
                      readOnly={readOnly}
                      currentTechId={currentLoggedInTech?.id || null}
                      currentTechName={currentLoggedInTech?.name || currentLoggedInTech?.email || "Technicien"}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. CATEGORY: SERVICES */}
          {prestationsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-2 px-1">
                <Wrench className="w-3.5 h-3.5" />
                <span>Services ({prestationsList.length})</span>
              </div>

              <div className="space-y-2">
                {prestationsList.map((presta, idx) => {
                  const qty = presta.quantite_heures || 1;
                  const isOffert = !!presta.is_offert;
                  const rawBase = (presta.base_prix_ht !== undefined && presta.base_prix_ht !== null && presta.base_prix_ht !== 0)
                    ? presta.base_prix_ht
                    : (presta.prix_ht || 0);
                  const isNegativePresta = (presta.prix_ht || 0) < 0;
                  const basePrix = isNegativePresta ? Math.abs(presta.prix_ht || 0) : rawBase;
                  const remise = isNegativePresta
                    ? (presta.remise || Math.abs(presta.prix_ht || 0))
                    : (presta.remise || 0);
                  const unitPrixHT = isOffert ? 0 : (isNegativePresta ? 0 : Math.max(0, (presta.prix_ht || 0) - (presta.remise || 0)));
                  const lineHT = unitPrixHT * qty;

                  return (
                    <InterventionElementCard
                      key={`presta-${idx}`}
                      lineKey={`presta-${idx}`}
                      type="prestation"
                      prestationLigneId={presta.id || null}
                      itemId={presta.typeId}
                      title={presta.nom}
                      description={presta.description || availablePrestations.find(ap => ap.id === presta.typeId)?.description || undefined}
                      priceHT={lineHT}
                      basePriceHT={basePrix}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!presta.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      isHourly={presta.is_hourly}
                      hoursOrQty={qty}
                      onQuantityChange={newQty => {
                        setPrestationsList(prev => prev.map((p, i) => i === idx ? { ...p, quantite_heures: newQty } : p));
                      }}
                      onEdit={() => setEditingPrestationIdx(idx)}
                      onCommercialEdit={() => setCommercialItem({
                        type: "prestation",
                        index: idx,
                        title: presta.nom,
                        basePrixHT: Math.abs(Number(presta.base_prix_ht !== undefined && presta.base_prix_ht !== null && presta.base_prix_ht !== 0 ? presta.base_prix_ht : presta.prix_ht) || 0),
                        isOffert: !!presta.is_offert,
                        isAligned: !!presta.is_aligned,
                        remise: isNegativePresta ? (presta.remise || Math.abs(presta.prix_ht || 0)) : (presta.remise || 0)
                      })}
                      onDelete={() => {
                        setPrestationsList(prev => prev.filter((_, i) => i !== idx));
                        setTasksList(prev => prev.filter(t => t.source_line_id !== `presta-${idx}`));
                      }}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      onPropagateCatalogue={async (itemId, type, taskNames) => {
                        await saveCatalogueTasks(itemId, type, taskNames);
                        showToast("Modèle de tâches mis à jour dans le catalogue !");
                      }}
                      readOnly={readOnly}
                      currentTechId={currentLoggedInTech?.id || null}
                      currentTechName={currentLoggedInTech?.name || currentLoggedInTech?.email || "Technicien"}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. CATEGORY: INTERVENTIONS SUR "MAGIC TICKET" */}
          {magicInterventionsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Interventions sur "Magic Ticket" ({magicInterventionsList.length})</span>
                </div>
                <div className="text-[11px] font-mono font-bold text-[#8b949e]">
                  Décompte total : <span className="text-purple-300 font-bold">{magicInterventionsList.reduce((acc, m) => acc + (m.est_offerte ? 0 : (Number(m.duree_minutes) || 0)), 0)} min</span>
                </div>
              </div>

              <div className="space-y-2">
                {magicInterventionsList.map((magic, idx) => {
                  const isOffert = !!magic.est_offerte;
                  const duration = Number(magic.duree_minutes) || 0;
                  const tech = (techniciens || []).find(t => t.id === magic.tech_id);
                  const techName = tech ? (tech.prenom ? `${tech.prenom} ${tech.nom || ""}`.trim() : tech.nom) : "Non assigné";

                  return (
                    <InterventionElementCard
                      key={`magic-${idx}`}
                      lineKey={`magic-${idx}`}
                      type="magic_intervention"
                      title={magic.titre || 'Intervention sur "Magic Ticket"'}
                      subtitle={`${duration} minutes | Tech: ${techName} ${magic.date_inter ? `| ${new Date(magic.date_inter).toLocaleDateString("fr-FR")}` : ""}`}
                      description={magic.description}
                      priceHT={0}
                      basePriceHT={0}
                      isOffert={isOffert}
                      isZeroTva={isZeroTva}
                      hoursOrQty={duration}
                      onEdit={() => setEditingMagicIdx(idx)}
                      onUnlink={magic.id ? () => handleUnlinkMagic(idx) : undefined}
                      onDelete={() => handleDeleteMagic(idx)}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      readOnly={readOnly}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. CATEGORY: TICKETS SUR "MAGIC TICKET" */}
          {ticketsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-2 px-1">
                <Ticket className="w-3.5 h-3.5" />
                <span>Tickets sur "Magic Ticket" ({ticketsList.length})</span>
              </div>

              <div className="space-y-2">
                {ticketsList.map((tk, idx) => {
                  const isOffert = !!tk.is_offert;
                  const basePrix = tk.prix_ht || 0;
                  const remise = tk.remise || 0;
                  const unitHT = isOffert ? 0 : Math.max(0, basePrix - remise);
                  const lineHT = unitHT;
                  let formattedDate = "";
                  if (tk.date_ticket) {
                    try {
                      const d = new Date(tk.date_ticket);
                      if (!isNaN(d.getTime())) {
                        formattedDate = d.toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric"
                        });
                      }
                    } catch (e) {
                      // ignore
                    }
                  }

                  return (
                    <InterventionElementCard
                      key={`tk-${idx}`}
                      lineKey={`tk-${idx}`}
                      type="ticket"
                      title={tk.nom}
                      subtitle={`${tk.minutes} minutes achetées sur "Magic Ticket"${formattedDate ? ` | ${formattedDate}` : ""}`}
                      priceHT={lineHT}
                      basePriceHT={basePrix}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!tk.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      hoursOrQty={1}
                      onEdit={() => setEditingTicketIdx(idx)}
                      onCommercialEdit={() => setCommercialItem({
                        type: "ticket",
                        index: idx,
                        title: tk.nom,
                        basePrixHT: Number(tk.prix_ht) || 0,
                        isOffert: !!tk.is_offert,
                        isAligned: !!tk.is_aligned,
                        remise: tk.remise || 0
                      })}
                      onUnlink={() => handleUnlinkTicket(idx)}
                      onDelete={() => handleDeleteTicket(idx)}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      readOnly={readOnly}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. CATEGORY: ANTIVIRUS SUR "BDF" */}
          {abonnementsList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2 px-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Antivirus sur "BDF" ({abonnementsList.length})</span>
              </div>

              <div className="space-y-2">
                {abonnementsList.map((ab, idx) => {
                  const isOffert = !!ab.is_offert;
                  const basePrix = ab.prix_client || 0;
                  const remise = ab.remise || 0;
                  const unitHT = isOffert ? 0 : Math.max(0, basePrix - remise);
                  const lineHT = unitHT;
                  const displayDays = calculateDaysRemaining(ab.date_end);
                  const isExpired = displayDays !== null && displayDays <= 0;
                  const monthsRemaining = calculateMonthsRemaining(ab.date_end);
                  const durationLabel = displayDays !== null
                    ? (displayDays <= 0
                        ? "Expiré (0 mois)"
                        : `${monthsRemaining ?? Math.max(1, Math.round(displayDays / 30.4375))} mois restant${(monthsRemaining ?? Math.max(1, Math.round(displayDays / 30.4375))) > 1 ? "s" : ""}`)
                    : "12 mois";

                  return (
                    <InterventionElementCard
                      key={`ab-${idx}`}
                      lineKey={`ab-${idx}`}
                      type="antivirus"
                      title={ab.nom_abonnement}
                      subtitle={`Antivirus sur "BDF" (${durationLabel})`}
                      isExpired={isExpired}
                      priceHT={lineHT}
                      basePriceHT={basePrix}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!ab.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      clientId={client?.id || null}
                      onEdit={() => {
                        setEditingAbonnementIdx(idx);
                        setSelectedBDFStatusId(ab.status_id);
                        setIsBDFModalOpen(true);
                      }}
                      onCommercialEdit={() => setCommercialItem({
                        type: "abonnement",
                        index: idx,
                        title: ab.nom_abonnement,
                        basePrixHT: Number(ab.prix_client) || 0,
                        isOffert: !!ab.is_offert,
                        isAligned: !!ab.is_aligned,
                        remise: ab.remise || 0
                      })}
                      onUnlink={() => handleUnlinkAbonnement(idx)}
                      onDelete={() => handleDeleteAbonnement(idx)}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      readOnly={readOnly}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. CATEGORY: PRESTATAIRES / PARTENAIRES */}
          {partenairesList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-2 px-1">
                <Briefcase className="w-3.5 h-3.5" />
                <span>Prestataires / Partenaires ({partenairesList.length})</span>
              </div>

              <div className="space-y-2">
                {partenairesList.map((pt, idx) => {
                  const isOffert = !!pt.is_offert;
                  const baseTarif = pt.tarif_ht !== undefined ? pt.tarif_ht : pt.cout;
                  const remise = pt.remise || 0;
                  const unitHT = isOffert ? 0 : Math.max(0, baseTarif - remise);
                  const lineHT = unitHT;
                  const coutHT = pt.cout || 0;
                  const marge = unitHT - coutHT;

                  return (
                    <InterventionElementCard
                      key={`pt-${idx}`}
                      lineKey={`pt-${idx}`}
                      type="partenaire"
                      title={pt.prestataire_nom}
                      subtitle={pt.titre ? `${pt.titre} | Coût HT: ${coutHT.toFixed(2)}€ | Marge: ${marge.toFixed(2)}€` : `Coût HT: ${coutHT.toFixed(2)}€ | Marge: ${marge.toFixed(2)}€`}
                      description={pt.motif || undefined}
                      priceHT={lineHT}
                      basePriceHT={baseTarif}
                      isOffert={isOffert}
                      isAligned={!isTrsh && isBeneficiaryAutoAE && !!pt.is_aligned}
                      isZeroTva={isZeroTva}
                      remise={remise}
                      onEdit={() => setEditingPartenaireIdx(idx)}
                      onCommercialEdit={() => setCommercialItem({
                        type: "partenaire",
                        index: idx,
                        title: pt.prestataire_nom,
                        basePrixHT: pt.tarif_ht !== undefined ? Number(pt.tarif_ht) : Number(pt.cout) || 0,
                        isOffert: !!pt.is_offert,
                        isAligned: !!pt.is_aligned,
                        remise: pt.remise || 0
                      })}
                      onDelete={() => setPartenairesList(prev => prev.filter((_, i) => i !== idx))}
                      allTasks={tasksList}
                      onTasksChange={handleTasksChange}
                      readOnly={readOnly}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      </div>

      {/* 4. BOTTOM STICKY SUMMARY & ACTION BAR */}
      <div className="sticky bottom-0 z-30 bg-[#161b22]/95 backdrop-blur-md border border-[#30363d] rounded-2xl p-4 sm:p-5 shadow-[0_-10px_30px_rgba(0,0,0,0.8)] space-y-4 mt-auto">
        
        {/* 1. MOBILE COMPACT TOTAL & PAYMENT (< md) */}
        <div className="block md:hidden space-y-3">
          <div className="flex items-center justify-between bg-[#0d1117] p-3.5 rounded-xl border border-[#30363d] gap-2">
            <div className="flex flex-col">
              <span className="text-xs text-[#8b949e] uppercase font-bold tracking-wider">Total</span>
              <span className={`text-xl sm:text-2xl font-black font-mono ${totals.totalHT < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                {totals.totalHT.toFixed(2)} € HT
              </span>
            </div>

            {(totals.totalHT > 0 || totals.totalChargesHT > 0) && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsMargeRevealed(prev => !prev)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    totals.margeBruteHT >= 0
                      ? "bg-emerald-950/80 text-emerald-300 border-emerald-700 hover:bg-emerald-900"
                      : "bg-rose-950/80 text-rose-300 border-rose-700 hover:bg-rose-900"
                  }`}
                  title={isMargeRevealed ? "Cliquer pour flouter la marge" : "Cliquer pour afficher la marge"}
                >
                  <div className="flex flex-col text-right">
                    <span className="text-[9px] text-[#8b949e] uppercase font-semibold">Marge brute</span>
                    <span className={`font-mono font-bold transition-all ${!isMargeRevealed ? "blur-sm select-none" : ""}`}>
                      {totals.margeBruteHT >= 0 ? "+" : ""}{totals.margeBruteHT.toFixed(2)} €
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setIsBilanModalOpen(true)}
                  className="p-2 rounded-xl border border-[#30363d] bg-[#161b22] text-[#8b949e] hover:text-white cursor-pointer"
                  title="Consulter le bilan détaillé des marges"
                >
                  <Scale className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsPaymentDrawerOpen(true)}
            className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              paymentInstallments.length > 1
                ? "bg-blue-950/80 text-blue-300 border-blue-600 shadow-sm"
                : "bg-[#21262d] text-gray-300 border-[#30363d] hover:text-white"
            }`}
          >
            <CreditCard className="w-4 h-4 text-blue-400" />
            <span>
              {paymentInstallments.length > 1
                ? `Facturation en ${paymentInstallments.length}x (${paymentInstallments.filter(i => i.statut === "paye").length}/${paymentInstallments.length} Payée)`
                : "Planifier en plusieurs fois"}
            </span>
          </button>

          {!readOnly && !hideBottomBar && (
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting || isLockedByOther}
              className={`w-full flex items-center justify-center gap-2 text-white px-5 py-3 rounded-xl font-bold text-sm shadow-xl transition-all ${
                isLockedByOther
                  ? "bg-rose-950/80 border border-rose-800 text-rose-300 cursor-not-allowed opacity-80"
                  : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-900/40 cursor-pointer"
              }`}
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : isLockedByOther ? (
                <Lock className="w-4 h-4 text-rose-300" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{submitting ? "Enregistrement..." : isLockedByOther ? "Verrouillé par un autre technicien" : "Enregistrer les modifications"}</span>
            </button>
          )}
        </div>

        {/* 2. DESKTOP FULL 4-COLUMN TOTAL BAR (>= md) */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 lg:gap-6 min-w-0 text-left">
            {/* Colonne 1: TOTAL HT */}
            <div className="flex flex-col">
              <div className="flex items-center h-6 mb-1">
                <span className="text-[10px] text-[#8b949e] uppercase font-bold tracking-wider">Total HT</span>
              </div>
              <div className={`text-xl font-bold font-mono whitespace-nowrap ${totals.totalHT < 0 ? "text-rose-400 font-black" : "text-emerald-400"}`}>
                {totals.totalHT.toFixed(2)} €
              </div>
            </div>

            {/* Colonne 2: MONTANT TVA */}
            <div className="border-l border-[#30363d] pl-4 lg:pl-6 flex flex-col">
              <div className="flex items-center gap-2 h-6 mb-1">
                <span className="text-[10px] text-[#8b949e] uppercase font-bold tracking-wider">
                  Montant TVA ({isZeroTva ? "0%" : "20%"})
                </span>
                {!isBeneficiaryAutoAE && !isTrsh && !readOnly && (
                  <button
                    type="button"
                    onClick={() => setIsSansTva(prev => !prev)}
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer whitespace-nowrap ${
                      isSansTva
                        ? "bg-teal-950 text-teal-300 border border-teal-600 shadow-[0_0_8px_rgba(20,184,166,0.3)]"
                        : "bg-[#21262d] text-[#8b949e] border border-[#30363d] hover:text-white"
                    }`}
                    title="Cliquer pour basculer avec ou sans TVA"
                  >
                    {isSansTva ? "Sans TVA (Actif)" : "Retirer TVA"}
                  </button>
                )}
              </div>
              <div className={`text-xl font-bold font-mono whitespace-nowrap ${isZeroTva ? "text-gray-400 font-medium" : (totals.totalTTC - totals.totalHT) < 0 ? "text-rose-400" : "text-amber-400"}`}>
                {isZeroTva ? "0.00 € (Exonéré)" : `${(totals.totalTTC - totals.totalHT).toFixed(2)} €`}
              </div>
            </div>

            {/* Colonne 3: TOTAL NET TTC */}
            <div className="border-l border-[#30363d] pl-4 lg:pl-6 flex flex-col">
              <div className="flex items-center gap-2 h-6 mb-1">
                <span className="text-[10px] text-[#8b949e] uppercase font-bold tracking-wider">Total Net TTC</span>
                <button
                  type="button"
                  onClick={() => setIsPaymentDrawerOpen(true)}
                  className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    paymentInstallments.length > 1
                      ? "bg-blue-950 text-blue-300 border-blue-700 hover:bg-blue-900 shadow-sm"
                      : "bg-[#21262d] text-[#8b949e] border-[#30363d] hover:text-white hover:border-gray-500"
                  }`}
                  title="Gérer l'échelonnement des factures"
                >
                  <CreditCard className="w-3 h-3 text-blue-400" />
                  <span>
                    {paymentInstallments.length > 1
                      ? `${paymentInstallments.length}x (${paymentInstallments.filter(i => i.statut === "paye").length}/${paymentInstallments.length} Payé)`
                      : "Échelonner"}
                  </span>
                </button>
              </div>
              <div className={`text-2xl font-bold font-mono whitespace-nowrap ${totals.totalTTC < 0 ? "text-rose-400 font-black" : "text-white"}`}>
                {totals.totalTTC.toFixed(2)} €
              </div>
            </div>

            {/* Colonne 4: MARGE BRUTE (Floutée par défaut, affichée au clic) */}
            {(totals.totalHT > 0 || totals.totalChargesHT > 0) && (
              <div className="border-l border-[#30363d] pl-4 lg:pl-6 flex flex-col">
                <div className="flex items-center gap-2 h-6 mb-1">
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold tracking-wider">Marge brute</span>
                  <button
                    type="button"
                    onClick={() => setIsBilanModalOpen(true)}
                    className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                      totals.margeBruteHT >= 0
                        ? "bg-emerald-950 text-emerald-300 border-emerald-700 hover:bg-emerald-900 shadow-sm"
                        : "bg-rose-950 text-rose-300 border-rose-700 hover:bg-rose-900 shadow-sm"
                    }`}
                    title="Consulter le bilan détaillé des marges"
                  >
                    <Scale className="w-3 h-3" />
                    <span>Voir plus</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMargeRevealed(prev => !prev)}
                  className="group flex items-center gap-2 text-left cursor-pointer focus:outline-none"
                  title={isMargeRevealed ? "Cliquer pour flouter la marge brute" : "Cliquer pour révéler la marge brute"}
                >
                  <span className={`text-2xl font-bold font-mono whitespace-nowrap transition-all duration-200 ${
                    totals.margeBruteHT >= 0 ? "text-emerald-400" : "text-rose-400 font-black"
                  } ${!isMargeRevealed ? "blur-sm select-none opacity-80 group-hover:opacity-100" : ""}`}>
                    {totals.margeBruteHT >= 0 ? "+" : ""}{totals.margeBruteHT.toFixed(2)} €
                  </span>
                </button>
              </div>
            )}
          </div>


          {!readOnly && !hideBottomBar && (
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting || isLockedByOther}
              className={`shrink-0 ml-auto flex items-center justify-center gap-2 text-white px-5 py-3 rounded-xl font-semibold text-sm shadow-xl transition-all whitespace-nowrap ${
                isLockedByOther
                  ? "bg-rose-950/80 border border-rose-800 text-rose-300 cursor-not-allowed opacity-80"
                  : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-900/40 cursor-pointer"
              }`}
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : isLockedByOther ? (
                <Lock className="w-4 h-4 text-rose-300" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isLockedByOther ? `Verrouillé (${lockedByEmail})` : submitButtonText}
            </button>
          )}
        </div>
      </div>

      {/* MODALS */}
      <BDFCalendarModal
        isOpen={isBDFModalOpen}
        onClose={() => {
          setIsBDFModalOpen(false);
          setEditingAbonnementIdx(null);
        }}
        clientId={client?.id || null}
        clientName={client ? `${client.nom} ${client.prenom}` : ""}
        initialStatusId={selectedBDFStatusId}
        initialPackId={editingAbonnementIdx !== null ? abonnementsList[editingAbonnementIdx]?.pack_id : undefined}
        initialSlotIndex={editingAbonnementIdx !== null ? abonnementsList[editingAbonnementIdx]?.slot_index : undefined}
        draftAbonnements={abonnementsList.filter((_, i) => editingAbonnementIdx === null || i !== editingAbonnementIdx)}
        onSelectSlot={(packId, packNom, slotIndex, statusId, statusLibelle, dateEnd) => {
          const monthsCount = calculateMonthsRemaining(dateEnd);
          const defaultAboName = (() => {
            if (!client) return `AntiVirus BDF (${statusLibelle})`;
            const nom = (client.nom || client.societe || "").trim().toUpperCase();
            const prenomLetter = (client.prenom || "").trim().charAt(0).toUpperCase();
            if (nom && prenomLetter) return `${nom}_${prenomLetter}`;
            if (nom) return nom;
            return `AntiVirus BDF (${statusLibelle})`;
          })();

          if (editingAbonnementIdx !== null) {
            setAbonnementsList(prev =>
              prev.map((item, i) =>
                i === editingAbonnementIdx
                  ? {
                      ...item,
                      pack_id: packId,
                      pack_nom: packNom,
                      slot_index: slotIndex,
                      status_id: statusId,
                      status_libelle: statusLibelle,
                      date_end: dateEnd,
                      duree_mois: monthsCount,
                      nom_abonnement: item.nom_abonnement && !item.nom_abonnement.startsWith("AntiVirus BDF") ? item.nom_abonnement : defaultAboName
                    }
                  : item
              )
            );
            showToast(`AntiVirus BDF réassigné / déplacé vers "${packNom}" (Slot #${slotIndex}).`);
            setEditingAbonnementIdx(null);
          } else {
            setAbonnementsList(prev => [
              ...prev,
              {
                pack_id: packId,
                pack_nom: packNom,
                slot_index: slotIndex,
                status_id: statusId,
                status_libelle: statusLibelle,
                date_end: dateEnd,
                duree_mois: monthsCount,
                nom_abonnement: defaultAboName,
                prix_client: 40
              }
            ]);
            showToast(`AntiVirus BDF "${defaultAboName}" assigné avec succès.`);
          }
        }}
        onSelectSlots={(slots) => {
          if (!slots || slots.length === 0) return;

          const baseClientName = (() => {
            if (!client) return "AntiVirus BDF";
            const nom = (client.nom || client.societe || "").trim().toUpperCase();
            const prenomLetter = (client.prenom || "").trim().charAt(0).toUpperCase();
            if (nom && prenomLetter) return `${nom}_${prenomLetter}`;
            if (nom) return nom;
            return "AntiVirus BDF";
          })();

          const existingNames = new Set(abonnementsList.map(a => a.nom_abonnement).filter(Boolean));

          const getNextUniqueName = (statusLib: string): string => {
            const base = baseClientName === "AntiVirus BDF" ? `AntiVirus BDF (${statusLib})` : baseClientName;
            if (!existingNames.has(base)) {
              existingNames.add(base);
              return base;
            }
            let counter = 2;
            while (existingNames.has(`${base} (${counter})`)) {
              counter++;
            }
            const uniqueName = `${base} (${counter})`;
            existingNames.add(uniqueName);
            return uniqueName;
          };

          const newItems: AbonnementLine[] = slots.map(s => {
            const monthsCount = calculateMonthsRemaining(s.dateEnd);
            const lineName = getNextUniqueName(s.statusLibelle);

            return {
              pack_id: s.packId,
              pack_nom: s.packNom,
              slot_index: s.slotIndex,
              status_id: s.statusId,
              status_libelle: s.statusLibelle,
              date_end: s.dateEnd,
              duree_mois: monthsCount,
              nom_abonnement: lineName,
              prix_client: 40
            };
          });

          setAbonnementsList(prev => [...prev, ...newItems]);
          showToast(`${newItems.length} AntiVirus BDF créé${newItems.length > 1 ? "s" : ""} et assigné${newItems.length > 1 ? "s" : ""} avec succès.`);
        }}
      />

      <CreateMaterielModal
        isOpen={isCreateMatModalOpen}
        onClose={() => setIsCreateMatModalOpen(false)}
        clientId={client?.id || null}
        clientName={client ? `${client.nom} ${client.prenom}` : ""}
        initialReference={createMatInitialRef}
        onCreated={newMat => {
          setAssignedMaterials(prev => [...prev, newMat]);
          showToast(`Appareil "${newMat.reference}" créé et lié à l'intervention.`);
        }}
      />

      <EditProductModal
        isOpen={editingProductIdx !== null}
        onClose={() => setEditingProductIdx(null)}
        product={editingProductIdx !== null ? produitsList[editingProductIdx] : null}
        isBeneficiaryAutoAE={isZeroTva}
        alignementGlobal={alignementGlobal}
        onSave={async (updatedProd, options) => {
          if (editingProductIdx !== null) {
            const saveToCatalog = Boolean(options?.saveToCatalog);
            let finalTypeId = updatedProd.produit_type_id || null;

            if (saveToCatalog) {
              // Update catalog version in produits_types (without affecting past interventions)
              try {
                const matched = availableProduits.find(
                  p => p.nom.toLowerCase().trim() === updatedProd.nom_produit.toLowerCase().trim()
                );
                if (matched) {
                  finalTypeId = matched.id;
                  await supabase
                    .from("produits_types" as any)
                    .update({
                      nom: updatedProd.nom_produit.trim(),
                      description: updatedProd.description ? updatedProd.description.trim() : null,
                      prix_vente_ht: updatedProd.prix_unitaire,
                      prix_achat_ht: updatedProd.prix_achat
                    })
                    .eq("id", matched.id);
                } else {
                  const { data: insData } = await supabase
                    .from("produits_types" as any)
                    .insert([{
                      nom: updatedProd.nom_produit.trim(),
                      description: updatedProd.description ? updatedProd.description.trim() : null,
                      prix_vente_ht: updatedProd.prix_unitaire,
                      prix_achat_ht: updatedProd.prix_achat,
                      is_archived: false
                    }])
                    .select("id")
                    .single();
                  if (insData) {
                    finalTypeId = (insData as any).id;
                  }
                }
                await fetchAutocompleteOptions();
              } catch (err) {
                console.error("Error updating product catalog:", err);
              }
            }

            const productWithTypeId = {
              ...updatedProd,
              produit_type_id: finalTypeId
            };

            // Update this active intervention line
            setProduitsList(prev =>
              prev.map((p, i) => (i === editingProductIdx ? productWithTypeId : p))
            );

            if (saveToCatalog) {
              showToast(`Produit "${updatedProd.nom_produit}" mis à jour dans le catalogue et sur ce bon.`);
            } else {
              showToast(`Produit "${updatedProd.nom_produit}" modifié pour cette intervention uniquement.`);
            }
          }
        }}
      />

      <EditVenteAbonnementModal
        isOpen={editingVenteAboIdx !== null}
        onClose={() => setEditingVenteAboIdx(null)}
        abonnement={editingVenteAboIdx !== null ? ventesAbonnementsList[editingVenteAboIdx] : null}
        isBeneficiaryAutoAE={isZeroTva}
        alignementGlobal={alignementGlobal}
        onSave={async (updatedAbo, options) => {
          if (editingVenteAboIdx === null) return;
          const saveToCatalog = Boolean(options?.saveToCatalog);
          let finalTypeId = updatedAbo.abonnement_vente_type_id || null;

          if (saveToCatalog) {
            try {
              const matched = availableVentesAbonnements.find(
                a => (finalTypeId && a.id === finalTypeId) || a.nom.toLowerCase().trim() === updatedAbo.nom_abonnement.toLowerCase().trim()
              );
              if (matched) {
                finalTypeId = matched.id;
                const { error } = await supabase
                  .from("abonnements_vente_types" as any)
                  .update({
                    nom: updatedAbo.nom_abonnement.trim(),
                    description: updatedAbo.description ? updatedAbo.description.trim() : null,
                    prix_vente_ht: updatedAbo.prix_unitaire,
                    prix_achat_ht: updatedAbo.prix_achat,
                    frequence: updatedAbo.frequence
                  })
                  .eq("id", matched.id);
                if (error) throw error;
              } else {
                const { data: insData, error } = await supabase
                  .from("abonnements_vente_types" as any)
                  .insert([{
                    nom: updatedAbo.nom_abonnement.trim(),
                    description: updatedAbo.description ? updatedAbo.description.trim() : null,
                    prix_vente_ht: updatedAbo.prix_unitaire,
                    prix_achat_ht: updatedAbo.prix_achat,
                    frequence: updatedAbo.frequence,
                    catalogue_group_id: client?.catalogue_group_id || null,
                    is_archived: false
                  }])
                  .select("id")
                  .single();
                if (error) throw error;
                if (insData) {
                  finalTypeId = (insData as any).id;
                }
              }
              await fetchAutocompleteOptions();
            } catch (err: any) {
              console.error("Error updating vente abonnement catalog:", err);
              showToast(`Erreur mise à jour catalogue : ${err.message || err}`, "error");
              return;
            }
          }

          const aboWithTypeId: VenteAbonnementLine = {
            ...updatedAbo,
            abonnement_vente_type_id: finalTypeId
          };

          setVentesAbonnementsList(prev =>
            prev.map((a, i) => (i === editingVenteAboIdx ? aboWithTypeId : a))
          );

          if (saveToCatalog) {
            showToast(`Vente abonnement "${updatedAbo.nom_abonnement}" mise à jour dans le catalogue et sur ce bon.`);
          } else {
            showToast(`Vente abonnement "${updatedAbo.nom_abonnement}" modifiée pour ce bon uniquement.`);
          }
        }}
      />

      <EditPrestationModal
        isOpen={editingPrestationIdx !== null}
        onClose={() => setEditingPrestationIdx(null)}
        prestation={editingPrestationIdx !== null ? prestationsList[editingPrestationIdx] : null}
        isBeneficiaryAutoAE={isZeroTva}
        alignementGlobal={alignementGlobal}
        onSave={async (updatedPresta, options) => {
          if (editingPrestationIdx !== null) {
            const saveToCatalog = Boolean(options?.saveToCatalog);

            // 1. Update this active intervention line
            setPrestationsList(prev =>
              prev.map((p, i) => (i === editingPrestationIdx ? updatedPresta : p))
            );

            if (saveToCatalog) {
              // 2. Update catalog version in interventions_types_sur_site (without affecting past interventions)
              try {
                const typeId = updatedPresta.typeId;
                if (typeId && !typeId.startsWith("temp_")) {
                  await supabase
                    .from("interventions_types_sur_site" as any)
                    .update({
                      nom: updatedPresta.nom.trim(),
                      description: updatedPresta.description ? updatedPresta.description.trim() : null,
                      prix_ht: updatedPresta.prix_ht,
                      is_hourly: updatedPresta.is_hourly
                    })
                    .eq("id", typeId);
                } else {
                  const matched = availablePrestations.find(
                    p => p.nom.toLowerCase().trim() === updatedPresta.nom.toLowerCase().trim()
                  );
                  if (matched) {
                    await supabase
                      .from("interventions_types_sur_site" as any)
                      .update({
                        nom: updatedPresta.nom.trim(),
                        description: updatedPresta.description ? updatedPresta.description.trim() : null,
                        prix_ht: updatedPresta.prix_ht,
                        is_hourly: updatedPresta.is_hourly
                      })
                      .eq("id", matched.id);
                  } else {
                    await supabase
                      .from("interventions_types_sur_site" as any)
                      .insert([{
                        nom: updatedPresta.nom.trim(),
                        description: updatedPresta.description ? updatedPresta.description.trim() : null,
                        prix_ht: updatedPresta.prix_ht,
                        is_hourly: updatedPresta.is_hourly,
                        is_archived: false
                      }]);
                  }
                }
                await fetchAutocompleteOptions();
              } catch (err) {
                console.error("Error updating prestation catalog:", err);
              }

              showToast(`Prestation "${updatedPresta.nom}" mise à jour dans le catalogue et sur ce bon.`);
            } else {
              showToast(`Prestation "${updatedPresta.nom}" modifiée pour cette intervention uniquement.`);
            }
          }
        }}
      />

      <EditCommercialModal
        isOpen={commercialItem !== null}
        onClose={() => setCommercialItem(null)}
        itemType={commercialItem?.type || "prestation"}
        itemTitle={commercialItem?.title || ""}
        basePrixHT={commercialItem?.basePrixHT || 0}
        isOffert={commercialItem?.isOffert || false}
        isAligned={commercialItem?.isAligned || false}
        remise={commercialItem?.remise || 0}
        isBeneficiaryAutoAE={isBeneficiaryAutoAE}
        alignementGlobal={alignementGlobal}
        isTrsh={isTrsh}
        isSansTva={isSansTva}
        onSave={({ isOffert, isAligned, remise, basePrixHT, effectivePrixHT }) => {
          if (!commercialItem) return;
          const { type, index, title } = commercialItem;
          const finalPrice = effectivePrixHT !== undefined
            ? effectivePrixHT
            : (isAligned ? Math.round(basePrixHT * 1.20 * 100) / 100 : basePrixHT);
          if (type === "prestation") {
            setPrestationsList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              prix_ht: finalPrice
            } : item));
          } else if (type === "produit") {
            setProduitsList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              prix_unitaire: finalPrice
            } : item));
          } else if (type === "abonnement_vente") {
            setVentesAbonnementsList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              prix_unitaire: finalPrice
            } : item));
          } else if (type === "abonnement") {
            setAbonnementsList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              prix_client: finalPrice
            } : item));
          } else if (type === "ticket") {
            setTicketsList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              prix_ht: finalPrice
            } : item));
          } else if (type === "partenaire") {
            setPartenairesList(prev => prev.map((item, i) => i === index ? {
              ...item,
              base_prix_ht: basePrixHT,
              is_offert: isOffert,
              is_aligned: isAligned,
              remise,
              tarif_ht: finalPrice
            } : item));
          }
          showToast(`Modal commerciale enregistrée pour "${title}".`);
        }}
      />

      <EditPartenaireModal
        isOpen={editingPartenaireIdx !== null}
        onClose={() => setEditingPartenaireIdx(null)}
        partenaire={editingPartenaireIdx !== null ? partenairesList[editingPartenaireIdx] : null}
        onSave={updatedPart => {
          if (editingPartenaireIdx !== null) {
            setPartenairesList(prev =>
              prev.map((p, i) => (i === editingPartenaireIdx ? updatedPart : p))
            );
            showToast(`Sous-traitance "${updatedPart.prestataire_nom}" mise à jour.`);
          }
        }}
      />

      {editingMaterialIdx !== null && (
        <CreateMaterielModal
          isOpen={editingMaterialIdx !== null}
          onClose={() => setEditingMaterialIdx(null)}
          clientId={client?.id || null}
          clientName={client ? [client.prenom, client.nom].filter(Boolean).join(" ") : ""}
          materialIdToEdit={assignedMaterials[editingMaterialIdx]?.id || null}
          materialToEdit={assignedMaterials[editingMaterialIdx] as any}
          onSaved={updatedMat => {
            if (editingMaterialIdx !== null) {
              setAssignedMaterials(prev =>
                prev.map((m, i) => (i === editingMaterialIdx ? { ...m, ...updatedMat } : m))
              );
              fetchAutocompleteOptions();
              showToast(`Fiche appareil "${updatedMat.reference}" enregistrée en base de données !`);
            }
            setEditingMaterialIdx(null);
          }}
        />
      )}

      <CreateMaterielModal
        isOpen={isCreateMatModalOpen}
        onClose={() => setIsCreateMatModalOpen(false)}
        clientId={client?.id || null}
        clientName={client ? [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") : ""}
        initialReference={createMatInitialRef}
        onCreated={createdMat => {
          setAssignedMaterials(prev => [...prev, createdMat]);
          fetchAutocompleteOptions();
          showToast(`Appareil "${createdMat.reference}" créé et lié à l'intervention.`);
        }}
      />

      <CreatePrestationModal
        isOpen={isCreatePrestaModalOpen}
        onClose={() => setIsCreatePrestaModalOpen(false)}
        initialNom={createPrestaInitialNom}
        catalogueGroupId={client?.catalogue_group_id || null}
        onCreated={newPresta => {
          const targetLineKey = `presta-${prestationsList.length}`;
          setPrestationsList(prev => [...prev, newPresta]);
          const defaultTask: InterventionTaskItem = {
            intervention_id: interventionId || "",
            catalogue_item_id: newPresta.typeId || undefined,
            catalogue_type: "prestation",
            source_line_id: targetLineKey,
            nom: newPresta.nom,
            description: newPresta.description || null,
            lien: null,
            ordre: tasksList.length,
            is_completed: false
          };
          setTasksList(prev => [...prev, defaultTask]);
          fetchAutocompleteOptions();
          showToast(`Service "${newPresta.nom}" créé et ajouté.`);
        }}
      />

      <CreateProductModal
        isOpen={isCreateProdModalOpen}
        onClose={() => setIsCreateProdModalOpen(false)}
        initialNom={createProdInitialNom}
        catalogueGroupId={client?.catalogue_group_id || null}
        onCreated={newProd => {
          const targetLineKey = `prod-${produitsList.length}`;
          setProduitsList(prev => [...prev, newProd]);
          const defaultTask: InterventionTaskItem = {
            intervention_id: interventionId || "",
            catalogue_item_id: newProd.produit_type_id || undefined,
            catalogue_type: "produit",
            source_line_id: targetLineKey,
            nom: newProd.nom_produit,
            description: newProd.description || null,
            lien: null,
            ordre: tasksList.length,
            is_completed: false
          };
          setTasksList(prev => [...prev, defaultTask]);
          fetchAutocompleteOptions();
          showToast(`Produit "${newProd.nom_produit}" créé et ajouté au panier.`);
        }}
      />

      <CreateVenteAbonnementModal
        isOpen={isCreateVenteAboModalOpen}
        onClose={() => setIsCreateVenteAboModalOpen(false)}
        initialNom={createVenteAboInitialNom}
        catalogueGroupId={client?.catalogue_group_id || null}
        onCreated={newAbo => {
          const targetLineKey = `vente-abo-${ventesAbonnementsList.length}`;
          setVentesAbonnementsList(prev => [...prev, newAbo]);
          const defaultTask: InterventionTaskItem = {
            intervention_id: interventionId || "",
            catalogue_item_id: newAbo.abonnement_vente_type_id || undefined,
            catalogue_type: "abonnement_vente",
            source_line_id: targetLineKey,
            nom: newAbo.nom_abonnement,
            description: newAbo.description || null,
            lien: null,
            ordre: tasksList.length,
            is_completed: false
          };
          setTasksList(prev => [...prev, defaultTask]);
          fetchAutocompleteOptions();
          showToast(`Vente abonnement "${newAbo.nom_abonnement}" créée et ajoutée.`);
        }}
      />

      {/* Link Existing Ticket Modal */}
      <LinkTicketModal
        isOpen={isLinkTicketModalOpen}
        onClose={() => setIsLinkTicketModalOpen(false)}
        clientId={activeClient?.id || null}
        clientName={activeClient ? `${activeClient.prenom || ""} ${activeClient.nom || ""}`.trim() : ""}
        alreadyLinkedIds={ticketsList.filter(t => !!t.id).map(t => t.id as string)}
        interventionParams={{
          is_trsh: isTrsh,
          beneficiaire_id: beneficiaireId || null,
          vendeur_id: vendeurId || null
        }}
        techniciens={techniciens}
        onTicketSelected={newTicket => {
          handleRequestLinkTicket(newTicket);
        }}
        onTicketsSelected={newTickets => {
          handleRequestLinkTickets(newTickets);
        }}
      />

      {/* Link Existing Abonnement Modal */}
      <LinkAbonnementModal
        isOpen={isLinkAbonnementModalOpen}
        onClose={() => setIsLinkAbonnementModalOpen(false)}
        clientId={activeClient?.id || null}
        clientName={activeClient ? `${activeClient.prenom || ""} ${activeClient.nom || ""}`.trim() : ""}
        alreadyLinkedIds={abonnementsList.filter(a => !!a.id).map(a => a.id as string)}
        interventionParams={{
          is_trsh: isTrsh,
          beneficiaire_id: beneficiaireId || null,
          vendeur_id: vendeurId || null
        }}
        techniciens={techniciens}
        onAbonnementsSelected={newAbos => {
          handleRequestLinkAbonnements(newAbos);
        }}
        onAbonnementSelected={newAbo => {
          handleRequestLinkAbonnement(newAbo);
        }}
      />

      {/* Link Existing Magic Intervention Modal */}
      <LinkMagicInterventionModal
        isOpen={isLinkMagicModalOpen}
        onClose={() => setIsLinkMagicModalOpen(false)}
        clientId={activeClient?.id || null}
        clientName={activeClient ? `${activeClient.prenom || ""} ${activeClient.nom || ""}`.trim() : ""}
        alreadyLinkedIds={magicInterventionsList.filter(m => !!m.id).map(m => m.id as string)}
        interventionParams={{
          is_trsh: isTrsh,
          beneficiaire_id: beneficiaireId || null,
          vendeur_id: vendeurId || null
        }}
        techniciens={techniciens}
        onMagicsSelected={newMagics => {
          handleRequestLinkMagics(newMagics);
        }}
        onMagicSelected={newMagic => {
          handleRequestLinkMagic(newMagic);
        }}
      />

      {/* Create / Edit Magic Intervention Modal */}
      <CreateMagicInterventionModal
        isOpen={isCreateMagicModalOpen || editingMagicIdx !== null}
        onClose={() => {
          setIsCreateMagicModalOpen(false);
          setEditingMagicIdx(null);
        }}
        initialData={editingMagicIdx !== null ? magicInterventionsList[editingMagicIdx] : null}
        clientName={client ? `${client.prenom || ""} ${client.nom || ""}`.trim() : ""}
        defaultTechId={beneficiaireId || vendeurId || (techniciens.length > 0 ? techniciens[0].id : null)}
        techniciens={techniciens}
        onSave={savedMagic => {
          if (editingMagicIdx !== null) {
            setMagicInterventionsList(prev => prev.map((m, i) => i === editingMagicIdx ? { ...m, ...savedMagic } : m));
            showToast(`Intervention Ticket "${savedMagic.titre}" modifiée.`);
            setEditingMagicIdx(null);
          } else {
            setMagicInterventionsList(prev => [...prev, savedMagic]);
            showToast(`Intervention Ticket "${savedMagic.titre}" (${savedMagic.duree_minutes} min) ajoutée au bon.`);
            setIsCreateMagicModalOpen(false);
          }
        }}
      />

      {/* Edit Ticket Modal */}
      <EditTicketModal
        isOpen={editingTicketIdx !== null}
        onClose={() => setEditingTicketIdx(null)}
        ticket={editingTicketIdx !== null ? ticketsList[editingTicketIdx] : null}
        onSave={updatedTicket => {
          if (editingTicketIdx !== null) {
            setTicketsList(prev => prev.map((t, i) => i === editingTicketIdx ? { ...t, ...updatedTicket } : t));
            showToast(`Ticket "${updatedTicket.nom}" (${updatedTicket.minutes} min) modifié.`);
            setEditingTicketIdx(null);
          }
        }}
      />

      {/* Parameter Conflict Sync Modal */}
      <LinkConflictModal
        isOpen={pendingConflict !== null}
        conflictData={pendingConflict}
        onCancel={() => {
          setPendingConflict(null);
          setPendingBatchLink(null);
        }}
        onConfirm={handleConfirmResolveConflict}
      />

      {/* Payment Installments Drawer */}
      <PaymentInstallmentsDrawer
        isOpen={isPaymentDrawerOpen}
        onClose={() => setIsPaymentDrawerOpen(false)}
        targetTotal={isZeroTva ? totals.totalHT : totals.totalTTC}
        isZeroTva={isZeroTva}
        dateReference={dateDuBon}
        installments={
          paymentInstallments.length > 0
            ? (paymentInstallments.length === 1 && !hasUserEditedInstallments.current && paymentInstallments[0].statut !== "paye")
              ? [{
                  ...paymentInstallments[0],
                  montant_ttc: isZeroTva ? totals.totalHT : totals.totalTTC,
                  montant_ht: totals.totalHT
                }]
              : paymentInstallments
            : [
                {
                  date_paiement: dateDuBon || new Date().toISOString(),
                  montant_ttc: isZeroTva ? totals.totalHT : totals.totalTTC,
                  montant_ht: totals.totalHT,
                  statut: isPaye ? "paye" : "en_attente",
                  notes: "Échéance 1/1"
                }
              ]
        }
        onInstallmentsChange={newInsts => {
          hasUserEditedInstallments.current = true;
          setPaymentInstallments(newInsts);
          const allPaid = newInsts.length > 0 && newInsts.every(i => i.statut === "paye");
          setIsPaye(allPaid);
          if (newInsts.length === 1 && newInsts[0].numero_facture !== undefined) {
            const nextInv = newInsts[0].numero_facture || "";
            setNumeroFacture(nextInv);
            onNumeroFactureChange?.(nextInv);
          }
        }}
        readOnly={readOnly}
      />

      {/* Signature Modal */}
      {activeSignatureModal && (
        <SignaturePadModal
          isOpen={activeSignatureModal !== null}
          onClose={() => setActiveSignatureModal(null)}
          type={activeSignatureModal}
          title={activeSignatureModal === "depot" ? "Signature Dépôt Appareil (Signature 1)" : "Signature Retrait Client (Signature 2)"}
          initialSignataire={
            activeSignatureModal === "depot"
              ? (signataireDepot || [activeClient?.prenom, activeClient?.nom].filter(Boolean).join(" "))
              : (signataireRetrait || [activeClient?.prenom, activeClient?.nom].filter(Boolean).join(" "))
          }
          initialSignature={activeSignatureModal === "depot" ? signatureDepot : signatureRetrait}
          onSave={(sigDataUrl, sigName) => {
            const now = new Date().toISOString();
            if (activeSignatureModal === "depot") {
              setSignatureDepot(sigDataUrl);
              setSignataireDepot(sigName);
              if (!dateDepot) setDateDepot(now);
              showToast("Signature de dépôt enregistrée !");
            } else {
              setSignatureRetrait(sigDataUrl);
              setSignataireRetrait(sigName);
              const targetDate = dateRetrait || now;
              setDateRetrait(targetDate);
              setDateRetourEstimee(targetDate);
              setIsTermine(true);
              showToast("Signature de retrait enregistrée et intervention marquée comme terminée !");
            }
          }}
        />
      )}

      {/* Client Details Modal */}
      {isClientDetailsModalOpen && activeClient && (
        <ClientDetailsModal
          isOpen={isClientDetailsModalOpen}
          client={activeClient as any}
          onClose={() => setIsClientDetailsModalOpen(false)}
          onClientUpdated={async (updated) => {
            setLocalClient((prev: any) => ({ ...prev, ...updated }));
            if (onClientChange) onClientChange({ ...(activeClient as any), ...updated });
          }}
        />
      )}

      {/* Editor Incomplete Tasks Warning Modal */}
      {editorTasksWarningOpen && (
        <div className="fixed inset-0 z-[99995] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-amber-500/50 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-amber-950/50 space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Tâches non terminées</h3>
                <p className="text-xs text-[#8b949e]">Clôture de l'intervention</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
              <p className="font-semibold text-amber-300 mb-1">
                Attention, il reste des tâches à réaliser ({tasksList.filter(t => t.is_completed).length} sur {tasksList.length} terminées).
              </p>
              <p className="text-amber-200/80">
                Êtes-vous sûr de vouloir marquer cette intervention comme terminée ?
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditorTasksWarningOpen(false)}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorTasksWarningOpen(false);
                  proceedEditorDateCheck();
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-900/40 flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Oui, terminer l'intervention</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editor Retrait Date Choice Modal */}
      {editorRetraitChoiceOpen && (
        <div className="fixed inset-0 z-[99995] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Date de fin</h3>
                <p className="text-xs text-[#8b949e]">Clôture de l'intervention</p>
              </div>
            </div>

            {(() => {
              const existingFin = (dateRetrait || dateRetourEstimee || "").trim();
              const dateDebut = (dateDuBon || "").trim() || new Date().toISOString();

              return (
                <>
                  {existingFin ? (
                    <>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        Une date de fin estimée est déjà renseignée : <span className="font-bold text-white font-mono bg-[#0d1117] px-2 py-0.5 rounded border border-[#30363d]">{formatParisDateTime(existingFin)}</span>.
                      </p>
                      <p className="text-xs text-[#8b949e]">
                        Quelle date souhaitez-vous définir comme date de fin officielle ?
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        Aucune date de fin n'est renseignée pour cette intervention.
                      </p>
                      <p className="text-xs text-[#8b949e]">
                        Souhaitez-vous appliquer la date de début de l'intervention ou la date et l'heure actuelles ?
                      </p>
                    </>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    {existingFin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditorRetraitChoiceOpen(false);
                          setIsTermine(true);
                          setDateRetrait(existingFin);
                          setDateRetourEstimee(existingFin);
                          showToast("Statut Terminé activé (Date de fin conservée)");
                        }}
                        className="p-3 rounded-xl bg-blue-950/40 hover:bg-blue-900/60 border border-blue-700/60 text-blue-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs text-blue-300 group-hover:text-blue-100">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Conserver date de fin</span>
                        </div>
                        <span className="text-[10px] text-blue-300/70 font-mono">
                          {formatParisDateTime(existingFin)}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditorRetraitChoiceOpen(false);
                          setIsTermine(true);
                          setDateRetrait(dateDebut);
                          setDateRetourEstimee(dateDebut);
                          showToast("Statut Terminé activé (Date de début appliquée)");
                        }}
                        className="p-3 rounded-xl bg-blue-950/40 hover:bg-blue-900/60 border border-blue-700/60 text-blue-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs text-blue-300 group-hover:text-blue-100">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Mettre date de début</span>
                        </div>
                        <span className="text-[10px] text-blue-300/70 font-mono">
                          {formatParisDateTime(dateDebut)}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditorRetraitChoiceOpen(false);
                        const nowIso = new Date().toISOString();
                        setIsTermine(true);
                        setDateRetrait(nowIso);
                        setDateRetourEstimee(nowIso);
                        showToast("Statut Terminé activé (Date actuelle appliquée)");
                      }}
                      className="p-3 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-700/60 text-emerald-200 hover:text-white flex flex-col items-start gap-1 transition-all cursor-pointer group text-left"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-300 group-hover:text-emerald-100">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Maintenant (Date actuelle)</span>
                      </div>
                      <span className="text-[10px] text-emerald-300/70 font-mono">
                        {formatParisDateTime(new Date().toISOString())}
                      </span>
                    </button>
                  </div>
                </>
              );
            })()}

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => setEditorRetraitChoiceOpen(false)}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification Banner */}
      {toastNotification && (
        <div className="fixed top-6 right-6 z-50 animate-in slide-in-from-top-5 fade-in duration-300">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold ${
              toastNotification.type === "error"
                ? "bg-red-950/95 text-red-200 border-red-800"
                : toastNotification.type === "info"
                ? "bg-blue-950/95 text-blue-200 border-blue-800"
                : "bg-emerald-950/95 text-emerald-200 border-emerald-800"
            }`}
          >
            {toastNotification.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-red-400" />
            ) : toastNotification.type === "info" ? (
              <Info className="w-4 h-4 text-blue-400" />
            ) : (
              <Check className="w-4 h-4 text-emerald-400" />
            )}
            <span>{toastNotification.message}</span>
          </div>
        </div>
      )}

      {/* Intervention Bilan & Marges Modal */}
      <InterventionBilanModal
        isOpen={isBilanModalOpen}
        onClose={() => setIsBilanModalOpen(false)}
        totals={totals}
        prestationsList={prestationsList}
        produitsList={produitsList}
        ventesAbonnementsList={ventesAbonnementsList}
        abonnementsList={abonnementsList}
        ticketsList={ticketsList}
        partenairesList={partenairesList}
        isZeroTva={isZeroTva}
      />

      {/* Undo/Redo (CTRL+Z / CTRL+Y) Keyboard Shortcuts & Floating Action Buttons */}
      <HistoryShortcuts
        undo={handleUndo}
        redo={handleRedo}
        enabled={!readOnly && !isAnyModalActive}
      />
      {!readOnly && !isAnyModalActive && (
        <HistoryFloatingButtons
          undo={handleUndo}
          redo={handleRedo}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      )}
    </div>
  );
}
