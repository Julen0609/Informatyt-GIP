"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatParisDateTime } from "@/lib/dateUtils";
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
import { syncInterventionPayments } from "@/lib/paymentService";
import {
  ArrowLeft,
  Pencil,
  Eye,
  Printer,
  Save,
  X,
  AlertCircle,
  Check,
  Info,
  Calendar,
  User,
  Phone,
  Mail,
  Building,
  FileText,
  Lock,
  PackageCheck,
  Key,
  Copy,
  ExternalLink
} from "lucide-react";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityLockBadge } from "@/components/EntityLockBadge";
import LockConfirmationModal from "@/components/LockConfirmationModal";
import WhatsAppButton from "@/components/WhatsAppButton";
import PhoneLink from "@/components/PhoneLink";
import { printMaterialQrLabel } from "@/lib/qrPrintUtils";
import {
  saveInterventionTasks,
  fetchInterventionTasks,
  InterventionTaskItem
} from "@/lib/taskService";
import ClientRetraitModal from "@/components/ClientRetraitModal";
import DuplicateInvoiceModal from "@/components/DuplicateInvoiceModal";
import { checkDuplicateInvoice, ExistingInvoiceMatch } from "@/lib/duplicateInvoiceService";
import { handleSmartBack } from "@/lib/navigationHistory";
import { processInterventionRecurrence } from "@/lib/recurrenceUtils";
import { ClientDetailsModal } from "@/components/ClientDetailsModal";
import MultiDevicePrintModal from "@/components/MultiDevicePrintModal";
import ClientInterventionPrintModal from "@/components/ClientInterventionPrintModal";
import { CompteClient } from "@/types/compteClient";
import ClientAccountsBadgeList from "@/components/ClientAccountsBadgeList";

export default function InterventionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = params?.id;
  const interventionId = Array.isArray(rawId) ? rawId[0] : rawId;

  // View vs Edit Mode (Default to View Mode)
  const [isReadOnly, setIsReadOnly] = useState<boolean>(true);
  const [isClientModalOpen, setIsClientModalOpen] = useState<boolean>(false);
  const [isRetraitModalOpen, setIsRetraitModalOpen] = useState<boolean>(false);
  const [isMultiPrintModalOpen, setIsMultiPrintModalOpen] = useState<boolean>(false);
  const [isClientSheetModalOpen, setIsClientSheetModalOpen] = useState<boolean>(false);
  const [lockConfirmData, setLockConfirmData] = useState<{
    isOpen: boolean;
    lockedByEmail: string | null;
    lockCreatedAt?: string | null;
    onConfirm: () => void;
  } | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Intervention Data States
  const [interventionRecord, setInterventionRecord] = useState<any>(null);
  const [client, setClient] = useState<any>(null);
  const editorClient = useMemo(() => {
    if (!client) return null;
    return {
      ...client,
      id: client.id,
      nom: client.nom || "",
      prenom: client.prenom || "",
      email: client.email || "",
      societe: client.societe || "",
      catalogue_group_id: client.catalogue_group_id || null,
      adresse: client.adresse || "",
      code_postal: client.code_postal || "",
      ville: client.ville || "",
      pays: client.pays || "France",
      siren: client.siren || "",
      siret: client.siret || "",
      numero_tva: client.numero_tva || "",
      point_de_vente_id: client.point_de_vente_id || "",
      group_id: client.group_id || "",
      pass: client.pass || "",
      memo_pass: client.memo_pass || "",
      date_anniversaire: client.date_anniversaire || "",
      note: client.note || "",
      en_lien_avec: client.en_lien_avec || null,
      telephones_client: client.telephones_client || []
    };
  }, [client]);
  const [clientAccounts, setClientAccounts] = useState<CompteClient[]>([]);
  const [assignedMaterials, setAssignedMaterials] = useState<AssignedMaterial[]>([]);
  const [prestationsList, setPrestationsList] = useState<PrestationLine[]>([]);
  const [produitsList, setProduitsList] = useState<ProduitLine[]>([]);
  const [ventesAbonnementsList, setVentesAbonnementsList] = useState<VenteAbonnementLine[]>([]);
  const [abonnementsList, setAbonnementsList] = useState<AbonnementLine[]>([]);
  const [ticketsList, setTicketsList] = useState<TicketLine[]>([]);
  const [partenairesList, setPartenairesList] = useState<PartenaireLine[]>([]);
  const [magicInterventionsList, setMagicInterventionsList] = useState<MagicInterventionLine[]>([]);
  const [tasksList, setTasksList] = useState<InterventionTaskItem[]>([]);

  // Duplicate Invoice Warning State (INT090)
  const [duplicateInvoiceWarning, setDuplicateInvoiceWarning] = useState<{
    isOpen: boolean;
    match: ExistingInvoiceMatch | null;
    pendingSaveAction: (() => Promise<void>) | null;
  }>({
    isOpen: false,
    match: null,
    pendingSaveAction: null
  });

  // Realtime Entity Lock
  const entitiesToLock = useMemo(() => {
    const list: { entityType: string; entityId: string }[] = [];
    if (interventionId) {
      list.push({ entityType: "intervention sur site", entityId: String(interventionId) });
    }
    abonnementsList.forEach(a => {
      if (a.id) list.push({ entityType: "abonnement", entityId: String(a.id) });
    });
    ticketsList.forEach(t => {
      if (t.id) list.push({ entityType: "ticket", entityId: String(t.id) });
    });
    return list;
  }, [interventionId, abonnementsList, ticketsList]);

  const { isLockedByOther, lockedByEmail, activeLocks } = useEntityLock({
    entities: entitiesToLock,
    enabled: !isReadOnly && Boolean(interventionId)
  });

  // Snapshot for Cancel Edit
  const [initialSnapshot, setInitialSnapshot] = useState<any>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Load all intervention details
  const fetchInterventionDetails = useCallback(async (showSpinner: boolean = false) => {
    if (!interventionId) return;
    if (showSpinner) setLoading(true);
    setError(null);

    try {
      // 1. Fetch main intervention record and all related entities concurrently in parallel
      const [
        interRes,
        prodsRes,
        venteAbosRes,
        abosRes,
        ticketsRes,
        magicRes,
        prestasExRes,
        fetchedTasks
      ] = await Promise.all([
        supabase
          .from("interventions_sur_site" as any)
          .select(`
            *,
            clients (
              id,
              nom,
              prenom,
              email,
              societe,
              memo_pass,
              pass,
              adresse,
              code_postal,
              ville,
              note,
              catalogue_group_id,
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
                authenticator,
                clients (
                  id,
                  nom,
                  prenom,
                  email,
                  societe,
                  memo_pass,
                  pass,
                  adresse,
                  code_postal,
                  ville,
                  note,
                  catalogue_group_id,
                  telephones_client (
                    id,
                    titre,
                    numero,
                    nom,
                    prenom
                  )
                )
              )
            ),
            interventions_lignes_sur_site (
              *
            )
          `)
          .eq("id", interventionId)
          .single(),
        supabase
          .from("produits_intervention" as any)
          .select("*")
          .eq("intervention_sur_site_id", interventionId),
        supabase
          .from("abonnements_vente_intervention" as any)
          .select("*")
          .eq("intervention_sur_site_id", interventionId),
        supabase
          .from("abonnements" as any)
          .select("*, abonnement_status:status_id(*), packs(id, nom, date_creation, date_end)")
          .eq("intervention_id", interventionId),
        supabase
          .from("magic_tickets" as any)
          .select("*")
          .eq("intervention_id", interventionId),
        supabase
          .from("magic_interventions" as any)
          .select("*")
          .eq("intervention_id", interventionId),
        supabase
          .from("inter_presta" as any)
          .select("*, prestataire(*)")
          .eq("intervention_sur_site_id", interventionId),
        fetchInterventionTasks(interventionId)
      ]);

      const inter = (interRes as any)?.data;
      const interErr = (interRes as any)?.error;

      if (interErr || !inter) {
        throw new Error(interErr?.message || "Intervention introuvable");
      }

      setInterventionRecord(inter);

      // Client
      const cl = inter.clients || inter.materiels?.clients || null;
      setClient(cl);

      if (cl?.id) {
        try {
          const { data: accsData } = await supabase
            .from("comptes_client" as any)
            .select("*")
            .eq("client_id", cl.id)
            .order("created_at", { ascending: true });
          setClientAccounts((accsData as any[]) || []);
        } catch {
          setClientAccounts([]);
        }
      } else {
        setClientAccounts([]);
      }

      // Assigned Materials
      let mats: AssignedMaterial[] = [];
      if (Array.isArray(inter.interventions_materiels) && inter.interventions_materiels.length > 0) {
        mats = inter.interventions_materiels
          .map((im: any) => im.materiels)
          .filter(Boolean)
          .map((m: any) => ({
            id: m.id,
            reference: m.reference || "Appareil",
            marque: m.marque,
            modele: m.modele,
            emc: m.emc,
            annee: m.annee,
            taille_ecran: m.taille_ecran,
            notes: m.notes,
            authenticator: m.authenticator
          }));
      }
      if (mats.length === 0 && inter.materiels) {
        mats = [{
          id: inter.materiels.id,
          reference: inter.materiels.reference || "Appareil",
          marque: inter.materiels.marque,
          modele: inter.materiels.modele,
          emc: inter.materiels.emc,
          annee: inter.materiels.annee,
          taille_ecran: inter.materiels.taille_ecran,
          notes: inter.materiels.notes,
          authenticator: inter.materiels.authenticator
        }];
      } else if (mats.length === 0 && inter.materiel_id) {
        const { data: matData } = (await supabase
          .from("materiels" as any)
          .select("*")
          .eq("id", inter.materiel_id)
          .single()) as any;
        if (matData) {
          mats = [{
            id: matData.id,
            reference: matData.reference || "Appareil",
            marque: matData.marque,
            modele: matData.modele,
            emc: matData.emc,
            annee: matData.annee,
            taille_ecran: matData.taille_ecran,
            notes: matData.notes,
            authenticator: matData.authenticator
          }];
        }
      }
      setAssignedMaterials(mats);

      // Prestations
      const rawLines = inter.interventions_lignes_sur_site || [];
      const prestas: PrestationLine[] = rawLines.map((line: any) => ({
        id: line.id,
        typeId: line.inter_type_id || "",
        nom: line.nom_prestation || "Prestation",
        description: line.description || "",
        prix_ht: Number(line.prix_ht) || 0,
        is_hourly: !!line.is_hourly,
        quantite_heures: Number(line.quantite) || (line.duree_minutes ? line.duree_minutes / 60 : 1),
        is_aligned: !!line.is_aligned,
        is_offert: !!line.is_offert,
        remise: Number(line.remise) || 0
      }));
      setPrestationsList(prestas);

      // Produits
      const prodsData = (prodsRes as any)?.data || [];
      const prods: ProduitLine[] = prodsData.map((p: any) => ({
        id: p.id,
        produit_type_id: p.produit_type_id || null,
        nom_produit: p.nom_produit || "",
        description: p.description || "",
        type_transaction: (p.type_transaction || "vente") as "vente" | "reprise",
        prix_unitaire: Number(p.prix_unitaire) || 0,
        quantite: Number(p.quantite) || 1,
        materiel_id: p.materiel_id || "",
        remise: Number(p.remise) || 0,
        prix_achat: Number(p.prix_achat) || 0,
        is_offert: !!p.is_offert,
        is_aligned: !!p.is_aligned
      }));
      setProduitsList(prods);

      // Ventes Abonnements
      const venteAbosData = (venteAbosRes as any)?.data || [];
      const venteAbos: VenteAbonnementLine[] = venteAbosData.map((av: any) => ({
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
      }));
      setVentesAbonnementsList(venteAbos);

      // Abonnements AntiVirus BDF (linked strictly to this intervention)
      const abosData = (abosRes as any)?.data || [];
      const abos: AbonnementLine[] = abosData.map((a: any) => {
        const packDateCreation = a.packs?.date_creation || a.created_at;
        const packDateEnd = a.packs?.date_end;
        let months = 12;
        if (packDateEnd) {
          const start = packDateCreation ? new Date(packDateCreation) : new Date();
          const end = new Date(packDateEnd);
          if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
            const diffTime = end.getTime() - start.getTime();
            if (diffTime > 0) {
              months = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24 * 30.4375)));
            }
          }
        }

        return {
          id: a.id,
          pack_id: a.pack_id,
          pack_nom: a.packs?.nom || a.nom_abonnement || "AntiVirus BDF",
          slot_index: a.slot_index || 0,
          status_id: a.status_id,
          status_libelle: a.abonnement_status?.libelle || "Abonnement",
          date_creation: packDateCreation,
          date_end: packDateEnd,
          duree_mois: months,
          nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF",
          prix_client: Number(a.prix_client) || 0,
          is_offert: !!a.is_gift,
          is_aligned: !!a.is_aligned,
          remise: Number(a.remise) || 0
        };
      });
      setAbonnementsList(abos);

      // Magic Tickets (linked strictly to this intervention)
      const ticketsData = (ticketsRes as any)?.data || [];
      const tks: TicketLine[] = ticketsData.map((t: any) => ({
        id: t.id,
        nom: `Ticket ${t.minutes_achetees || 60} min`,
        minutes: Number(t.minutes_achetees) || 60,
        prix_ht: Number(t.prix) || (Number(t.minutes_achetees) || 60),
        is_offert: !!t.is_offert,
        is_aligned: !!t.is_aligned,
        remise: Number(t.remise) || 0
      }));
      setTicketsList(tks);

      // Magic Interventions (linked strictly to this intervention)
      const magicData = (magicRes as any)?.data || [];
      const mgs: MagicInterventionLine[] = magicData.map((m: any) => ({
        id: m.id,
        titre: m.titre || "Intervention Télémaintenance",
        description: m.description || "",
        duree_minutes: Number(m.duree_minutes) || 0,
        tech_id: m.tech_id || "",
        date_inter: m.date_inter || m.created_at,
        est_offerte: !!m.est_offerte
      }));
      setMagicInterventionsList(mgs);

      // Partenaires / Sous-traitances
      const prestasExData = (prestasExRes as any)?.data || [];
      const partes: PartenaireLine[] = prestasExData.map((p: any) => ({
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
      }));
      setPartenairesList(partes);

      // Tasks
      setTasksList(fetchedTasks);

      // Snapshot for cancel restore
      setInitialSnapshot({
        inter,
        client: cl,
        assignedMaterials: mats,
        prestationsList: prestas,
        produitsList: prods,
        abonnementsList: abos,
        ticketsList: tks,
        partenairesList: partes
      });
    } catch (err: any) {
      console.error("Error loading intervention details:", err);
      setError(err.message || "Erreur de chargement");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [interventionId]);

  useEffect(() => {
    fetchInterventionDetails(true);
  }, [fetchInterventionDetails]);

  // Cancel edit mode and restore snapshot
  const handleCancelEdit = () => {
    if (initialSnapshot) {
      setInterventionRecord(initialSnapshot.inter);
      setClient(initialSnapshot.client);
      setAssignedMaterials(initialSnapshot.assignedMaterials);
      setPrestationsList(initialSnapshot.prestationsList);
      setProduitsList(initialSnapshot.produitsList);
      setAbonnementsList(initialSnapshot.abonnementsList);
      setTicketsList(initialSnapshot.ticketsList);
      setPartenairesList(initialSnapshot.partenairesList);
    }
    setIsReadOnly(true);
    showToast("Modifications annulées", "info");
  };

  // Save changes to Supabase
  const handleSaveData = async (data: any) => {
    if (!interventionId) return;
    setSaving(true);

    try {
      // Check for duplicate invoice (INT090)
      const numFact = (data.numero_facture || "").trim();
      if (numFact && numFact !== "F-" && !data.forceBypassDuplicateInvoice) {
        const invDupCheck = await checkDuplicateInvoice(numFact, interventionId);
        if (invDupCheck.isDuplicate && invDupCheck.match) {
          setDuplicateInvoiceWarning({
            isOpen: true,
            match: invDupCheck.match,
            pendingSaveAction: async () => {
              setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
              await handleSaveData({ ...data, forceBypassDuplicateInvoice: true });
            }
          });
          setSaving(false);
          return;
        }
      }

      // 1. Precompute totals so header update contains all financial totals in a single write
      const srvTotal = (data.prestationsList || []).reduce((acc: number, l: any) => {
        if (l.is_offert) return acc;
        const u = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
        return acc + u * (Number(l.quantite_heures) || 1);
      }, 0);
      const prodTotal = (data.produitsList || []).reduce((acc: number, p: any) => {
        if (p.is_offert) return acc;
        const u = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
        const l = u * (Number(p.quantite) || 1);
        return acc + (p.type_transaction === "reprise" ? -l : l);
      }, 0);
      const aboTotal = (data.abonnementsList || []).reduce((acc: number, a: any) => {
        if (a.is_offert) return acc;
        return acc + (Number(a.prix_client) || 0) - (Number(a.remise) || 0);
      }, 0);
      const tkTotal = (data.ticketsList || []).reduce((acc: number, t: any) => {
        if (t.is_offert) return acc;
        return acc + (Number(t.prix_ht) || 0) - (Number(t.remise) || 0);
      }, 0);
      const finalTotalHT = data.totalHT !== undefined ? data.totalHT : (srvTotal + prodTotal + aboTotal + tkTotal);

      // Header record in interventions_sur_site
      const headerPayload: any = {
        client_id: data.client_id || client?.id || null,
        notes: data.notes || data.diagnostic_inft || null,
        date_du_bon: data.date_du_bon ? new Date(data.date_du_bon).toISOString() : new Date().toISOString(),
        date_retour_estimee: data.date_retour_estimee ? new Date(data.date_retour_estimee).toISOString() : null,
        beneficiaire_id: data.beneficiaire_id || null,
        vendeur_id: data.vendeur_id || null,
        technicien_id: data.technicien_id || null,
        is_trsh: !!data.is_trsh,
        is_termine: data.is_termine !== undefined ? !!data.is_termine : (data.date_retrait ? true : false),
        is_sans_tva: !!data.is_sans_tva,
        is_urgent: !!data.is_urgent,
        chargeur: !!data.chargeur,
        prediagnostic_client: data.prediagnostic_client || null,
        diagnostic_inft: data.diagnostic_inft || null,
        devis_envoye: !!data.devis_envoye,
        numero_devis: data.numero_devis || null,
        signature_depot: data.signature_depot !== undefined ? data.signature_depot : null,
        signataire_depot: data.signataire_depot !== undefined ? data.signataire_depot : null,
        date_depot: data.date_depot ? new Date(data.date_depot).toISOString() : null,
        signature_retrait: data.signature_retrait !== undefined ? data.signature_retrait : null,
        signataire_retrait: data.signataire_retrait !== undefined ? data.signataire_retrait : null,
        date_retrait: data.date_retrait ? new Date(data.date_retrait).toISOString() : null,
        total_ca_ht: finalTotalHT,
        ca_prestations_ht: srvTotal,
        ca_produits_ht: prodTotal,
        ca_antivirus_ht: aboTotal,
        ca_tickets_ht: tkTotal
      };

      // Execute child synchronizations concurrently via Promise.all
      await Promise.all([
        // Synchronize Assigned Devices in interventions_materiels
        (async () => {
          const assignedMatList = data.assignedMaterials || [];
          const matIds = assignedMatList.map((m: any) => typeof m === "string" ? m : m.id).filter(Boolean);
          await supabase.from("interventions_materiels" as any).delete().eq("intervention_id", interventionId);
          if (matIds.length > 0) {
            await supabase.from("interventions_materiels" as any).insert(
              matIds.map((mid: string) => ({
                intervention_id: interventionId,
                materiel_id: mid
              }))
            );
          }
        })(),

        // Synchronize service lines (interventions_lignes_sur_site)
        (async () => {
          const { data: dbLines } = await supabase
            .from("interventions_lignes_sur_site" as any)
            .select("id")
            .eq("intervention_id", interventionId);
          const existingLineIds = ((dbLines as any[]) || []).map((l: any) => l.id);

          const keptLineIds: string[] = [];
          const linesPayloads: any[] = [];
          for (const line of (data.prestationsList || [])) {
            const qty = Number(line.quantite_heures) || 1;
            let typeIdToSave: string | null = line.typeId;
            if (!typeIdToSave || typeIdToSave.startsWith("temp_")) {
              typeIdToSave = null;
            }
            const linePayload: any = {
              intervention_id: interventionId,
              inter_type_id: typeIdToSave,
              nom_prestation: (line.nom || line.nom_prestation || "Prestation").trim(),
              prix_ht: line.is_offert ? 0 : Number(line.prix_ht) || 0,
              quantite: qty,
              duree_minutes: line.is_hourly ? Math.round(qty * 60) : 0,
              is_hourly: line.is_hourly ?? false,
              is_temp: !typeIdToSave,
              is_aligned: !!line.is_aligned,
              is_offert: !!line.is_offert,
              remise: Number(line.remise) || 0
            };
            if (line.id && !line.id.startsWith("temp_")) {
              linePayload.id = line.id;
              keptLineIds.push(line.id);
            }
            linesPayloads.push(linePayload);
          }

          const linesToDelete = existingLineIds.filter(id => !keptLineIds.includes(id));
          const toInsertLines = linesPayloads.filter((l: any) => !l.id);
          const toUpdateLines = linesPayloads.filter((l: any) => !!l.id);

          await Promise.all([
            linesToDelete.length > 0
              ? supabase.from("interventions_lignes_sur_site" as any).delete().in("id", linesToDelete)
              : Promise.resolve(),
            toUpdateLines.length > 0
              ? supabase.from("interventions_lignes_sur_site" as any).upsert(toUpdateLines)
              : Promise.resolve(),
            toInsertLines.length > 0
              ? supabase.from("interventions_lignes_sur_site" as any).insert(toInsertLines)
              : Promise.resolve()
          ]);
        })(),

        // Synchronize Partenaires (inter_presta)
        (async () => {
          const { data: dbPrestas } = await supabase
            .from("inter_presta" as any)
            .select("id")
            .eq("intervention_sur_site_id", interventionId);
          const existingPrestaIds = ((dbPrestas as any[]) || []).map((p: any) => p.id);

          const validPrestas = (data.partenairesList || []).filter((p: any) => p.prestataire_id);
          const keptPrestaIds: string[] = [];
          const nowIso = new Date().toISOString();
          const prestaPayloads = validPrestas.map((p: any) => {
            const payload: any = {
              intervention_sur_site_id: interventionId,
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

          const prestasToDelete = existingPrestaIds.filter((id: string) => !keptPrestaIds.includes(id));
          const toInsertPrestas = prestaPayloads.filter((p: any) => !p.id);
          const toUpdatePrestas = prestaPayloads.filter((p: any) => !!p.id);

          await Promise.all([
            prestasToDelete.length > 0
              ? supabase.from("inter_presta" as any).delete().in("id", prestasToDelete)
              : Promise.resolve(),
            toUpdatePrestas.length > 0
              ? supabase.from("inter_presta" as any).upsert(toUpdatePrestas)
              : Promise.resolve(),
            toInsertPrestas.length > 0
              ? supabase.from("inter_presta" as any).insert(toInsertPrestas)
              : Promise.resolve()
          ]);
        })(),

        // Synchronize Produits (produits_intervention)
        (async () => {
          const { data: dbProds } = await supabase
            .from("produits_intervention" as any)
            .select("id")
            .eq("intervention_sur_site_id", interventionId);
          const existingProdIds = ((dbProds as any[]) || []).map((pr: any) => pr.id);

          const validProduits = (data.produitsList || []).filter((p: any) => p.nom_produit.trim());
          const keptProdIds: string[] = [];
          const prodPayloads = validProduits.map((p: any) => {
            const payload: any = {
              intervention_sur_site_id: interventionId,
              nom_produit: p.nom_produit.trim(),
              type_transaction: p.type_transaction || "vente",
              prix_unitaire: Number(p.prix_unitaire) || 0,
              quantite: Number(p.quantite) || 1,
              materiel_id: p.materiel_id || null,
              remise: Number(p.remise) || 0,
              is_offert: !!p.is_offert,
              is_aligned: !!p.is_aligned,
              prix_achat: Number(p.prix_achat) || 0,
              produit_type_id: p.produit_type_id || null
            };
            if (p.id && !p.id.startsWith("temp_")) {
              payload.id = p.id;
              keptProdIds.push(p.id);
            }
            return payload;
          });

          const prodsToDelete = existingProdIds.filter((id: string) => !keptProdIds.includes(id));
          const toInsertProds = prodPayloads.filter((p: any) => !p.id);
          const toUpdateProds = prodPayloads.filter((p: any) => !!p.id);

          await Promise.all([
            prodsToDelete.length > 0
              ? supabase.from("produits_intervention" as any).delete().in("id", prodsToDelete)
              : Promise.resolve(),
            toUpdateProds.length > 0
              ? supabase.from("produits_intervention" as any).upsert(toUpdateProds)
              : Promise.resolve(),
            toInsertProds.length > 0
              ? supabase.from("produits_intervention" as any).insert(toInsertProds)
              : Promise.resolve()
          ]);
        })(),

        // Synchronize Ventes Abonnements (abonnements_vente_intervention)
        (async () => {
          const { data: dbVenteAbos } = await supabase
            .from("abonnements_vente_intervention" as any)
            .select("id")
            .eq("intervention_sur_site_id", interventionId);
          const existingIds = ((dbVenteAbos as any[]) || []).map((av: any) => av.id);

          const validItems = (data.ventesAbonnementsList || []).filter((av: any) => av.nom_abonnement?.trim());
          const keptIds: string[] = [];
          const payloads = validItems.map((av: any) => {
            const payload: any = {
              intervention_sur_site_id: interventionId,
              abonnement_vente_type_id: av.abonnement_vente_type_id || null,
              nom_abonnement: av.nom_abonnement.trim(),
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
            };
            if (av.id && !av.id.startsWith("temp_")) {
              payload.id = av.id;
              keptIds.push(av.id);
            }
            return payload;
          });

          const toDelete = existingIds.filter((id: string) => !keptIds.includes(id));
          const toInsert = payloads.filter((p: any) => !p.id);
          const toUpdate = payloads.filter((p: any) => !!p.id);

          await Promise.all([
            toDelete.length > 0
              ? supabase.from("abonnements_vente_intervention" as any).delete().in("id", toDelete)
              : Promise.resolve(),
            toUpdate.length > 0
              ? supabase.from("abonnements_vente_intervention" as any).upsert(toUpdate)
              : Promise.resolve(),
            toInsert.length > 0
              ? supabase.from("abonnements_vente_intervention" as any).insert(toInsert)
              : Promise.resolve()
          ]);
        })(),

        // Synchronize Abonnements
        (async () => {
          const deletePromise = (data.deletedAboIds && data.deletedAboIds.length > 0)
            ? supabase.from("abonnements" as any).delete().in("id", data.deletedAboIds)
            : Promise.resolve();

          const unlinkPromise = (data.unlinkedAboIds && data.unlinkedAboIds.length > 0)
            ? supabase.from("abonnements" as any).update({ intervention_id: null }).in("id", data.unlinkedAboIds)
            : Promise.resolve();

          const usedSlotsInPack = new Set<string>();
          const upsertPromises = (data.abonnementsList || []).map((ab: any) => {
            const currentCl = client;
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
              intervention_id: interventionId,
              client_id: data.client_id || client?.id,
              tech_revenu_id: data.beneficiaire_id || null,
              tech_action_id: data.vendeur_id || null,
              nom_abonnement: finalAboName,
              prix_client: Number(ab.prix_client) || 0,
              pack_id: ab.pack_id,
              slot_index: finalSlotIndex,
              status_id: ab.status_id,
              is_gift: !!ab.is_offert,
              is_aligned: !!ab.is_aligned,
              remise: Number(ab.remise) || 0,
              is_trsh: !!data.is_trsh
            };

            if (ab.id) {
              return supabase.from("abonnements" as any).update(aboPayload).eq("id", ab.id);
            } else {
              return supabase.from("abonnements" as any).insert([aboPayload]);
            }
          });

          await Promise.all([deletePromise, unlinkPromise, ...upsertPromises]);
        })(),

        // Save active tasks
        data.tasksList !== undefined
          ? saveInterventionTasks(interventionId, data.tasksList)
          : Promise.resolve()
      ]);

      // Synchronize Magic Tickets (séquentiel pour éviter les collisions de triggers FIFO)
      const targetClientId = data.client_id || client?.id;
      if (data.deletedTicketIds && data.deletedTicketIds.length > 0) {
        await supabase.from("magic_tickets" as any).delete().in("id", data.deletedTicketIds);
      }
      if (data.unlinkedTicketIds && data.unlinkedTicketIds.length > 0) {
        await supabase.from("magic_tickets" as any).update({ intervention_id: null }).in("id", data.unlinkedTicketIds);
      }
      if (targetClientId && data.ticketsList && data.ticketsList.length > 0) {
        const ticketsToInsert: any[] = [];
        for (const tk of data.ticketsList) {
          const ticketPayload: any = {
            intervention_id: interventionId,
            client_id: targetClientId,
            tech_id: data.vendeur_id || data.beneficiaire_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
            tech_revenu_id: data.beneficiaire_id || null,
            minutes_achetees: Number(tk.minutes) || 60,
            prix: Number(tk.prix_ht) || Number(tk.minutes) || 60,
            is_paid: true,
            is_offert: !!tk.is_offert,
            is_aligned: !!tk.is_aligned,
            remise: Number(tk.remise) || 0,
            is_trsh: !!data.is_trsh
          };
          if (tk.id) {
            if (tk.minutes_restantes !== undefined) {
              ticketPayload.minutes_restantes = Number(tk.minutes_restantes);
            }
            await supabase.from("magic_tickets" as any).update(ticketPayload).eq("id", tk.id);
          } else {
            ticketPayload.minutes_restantes = Number(tk.minutes) || 60;
            const ticketDate = tk.date_ticket || data.date_du_bon || new Date().toISOString();
            ticketPayload.date_achat = ticketDate;
            ticketPayload.created_at = ticketDate;
            ticketsToInsert.push(ticketPayload);
          }
        }
        if (ticketsToInsert.length > 0) {
          await supabase.from("magic_tickets" as any).insert(ticketsToInsert);
        }
      }

      // Synchronize Magic Interventions (après Magic Tickets)
      if (data.deletedMagicInterventionIds && data.deletedMagicInterventionIds.length > 0) {
        await supabase.from("magic_interventions" as any).delete().in("id", data.deletedMagicInterventionIds);
      }
      if (data.unlinkedMagicInterventionIds && data.unlinkedMagicInterventionIds.length > 0) {
        await supabase.from("magic_interventions" as any).update({ intervention_id: null }).in("id", data.unlinkedMagicInterventionIds);
      }
      if (targetClientId && data.magicInterventionsList && data.magicInterventionsList.length > 0) {
        const magicToInsert: any[] = [];
        for (const mg of data.magicInterventionsList) {
          const magicPayload: any = {
            intervention_id: interventionId,
            client_id: targetClientId,
            tech_id: mg.tech_id || data.beneficiaire_id || data.vendeur_id || "3fd432b6-ac8a-4ba8-aa92-3e81a349b93b",
            titre: mg.titre || "Intervention Télémaintenance",
            description: mg.description || null,
            duree_minutes: Number(mg.duree_minutes) || 0,
            est_offerte: !!mg.est_offerte,
            date_inter: mg.date_inter || new Date().toISOString(),
            revenu_ht: 0
          };
          if (mg.id) {
            await supabase.from("magic_interventions" as any).update(magicPayload).eq("id", mg.id);
          } else {
            magicToInsert.push(magicPayload);
          }
        }
        if (magicToInsert.length > 0) {
          await supabase.from("magic_interventions" as any).insert(magicToInsert);
        }
      }

      // Update Header with finalized total_ca_ht and metadata
      const { error: updHeaderErr } = await supabase
        .from("interventions_sur_site" as any)
        .update(headerPayload)
        .eq("id", interventionId);
      if (updHeaderErr) throw updHeaderErr;

      // Sync payment installments EN DERNIER (total_ca_ht avec tickets inclus est garanti en base)
      let installmentsToSync = (data.paymentInstallments || []).map((i: any) => ({ ...i }));
      const origDateDuBon = interventionRecord?.date_du_bon;
      const newDateDuBon = data.date_du_bon;
      if (origDateDuBon && newDateDuBon) {
        const origDay = origDateDuBon.slice(0, 10);
        const newDay = newDateDuBon.slice(0, 10);
        if (origDay && newDay && origDay !== newDay) {
          installmentsToSync = installmentsToSync.map((inst: any) => {
            const instDay = inst.date_paiement ? inst.date_paiement.slice(0, 10) : "";
            if (instDay === origDay) {
              const timePart = inst.date_paiement && inst.date_paiement.length >= 16
                ? inst.date_paiement.slice(10)
                : (newDateDuBon.length >= 16 ? newDateDuBon.slice(10) : "T00:00:00.000Z");
              return {
                ...inst,
                date_paiement: `${newDay}${timePart}`
              };
            }
            return inst;
          });
        }
      }
      await syncInterventionPayments(
        interventionId,
        installmentsToSync,
        data.date_du_bon,
        data.totalTTC,
        data.totalHT,
        data.is_paye
      );

      // Process Recurrence (if enabled)
      await processInterventionRecurrence({
        interventionId,
        data,
        headerPayload
      });

      showToast("Intervention enregistrée avec succès !", "success");
      setIsReadOnly(true);
      await fetchInterventionDetails();
    } catch (err: any) {
      console.error("Error updating intervention:", err);
      showToast("Erreur lors de l'enregistrement: " + (err.message || err), "error");
    } finally {
      setSaving(false);
    }
  };

  const rawDate = interventionRecord?.date_du_bon || interventionRecord?.created_at || "";

  const printTotalHT = useMemo(() => {
    const srvTotal = prestationsList.reduce((acc, l) => {
      if (l.is_offert) return acc;
      const unit = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
      return acc + unit * (Number(l.quantite_heures) || 1);
    }, 0);
    const prdTotal = produitsList.reduce((acc, p) => {
      if (p.is_offert) return acc;
      const unit = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
      const lineTotal = unit * (Number(p.quantite) || 1);
      return acc + (p.type_transaction === "reprise" ? -lineTotal : lineTotal);
    }, 0);
    const aboTotal = abonnementsList.reduce((acc, a) => {
      if (a.is_offert) return acc;
      const unit = (Number(a.prix_client) || 0) - (Number(a.remise) || 0);
      return acc + unit;
    }, 0);
    const tktTotal = ticketsList.reduce((acc, t) => {
      if (t.is_offert) return acc;
      const unit = (Number(t.prix_ht) || 0) - (Number(t.remise) || 0);
      return acc + unit;
    }, 0);
    const prestaTotal = partenairesList.reduce((acc, p) => {
      if (p.is_offert) return acc;
      const unit = (Number(p.tarif_ht) || 0) - (Number(p.remise) || 0);
      return acc + unit;
    }, 0);

    const hasLines = prestationsList.length > 0 || produitsList.length > 0 || abonnementsList.length > 0 || ticketsList.length > 0 || partenairesList.length > 0;
    const dynamicTotal = srvTotal + prdTotal + aboTotal + tktTotal + prestaTotal;
    return hasLines
      ? dynamicTotal
      : (interventionRecord?.total_ca_ht !== undefined && interventionRecord?.total_ca_ht !== null ? Number(interventionRecord.total_ca_ht) : (Number(interventionRecord?.prix) || 0));
  }, [prestationsList, produitsList, abonnementsList, ticketsList, partenairesList, interventionRecord]);

  const isSansTva = !!interventionRecord?.is_sans_tva || !!interventionRecord?.is_trsh;
  const printTotalTTC = isSansTva ? printTotalHT : printTotalHT * 1.20;

  const handlePrintMaterialQr = async () => {
    if (!assignedMaterials || assignedMaterials.length === 0) {
      showToast("Aucun appareil lié à cette intervention.", "error");
      return;
    }
    const clientName = client ? (client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ")) : null;
    if (assignedMaterials.length === 1) {
      const singleMat = assignedMaterials[0];
      try {
        showToast(`Impression de l'étiquette QR Code pour ${singleMat.reference}...`, "info");
        await printMaterialQrLabel({
          id: singleMat.id,
          reference: singleMat.reference,
          marque: singleMat.marque,
          modele: singleMat.modele,
          clientName
        });
      } catch (err: any) {
        console.error("Print error:", err);
        showToast(`Erreur d'impression : ${err.message || err}`, "error");
      }
    } else {
      setIsMultiPrintModalOpen(true);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d1117] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-gray-400">Chargement du bon d'intervention...</p>
      </div>
    );
  }

  if (error || !interventionRecord) {
    return (
      <div className="min-h-screen bg-[#0d1117] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-[#161b22] border border-red-800/60 p-8 rounded-3xl max-w-md w-full shadow-2xl space-y-4 animate-in fade-in">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Intervention Introuvable</h2>
          <p className="text-xs text-[#8b949e]">
            {error || "Ce bon d'intervention n'existe pas ou a été supprimé."}
          </p>
          <button
            type="button"
            onClick={() => handleSmartBack(router, "/interventions")}
            className="inline-flex items-center justify-center gap-2 w-full bg-[#21262d] hover:bg-[#30363d] text-white py-3 rounded-xl font-semibold text-xs transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d1117] text-white py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* TOP BAR / ACTION NAVIGATION */}
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSmartBack(router, "/interventions")}
              className="p-2.5 bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-xl text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
              title="Retour à la page précédente"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#8b949e] flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  Intervention
                </span>
                {isReadOnly ? (
                  <span className="hidden sm:inline-flex text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-blue-950 text-blue-400 border border-blue-800">
                    Mode Consultation
                  </span>
                ) : (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-800 animate-pulse">
                    Mode Édition
                  </span>
                )}
                <EntityLockBadge lock={activeLocks[`intervention sur site:${interventionId}`] || activeLocks[`intervention:${interventionId}`]} />
              </div>
              
              {/* Client Name with direct access button */}
              <div className="flex items-center gap-2 mt-0.5">
                <h1 className="text-base sm:text-xl font-extrabold text-white tracking-tight truncate max-w-[210px] sm:max-w-none" title={client ? (client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ")) : undefined}>
                  {client
                    ? (client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client sans nom")
                    : `N° #${interventionRecord.id.substring(0, 8)}`}
                </h1>
                {client && (
                  <button
                    type="button"
                    onClick={() => setIsClientModalOpen(true)}
                    className="p-1 sm:px-2 sm:py-1 bg-blue-950/80 hover:bg-blue-900 border border-blue-800 hover:border-blue-500 rounded-lg text-blue-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shadow-sm"
                    title="Ouvrir la fiche détaillée du client"
                  >
                    <User className="w-3.5 h-3.5 text-blue-400" />
                    <span className="hidden sm:inline">Fiche Client</span>
                    <ExternalLink className="w-3 h-3 text-blue-400/80 ml-0.5" />
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[#8b949e] mt-0.5">
                {rawDate ? `Créé le ${formatParisDateTime(rawDate)}` : "Date non renseignée"}
              </p>
            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-end flex-wrap">
            <button
              type="button"
              onClick={() => setIsRetraitModalOpen(true)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center gap-2 text-xs font-semibold ${
                interventionRecord.date_retrait
                  ? "bg-emerald-950/80 border-emerald-700 text-emerald-300 hover:bg-emerald-900 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                  : "bg-[#0d1117] border-[#30363d] hover:border-emerald-500 text-emerald-400 hover:text-white"
              }`}
              title="Gérer la fin d'intervention"
            >
              <PackageCheck className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">
                {interventionRecord.date_retrait ? "Fin Enregistrée" : "Fin"}
              </span>
            </button>

            {/* Print Client Sheet A4 Button */}
            <button
              type="button"
              onClick={() => setIsClientSheetModalOpen(true)}
              className="flex p-2.5 bg-[#0d1117] border border-orange-500/40 hover:border-orange-500 rounded-xl text-orange-300 hover:text-white transition-all cursor-pointer shadow-sm items-center gap-2 text-xs font-semibold"
              title="Imprimer la Fiche Client A4 (avec choix du point de vente)"
            >
              <Printer className="w-4 h-4 text-orange-400" />
              <span className="hidden sm:inline">Fiche Client A4</span>
              <span className="sm:hidden">Fiche A4</span>
            </button>

            {/* Desktop Only: Print Material Thermal QR button */}
            <button
              type="button"
              onClick={handlePrintMaterialQr}
              className="hidden sm:flex p-2.5 bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-xl text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm items-center gap-2 text-xs font-semibold"
              title="Imprimer l'étiquette QR Code de l'appareil"
            >
              <Printer className="w-4 h-4 text-blue-400" />
              <span>Imprimer QR Code</span>
            </button>

            {isReadOnly ? (
              <button
                type="button"
                onClick={() => {
                  const lk = activeLocks[`intervention sur site:${interventionId}`] || activeLocks[`intervention:${interventionId}`];
                  const isLocked = Boolean(lk && lk.technicien_nom);
                  if (isLocked) {
                    setLockConfirmData({
                      isOpen: true,
                      lockedByEmail: lk?.technicien_nom || null,
                      lockCreatedAt: lk?.created_at || lk?.last_activity_at || null,
                      onConfirm: () => setIsReadOnly(false)
                    });
                    return;
                  }
                  setIsReadOnly(false);
                }}
                className={`flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs shadow-lg transition-all cursor-pointer ${
                  activeLocks[`intervention sur site:${interventionId}`] || activeLocks[`intervention:${interventionId}`]
                    ? "bg-gradient-to-r from-amber-700 to-rose-700 hover:from-amber-600 hover:to-rose-600 text-white border border-rose-500 shadow-rose-950/40"
                    : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-900/30"
                }`}
              >
                <Pencil className="w-4 h-4" />
                <span>Modifier l'Intervention</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="flex items-center gap-1.5 bg-[#0d1117] border border-[#30363d] hover:bg-[#21262d] text-gray-300 hover:text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>Annuler</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsReadOnly(true)}
                  disabled={saving}
                  className="flex items-center gap-1.5 bg-blue-950/60 border border-blue-800/80 hover:bg-blue-900/60 text-blue-300 px-4 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>Vue Simple</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CLIENT INVOICE-STYLE CARD (HEADER RECAP) */}
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#30363d] pb-3 mb-3 sm:mb-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <User className="w-4 h-4 text-blue-400" />
              <span>Fiche Client & Coordonnées</span>
            </h2>
            {client && (
              <span className="hidden sm:inline text-[10px] font-mono text-[#8b949e]">
                ID: {client.id.substring(0, 8)}
              </span>
            )}
          </div>

          {client ? (
            <>
              {/* 1. MOBILE STREAMLINED CLIENT INFO (Phone & Pass ONLY) (< md) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:hidden gap-2.5 text-xs">
                {/* Téléphone */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-[#8b949e] font-semibold uppercase block flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" /> Téléphone
                  </span>
                  <div className="flex items-center gap-1.5 text-gray-200 font-mono">
                    {client.telephones_client && client.telephones_client.length > 0 ? (
                      <div className="flex flex-col gap-1 w-full">
                        {client.telephones_client.map((t: any, idx: number) => {
                          const contactLabel = [
                            [t.prenom, t.nom].filter(Boolean).join(" ").trim(),
                            t.titre
                          ].filter(Boolean).join(" · ");
                          return (
                            <div key={idx} className="flex items-center justify-between gap-2">
                              <PhoneLink
                                phone={t.numero}
                                className="text-emerald-400 hover:underline font-bold text-xs truncate"
                              >
                                {t.numero} {contactLabel ? <span className="text-gray-400 font-normal text-[11px]">({contactLabel})</span> : null}
                              </PhoneLink>
                              <WhatsAppButton phone={t.numero} size="icon-only" />
                            </div>
                          );
                        })}
                      </div>
                    ) : client.phone ? (
                      <div className="flex items-center justify-between gap-2 w-full">
                        <PhoneLink
                          phone={client.phone}
                          className="text-emerald-400 hover:underline font-bold text-xs truncate"
                        />
                        <WhatsAppButton phone={client.phone} size="icon-only" />
                      </div>
                    ) : (
                      <span className="text-[#8b949e] italic">Non renseigné</span>
                    )}
                  </div>
                </div>

                {/* Pass Session */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-[#8b949e] font-semibold uppercase block flex items-center gap-1">
                    <Key className="w-3.5 h-3.5 text-amber-400" /> Pass Session
                  </span>
                  {client.pass ? (
                    <div className="flex items-center justify-between gap-2 bg-[#161b22] px-2.5 py-1.5 rounded-lg border border-[#30363d]">
                      <span className="text-amber-300 font-mono font-bold text-xs select-all truncate">
                        {client.pass}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(client.pass);
                          showToast("Mot de passe copié !");
                        }}
                        className="p-1 hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded transition-colors cursor-pointer"
                        title="Copier le mot de passe"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[#8b949e] italic block text-xs pt-1">Aucun pass enregistré</span>
                  )}
                </div>
              </div>

              {/* 2. DESKTOP FULL CLIENT GRID (>= md) */}
              <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs">
                {/* 1. Client Name / Société (Clickable to open ClientDetailsModal) */}
                <button
                  type="button"
                  onClick={() => setIsClientModalOpen(true)}
                  className="w-full text-left bg-[#0d1117] hover:bg-[#1c2128] border border-[#30363d] hover:border-blue-500/60 rounded-xl p-3 space-y-1 transition-all cursor-pointer group shadow-sm"
                  title="Cliquer pour ouvrir la fiche client"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#8b949e] group-hover:text-blue-300 font-semibold uppercase block">Client</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#8b949e] group-hover:text-blue-400 transition-colors" />
                  </div>
                  <span className="text-white group-hover:text-blue-300 font-bold text-sm block transition-colors">
                    {client.societe || [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client sans nom"}
                  </span>
                  {client.societe && (client.nom || client.prenom) && (
                    <span className="text-blue-400 font-medium text-xs flex items-center gap-1">
                      <User className="w-3 h-3 shrink-0" />
                      {[client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ")}
                    </span>
                  )}
                </button>

                {/* 2. Téléphone */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-[#8b949e] font-semibold uppercase block">Téléphone</span>
                  <div className="flex items-center gap-1.5 text-gray-200 font-mono">
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    {client.telephones_client && client.telephones_client.length > 0 ? (
                      <div className="flex flex-col gap-1 w-full">
                        {client.telephones_client.map((t: any, idx: number) => {
                          const contactLabel = [
                            [t.prenom, t.nom].filter(Boolean).join(" ").trim(),
                            t.titre
                          ].filter(Boolean).join(" · ");
                          return (
                            <div key={idx} className="flex items-center justify-between gap-2">
                              <PhoneLink
                                phone={t.numero}
                                className="text-emerald-400 hover:underline font-bold text-xs flex items-center gap-1 truncate"
                              >
                                {t.numero} {contactLabel ? <span className="text-gray-400 font-normal text-[11px]">({contactLabel})</span> : null}
                              </PhoneLink>
                              <WhatsAppButton phone={t.numero} size="icon-only" />
                            </div>
                          );
                        })}
                      </div>
                    ) : client.phone ? (
                      <div className="flex items-center justify-between gap-2 w-full">
                        <PhoneLink
                          phone={client.phone}
                          className="text-emerald-400 hover:underline font-bold text-xs truncate"
                        />
                        <WhatsAppButton phone={client.phone} size="icon-only" />
                      </div>
                    ) : (
                      <span className="text-[#8b949e] italic">Non renseigné</span>
                    )}
                  </div>
                </div>

                {/* 3. Pass Session & Memo Pass */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 space-y-2">
                  <div>
                    <span className="text-[10px] text-[#8b949e] font-semibold uppercase block flex items-center gap-1">
                      <Key className="w-3 h-3 text-amber-400" />
                      Pass Session
                    </span>
                    {client.pass ? (
                      <div className="flex items-center justify-between gap-2 bg-[#161b22] px-2.5 py-1.5 rounded-lg border border-[#30363d] mt-1">
                        <span className="text-amber-300 font-mono font-bold text-xs select-all truncate">
                          {client.pass}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(client.pass);
                            showToast("Pass session copié !");
                          }}
                          className="p-1 hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded transition-colors cursor-pointer"
                          title="Copier le pass session"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[#8b949e] italic block pt-0.5 text-[11px]">Non renseigné</span>
                    )}
                  </div>

                  {client.memo_pass && client.memo_pass.trim() ? (
                    <div className="pt-1.5 border-t border-[#30363d]/50">
                      <span className="text-[10px] text-cyan-400 font-semibold uppercase block flex items-center gap-1">
                        <Lock className="w-3 h-3 text-cyan-400" />
                        Mémo Pass
                      </span>
                      <div className="flex items-center justify-between gap-2 bg-[#161b22] px-2.5 py-1.5 rounded-lg border border-cyan-500/30 mt-1">
                        <span className="text-cyan-300 font-mono font-bold text-xs select-all truncate">
                          {client.memo_pass}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(client.memo_pass);
                            showToast("Mémo pass copié !");
                          }}
                          className="p-1 hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded transition-colors cursor-pointer"
                          title="Copier le mémo pass"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 4. Email & Adresse */}
                <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-[#8b949e] font-semibold uppercase block">Coordonnées</span>
                  {client.email ? (
                    <div className="flex items-center gap-1.5 text-gray-200 truncate">
                      <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate text-xs">{client.email}</span>
                    </div>
                  ) : null}
                  {client.adresse ? (
                    <span className="text-gray-400 block truncate text-[11px] pt-0.5">
                      {client.adresse} {client.code_postal || ""} {client.ville || ""}
                    </span>
                  ) : null}
                  {!client.email && !client.adresse && (
                    <span className="text-[#8b949e] italic block pt-1">Non renseignées</span>
                  )}
                </div>
              </div>

              {/* Comptes Client Display */}
              {clientAccounts.length > 0 && (
                <div className="mt-3 pt-3 border-t border-[#30363d]/60">
                  <div className="text-[10px] text-[#8b949e] uppercase font-semibold mb-1.5 flex items-center gap-1.5">
                    <Key className="w-3 h-3 text-blue-400" />
                    <span>Comptes Client ({clientAccounts.length})</span>
                  </div>
                  <ClientAccountsBadgeList accounts={clientAccounts} />
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-[#8b949e] italic">Aucun client lié à cette intervention.</p>
          )}
        </div>

        {/* MAIN INTERVENTION EDITOR COMPONENT WITH READONLY TOGGLE & ANIMATIONS */}
        <InterventionEditor
          interventionId={interventionId}
          client={editorClient}
          assignedMaterials={assignedMaterials}
          setAssignedMaterials={setAssignedMaterials}
          produitsList={produitsList}
          setProduitsList={setProduitsList}
          ventesAbonnementsList={ventesAbonnementsList}
          setVentesAbonnementsList={setVentesAbonnementsList}
          abonnementsList={abonnementsList}
          setAbonnementsList={setAbonnementsList}
          ticketsList={ticketsList}
          setTicketsList={setTicketsList}
          partenairesList={partenairesList}
          setPartenairesList={setPartenairesList}
          magicInterventionsList={magicInterventionsList}
          setMagicInterventionsList={setMagicInterventionsList}
          initialVendeurId={interventionRecord.vendeur_id || ""}
          initialBeneficiaireId={interventionRecord.beneficiaire_id || ""}
          initialTechnicienId={interventionRecord.technicien_id || ""}
          initialDateDuBon={rawDate}
          initialDateRetourEstimee={interventionRecord.date_retour_estimee || ""}
          initialNumeroFacture={interventionRecord.numero_facture || "F-"}
          initialIsTrsh={!!interventionRecord.is_trsh}
          initialIsTermine={!!(interventionRecord as any).is_termine || !!interventionRecord.date_retrait}
          initialIsSansTva={!!interventionRecord.is_sans_tva}
          initialIsUrgent={!!interventionRecord.is_urgent}
          initialChargeur={!!interventionRecord.chargeur}
          initialPrediagnosticClient={interventionRecord.prediagnostic_client || ""}
          initialDiagnosticInft={interventionRecord.diagnostic_inft || interventionRecord.notes || ""}
          initialDevisEnvoye={!!interventionRecord.devis_envoye}
          initialNumeroDevis={interventionRecord.numero_devis || ""}
          initialSignatureDepot={interventionRecord.signature_depot || null}
          initialSignataireDepot={interventionRecord.signataire_depot || ""}
          initialDateDepot={interventionRecord.date_depot || null}
          initialSignatureRetrait={interventionRecord.signature_retrait || null}
          initialSignataireRetrait={interventionRecord.signataire_retrait || ""}
          initialDateRetrait={interventionRecord.date_retrait || null}
          initialAlignementGlobal={(interventionRecord as any).alignement_global !== undefined ? !!(interventionRecord as any).alignement_global : true}
          initialNotes={interventionRecord.notes || ""}
          initialPrestationsList={prestationsList}
          initialTasksList={tasksList}
          initialRecurringGroupId={interventionRecord.recurring_group_id || null}
          initialRecurringRule={interventionRecord.recurring_rule || null}
          readOnly={isReadOnly}
          submitButtonText="Enregistrer les modifications"
          onClientChange={async (newClient) => {
            setClient({
              id: newClient.id,
              nom: newClient.nom,
              prenom: newClient.prenom,
              email: newClient.email || null,
              societe: newClient.societe || null,
              telephones_client: newClient.telephones_client || [],
              code_postal: null,
              ville: null,
              adresse: null,
              note: null
            });
            // Fetch materials for new client
            const { data: matData } = await supabase
              .from("materiels" as any)
              .select("id, reference, marque, modele, emc, annee, taille_ecran, authenticator, notes")
              .eq("client_id", newClient.id);
            setAssignedMaterials((matData as any) || []);
          }}
          onSaveIntervention={handleSaveData}
        />

      </div>

      {/* FLOATING TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold ${
              toast.type === "error"
                ? "bg-red-950/95 text-red-200 border-red-800"
                : toast.type === "info"
                ? "bg-blue-950/95 text-blue-200 border-blue-800"
                : "bg-emerald-950/95 text-emerald-200 border-emerald-800"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-red-400" />
            ) : toast.type === "info" ? (
              <Info className="w-4 h-4 text-blue-400" />
            ) : (
              <Check className="w-4 h-4 text-emerald-400" />
            )}
            <span>{toast.message}</span>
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
          lockCreatedAt={lockConfirmData.lockCreatedAt}
          entityLabel="Cette intervention"
          title="Intervention en cours de modification"
        />
      )}

      {/* CLIENT RETRAIT MODAL */}
      {isRetraitModalOpen && (
        <ClientRetraitModal
          isOpen={isRetraitModalOpen}
          onClose={() => setIsRetraitModalOpen(false)}
          interventionId={interventionId || ""}
          clientName={client?.societe || [client?.nom?.toUpperCase(), client?.prenom].filter(Boolean).join(" ")}
          totalTtc={printTotalTTC}
          initialDateRetrait={interventionRecord?.date_retrait}
          onRetraitConfirmed={async (dateRetrait) => {
            showToast("Retrait client enregistré avec succès !", "success");
            await fetchInterventionDetails();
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
            await fetchInterventionDetails();
          }}
        />
      )}
      {/* MULTI DEVICE PRINT MODAL */}
      {isMultiPrintModalOpen && (
        <MultiDevicePrintModal
          isOpen={isMultiPrintModalOpen}
          onClose={() => setIsMultiPrintModalOpen(false)}
          devices={assignedMaterials}
          clientName={client?.societe || [client?.nom?.toUpperCase(), client?.prenom].filter(Boolean).join(" ")}
          interventionRef={interventionRecord ? `Bon #${interventionRecord.id?.slice(0, 8)}` : null}
        />
      )}

      {/* CLIENT INTERVENTION A4 PRINT MODAL */}
      {isClientSheetModalOpen && interventionRecord && (
        <ClientInterventionPrintModal
          isOpen={isClientSheetModalOpen}
          onClose={() => setIsClientSheetModalOpen(false)}
          intervention={interventionRecord}
          client={client}
          materiel={assignedMaterials[0] || null}
          prestations={prestationsList}
          produits={produitsList}
          tickets={ticketsList}
          abonnements={abonnementsList}
          partenaires={partenairesList}
          defaultPointDeVente={interventionRecord.point_de_vente?.nom || interventionRecord.point_de_vente_id}
          initialStep="a4"
          onPrintThermalLabel={handlePrintMaterialQr}
        />
      )}

      {/* DUPLICATE INVOICE WARNING MODAL (INT090) */}
      {duplicateInvoiceWarning.isOpen && (
        <DuplicateInvoiceModal
          isOpen={duplicateInvoiceWarning.isOpen}
          existingInvoice={duplicateInvoiceWarning.match}
          onConfirmSave={async () => {
            if (duplicateInvoiceWarning.pendingSaveAction) {
              const act = duplicateInvoiceWarning.pendingSaveAction;
              setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
              await act();
            }
          }}
          onCancel={() => {
            setDuplicateInvoiceWarning({ isOpen: false, match: null, pendingSaveAction: null });
          }}
        />
      )}
    </div>
  );
}
