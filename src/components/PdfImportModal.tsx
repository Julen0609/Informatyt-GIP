"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {
  X,
  FileText,
  CheckCircle,
  AlertCircle,
  User,
  Plus,
  Trash2,
  Calendar,
  DollarSign,
  ChevronDown,
  Sparkles,
  ArrowRight,
  Search,
  Check,
  Building,
  Building2,
  Mail,
  Phone,
  MapPin,
  HelpCircle,
  Loader2,
  Wrench,
  Package,
  Receipt,
  BookmarkPlus,
  Unlink,
  Ticket,
  ShieldCheck,
  Copy,
  Terminal,
  Link2
} from "lucide-react";
import {
  ExtractedClientData,
  ExtractedItemData,
  findBestClientMatch,
  findBestItemMatch,
  parseFrenchDateToIso,
  stringSimilarity
} from "@/lib/matchingUtils";
import { NumericInput } from "@/components/NumericInput";
import CustomDatePicker from "@/components/CustomDatePicker";
import { syncInterventionPayments } from "@/lib/paymentService";
import { saveInterventionTasks, fetchCatalogueTasks } from "@/lib/taskService";
import LinkAbonnementModal from "@/components/LinkAbonnementModal";
import LinkTicketModal from "@/components/LinkTicketModal";
import { AbonnementLine, TicketLine } from "@/components/InterventionEditor";
import DuplicateInterventionModal from "@/components/DuplicateInterventionModal";
import DuplicateInvoiceModal from "@/components/DuplicateInvoiceModal";
import { checkForDuplicateIntervention } from "@/lib/duplicateInterventionService";
import { checkDuplicateInvoice, ExistingInvoiceMatch } from "@/lib/duplicateInvoiceService";
import { searchAndSortClients } from "@/lib/clientSearchUtils";

export interface ExtractedPdfPayload {
  num_facture: string | null;
  date_emission: string | null;
  client: ExtractedClientData;
  produits_et_prestations: ExtractedItemData[];
  raw_text?: string;
  methode_extraction?: string;
}

export interface ImportedPdfFormData {
  client: any;
  clientTelephonesList: { titre: string; numero: string; nom: string; prenom: string }[];
  dateDuBon: string;
  numeroFacture: string;
  vendeurId: string | null;
  beneficiaireId: string | null;
  isSansTva: boolean;
  isPaye: boolean;
  prestationsList: any[];
  produitsList: any[];
  ticketsList?: any[];
  abonnementsList?: any[];
}

interface PdfImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  extractedData: ExtractedPdfPayload | null;
  initialClients?: any[];
  initialInterTypes?: any[];
  initialArticles?: any[];
  initialTechniciens?: any[];
  onSuccess: (interventionId: string) => void;
  onApplyToForm?: (data: ImportedPdfFormData) => void;
  customZIndex?: string;
}

interface InterventionLineState {
  id: string;
  matchType: "prestation" | "produit" | "ticket" | "antivirus" | "custom";
  typeId: string | null;
  nom: string;
  extractedDesignation?: string;
  durationMinutes?: number;
  quantite: number;
  prix_ht: number;
  remise: number;
  is_offert: boolean;
  is_hourly: boolean;
  confidenceScore: number;
  addToCatalogue?: boolean;
  catalogueTargetType?: "produit" | "prestation";
  linkedAbonnement?: AbonnementLine | null;
  linkedTicket?: TicketLine | null;
}

export default function PdfImportModal({
  isOpen,
  onClose,
  extractedData,
  initialClients,
  initialInterTypes,
  initialArticles,
  initialTechniciens,
  onSuccess,
  onApplyToForm,
  customZIndex
}: PdfImportModalProps) {
  // Master lists loaded from DB
  const [allClients, setAllClients] = useState<any[]>(() => initialClients || []);
  const [allInterTypes, setAllInterTypes] = useState<any[]>(() => initialInterTypes || []);
  const [allArticles, setAllArticles] = useState<any[]>(() => initialArticles || []);
  const [techniciens, setTechniciens] = useState<any[]>(() => initialTechniciens || []);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);
  const cachedMetaRef = useRef<{
    clients: any[];
    interTypes: any[];
    articles: any[];
    techs: any[];
  } | null>(null);

  // Client configuration
  const [clientMode, setClientMode] = useState<"match" | "create">("create");
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [clientSearchQuery, setClientSearchQuery] = useState<string>("");
  const [clientMatchReason, setClientMatchReason] = useState<string>("");
  const [clientMatchScore, setClientMatchScore] = useState<number>(0);

  // New client form fields (pre-filled from PDF)
  const [newClientForm, setNewClientForm] = useState({
    nom: "",
    prenom: "",
    societe: "",
    isPro: false,
    email: "",
    phone: "",
    adresse: "",
    code_postal: "",
    ville: "",
    pays: "France",
    siren: ""
  });

  // Intervention details
  const [dateDuBon, setDateDuBon] = useState<string>(new Date().toISOString().substring(0, 10));
  const [numeroFacture, setNumeroFacture] = useState<string>("");
  const [vendeurId, setVendeurId] = useState<string>("");
  const [beneficiaireId, setBeneficiaireId] = useState<string>("");
  const [isSansTva, setIsSansTva] = useState<boolean>(false);
  const [isPaye, setIsPaye] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>("");

  // Items / Lines configuration
  const [lines, setLines] = useState<InterventionLineState[]>([]);
  const [activeSearchLineId, setActiveSearchLineId] = useState<string | null>(null);
  const [itemSearchText, setItemSearchText] = useState<string>("");

  // Link Abonnement Modal state
  const [isLinkAboModalOpen, setIsLinkAboModalOpen] = useState<boolean>(false);
  const [linkingLineId, setLinkingLineId] = useState<string | null>(null);

  // Link Ticket Modal state
  const [isLinkTicketModalOpen, setIsLinkTicketModalOpen] = useState<boolean>(false);
  const [linkingTicketLineId, setLinkingTicketLineId] = useState<string | null>(null);

  // Saving state & Notification
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Duplicate Check Modal State
  const [duplicateWarning, setDuplicateWarning] = useState<{
    isOpen: boolean;
    similarityScore: number;
    existingIntervention: any;
    reasons: string[];
    currentData: any;
    pendingSaveAction: (() => Promise<void>) | null;
  }>({
    isOpen: false,
    similarityScore: 0,
    existingIntervention: null,
    reasons: [],
    currentData: null,
    pendingSaveAction: null
  });

  // Duplicate Invoice Modal State (INT090)
  const [duplicateInvoiceWarning, setDuplicateInvoiceWarning] = useState<{
    isOpen: boolean;
    match: ExistingInvoiceMatch | null;
  }>({
    isOpen: false,
    match: null
  });

  // Debug raw text state
  const [showRawDebug, setShowRawDebug] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);

  // Load database metadata when modal opens
  useEffect(() => {
    if (!isOpen) return;

    async function loadData() {
      // 1. Réutiliser le cache local si disponible
      if (cachedMetaRef.current) {
        setAllClients(cachedMetaRef.current.clients);
        setAllInterTypes(cachedMetaRef.current.interTypes);
        setAllArticles(cachedMetaRef.current.articles);
        setTechniciens(cachedMetaRef.current.techs);
        applyExtractedPayload(
          cachedMetaRef.current.clients,
          cachedMetaRef.current.interTypes,
          cachedMetaRef.current.articles,
          cachedMetaRef.current.techs
        );
        return;
      }

      setIsLoadingMeta(true);
      try {
        const needClients = (!initialClients || initialClients.length === 0);
        const needTypes = (!initialInterTypes || initialInterTypes.length === 0);
        const needArts = (!initialArticles || initialArticles.length === 0);
        const needTechs = (!initialTechniciens || initialTechniciens.length === 0);

        const promises: PromiseLike<any>[] = [];

        let loadedClients: any[] = initialClients || [];
        if (needClients) {
          promises.push(
            supabase
              .from("clients" as any)
              .select("id, nom, prenom, societe, email, adresse, code_postal, ville, pays, en_lien_avec, telephones_client(numero)")
              .then(res => {
                loadedClients = (res.data as any[]) || [];
              })
          );
        }

        let loadedTypes: any[] = initialInterTypes || [];
        if (needTypes) {
          promises.push(
            supabase
              .from("interventions_types_sur_site" as any)
              .select("*")
              .order("nom")
              .then(res => {
                loadedTypes = (res.data as any[]) || [];
              })
          );
        }

        let loadedArts: any[] = initialArticles || [];
        if (needArts) {
          promises.push(
            supabase
              .from("produits_types" as any)
              .select("id, nom, prix_vente_ht, prix_achat_ht")
              .order("nom")
              .then(res => {
                loadedArts = (res.data as any[]) || [];
              })
          );
        }

        let loadedTechs: any[] = initialTechniciens || [];
        if (needTechs) {
          promises.push(
            supabase
              .from("techniciens" as any)
              .select("id, nom, prenom")
              .order("prenom")
              .then(res => {
                loadedTechs = (res.data as any[]) || [];
              })
          );
        }

        if (promises.length > 0) {
          await Promise.all(promises);
        }

        const normalizedClients = loadedClients.map(c => {
          let phoneList: string[] = [];
          if (Array.isArray(c.phones) && c.phones.length > 0) {
            phoneList = c.phones;
          } else if (Array.isArray(c.telephones_client) && c.telephones_client.length > 0) {
            phoneList = c.telephones_client.map((t: any) => typeof t === "string" ? t : (t?.numero || "")).filter(Boolean);
          } else if (c.phone) {
            phoneList = [c.phone];
          }
          return {
            ...c,
            phones: phoneList,
            phone: phoneList[0] || c.phone || ""
          };
        });

        cachedMetaRef.current = {
          clients: normalizedClients,
          interTypes: loadedTypes,
          articles: loadedArts,
          techs: loadedTechs
        };

        setAllClients(normalizedClients);
        setAllInterTypes(loadedTypes);
        setAllArticles(loadedArts);
        setTechniciens(loadedTechs);

        applyExtractedPayload(normalizedClients, loadedTypes, loadedArts, loadedTechs);
      } catch (err: any) {
        console.error("Error loading PDF modal metadata:", err);
      } finally {
        setIsLoadingMeta(false);
      }
    }

    function applyExtractedPayload(
      clientsList: any[],
      typesList: any[],
      artsList: any[],
      techsList: any[]
    ) {
      // Set default Christophe technician
      const chris = techsList.find(t =>
        (t.nom && t.nom.toLowerCase().includes("leglise")) ||
        (t.prenom && t.prenom.toLowerCase().includes("christophe"))
      );
      if (chris) {
        setVendeurId(chris.id);
        setBeneficiaireId(chris.id);
      } else if (techsList.length > 0) {
        setVendeurId(techsList[0].id);
        setBeneficiaireId(techsList[0].id);
      }

      // Initialize from extracted data
      if (extractedData) {
        // 1. Date & Facture
        const parsedDate = parseFrenchDateToIso(extractedData.date_emission);
        setDateDuBon(parsedDate);
        setNumeroFacture(extractedData.num_facture || "");
        setIsPaye(false);

        // 2. Client matching
        const extClient = extractedData.client || {};
        const matchRes = findBestClientMatch(extClient, clientsList);

        if (matchRes.matchedClient && matchRes.confidenceScore >= 55) {
          setClientMode("match");
          setSelectedClientId(matchRes.matchedClient.id);
          setClientMatchScore(matchRes.confidenceScore);
          setClientMatchReason(matchRes.matchReason);
        } else {
          setClientMode("create");
          setSelectedClientId("");
          setClientMatchScore(matchRes.confidenceScore);
          setClientMatchReason(matchRes.matchReason);
        }

        // Parse code postal, ville, pays, siren, and clean street address
        let rawAddress = extClient.adresse || "";
        let cp = (extClient as any).code_postal || "";
        let v = (extClient as any).ville || "";
        let p = (extClient as any).pays || "France";
        let siren = (extClient as any).siren || "";

        // 1. Detect SIREN / SIRET (9 or 14 digits) isolated or at beginning
        const sirenMatch = rawAddress.match(/(?:^|[,\s])(\d{9}|\d{14})(?:[,\s]|$)/);
        if (sirenMatch) {
          if (!siren) siren = sirenMatch[1];
          rawAddress = rawAddress.replace(sirenMatch[1], "").replace(/^[\s,;:-]+/, "").trim();
        }

        // 2. Detect Pays if present in string (France, Belgique, etc.)
        if (/\b(?:france|belgique|suisse|luxembourg)\b/i.test(rawAddress)) {
          const paysMatch = rawAddress.match(/\b(france|belgique|suisse|luxembourg)\b/i);
          if (paysMatch) {
            p = paysMatch[1].charAt(0).toUpperCase() + paysMatch[1].slice(1).toLowerCase();
            rawAddress = rawAddress.replace(/[-,\s]*\b(?:france|belgique|suisse|luxembourg)\b/gi, "").trim();
          }
        }

        // 3. Detect Code postal and Ville (e.g. 67300 SCHILTIGHEIM)
        const cpCityMatch = rawAddress.match(/\b(\d{5})\s+([A-Za-zÀ-ÿ\s'-]+)$/i) || rawAddress.match(/\b(\d{5})\s+([A-Za-zÀ-ÿ\s'-]+)(?:,|$)/i);
        if (cpCityMatch) {
          if (!cp) cp = cpCityMatch[1];
          if (!v) v = cpCityMatch[2].replace(/-\s*France/i, "").trim();
          rawAddress = rawAddress.replace(cpCityMatch[0], "").trim();
        }

        const streetAddress = rawAddress.replace(/^[\s,;:-]+|[\s,;:-]+$/g, "").trim();

        // Pre-fill new client form
        const companyKeywordsRegex = /\b(?:SARL|SAS|SASU|EURL|SA|SCI|SNC|SELARL|SCP|GIE|GROUP|GROUPE|HOLDING|LOCATION|AGENCE|BUREAU|STUDIO|ATELIER|SERVICES?|SOLUTIONS?|CONSULTING|CONSEILS?|COMMERCE|DISTRIBUTION|TRANSPORTS?|LOGISTIQUE|INFORMATIQUE|DIGITAL|TECHNOLOG(?:Y|IES)|TECH|SYSTEMS?|SYST[ÈE]MES?|MANAGEMENT|PARTNERS|ASSOCIATION|COOP[ÉE]RATIVE|[ÉE]TS|[ÉE]TABLISSEMENTS?|SOCI[ÉE]T[ÉE]|CIE|COMPAGNIE|FRANCE|EUROPE|INTERNATIONAL|GMBH|LTD|LLC|INC|CORP)\b/i;

        const rawSociete = (extClient as any)?.societe || "";
        const fullClientName = (extClient.nom_client_complet || [extClient.prenom, extClient.nom].filter(Boolean).join(" ")).trim();
        const isDetectedPro = Boolean(rawSociete) || Boolean((extClient as any)?.is_pro) || companyKeywordsRegex.test(fullClientName || "");

        let initialSociete = "";
        let initialNom = "";
        let initialPrenom = "";

        if (isDetectedPro) {
          initialSociete = (rawSociete || fullClientName).trim();
          initialNom = "";
          initialPrenom = "";
        } else {
          initialNom = extClient.nom ? extClient.nom.toUpperCase() : (fullClientName ? fullClientName.toUpperCase() : "");
          initialPrenom = extClient.prenom || "";
        }

        setNewClientForm({
          nom: initialNom,
          prenom: initialPrenom,
          societe: initialSociete,
          isPro: isDetectedPro,
          email: extClient.email || "",
          phone: extClient.numero_telephone || "",
          adresse: streetAddress,
          code_postal: cp,
          ville: v,
          pays: p,
          siren: siren
        });

        // 3. Lines matching (exclude legal notices, penalties, recovery fees, banking mentions)
        const legalNoticeRegex = /indemnit[ée]\s+forfaitaire|frais\s+de\s+recouvrement|retard\s+de\s+paiement|p[ée]nalit[ée]s?\s+de\s+retard|\bescompte\b|clause\s+de\s+r[ée]serve|r[ée]serve\s+de\s+propri[ée]t[ée]|taux\s+(?:d['’]int[ée]r[êe]t|annuel|l[ée]gal)|int[ée]r[êe]ts?\s+(?:de\s+retard|l[ée]gaux|l[ée]gal)|date\s+d['’][ée]ch[ée]ance|moyen\s+de\s+paiement|modalit[ée]s?\s+de\s+(?:paiement|r[ée]glement)|conditions?\s+(?:g[ée]n[ée]rales?|de\s+paiement|de\s+r[ée]glement)|code\s+de\s+commerce|art(?:\.|icle)?\s*(?:d\.?\s*441|l\.?\s*441|293\s*b)|\b(?:iban|bic|rib)\b/i;
        const rawItems = (extractedData.produits_et_prestations || []).filter(item => !legalNoticeRegex.test(item.designation || ""));
        const initialLines: InterventionLineState[] = rawItems.map((item, idx) => {
          const itemMatch = findBestItemMatch(item, typesList, artsList);
          const matchedName = itemMatch.matchedItem ? (itemMatch.matchedItem.nom || itemMatch.matchedItem.designation) : null;
          return {
            id: `line_${Date.now()}_${idx}`,
            matchType: itemMatch.matchType,
            typeId: itemMatch.matchedItem?.id || null,
            nom: matchedName || item.designation || "Prestation",
            extractedDesignation: item.designation || "",
            durationMinutes: itemMatch.durationMinutes || (itemMatch.matchType === "ticket" ? 60 : undefined),
            quantite: item.quantite || 1,
            prix_ht: item.cout_ht_unitaire || 0,
            remise: 0,
            is_offert: false,
            is_hourly: itemMatch.matchedItem?.is_hourly ?? (item.designation?.toLowerCase().includes("heure") || (item as any).unit?.includes("heure") || (item.quantite % 1 !== 0)),
            confidenceScore: itemMatch.confidenceScore
          };
        });

        setLines(initialLines.length > 0 ? initialLines : [
          {
            id: `line_${Date.now()}_0`,
            matchType: "custom",
            typeId: null,
            nom: "Prestation générale",
            extractedDesignation: "",
            quantite: 1,
            prix_ht: 0,
            remise: 0,
            is_offert: false,
            is_hourly: false,
            confidenceScore: 0
          }
        ]);
      }
    }

    loadData();
  }, [isOpen, extractedData]);

  // Selected client object
  const currentSelectedClient = useMemo(() => {
    return allClients.find(c => c.id === selectedClientId) || null;
  }, [allClients, selectedClientId]);

  // Filtered clients for autocomplete
  const filteredClients = useMemo(() => {
    let list = allClients;
    if (clientSearchQuery.trim()) {
      list = searchAndSortClients(allClients, clientSearchQuery);
    }

    // Always put selected client at the very top of the list
    if (selectedClientId) {
      const selected = allClients.find(c => c.id === selectedClientId);
      const others = list.filter(c => c.id !== selectedClientId);
      if (selected && (!clientSearchQuery.trim() || list.some(c => c.id === selectedClientId))) {
        return [selected, ...others.slice(0, 14)];
      }
    }
    return list.slice(0, 15);
  }, [allClients, clientSearchQuery, selectedClientId]);

  // Financial Totals
  const { totalHT, totalTVA, totalTTC } = useMemo(() => {
    const ht = lines.reduce((acc, l) => {
      if (l.is_offert) return acc;
      const unit = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
      return acc + unit * (Number(l.quantite) || 1);
    }, 0);

    const tva = isSansTva ? 0 : ht * 0.20;
    const ttc = ht + tva;

    return { totalHT: ht, totalTVA: tva, totalTTC: ttc };
  }, [lines, isSansTva]);

  // Toggle between Consommateur and Entreprise
  const handleToggleClientType = (toPro: boolean) => {
    setNewClientForm(prev => {
      if (prev.isPro === toPro) return prev;
      if (toPro) {
        // Passer à Entreprise : tout glisser dans societe, vider nom et prenom
        const merged = prev.societe.trim() || [prev.prenom, prev.nom].filter(Boolean).join(" ").trim();
        return {
          ...prev,
          isPro: true,
          societe: merged,
          nom: "",
          prenom: ""
        };
      } else {
        // Passer à Consommateur : restaurer nom et prenom depuis societe si nom vide
        let newNom = prev.nom;
        let newPrenom = prev.prenom;
        if (!newNom.trim() && prev.societe.trim()) {
          const parts = prev.societe.trim().split(/\s+/);
          if (parts.length === 1) {
            newNom = parts[0].toUpperCase();
            newPrenom = "";
          } else {
            newPrenom = parts[0];
            newNom = parts.slice(1).join(" ").toUpperCase();
          }
        }
        return {
          ...prev,
          isPro: false,
          nom: newNom,
          prenom: newPrenom,
          societe: ""
        };
      }
    });
  };

  // Line Handlers
  const handleAddLine = () => {
    setLines(prev => [
      ...prev,
      {
        id: `line_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        matchType: "custom",
        typeId: null,
        nom: "",
        quantite: 1,
        prix_ht: 0,
        remise: 0,
        is_offert: false,
        is_hourly: false,
        confidenceScore: 0
      }
    ]);
  };

  const handleRemoveLine = (id: string) => {
    setLines(prev => prev.filter(l => l.id !== id));
  };

  const handleUpdateLine = (id: string, updates: Partial<InterventionLineState>) => {
    setLines(prev => prev.map(l => (l.id === id ? { ...l, ...updates } : l)));
  };

  const handleSelectPresetForLine = (lineId: string, item: any, type: "prestation" | "produit" | "custom") => {
    const existingLine = lines.find(l => l.id === lineId);
    // Keep the extracted invoice price if already set (> 0), otherwise fallback to item catalog price
    const currentPrice = existingLine && existingLine.prix_ht > 0 ? existingLine.prix_ht : (
      type === "prestation" ? (Number(item?.prix_ht) || 0) : (Number(item?.prix_vente_ht || item?.prix_ht) || 0)
    );

    if (type === "custom") {
      handleUpdateLine(lineId, {
        matchType: "custom",
        typeId: null,
        nom: existingLine?.extractedDesignation || existingLine?.nom || "Ligne libre",
        confidenceScore: 0
      });
    } else if (type === "prestation") {
      handleUpdateLine(lineId, {
        matchType: "prestation",
        typeId: item.id,
        nom: item.nom,
        prix_ht: currentPrice,
        is_hourly: !!item.is_hourly,
        confidenceScore: 100
      });
    } else if (type === "produit") {
      handleUpdateLine(lineId, {
        matchType: "produit",
        typeId: item.id,
        nom: item.nom || item.designation,
        prix_ht: currentPrice,
        is_hourly: false,
        confidenceScore: 100
      });
    }
    setActiveSearchLineId(null);
    setItemSearchText("");
  };

  const handleAbonnementSelected = (selectedAbo: AbonnementLine) => {
    if (linkingLineId) {
      handleUpdateLine(linkingLineId, {
        matchType: "antivirus",
        typeId: selectedAbo.id || null,
        nom: selectedAbo.nom_abonnement || "Antivirus",
        prix_ht: selectedAbo.prix_client !== undefined ? selectedAbo.prix_client : 0,
        remise: selectedAbo.remise || 0,
        is_offert: Boolean(selectedAbo.is_offert),
        confidenceScore: 100,
        linkedAbonnement: selectedAbo
      });
    }
    setIsLinkAboModalOpen(false);
    setLinkingLineId(null);
  };

  const handleTicketSelected = (selectedTicket: TicketLine) => {
    if (linkingTicketLineId) {
      handleUpdateLine(linkingTicketLineId, {
        matchType: "ticket",
        typeId: selectedTicket.id || null,
        nom: selectedTicket.nom || "Ticket Temps",
        durationMinutes: selectedTicket.minutes || 60,
        prix_ht: selectedTicket.prix_ht !== undefined ? selectedTicket.prix_ht : 0,
        remise: selectedTicket.remise || 0,
        is_offert: Boolean(selectedTicket.is_offert),
        confidenceScore: 100,
        linkedTicket: selectedTicket
      });
    }
    setIsLinkTicketModalOpen(false);
    setLinkingTicketLineId(null);
  };

  // Helper to persist new items into catalogue if marked
  const ensureCatalogueItemsCreated = async (currentLines: InterventionLineState[]): Promise<InterventionLineState[]> => {
    const updatedLines = [...currentLines];

    for (let i = 0; i < updatedLines.length; i++) {
      const line = updatedLines[i];
      if (line.matchType === "custom" && line.addToCatalogue && line.nom.trim()) {
        try {
          if (line.catalogueTargetType === "prestation") {
            const { data: newPresta, error: prestaErr } = await supabase
              .from("interventions_types_sur_site" as any)
              .insert([{
                nom: line.nom.trim(),
                prix_ht: Number(line.prix_ht) || 0,
                is_hourly: !!line.is_hourly
              }])
              .select("id")
              .single();

            if (!prestaErr && newPresta) {
              updatedLines[i] = {
                ...line,
                matchType: "prestation",
                typeId: (newPresta as any).id,
                confidenceScore: 100
              };
            }
          } else {
            // Default to produit
            const { data: newProd, error: prodErr } = await supabase
              .from("produits_types" as any)
              .insert([{
                nom: line.nom.trim(),
                prix_vente_ht: Number(line.prix_ht) || 0,
                prix_achat_ht: 0
              }])
              .select("id")
              .single();

            if (!prodErr && newProd) {
              updatedLines[i] = {
                ...line,
                matchType: "produit",
                typeId: (newProd as any).id,
                confidenceScore: 100
              };
            }
          }
        } catch (catErr) {
          console.warn("Could not save custom line to catalogue:", catErr);
        }
      }
    }
    return updatedLines;
  };

  // Helper to ensure client is resolved/created
  const ensureClientResolved = async (): Promise<{ clientObj: any; clientId: string }> => {
    let finalClientId = selectedClientId;
    let finalClientObj = currentSelectedClient;

    if (clientMode === "create") {
      if (newClientForm.isPro) {
        if (!newClientForm.societe.trim()) {
          throw new Error("Veuillez renseigner le nom de la société.");
        }
      } else {
        if (!newClientForm.nom.trim() && !newClientForm.prenom.trim()) {
          throw new Error("Veuillez renseigner le nom ou le prénom du client.");
        }
      }

      const PRO_GROUP_ID = "be925f93-f39d-4a69-b7a3-9b80232b9cc8";
      const PARTICULIER_GROUP_ID = "53d1d396-e123-4caf-9ba1-e52079fb5717";

      const clientPayload = {
        nom: newClientForm.isPro
          ? newClientForm.societe.trim().toUpperCase()
          : (newClientForm.nom ? newClientForm.nom.trim().toUpperCase() : (newClientForm.prenom ? newClientForm.prenom.trim() : "Client")),
        prenom: newClientForm.isPro ? "" : (newClientForm.prenom ? newClientForm.prenom.trim() : ""),
        societe: newClientForm.isPro ? newClientForm.societe.trim() : null,
        group_id: newClientForm.isPro ? PRO_GROUP_ID : PARTICULIER_GROUP_ID,
        groupe: newClientForm.isPro ? "Professionels" : "Particuliers",
        email: newClientForm.email ? newClientForm.email.trim() : null,
        adresse: newClientForm.adresse ? newClientForm.adresse.trim() : null,
        code_postal: newClientForm.code_postal ? newClientForm.code_postal.trim() : null,
        ville: newClientForm.ville ? newClientForm.ville.trim() : null,
        pays: newClientForm.pays || "France",
        siren: newClientForm.siren ? newClientForm.siren.trim() : null,
        date_acquisition: new Date().toISOString()
      };

      const { data: createdClient, error: clientErr } = await supabase
        .from("clients" as any)
        .insert([clientPayload])
        .select("*")
        .single();

      if (clientErr) throw clientErr;
      finalClientId = (createdClient as any).id;
      finalClientObj = createdClient;

      // Insert phone if provided
      if (newClientForm.phone && newClientForm.phone.trim()) {
        await supabase.from("telephones_client" as any).insert([{
          client_id: finalClientId,
          titre: newClientForm.isPro ? "Pro" : "Portable",
          numero: newClientForm.phone.trim(),
          nom: newClientForm.isPro ? newClientForm.societe.trim() : (newClientForm.nom || null),
          prenom: newClientForm.isPro ? null : (newClientForm.prenom || null)
        }]);
        finalClientObj.phone = newClientForm.phone.trim();
      }
    }

    if (!finalClientId || !finalClientObj) {
      throw new Error("Veuillez sélectionner ou créer un client.");
    }

    return { clientObj: finalClientObj, clientId: finalClientId };
  };

  // Primary Action: Valider & Transférer dans l'Éditeur d'Intervention
  const handleApplyToEditor = async () => {
    setErrorMsg(null);
    setIsSaving(true);

    try {
      // 1. Resolve client
      const { clientObj } = await ensureClientResolved();

      // 2. Persist new catalog items if checked
      const resolvedLines = await ensureCatalogueItemsCreated(lines);

      const bonIso = dateDuBon.includes("T")
        ? new Date(dateDuBon).toISOString()
        : new Date(`${dateDuBon}T12:00:00`).toISOString();

      // 3. Map Prestation Lines (excluding products, tickets and antivirus)
      const mappedPrestations = resolvedLines
        .filter(l => l.matchType === "prestation" || l.matchType === "custom")
        .map((l, idx) => ({
          id: `presta_${Date.now()}_${idx}`,
          typeId: l.typeId && !l.typeId.startsWith("temp_") ? l.typeId : null,
          nom: l.nom.trim() || "Prestation",
          prix_ht: Number(l.prix_ht) || 0,
          quantite_heures: Number(l.quantite) || 1,
          is_hourly: !!l.is_hourly || (Number(l.quantite) % 1 !== 0),
          is_offert: !!l.is_offert,
          remise: Number(l.remise) || 0
        }));

      // 4. Map Product Lines
      const mappedProduits = resolvedLines
        .filter(l => l.matchType === "produit")
        .map((p, idx) => ({
          id: `prod_${Date.now()}_${idx}`,
          produit_type_id: p.typeId || null,
          nom_produit: p.nom.trim() || "Article",
          prix_unitaire: Number(p.prix_ht) || 0,
          quantite: Number(p.quantite) || 1,
          remise: Number(p.remise) || 0,
          prix_achat: 0,
          type_transaction: "vente" as const,
          is_offert: !!p.is_offert
        }));

      // 5. Map Ticket Lines (Link existing or Create new)
      const mappedTickets: TicketLine[] = resolvedLines
        .filter(l => l.matchType === "ticket")
        .map((t, idx) => {
          if (t.linkedTicket) {
            return {
              ...t.linkedTicket,
              nom: t.nom.trim() || t.linkedTicket.nom || "Ticket Temps",
              minutes: Number(t.durationMinutes) || t.linkedTicket.minutes || 60,
              prix_ht: Number(t.prix_ht) !== undefined ? Number(t.prix_ht) : (t.linkedTicket.prix_ht || 0),
              remise: Number(t.remise) || t.linkedTicket.remise || 0,
              is_offert: !!t.is_offert
            };
          }
          // Nouvelle création de ticket si non lié
          return {
            id: undefined,
            nom: t.nom.trim() || "Ticket Temps",
            minutes: Number(t.durationMinutes) || 60,
            prix_ht: Number(t.prix_ht) || 0,
            is_offert: !!t.is_offert,
            remise: Number(t.remise) || 0,
            date_ticket: bonIso
          };
        });

      // 6. Map Antivirus / Abonnement Lines
      const mappedAbonnements: AbonnementLine[] = resolvedLines
        .filter(l => l.matchType === "antivirus")
        .map((a, idx) => {
          if (a.linkedAbonnement) {
            return {
              ...a.linkedAbonnement,
              nom_abonnement: a.nom.trim() || a.linkedAbonnement.nom_abonnement || "Antivirus",
              prix_client: Number(a.prix_ht) !== undefined ? Number(a.prix_ht) : (a.linkedAbonnement.prix_client || 0),
              remise: Number(a.remise) || a.linkedAbonnement.remise || 0,
              is_offert: !!a.is_offert
            };
          }
          return {
            id: a.typeId && !a.typeId.startsWith("temp_") ? a.typeId : undefined,
            pack_id: "",
            nom_abonnement: a.nom.trim() || "Antivirus",
            status_id: "",
            prix_client: Number(a.prix_ht) || 0,
            is_offert: !!a.is_offert,
            remise: Number(a.remise) || 0
          };
        });

      const phonesList = clientObj.phone
        ? [{ titre: "Portable", numero: clientObj.phone, nom: clientObj.nom || "", prenom: clientObj.prenom || "" }]
        : [{ titre: "Portable", numero: "", nom: "", prenom: "" }];

      if (onApplyToForm) {
        onApplyToForm({
          client: clientObj,
          clientTelephonesList: phonesList,
          dateDuBon: bonIso,
          numeroFacture: numeroFacture.trim(),
          vendeurId: vendeurId || null,
          beneficiaireId: beneficiaireId || null,
          isSansTva,
          isPaye,
          prestationsList: mappedPrestations,
          produitsList: mappedProduits,
          ticketsList: mappedTickets,
          abonnementsList: mappedAbonnements
        });
      }

      onClose();
    } catch (err: any) {
      console.error("Error applying PDF intervention to editor:", err);
      setErrorMsg(err.message || "Une erreur est survenue.");
    } finally {
      setIsSaving(false);
    }
  };

  // Direct 1-Click Save (Alternative)
  const handleCreateIntervention = async (forceBypassDuplicate = false, forceBypassDuplicateInvoice = false) => {
    setErrorMsg(null);
    setIsSaving(true);

    try {
      const { clientId: finalClientId } = await ensureClientResolved();
      const resolvedLines = await ensureCatalogueItemsCreated(lines);

      // Anti-duplicate invoice check before saving (INT090)
      if (numeroFacture && numeroFacture.trim() && !forceBypassDuplicateInvoice) {
        const invDupCheck = await checkDuplicateInvoice(numeroFacture.trim());
        if (invDupCheck.isDuplicate && invDupCheck.match) {
          setDuplicateInvoiceWarning({
            isOpen: true,
            match: invDupCheck.match
          });
          setIsSaving(false);
          return;
        }
      }

      // Anti-duplicate check before saving
      if (!forceBypassDuplicate) {
        const allPdfLines = lines.map(l => ({
          nom: l.nom,
          prix_ht: l.prix_ht,
          quantite: l.quantite
        }));

        const dupCheck = await checkForDuplicateIntervention({
          clientId: finalClientId,
          targetDate: dateDuBon,
          totalHT: totalHT,
          lines: allPdfLines
        });

        if (dupCheck.isDuplicateLikely && dupCheck.bestMatch) {
          setDuplicateWarning({
            isOpen: true,
            similarityScore: dupCheck.similarityScore,
            existingIntervention: dupCheck.bestMatch,
            reasons: dupCheck.reasons,
            currentData: {
              clientName: currentSelectedClient?.societe || `${currentSelectedClient?.prenom || ""} ${currentSelectedClient?.nom || ""}`.trim() || newClientForm.societe || newClientForm.nom || "Client",
              date: dateDuBon,
              totalHT: totalHT,
              linesCount: lines.length,
              linesSummary: lines.map(l => l.nom).slice(0, 6)
            },
            pendingSaveAction: async () => {
              setDuplicateWarning(prev => ({ ...prev, isOpen: false }));
              await handleCreateIntervention(true);
            }
          });
          setIsSaving(false);
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const bonIso = dateDuBon.includes("T")
        ? new Date(dateDuBon).toISOString()
        : new Date(`${dateDuBon}T12:00:00`).toISOString();

      // 2. Insert Header record in interventions_sur_site
      const headerPayload = {
        client_id: finalClientId,
        vendeur_id: vendeurId || null,
        beneficiaire_id: beneficiaireId || null,
        date_du_bon: bonIso,
        notes: notes.trim() || null,
        is_sans_tva: isSansTva,
        is_trsh: false,
        is_termine: true,
        total_ca_ht: totalHT,
        ca_prestations_ht: resolvedLines.filter(l => l.matchType !== "produit").reduce((acc, l) => acc + (l.is_offert ? 0 : (l.prix_ht - l.remise) * l.quantite), 0),
        ca_produits_ht: resolvedLines.filter(l => l.matchType === "produit").reduce((acc, l) => acc + (l.is_offert ? 0 : (l.prix_ht - l.remise) * l.quantite), 0),
        created_at: nowIso
      };

      const { data: createdInter, error: interErr } = await supabase
        .from("interventions_sur_site" as any)
        .insert([headerPayload])
        .select("id")
        .single();

      if (interErr) throw interErr;
      const interId = (createdInter as any).id;

      // 3. Insert Service Lines (interventions_lignes_sur_site)
      const serviceLines = resolvedLines.filter(l => l.matchType !== "produit");
      if (serviceLines.length > 0) {
        const linesPayload = serviceLines.map(l => ({
          intervention_id: interId,
          inter_type_id: l.typeId && !l.typeId.startsWith("temp_") ? l.typeId : null,
          nom_prestation: l.nom.trim() || "Prestation",
          prix_ht: l.is_offert ? 0 : Number(l.prix_ht) || 0,
          quantite: Number(l.quantite) || 1,
          duree_minutes: l.is_hourly ? Number(l.quantite) * 60 : 0,
          is_hourly: !!l.is_hourly,
          is_offert: !!l.is_offert,
          remise: Number(l.remise) || 0,
          created_at: nowIso
        }));

        const { error: srvErr } = await supabase.from("interventions_lignes_sur_site" as any).insert(linesPayload);
        if (srvErr) console.error("Error inserting service lines:", srvErr);
      }

      // 4. Insert Products (produits_intervention)
      const productLines = resolvedLines.filter(l => l.matchType === "produit");
      if (productLines.length > 0) {
        const prodPayload = productLines.map(p => ({
          intervention_sur_site_id: interId,
          nom_produit: p.nom.trim() || "Article",
          type_transaction: "vente",
          prix_unitaire: Number(p.prix_ht) || 0,
          quantite: Number(p.quantite) || 1,
          remise: Number(p.remise) || 0,
          is_offert: !!p.is_offert,
          produit_type_id: p.typeId || null,
          created_at: nowIso
        }));

        const { error: prdErr } = await supabase.from("produits_intervention" as any).insert(prodPayload);
        if (prdErr) console.error("Error inserting products:", prdErr);
      }

      // 4b. Update Linked Abonnements (Antivirus)
      const antivirusLines = resolvedLines.filter(l => l.matchType === "antivirus" && (l.linkedAbonnement?.id || l.typeId));
      for (const a of antivirusLines) {
        const targetAboId = a.linkedAbonnement?.id || a.typeId;
        if (targetAboId && !targetAboId.startsWith("temp_")) {
          try {
            await supabase
              .from("abonnements" as any)
              .update({
                intervention_id: interId,
                client_id: finalClientId,
                prix_client: Number(a.prix_ht) || 0,
                remise: Number(a.remise) || 0,
                is_gift: !!a.is_offert,
                vendeur_id: vendeurId || null,
                beneficiaire_id: beneficiaireId || null
              })
              .eq("id", targetAboId);
          } catch (aboErr) {
            console.warn("Could not update linked abonnement:", aboErr);
          }
        }
      }

      // 4c. Process Tickets (Link existing or Create new)
      const ticketLines = resolvedLines.filter(l => l.matchType === "ticket");
      for (const t of ticketLines) {
        if (t.linkedTicket?.id) {
          try {
            await supabase
              .from("magic_tickets" as any)
              .update({
                intervention_id: interId,
                client_id: finalClientId,
                minutes_achetees: Number(t.durationMinutes) || 60,
                prix: Number(t.prix_ht) || 0,
                remise: Number(t.remise) || 0,
                is_offert: !!t.is_offert,
                tech_id: vendeurId || beneficiaireId || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
                tech_revenu_id: beneficiaireId || null
              })
              .eq("id", t.linkedTicket.id);
          } catch (tErr) {
            console.warn("Could not update linked ticket:", tErr);
          }
        } else {
          try {
            await supabase
              .from("magic_tickets" as any)
              .insert([{
                client_id: finalClientId,
                intervention_id: interId,
                minutes_achetees: Number(t.durationMinutes) || 60,
                minutes_restantes: Number(t.durationMinutes) || 60,
                prix: Number(t.prix_ht) || 0,
                remise: Number(t.remise) || 0,
                is_offert: !!t.is_offert,
                is_paid: true,
                tech_id: vendeurId || beneficiaireId || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
                tech_revenu_id: beneficiaireId || null,
                date_achat: bonIso,
                created_at: bonIso
              }]);
          } catch (tErr) {
            console.warn("Could not create new ticket:", tErr);
          }
        }
      }

      // 5. Sync Payment (paiement_interventions)
      await syncInterventionPayments(
        interId,
        [
          {
            date_paiement: bonIso,
            montant_ttc: totalTTC,
            montant_ht: totalHT,
            statut: (isPaye ? "paye" : "en_attente") as any,
            notes: "Échéance 1/1",
            numero_facture: numeroFacture.trim() || null
          }
        ],
        bonIso,
        totalTTC,
        totalHT,
        isPaye,
        numeroFacture.trim() || null
      );

      // 6. Generate Intervention Tasks from matched catalogue items
      const allTasksToInsert: any[] = [];
      let taskOrder = 0;

      for (const srv of serviceLines) {
        if (srv.typeId && !srv.typeId.startsWith("temp_")) {
          const templateTasks = await fetchCatalogueTasks(srv.typeId, "prestation");
          for (const t of templateTasks) {
            allTasksToInsert.push({
              intervention_id: interId,
              catalogue_item_id: srv.typeId,
              catalogue_type: "prestation",
              nom: t.nom,
              description: t.description || null,
              lien: t.lien || null,
              image_url: t.image_url || null,
              ordre: taskOrder++,
              is_completed: false
            });
          }
        }
      }

      for (const prod of productLines) {
        if (prod.typeId && !prod.typeId.startsWith("temp_")) {
          const templateTasks = await fetchCatalogueTasks(prod.typeId, "produit");
          for (const t of templateTasks) {
            allTasksToInsert.push({
              intervention_id: interId,
              catalogue_item_id: prod.typeId,
              catalogue_type: "produit",
              nom: t.nom,
              description: t.description || null,
              lien: t.lien || null,
              image_url: t.image_url || null,
              ordre: taskOrder++,
              is_completed: false
            });
          }
        }
      }

      if (allTasksToInsert.length > 0) {
        await saveInterventionTasks(interId, allTasksToInsert);
      }

      onSuccess(interId);
      onClose();
    } catch (err: any) {
      console.error("Error saving PDF intervention:", err);
      setErrorMsg(err.message || "Une erreur est survenue lors de la création de l'intervention.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !extractedData) return null;

  return (
    <div className={`fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center ${customZIndex || "z-50"} p-4 animate-in fade-in duration-200`}>
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-7xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-indigo-600/30 to-blue-600/20 text-indigo-400 rounded-xl border border-indigo-500/30 shadow-inner">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>Import & Matching Facture PDF</span>
                {extractedData.num_facture && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-950/80 border border-blue-800/80 text-blue-300 font-mono">
                    {extractedData.num_facture}
                  </span>
                )}
                {extractedData.methode_extraction === 'NIVEAU_1_FACTURX_XML' ? (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 flex items-center gap-1 font-medium">
                    <CheckCircle className="w-3 h-3 text-emerald-400" /> Factur-X XML
                  </span>
                ) : extractedData.methode_extraction === 'NIVEAU_2_3_SPATIAL_2D' ? (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-700/60 text-cyan-300 flex items-center gap-1 font-medium">
                    <Sparkles className="w-3 h-3 text-cyan-400" /> Moteur 2D Déterministe
                  </span>
                ) : null}
              </h3>
              <p className="text-xs text-[#8b949e]">
                Vérifiez et ajustez les correspondances avant de générer automatiquement l'intervention
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="bg-rose-950/50 border-b border-rose-800/60 px-6 py-3 flex items-center gap-3 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Unified Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          
          {/* SECTION 1: Client & Parameters Synthesis (Face-to-Face) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            
            {/* LEFT: Raw Document & Client Data (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-[#30363d]/60">
                <span className="text-xs font-bold text-[#8b949e] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-400" /> Données Brutes du PDF
                </span>
                <span className="text-[10px] text-gray-400 font-mono bg-[#21262d] px-2 py-0.5 rounded border border-[#30363d]">
                  Extraction auto
                </span>
              </div>

              {/* Facture & Date Info */}
              <div className="grid grid-cols-2 gap-3 bg-[#161b22] border border-[#30363d] p-3 rounded-xl">
                <div>
                  <span className="text-[10px] text-[#8b949e] block font-medium">Numéro de Facture</span>
                  <span className="text-xs font-bold font-mono text-white">
                    {extractedData.num_facture || "Non spécifié"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#8b949e] block font-medium">Date d'émission</span>
                  <span className="text-xs font-semibold text-white">
                    {extractedData.date_emission || "Non spécifiée"}
                  </span>
                </div>
              </div>

              {/* Client Brut */}
              <div className="bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-400" /> Client détecté
                  </span>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="font-bold text-white text-sm">
                    {extractedData.client?.nom_client_complet || `${extractedData.client?.nom || ""} ${extractedData.client?.prenom || ""}`.trim() || "Nom non détecté"}
                  </div>
                  {extractedData.client?.email && (
                    <div className="text-gray-300 flex items-center gap-1.5 font-mono text-[11px]">
                      <Mail className="w-3 h-3 text-[#8b949e]" /> {extractedData.client.email}
                    </div>
                  )}
                  {extractedData.client?.numero_telephone && (
                    <div className="text-gray-300 flex items-center gap-1.5 font-mono text-[11px]">
                      <Phone className="w-3 h-3 text-[#8b949e]" /> {extractedData.client.numero_telephone}
                    </div>
                  )}
                  {extractedData.client?.adresse && (
                    <div className="text-[#8b949e] flex items-start gap-1.5 text-[11px]">
                      <MapPin className="w-3 h-3 text-[#8b949e] shrink-0 mt-0.5" />
                      <span>{extractedData.client.adresse}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Debug: Raw PDF Text Viewer */}
              {extractedData.raw_text && (
                <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden shadow-sm">
                  <div className="flex items-center justify-between p-2.5 bg-[#0d1117]/80 border-b border-[#30363d]/50">
                    <button
                      type="button"
                      onClick={() => setShowRawDebug(!showRawDebug)}
                      className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>{showRawDebug ? "Masquer le texte brut" : "Voir le texte brut du parser (Debug)"}</span>
                    </button>
                    {showRawDebug && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(extractedData.raw_text || "");
                          setCopiedRaw(true);
                          setTimeout(() => setCopiedRaw(false), 2000);
                        }}
                        className="px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors border border-[#30363d]"
                      >
                        {copiedRaw ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copié !</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {showRawDebug && (
                    <div className="p-3 bg-[#0d1117] max-h-64 overflow-y-auto custom-scrollbar font-mono text-[11px] text-emerald-400/90 whitespace-pre-wrap select-all leading-relaxed">
                      {extractedData.raw_text}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT: Client Resolution & Settings (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              {/* 1. Client Resolution */}
              <div className="bg-[#161b22] border border-[#30363d] p-4 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-400" />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Attribution du Client
                    </h4>
                  </div>

                  <div className="flex items-center gap-1.5 p-1 bg-[#0d1117] rounded-xl border border-[#30363d]">
                    <button
                      type="button"
                      onClick={() => setClientMode("match")}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        clientMode === "match"
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Client existant
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientMode("create")}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        clientMode === "create"
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Créer ce client
                    </button>
                  </div>
                </div>

                {clientMode === "match" ? (
                  <div className="space-y-3">
                    {clientMatchScore > 0 && currentSelectedClient && (
                      <div className="p-2.5 bg-emerald-950/40 border border-emerald-800/60 rounded-xl flex items-center justify-between text-xs text-emerald-300">
                        <div className="flex items-center gap-2 truncate">
                          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="truncate">Correspondance détectée : <strong>{clientMatchReason}</strong></span>
                        </div>
                        <span className="font-mono font-bold text-emerald-400 shrink-0 ml-2">{clientMatchScore}%</span>
                      </div>
                    )}

                    {/* Prominent Linked Client Card */}
                    {currentSelectedClient ? (
                      <div className="p-3.5 bg-blue-950/40 border border-blue-500/60 rounded-xl space-y-2 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm">
                              <Check className="w-3 h-3" /> Client Associé
                            </span>
                            <span className="font-bold text-white text-sm">
                              {currentSelectedClient.societe
                                ? `${currentSelectedClient.societe} (${[currentSelectedClient.nom?.toUpperCase(), currentSelectedClient.prenom].filter(Boolean).join(" ")})`
                                : [currentSelectedClient.nom?.toUpperCase(), currentSelectedClient.prenom].filter(Boolean).join(" ")}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClientId("");
                              setClientSearchQuery("");
                            }}
                            className="text-[11px] text-blue-300 hover:text-white px-2 py-0.5 bg-blue-900/50 hover:bg-blue-800/70 rounded-lg border border-blue-700/60 cursor-pointer transition-all"
                          >
                            Changer
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300 pt-1.5 border-t border-blue-800/40">
                          {currentSelectedClient.email && (
                            <span className="flex items-center gap-1.5 font-mono text-blue-300">
                              <Mail className="w-3.5 h-3.5 text-blue-400" /> {currentSelectedClient.email}
                            </span>
                          )}
                          {currentSelectedClient.phone && (
                            <span className="flex items-center gap-1.5 font-mono text-emerald-300">
                              <Phone className="w-3.5 h-3.5 text-emerald-400" /> {currentSelectedClient.phone}
                            </span>
                          )}
                          {currentSelectedClient.adresse && (
                            <span className="flex items-center gap-1.5 text-[#8b949e]">
                              <MapPin className="w-3.5 h-3.5 text-[#8b949e]" /> {currentSelectedClient.adresse} {currentSelectedClient.code_postal || ""} {currentSelectedClient.ville || ""}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-amber-950/40 border border-amber-800/60 rounded-xl text-xs text-amber-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Veuillez sélectionner un client dans la liste ci-dessous</span>
                      </div>
                    )}

                    {/* Client Select / Search */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={clientSearchQuery}
                          onChange={(e) => setClientSearchQuery(e.target.value)}
                          placeholder="Rechercher un autre client (nom, email, tel)..."
                          className="w-full pl-9 pr-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-white text-xs placeholder:text-[#8b949e]/60 focus:border-blue-500 outline-none"
                        />
                      </div>

                      <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-[#30363d] p-1 bg-[#0d1117]/50">
                        {filteredClients.map((c) => {
                          const isSelected = c.id === selectedClientId;
                          const displayName = c.societe ? `${c.societe} (${[c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ")})` : [c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ");
                          return (
                            <div
                              key={c.id}
                              onClick={() => setSelectedClientId(c.id)}
                              className={`p-2 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-all ${
                                isSelected
                                  ? "bg-blue-600 text-white border border-blue-400 font-bold shadow-md"
                                  : "text-gray-300 hover:bg-[#21262d]"
                              }`}
                            >
                              <span className="truncate flex items-center gap-1.5">
                                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                                <span>{displayName || "Client sans nom"}</span>
                              </span>
                              {c.email && <span className="text-[10px] opacity-80 font-mono shrink-0 ml-2">{c.email}</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* New Client Form */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {/* Duo Filter Switch: Consommateur | Entreprise */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between col-span-1 sm:col-span-2 pb-2.5 border-b border-[#30363d]/70 gap-2">
                      <div className="flex items-center bg-[#0d1117] border border-[#30363d] p-1 rounded-xl gap-1 shadow-inner">
                        <button
                          type="button"
                          onClick={() => handleToggleClientType(false)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            !newClientForm.isPro
                              ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/40 font-bold"
                              : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                          }`}
                        >
                          <User className="w-3.5 h-3.5" />
                          <span>Consommateur</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleClientType(true)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            newClientForm.isPro
                              ? "bg-blue-600 text-white shadow-md shadow-blue-950/40 font-bold"
                              : "text-[#8b949e] hover:text-white hover:bg-[#161b22]"
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>Entreprise</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-[#8b949e]">
                        <span>Groupe :</span>
                        <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                          newClientForm.isPro
                            ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                            : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                        }`}>
                          {newClientForm.isPro ? "Professionnels" : "Particuliers"}
                        </span>
                      </div>
                    </div>

                    {newClientForm.isPro ? (
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">
                          Société <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={newClientForm.societe}
                          onChange={(e) => setNewClientForm(prev => ({ ...prev, societe: e.target.value }))}
                          placeholder="Nom de la société..."
                          className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500 font-medium"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">
                            Nom <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={newClientForm.nom}
                            onChange={(e) => setNewClientForm(prev => ({ ...prev, nom: e.target.value.toUpperCase() }))}
                            placeholder="Nom de famille"
                            className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500 font-medium"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Prénom</label>
                          <input
                            type="text"
                            value={newClientForm.prenom}
                            onChange={(e) => setNewClientForm(prev => ({ ...prev, prenom: e.target.value }))}
                            placeholder="Prénom"
                            className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Email</label>
                      <input
                        type="email"
                        value={newClientForm.email}
                        onChange={(e) => setNewClientForm(prev => ({ ...prev, email: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Téléphone</label>
                      <input
                        type="text"
                        value={newClientForm.phone}
                        onChange={(e) => setNewClientForm(prev => ({ ...prev, phone: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Adresse (Rue / Voie)</label>
                      <input
                        type="text"
                        value={newClientForm.adresse}
                        onChange={(e) => setNewClientForm(prev => ({ ...prev, adresse: e.target.value }))}
                        placeholder="Ex: 9 Rue de Lisbonne..."
                        className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Code Postal</label>
                      <input
                        type="text"
                        value={newClientForm.code_postal}
                        onChange={(e) => setNewClientForm(prev => ({ ...prev, code_postal: e.target.value }))}
                        placeholder="Ex: 67300"
                        className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Ville</label>
                      <input
                        type="text"
                        value={newClientForm.ville}
                        onChange={(e) => setNewClientForm(prev => ({ ...prev, ville: e.target.value }))}
                        placeholder="Ex: Schiltigheim"
                        className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-white outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Date & Technicien Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#161b22] border border-[#30363d] p-3.5 rounded-xl">
                <div>
                  <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Date d'intervention</label>
                  <CustomDatePicker
                    value={dateDuBon}
                    onChange={setDateDuBon}
                    className="w-full text-xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">Bénéficiaire</label>
                  <select
                    value={beneficiaireId}
                    onChange={(e) => setBeneficiaireId(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-white text-xs outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {techniciens.map(t => (
                      <option key={t.id} value={t.id}>{t.prenom} {t.nom}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-semibold text-[#8b949e] block mb-1">N° Facture</label>
                  <input
                    type="text"
                    value={numeroFacture}
                    onChange={(e) => setNumeroFacture(e.target.value)}
                    placeholder="Ex: F-1234"
                    className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-white text-xs font-mono outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: Face-to-Face Lines Comparison */}
          <div className="space-y-3 pt-2 border-t border-[#30363d]">
            {/* Headers Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 flex items-center justify-between">
                <span className="text-xs font-bold text-[#8b949e] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  <span>Lignes Extraites du PDF ({extractedData.produits_et_prestations?.length || 0})</span>
                </span>
              </div>

              <div className="lg:col-span-7 flex items-center justify-between">
                <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-400" />
                  <span>Prestations & Produits Configurés ({lines.length})</span>
                </span>

                <button
                  type="button"
                  onClick={handleAddLine}
                  className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-emerald-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer border border-[#30363d]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter une ligne</span>
                </button>
              </div>
            </div>

            {/* Synchronized Face-to-Face Rows */}
            <div className="space-y-4">
              {lines.map((line, idx) => {
                const rawItem = (extractedData.produits_et_prestations || [])[idx];
                
                let cardBgClass = "bg-[#161b22] border-[#30363d]";
                let badgeClass = "text-emerald-400 bg-emerald-950/60 border-emerald-800/80";

                if (line.matchType === "produit" || line.matchType === "prestation") {
                  if (line.confidenceScore < 75) {
                    cardBgClass = "bg-rose-950/20 border-rose-800/40";
                    badgeClass = "text-rose-400 bg-rose-950/60 border-rose-800/80";
                  } else if (line.confidenceScore <= 95) {
                    cardBgClass = "bg-amber-950/20 border-amber-800/40";
                    badgeClass = "text-amber-400 bg-amber-950/60 border-amber-800/80";
                  } else {
                    cardBgClass = "bg-[#161b22] border-[#30363d]";
                    badgeClass = line.matchType === "produit"
                      ? "text-cyan-400 bg-cyan-950/60 border-cyan-800/80"
                      : "text-emerald-400 bg-emerald-950/60 border-emerald-800/80";
                  }
                } else if (line.matchType === "ticket") {
                  cardBgClass = "bg-violet-950/15 border-violet-800/30";
                  badgeClass = "text-violet-400 bg-violet-950/60 border-violet-800/80";
                } else if (line.matchType === "antivirus") {
                  cardBgClass = "bg-indigo-950/15 border-indigo-800/30";
                  badgeClass = "text-indigo-400 bg-indigo-950/60 border-indigo-800/80";
                }

                return (
                  <div key={line.id} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    
                    {/* LEFT COLUMN: Extracted Raw Line (5 cols) */}
                    <div className="lg:col-span-5 h-full">
                      {rawItem ? (
                        <div className="p-3.5 bg-[#161b22]/80 border border-[#30363d] rounded-xl flex flex-col justify-between h-full space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-white leading-snug">
                              {rawItem.designation}
                            </div>
                            <span className="text-[10px] font-bold font-mono text-[#8b949e] px-1.5 py-0.5 bg-[#0d1117] rounded border border-[#30363d] shrink-0">
                              #{idx + 1}
                            </span>
                          </div>

                          <div className="flex justify-between items-center text-[11px] font-mono text-[#8b949e] pt-2 border-t border-[#30363d]/40">
                            <span>Quantité : <strong className="text-gray-200">{rawItem.quantite}</strong></span>
                            <span>P.U. HT : <strong className="text-gray-200">{rawItem.cout_ht_unitaire.toFixed(2)} €</strong></span>
                            <span className="text-emerald-400 font-bold">Total : {rawItem.total_ht.toFixed(2)} €</span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3.5 border border-dashed border-[#30363d] rounded-xl flex items-center justify-center text-xs text-[#8b949e] h-full min-h-[80px]">
                          <span>Ligne personnalisée ajoutée manuellement</span>
                        </div>
                      )}
                    </div>

                    {/* RIGHT COLUMN: Configured & Matched Line (7 cols) */}
                    <div className="lg:col-span-7">
                      <div className={`p-3.5 rounded-xl space-y-2.5 transition-all border ${cardBgClass}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 flex items-center gap-2">
                            <span className="text-[10px] font-bold font-mono text-[#8b949e] px-1.5 py-0.5 bg-[#0d1117] rounded border border-[#30363d]">
                              #{idx + 1}
                            </span>

                            {line.matchType === "produit" ? (
                              <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-full flex items-center gap-1 ${badgeClass}`}>
                                <Package className="w-3 h-3" />
                                <span>Produit ({line.confidenceScore}%)</span>
                              </span>
                            ) : line.matchType === "prestation" ? (
                              <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-full flex items-center gap-1 ${badgeClass}`}>
                                <Wrench className="w-3 h-3" />
                                <span>Prestation ({line.confidenceScore}%)</span>
                              </span>
                            ) : line.matchType === "ticket" ? (
                              <span className="text-[10px] font-bold text-violet-400 bg-violet-950/60 border border-violet-800/80 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                                <Ticket className="w-3 h-3" />
                                <span>Ticket ({line.durationMinutes || 60} min)</span>
                              </span>
                            ) : line.matchType === "antivirus" ? (
                              <span className="text-[10px] font-bold text-indigo-400 bg-indigo-950/60 border border-indigo-800/80 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" />
                                <span>Antivirus / Abonnement</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-amber-400 bg-amber-950/60 border border-amber-800/80 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                                <Unlink className="w-3 h-3" />
                                <span>Non lié</span>
                              </span>
                            )}
                          </div>

                          {/* Dropdown for Preset Matching */}
                          <div className="relative">
                            {(() => {
                              const assignedPreset = line.matchType === "produit"
                                ? allArticles.find(a => a.id === line.typeId)
                                : allInterTypes.find(t => t.id === line.typeId);
                              const presetLabel = assignedPreset 
                                ? (assignedPreset.nom || assignedPreset.designation) 
                                : (line.matchType === "custom" ? "Non lié (Ligne libre)" : (line.matchType === "ticket" ? "Ticket de temps" : (line.matchType === "antivirus" ? "Antivirus / Pack" : "Associer un preset")));

                              return (
                                <button
                                  type="button"
                                  title={presetLabel}
                                  onClick={() => {
                                    if (activeSearchLineId === line.id) {
                                      setActiveSearchLineId(null);
                                    } else {
                                      setActiveSearchLineId(line.id);
                                      setItemSearchText("");
                                    }
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer max-w-[220px] sm:max-w-[320px] md:max-w-md ${
                                    line.typeId
                                      ? "bg-blue-950/50 border-blue-800/80 text-blue-300 hover:bg-blue-900/50"
                                      : "bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-white border-[#30363d]"
                                  }`}
                                >
                                  <span className="truncate">{presetLabel}</span>
                                  <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#8b949e]" />
                                </button>
                              );
                            })()}

                            {activeSearchLineId === line.id && (
                              <div className="absolute right-0 top-9 w-80 sm:w-96 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl p-2.5 z-20 space-y-2 animate-in fade-in zoom-in-95 duration-150">
                                <input
                                  type="text"
                                  autoFocus
                                  value={itemSearchText}
                                  onChange={(e) => setItemSearchText(e.target.value)}
                                  placeholder="Rechercher dans les presets & articles..."
                                  className="w-full px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-xs text-white placeholder:text-[#8b949e]/60 outline-none focus:border-blue-500"
                                />
                                
                                <div className="max-h-56 overflow-y-auto space-y-1 text-xs">
                                  <div
                                    onClick={() => handleSelectPresetForLine(line.id, null, "custom")}
                                    className="p-2 hover:bg-[#21262d] rounded-lg cursor-pointer text-amber-400 font-semibold flex items-center gap-2 border border-amber-900/30"
                                  >
                                    <Unlink className="w-4 h-4 shrink-0" />
                                    <span>Non lié (Ligne libre)</span>
                                  </div>

                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] px-1 pt-1.5 flex items-center gap-1.5">
                                    <Package className="w-3.5 h-3.5 text-cyan-400" />
                                    <span>Articles Catalogue (produits_types)</span>
                                  </div>
                                  {allArticles
                                    .filter(a => !itemSearchText || ((a.nom || a.designation || "").toLowerCase().includes(itemSearchText.toLowerCase())))
                                    .map(a => (
                                      <div
                                        key={a.id}
                                        onClick={() => handleSelectPresetForLine(line.id, a, "produit")}
                                        className="p-2 hover:bg-[#21262d] rounded-lg cursor-pointer text-gray-300 flex items-center justify-between text-xs"
                                      >
                                        <span className="truncate pr-2">{a.nom || a.designation}</span>
                                        <span className="text-cyan-400 font-mono font-bold shrink-0">{Number(a.prix_vente_ht || a.prix_ht || 0).toFixed(2)} €</span>
                                      </div>
                                    ))}

                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] px-1 pt-1.5 flex items-center gap-1.5">
                                    <Wrench className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Types de Prestations (interventions_types_sur_site)</span>
                                  </div>
                                  {allInterTypes
                                    .filter(t => !itemSearchText || (t.nom || "").toLowerCase().includes(itemSearchText.toLowerCase()))
                                    .map(t => (
                                      <div
                                        key={t.id}
                                        onClick={() => handleSelectPresetForLine(line.id, t, "prestation")}
                                        className="p-2 hover:bg-[#21262d] rounded-lg cursor-pointer text-gray-300 flex items-center justify-between text-xs"
                                      >
                                        <span className="truncate pr-2">{t.nom}</span>
                                        <span className="text-emerald-400 font-mono font-bold shrink-0">{Number(t.prix_ht).toFixed(2)} €</span>
                                      </div>
                                    ))}

                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] px-1 pt-1.5 flex items-center gap-1.5">
                                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                                    <span>Antivirus & Abonnements (BDF)</span>
                                  </div>
                                  <div
                                    onClick={() => {
                                      setActiveSearchLineId(null);
                                      setLinkingLineId(line.id);
                                      setIsLinkAboModalOpen(true);
                                    }}
                                    className="p-2 hover:bg-[#21262d] rounded-lg cursor-pointer text-indigo-300 font-semibold flex items-center justify-between text-xs border border-indigo-900/40"
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <Link2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                      <span className="truncate">{line.linkedAbonnement ? `Lié : ${line.linkedAbonnement.nom_abonnement}` : "🔗 Lier un antivirus / abonnement existant..."}</span>
                                    </span>
                                    <span className="text-[10px] text-indigo-400 bg-indigo-950/80 px-1.5 py-0.5 rounded border border-indigo-800 shrink-0">Ouvrir</span>
                                  </div>

                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] px-1 pt-1.5 flex items-center gap-1.5">
                                    <Ticket className="w-3.5 h-3.5 text-violet-400" />
                                    <span>Tickets de Temps (magic_tickets)</span>
                                  </div>
                                  <div
                                    onClick={() => {
                                      setActiveSearchLineId(null);
                                      setLinkingTicketLineId(line.id);
                                      setIsLinkTicketModalOpen(true);
                                    }}
                                    className="p-2 hover:bg-[#21262d] rounded-lg cursor-pointer text-violet-300 font-semibold flex items-center justify-between text-xs border border-violet-900/40"
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <Link2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                                      <span className="truncate">{line.linkedTicket ? `Lié : ${line.linkedTicket.nom}` : "🔗 Lier un Ticket de temps existant..."}</span>
                                    </span>
                                    <span className="text-[10px] text-violet-400 bg-violet-950/80 px-1.5 py-0.5 rounded border border-violet-800 shrink-0">Ouvrir</span>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveLine(line.id)}
                            className="p-1.5 text-[#8b949e] hover:text-rose-400 hover:bg-rose-950/30 rounded-lg transition-all cursor-pointer"
                            title="Supprimer la ligne"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Inputs */}
                        <div className="grid grid-cols-12 gap-2 text-xs">
                          <div className={`${line.matchType === "ticket" ? "col-span-12 sm:col-span-4" : "col-span-12 sm:col-span-6"}`}>
                            <label className="text-[9px] text-[#8b949e] block mb-0.5">Désignation</label>
                            <input
                              type="text"
                              value={line.nom}
                              onChange={(e) => handleUpdateLine(line.id, { nom: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white font-medium outline-none focus:border-blue-500"
                            />
                            {line.extractedDesignation && (
                              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#8b949e]">
                                <FileText className="w-3 h-3 text-purple-400 shrink-0" />
                                <span className="truncate">
                                  Texte Facture PDF : <strong className="text-gray-300 font-mono">"{line.extractedDesignation}"</strong>
                                </span>
                              </div>
                            )}
                          </div>

                          {line.matchType === "ticket" && (
                            <div className="col-span-6 sm:col-span-2">
                              <label className="text-[9px] text-violet-400 font-semibold block mb-0.5">Durée (min)</label>
                              <NumericInput
                                value={line.durationMinutes || 60}
                                onChange={(val) => handleUpdateLine(line.id, { durationMinutes: Math.max(1, val) })}
                                allowDecimals={false}
                                className="w-full px-2 py-1.5 bg-violet-950/40 border border-violet-800/80 rounded-lg text-violet-200 font-mono text-center outline-none focus:border-violet-500 font-bold"
                              />
                            </div>
                          )}

                          <div className={`${line.matchType === "ticket" ? "col-span-3 sm:col-span-2" : "col-span-4 sm:col-span-2"}`}>
                            <label className="text-[9px] text-[#8b949e] block mb-0.5">Quantité</label>
                            <NumericInput
                              value={line.quantite}
                              onChange={(val) => handleUpdateLine(line.id, { quantite: Math.max(0.01, val) })}
                              allowDecimals={true}
                              className="w-full px-2 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white font-mono text-center outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className={`${line.matchType === "ticket" ? "col-span-3 sm:col-span-2" : "col-span-4 sm:col-span-2"}`}>
                            <label className="text-[9px] text-[#8b949e] block mb-0.5">Prix HT (€)</label>
                            <NumericInput
                              value={line.prix_ht}
                              onChange={(val) => handleUpdateLine(line.id, { prix_ht: val })}
                              className="w-full px-2 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white font-mono outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="col-span-12 sm:col-span-2 flex flex-col justify-end">
                            <span className="text-[9px] text-[#8b949e] block mb-0.5 text-right">Sous-total</span>
                            <div className="py-1.5 text-right font-mono font-bold text-emerald-400 text-xs">
                              {((line.is_offert ? 0 : line.prix_ht - line.remise) * line.quantite).toFixed(2)} €
                            </div>
                          </div>
                        </div>

                        {/* Ticket Temps Linking Section */}
                        {line.matchType === "ticket" && (
                          <div className="p-3 bg-violet-950/40 border border-violet-800/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-in fade-in duration-150">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 bg-violet-900/60 border border-violet-700/60 rounded-lg text-violet-300 shrink-0">
                                <Ticket className="w-4 h-4" />
                              </div>
                              {line.linkedTicket ? (
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-white text-xs">{line.linkedTicket.nom}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-violet-900/80 border border-violet-700 text-violet-200 text-[10px] font-mono font-medium">
                                      {line.linkedTicket.minutes} min ({Math.floor(line.linkedTicket.minutes / 60)}h{line.linkedTicket.minutes % 60 ? ` ${line.linkedTicket.minutes % 60}min` : ""})
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-violet-300">
                                    Ticket existant lié {line.linkedTicket.date_ticket ? `• ${new Date(line.linkedTicket.date_ticket).toLocaleDateString("fr-FR")}` : ""} • Sera synchronisé avec l'intervention
                                  </p>
                                </div>
                              ) : (
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="font-semibold text-violet-200 text-xs">Nouveau Ticket de Temps ({line.durationMinutes || 60} min)</p>
                                    <span className="px-2 py-0.2 rounded bg-violet-900/50 border border-violet-800 text-[10px] text-violet-300 font-semibold">Création automatique</span>
                                  </div>
                                  <p className="text-[10px] text-violet-300/80">Non lié : un nouveau ticket de <strong>{line.durationMinutes || 60} min</strong> sera créé pour le client à la validation.</p>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkingTicketLineId(line.id);
                                  setIsLinkTicketModalOpen(true);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer border ${
                                  line.linkedTicket
                                    ? "bg-violet-900/60 hover:bg-violet-800 text-violet-200 border-violet-700"
                                    : "bg-violet-700 hover:bg-violet-600 text-white border-violet-500 shadow-violet-900/30"
                                }`}
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>{line.linkedTicket ? "Modifier la liaison" : "Lier un ticket existant"}</span>
                              </button>

                              {line.linkedTicket && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateLine(line.id, {
                                      linkedTicket: null,
                                      typeId: null
                                    });
                                  }}
                                  className="p-1.5 bg-[#0d1117] hover:bg-red-950/50 text-violet-300 hover:text-red-400 border border-violet-800/60 hover:border-red-800/60 rounded-xl transition-colors cursor-pointer"
                                  title="Délier ce ticket (créera un nouveau ticket)"
                                >
                                  <Unlink className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Antivirus / Abonnement Linking Section */}
                        {line.matchType === "antivirus" && (
                          <div className="p-3 bg-indigo-950/40 border border-indigo-800/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-in fade-in duration-150">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 bg-indigo-900/60 border border-indigo-700/60 rounded-lg text-indigo-300 shrink-0">
                                <ShieldCheck className="w-4 h-4" />
                              </div>
                              {line.linkedAbonnement ? (
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-white text-xs">{line.linkedAbonnement.nom_abonnement}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-900/80 border border-indigo-700 text-indigo-200 text-[10px] font-mono font-medium">
                                      {line.linkedAbonnement.pack_nom ? `Pack: ${line.linkedAbonnement.pack_nom}` : "Sans pack"}
                                    </span>
                                    {line.linkedAbonnement.slot_index !== undefined && (
                                      <span className="text-[10px] text-indigo-300 font-mono">
                                        Slot #{line.linkedAbonnement.slot_index + 1}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-indigo-300">
                                    {line.linkedAbonnement.status_libelle ? `Statut : ${line.linkedAbonnement.status_libelle}` : "Abonnement BDF lié avec succès"}
                                  </p>
                                </div>
                              ) : (
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="font-semibold text-indigo-200 text-xs">Nouvel Antivirus / Abonnement</p>
                                    <span className="px-2 py-0.2 rounded bg-indigo-900/50 border border-indigo-800 text-[10px] text-indigo-300 font-semibold">Création automatique</span>
                                  </div>
                                  <p className="text-[10px] text-indigo-300/80">Non lié : sera créé comme nouvel abonnement dans l'intervention à la validation.</p>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkingLineId(line.id);
                                  setIsLinkAboModalOpen(true);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer border ${
                                  line.linkedAbonnement
                                    ? "bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 border-indigo-700"
                                    : "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 shadow-indigo-900/30"
                                }`}
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>{line.linkedAbonnement ? "Modifier la liaison" : "Lier un antivirus existant"}</span>
                              </button>

                              {line.linkedAbonnement && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdateLine(line.id, {
                                      linkedAbonnement: null,
                                      typeId: null
                                    });
                                  }}
                                  className="p-1.5 bg-[#0d1117] hover:bg-red-950/50 text-indigo-300 hover:text-red-400 border border-indigo-800/60 hover:border-red-800/60 rounded-xl transition-colors cursor-pointer"
                                  title="Délier cet abonnement"
                                >
                                  <Unlink className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Proposer d'ajouter au catalogue si Non lié */}
                        {line.matchType === "custom" && (
                          <div className="p-2.5 bg-[#0d1117]/90 border border-amber-800/40 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in duration-150">
                            <label className="flex items-center gap-2 cursor-pointer select-none text-amber-200 hover:text-amber-100 font-medium">
                              <input
                                type="checkbox"
                                checked={!!line.addToCatalogue}
                                onChange={(e) => handleUpdateLine(line.id, { addToCatalogue: e.target.checked })}
                                className="w-4 h-4 rounded text-amber-600 bg-[#161b22] border-[#30363d] focus:ring-0 cursor-pointer"
                              />
                              <BookmarkPlus className="w-4 h-4 text-amber-400 shrink-0" />
                              <span>Ajouter cet élément au catalogue</span>
                            </label>

                            {line.addToCatalogue && (
                              <div className="flex items-center gap-3 bg-[#161b22] px-3 py-1 rounded-lg border border-[#30363d] animate-in fade-in duration-150">
                                <span className="text-[11px] text-[#8b949e]">Créer en tant que :</span>
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs text-white">
                                  <input
                                    type="radio"
                                    name={`cat_type_${line.id}`}
                                    value="produit"
                                    checked={line.catalogueTargetType !== "prestation"}
                                    onChange={() => handleUpdateLine(line.id, { catalogueTargetType: "produit" })}
                                    className="text-blue-600 cursor-pointer"
                                  />
                                  <Package className="w-3.5 h-3.5 text-cyan-400" />
                                  <span>Produit</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs text-white">
                                  <input
                                    type="radio"
                                    name={`cat_type_${line.id}`}
                                    value="prestation"
                                    checked={line.catalogueTargetType === "prestation"}
                                    onChange={() => handleUpdateLine(line.id, { catalogueTargetType: "prestation" })}
                                    className="text-blue-600 cursor-pointer"
                                  />
                                  <Wrench className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Prestation</span>
                                </label>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-full sm:w-auto px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer border border-[#30363d]"
          >
            Annuler
          </button>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={isSaving || lines.length === 0}
              onClick={() => handleCreateIntervention()}
              className="px-4 py-2 bg-[#161b22] hover:bg-[#21262d] text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer border border-[#30363d] disabled:opacity-50"
            >
              Enregistrer directement
            </button>

            <button
              type="button"
              disabled={isSaving || lines.length === 0}
              onClick={handleApplyToEditor}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-900/30 transition-all cursor-pointer border border-emerald-500/30 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Traitement...</span>
                </>
              ) : (
                <>
                  <span>Valider & Ouvrir dans l'Éditeur</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* LINK EXISTING ABONNEMENT MODAL */}
      {isLinkAboModalOpen && (
        <LinkAbonnementModal
          isOpen={isLinkAboModalOpen}
          onClose={() => {
            setIsLinkAboModalOpen(false);
            setLinkingLineId(null);
          }}
          clientId={selectedClientId || null}
          clientName={
            currentSelectedClient
              ? (currentSelectedClient.societe
                ? (currentSelectedClient.nom || currentSelectedClient.prenom ? `${currentSelectedClient.societe} (${[currentSelectedClient.prenom, currentSelectedClient.nom].filter(Boolean).join(" ")})` : currentSelectedClient.societe)
                : [currentSelectedClient.prenom, currentSelectedClient.nom].filter(Boolean).join(" "))
              : [newClientForm.prenom, newClientForm.nom, newClientForm.societe].filter(Boolean).join(" ") || "Client"
          }
          alreadyLinkedIds={
            lines
              .filter(l => l.matchType === "antivirus" && l.linkedAbonnement?.id && l.id !== linkingLineId)
              .map(l => l.linkedAbonnement!.id!)
          }
          interventionParams={{
            is_trsh: false,
            beneficiaire_id: beneficiaireId || null,
            vendeur_id: vendeurId || null
          }}
          techniciens={techniciens}
          onAbonnementSelected={handleAbonnementSelected}
        />
      )}

      {/* LINK EXISTING TICKET MODAL */}
      {isLinkTicketModalOpen && (
        <LinkTicketModal
          isOpen={isLinkTicketModalOpen}
          onClose={() => {
            setIsLinkTicketModalOpen(false);
            setLinkingTicketLineId(null);
          }}
          clientId={selectedClientId || null}
          clientName={
            currentSelectedClient
              ? (currentSelectedClient.societe
                ? (currentSelectedClient.nom || currentSelectedClient.prenom ? `${currentSelectedClient.societe} (${[currentSelectedClient.prenom, currentSelectedClient.nom].filter(Boolean).join(" ")})` : currentSelectedClient.societe)
                : [currentSelectedClient.prenom, currentSelectedClient.nom].filter(Boolean).join(" "))
              : [newClientForm.prenom, newClientForm.nom, newClientForm.societe].filter(Boolean).join(" ") || "Client"
          }
          alreadyLinkedIds={
            lines
              .filter(l => l.matchType === "ticket" && l.linkedTicket?.id && l.id !== linkingTicketLineId)
              .map(l => l.linkedTicket!.id!)
          }
          interventionParams={{
            is_trsh: false,
            beneficiaire_id: beneficiaireId || null,
            vendeur_id: vendeurId || null
          }}
          techniciens={techniciens}
          onTicketSelected={handleTicketSelected}
        />
      )}

      {/* DUPLICATE INTERVENTION WARNING MODAL */}
      {duplicateWarning.isOpen && (
        <DuplicateInterventionModal
          isOpen={duplicateWarning.isOpen}
          similarityScore={duplicateWarning.similarityScore}
          existingIntervention={duplicateWarning.existingIntervention}
          reasons={duplicateWarning.reasons}
          currentData={duplicateWarning.currentData || {
            clientName: currentSelectedClient?.societe || `${currentSelectedClient?.prenom || ""} ${currentSelectedClient?.nom || ""}`.trim() || newClientForm.societe || newClientForm.nom || "Client",
            date: dateDuBon,
            totalHT: totalHT,
            linesCount: lines.length
          }}
          onConfirmSave={async () => {
            if (duplicateWarning.pendingSaveAction) {
              const act = duplicateWarning.pendingSaveAction;
              setDuplicateWarning(prev => ({ ...prev, isOpen: false, pendingSaveAction: null }));
              await act();
            }
          }}
          onCancel={() => {
            setDuplicateWarning(prev => ({ ...prev, isOpen: false, pendingSaveAction: null }));
          }}
        />
      )}

      {/* DUPLICATE INVOICE WARNING MODAL (INT090) */}
      {duplicateInvoiceWarning.isOpen && (
        <DuplicateInvoiceModal
          isOpen={duplicateInvoiceWarning.isOpen}
          existingInvoice={duplicateInvoiceWarning.match}
          onConfirmSave={async () => {
            setDuplicateInvoiceWarning({ isOpen: false, match: null });
            await handleCreateIntervention(false, true);
          }}
          onCancel={() => {
            setDuplicateInvoiceWarning({ isOpen: false, match: null });
          }}
        />
      )}
    </div>
  );
}
