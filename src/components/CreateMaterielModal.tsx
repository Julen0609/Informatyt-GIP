"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Laptop,
  X,
  Plus,
  Trash2,
  Key,
  ShieldCheck,
  FileText,
  Save,
  Check,
  Sparkles,
  User,
  UserCheck,
  Building,
  ArrowRightLeft,
  Search,
  ExternalLink,
  AlertTriangle
} from "lucide-react";

import CustomSelect from "@/components/CustomSelect";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "@/components/LockWarningBanner";
import LockTimerBadge from "@/components/LockTimerBadge";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import UnsavedChangesModal from "@/components/UnsavedChangesModal";
import { searchAndSortClients } from "@/lib/clientSearchUtils";
import { dbHistoryManager } from "@/lib/history";
import { CreateMaterielCommand } from "@/lib/materielCommands";
import NetbiosTypeChips from "@/components/NetbiosTypeChips";
import NetbiosLogo from "@/components/NetbiosLogo";
import {
  MaterielTypeOption,
  sanitizeNetbios,
  generateNetbios,
  changeNetbiosType,
  isStandardNetbios,
  getStandardNetbiosType,
  isAppleBrand
} from "@/lib/netbiosUtils";

export interface CreatedMaterialData {
  id: string;
  reference: string;
  marque?: string | null;
  modele?: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  numero_serie?: string | null;
  reference_apple?: string | null;
  notes?: string | null;
  authenticator?: boolean;
  sessions_materiel?: { login_session: string; pass_session: string }[];
}

interface CreateMaterielModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId?: string | null;
  clientName?: string;
  initialReference?: string;
  materialIdToEdit?: string | null;
  materialToEdit?: CreatedMaterialData | null;
  onCreated?: (material: CreatedMaterialData) => void | Promise<void>;
  onSaved?: (material: CreatedMaterialData) => void | Promise<void>;
  onUpdated?: (material: CreatedMaterialData) => void | Promise<void>;
  onDeleted?: (materialId: string) => void | Promise<void>;
}

const COMMON_BRANDS = ["HP", "Asus", "Lenovo", "Dell", "Acer", "Apple", "MSI", "Samsung", "Toshiba", "Artisanal", "Autre"];

export function generateDefaultMaterialRef(
  nom?: string | null,
  prenom?: string | null,
  societe?: string | null,
  clientName?: string | null,
  existingRefs: (string | null | undefined)[] = []
): string {
  return generateNetbios({ nom, prenom, societe, clientName }, existingRefs, "PC");
}

export default function CreateMaterielModal({
  isOpen,
  onClose,
  clientId,
  clientName = "",
  initialReference = "",
  materialIdToEdit = null,
  materialToEdit = null,
  onCreated,
  onSaved,
  onUpdated,
  onDeleted
}: CreateMaterielModalProps) {
  const isEditMode = !!(materialIdToEdit || materialToEdit);
  const activeMatId = materialIdToEdit || materialToEdit?.id || null;

  // Realtime Entity Lock for material editing
  const materialEntitiesToLock = useMemo(() => {
    if (!activeMatId) return [];
    return [{ entityType: "materiel", entityId: activeMatId }];
  }, [activeMatId]);

  const {
    isLockedByOther,
    lockedByEmail,
    remainingSeconds,
    formattedCountdown
  } = useEntityLock({
    entities: materialEntitiesToLock,
    enabled: Boolean(isOpen && isEditMode && activeMatId),
    onSessionExpired: () => {
      showSessionExpiredModal("la fiche matériel");
      onClose();
    }
  });

  const backdropHandlers = useBackdropDismiss(onClose);

  const [reference, setReference] = useState(() => sanitizeNetbios(materialToEdit?.reference || initialReference));
  const [marque, setMarque] = useState(() => materialToEdit?.marque || "");
  const [modele, setModele] = useState(() => materialToEdit?.modele || "");
  const [emc, setEmc] = useState(() => materialToEdit?.emc || "");
  const [annee, setAnnee] = useState(() => materialToEdit?.annee || "");
  const [tailleEcran, setTailleEcran] = useState(() => materialToEdit?.taille_ecran || "");
  const [numeroSerie, setNumeroSerie] = useState(() => materialToEdit?.numero_serie || "");
  const [referenceApple, setReferenceApple] = useState(() =>
    materialToEdit?.reference_apple
      ? String(materialToEdit.reference_apple).replace(/[^0-9]/g, "").slice(0, 4)
      : ""
  );
  const [authenticator, setAuthenticator] = useState(() => !!materialToEdit?.authenticator);
  const [notes, setNotes] = useState(() => materialToEdit?.notes || "");
  const [resolvedClientName, setResolvedClientName] = useState(() => clientName || "");
  const [resolvedClientId, setResolvedClientId] = useState(() => clientId || (materialToEdit as any)?.client_id || null);

  const isApple = useMemo(() => isAppleBrand(marque), [marque]);

  const handleSelectMaterielType = (typeOpt: MaterielTypeOption) => {
    const curClient = allClients.find(c => c.id === resolvedClientId);
    setReference((prev) =>
      changeNetbiosType(prev, typeOpt.code, {
        nom: curClient?.nom,
        prenom: curClient?.prenom,
        societe: curClient?.societe,
        clientName: resolvedClientName
      })
    );
    // Met à jour la marque et le modèle sans condition (et vide si le type n'en a pas)
    setMarque(typeOpt.marque || "");
    setModele(typeOpt.modele || "");
  };

  // Client Selection & Reassignment States
  const [allClients, setAllClients] = useState<{ id: string; nom: string | null; prenom: string | null; societe: string | null }[]>([]);
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [isChangingClient, setIsChangingClient] = useState(false);

  // Existing materials references for duplicate checking (scoped by client)
  const [existingMaterials, setExistingMaterials] = useState<{ id: string; reference: string; client_id: string | null }[]>([]);

  // Sub-items
  const [sessions, setSessions] = useState<{ login_session: string; pass_session: string }[]>(() => {
    if (materialToEdit?.sessions_materiel && materialToEdit.sessions_materiel.length > 0) {
      return materialToEdit.sessions_materiel;
    }
    return [{ login_session: "User", pass_session: "" }];
  });

  const [activeSection, setActiveSection] = useState<"general" | "sessions">("general");
  const [loading, setLoading] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);

  const isDirty = useMemo(() => {
    if (!initialSnapshot) return false;
    const currentSnap = JSON.stringify({
      reference: reference.trim(),
      marque: marque.trim(),
      modele: modele.trim(),
      emc: emc.trim(),
      annee: annee.trim(),
      taille_ecran: tailleEcran.trim(),
      numero_serie: numeroSerie.trim(),
      reference_apple: referenceApple.trim(),
      authenticator,
      notes: notes.trim(),
      resolvedClientId,
      sessions: sessions.map(s => ({ login_session: s.login_session.trim(), pass_session: s.pass_session.trim() }))
    });
    return currentSnap !== initialSnapshot;
  }, [reference, marque, modele, emc, annee, tailleEcran, numeroSerie, referenceApple, authenticator, notes, resolvedClientId, sessions, initialSnapshot]);

  const handleRequestClose = () => {
    if (isDirty) {
      setIsUnsavedModalOpen(true);
    } else {
      onClose();
    }
  };

  // Load clients list & existing materials references
  useEffect(() => {
    if (!isOpen) return;
    async function fetchData() {
      try {
        const [clientsRes, matsRes] = await Promise.all([
          supabase
            .from("clients" as any)
            .select("id, nom, prenom, societe, email, en_lien_avec, telephones_client(numero)")
            .order("nom", { ascending: true }),
          supabase
            .from("materiels" as any)
            .select("id, reference, client_id")
        ]);

        if (clientsRes.data) {
          const loadedClients = clientsRes.data as any[];
          setAllClients(loadedClients);
          if (resolvedClientId) {
            const foundClient = loadedClients.find(c => c.id === resolvedClientId);
            if (foundClient) {
              const fullTitle = foundClient.societe
                ? ([foundClient.nom?.toUpperCase(), foundClient.prenom].filter(Boolean).join(" ")
                    ? `${foundClient.societe} (${[foundClient.nom?.toUpperCase(), foundClient.prenom].filter(Boolean).join(" ")})`
                    : foundClient.societe)
                : ([foundClient.nom?.toUpperCase(), foundClient.prenom].filter(Boolean).join(" ") || "Client");
              setResolvedClientName(fullTitle);

              if (!isEditMode) {
                const clientExisting = ((matsRes.data as any[]) || [])
                  .filter(m => m.client_id === resolvedClientId)
                  .map(m => m.reference);
                const currentType = getStandardNetbiosType(reference) || "PC";
                setReference(generateNetbios({
                  nom: foundClient.nom,
                  prenom: foundClient.prenom,
                  societe: foundClient.societe,
                  clientName: fullTitle
                }, clientExisting, currentType));
              }
            }
          }
        }
        if (matsRes.data) setExistingMaterials(matsRes.data as any);
      } catch (e) {
        console.error("Error loading modal data:", e);
      }
    }
    fetchData();
  }, [isOpen]);

  // Duplicate Reference Check & Next Available Reference Calculation (SCOPED PER CLIENT)
  const { isDuplicate, suggestedNextRef } = useMemo(() => {
    const cleanRef = reference.trim().toUpperCase();
    if (!cleanRef) return { isDuplicate: false, suggestedNextRef: null };

    // References set of other materials belonging to the SAME CLIENT (excluding current material in edit mode)
    const otherRefs = new Set(
      existingMaterials
        .filter(m => {
          if (isEditMode && m.id === activeMatId) return false;
          if (resolvedClientId) return m.client_id === resolvedClientId;
          return true;
        })
        .map(m => (m.reference || "").trim().toUpperCase())
    );

    const duplicate = otherRefs.has(cleanRef);
    if (!duplicate) return { isDuplicate: false, suggestedNextRef: null };

    // Search for next available reference for this client
    let nextSuggestion = "";
    const match = cleanRef.match(/^(.*?)(\d+)$/);
    if (match) {
      const prefix = match[1];
      const numStr = match[2];
      const padLen = numStr.length;
      let curNum = parseInt(numStr, 10);

      let candidate = "";
      do {
        curNum++;
        candidate = `${prefix}${String(curNum).padStart(padLen, "0")}`;
      } while (otherRefs.has(candidate.toUpperCase()));
      nextSuggestion = candidate;
    } else {
      let curNum = 1;
      let candidate = "";
      do {
        candidate = `${cleanRef}-${String(curNum).padStart(2, "0")}`;
        curNum++;
      } while (otherRefs.has(candidate.toUpperCase()));
      nextSuggestion = candidate;
    }

    return { isDuplicate: true, suggestedNextRef: nextSuggestion };
  }, [reference, existingMaterials, isEditMode, activeMatId, resolvedClientId]);

  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return allClients.slice(0, 10);
    return searchAndSortClients(allClients, clientSearchQuery).slice(0, 10);
  }, [clientSearchQuery, allClients]);

  const handleSelectClient = (c: { id: string; nom: string | null; prenom: string | null; societe: string | null }) => {
    const clientFullName = [c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ");
    const title = c.societe ? (clientFullName ? `${c.societe} (${clientFullName})` : c.societe) : (clientFullName || "Client");
    setResolvedClientId(c.id);
    setResolvedClientName(title);
    setIsChangingClient(false);
    setClientSearchQuery("");

    // Auto-generate Netbios for newly selected client
    if (!isEditMode) {
      const clientExisting = existingMaterials
        .filter(m => m.client_id === c.id)
        .map(m => m.reference);
      const currentType = getStandardNetbiosType(reference) || "PC";
      const defRef = generateNetbios({ nom: c.nom, prenom: c.prenom, societe: c.societe, clientName: title }, clientExisting, currentType);
      setReference(defRef);
    }
  };

  const lastLoadedIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      lastLoadedIdRef.current = null;
      return;
    }

    setErrorMsg(null);
    setActiveSection("general");
    const editMatAny = materialToEdit as any;
    setResolvedClientName(clientName || (editMatAny?.clients ? ([editMatAny.clients.prenom, editMatAny.clients.nom].filter(Boolean).join(" ") || editMatAny.clients.societe || "") : ""));
    setResolvedClientId(clientId || editMatAny?.client_id || null);
    setIsChangingClient(!clientId && !isEditMode && !editMatAny?.client_id);
    setIsUnsavedModalOpen(false);

    if (isEditMode && activeMatId) {
      if (materialToEdit && materialToEdit.id === activeMatId) {
        setReference(sanitizeNetbios(materialToEdit.reference || ""));
        setMarque(materialToEdit.marque || "");
        setModele(materialToEdit.modele || "");
        setEmc(materialToEdit.emc || "");
        setAnnee(materialToEdit.annee || "");
        setTailleEcran(materialToEdit.taille_ecran || "");
        setNumeroSerie(materialToEdit.numero_serie || "");
        setReferenceApple(
          materialToEdit.reference_apple
            ? String(materialToEdit.reference_apple).replace(/[^0-9]/g, "").slice(0, 4)
            : ""
        );
        setAuthenticator(!!materialToEdit.authenticator);
        setNotes(materialToEdit.notes || "");
        if (materialToEdit.sessions_materiel && materialToEdit.sessions_materiel.length > 0) {
          setSessions(materialToEdit.sessions_materiel);
        }
        setInitialSnapshot(JSON.stringify({
          reference: (materialToEdit.reference || "").trim(),
          marque: (materialToEdit.marque || "").trim(),
          modele: (materialToEdit.modele || "").trim(),
          emc: (materialToEdit.emc || "").trim(),
          annee: (materialToEdit.annee || "").trim(),
          taille_ecran: (materialToEdit.taille_ecran || "").trim(),
          numero_serie: (materialToEdit.numero_serie || "").trim(),
          reference_apple: (materialToEdit.reference_apple || "").trim(),
          authenticator: !!materialToEdit.authenticator,
          notes: (materialToEdit.notes || "").trim(),
          resolvedClientId: (materialToEdit as any)?.client_id || clientId,
          sessions: (materialToEdit.sessions_materiel || [{ login_session: "User", pass_session: "" }]).map(s => ({
            login_session: s.login_session.trim(),
            pass_session: s.pass_session.trim()
          }))
        }));
      }

      if (lastLoadedIdRef.current !== activeMatId) {
        lastLoadedIdRef.current = activeMatId;
        loadExistingMaterialData(activeMatId);
      }
    } else {
      // Create mode initialization
      const clientExisting = existingMaterials
        .filter(m => (resolvedClientId ? m.client_id === resolvedClientId : true))
        .map(m => m.reference);
      
      const foundClient = allClients.find(c => c.id === (resolvedClientId || clientId));
      // Ne conserver initialReference que si elle respecte déjà la nomenclature standard
      let initRef = "";
      if (initialReference.trim() && isStandardNetbios(initialReference)) {
        initRef = sanitizeNetbios(initialReference);
      } else {
        initRef = generateNetbios({
          nom: foundClient?.nom,
          prenom: foundClient?.prenom,
          societe: foundClient?.societe,
          clientName: resolvedClientName || clientName
        }, clientExisting, "PC");
      }

      setReference(initRef);
      setMarque("");
      setModele("");
      setEmc("");
      setAnnee("");
      setTailleEcran("");
      setReferenceApple("");
      setAuthenticator(false);
      setNotes("");
      const initSessions = [{ login_session: "User", pass_session: "" }];
      setSessions(initSessions);

      setInitialSnapshot(JSON.stringify({
        reference: (initRef || "").trim(),
        marque: "",
        modele: "",
        emc: "",
        annee: "",
        taille_ecran: "",
        numero_serie: "",
        reference_apple: "",
        authenticator: false,
        notes: "",
        resolvedClientId: clientId,
        sessions: initSessions
      }));
    }
  }, [isOpen, activeMatId, initialReference, clientName, clientId]);

  const loadExistingMaterialData = async (matId: string) => {
    if (!materialToEdit && !reference) {
      setLoadingInitial(true);
    }
    try {
      // 1. Fetch main material details
      const { data: matData, error: matErr } = await supabase
        .from("materiels" as any)
        .select("*, clients(id, nom, prenom, societe)")
        .eq("id", matId)
        .single();

      if (matErr) throw matErr;

      if (matData) {
        const m: any = matData;
        setReference(sanitizeNetbios(m.reference || ""));
        setMarque(m.marque || "");
        setModele(m.modele || "");
        setEmc(m.emc || "");
        setAnnee(m.annee || "");
        setTailleEcran(m.taille_ecran || "");
        setNumeroSerie(m.numero_serie || "");
        setReferenceApple(
          m.reference_apple
            ? String(m.reference_apple).replace(/[^0-9]/g, "").slice(0, 4)
            : ""
        );
        setAuthenticator(!!m.authenticator);
        setNotes(m.notes || "");
        if (m.client_id) setResolvedClientId(m.client_id);
        if (m.clients) {
          const clientTitle = m.clients.societe || [m.clients.prenom, m.clients.nom].filter(Boolean).join(" ") || "";
          if (clientTitle) setResolvedClientName(clientTitle);
        }
      }

      // 2. Fetch Sessions
      const { data: sessData } = await supabase
        .from("sessions_materiel" as any)
        .select("login_session, pass_session")
        .eq("materiel_id", matId);

      let loadedSessions = [{ login_session: "User", pass_session: "" }];
      if (sessData && (sessData as any[]).length > 0) {
        loadedSessions = (sessData as any[]).map((s: any) => ({
          login_session: s.login_session || "User",
          pass_session: s.pass_session || ""
        }));
      }
      setSessions(loadedSessions);

      if (matData) {
        const m: any = matData;
        setInitialSnapshot(JSON.stringify({
          reference: (m.reference || "").trim(),
          marque: (m.marque || "").trim(),
          modele: (m.modele || "").trim(),
          emc: (m.emc || "").trim(),
          annee: (m.annee || "").trim(),
          taille_ecran: (m.taille_ecran || "").trim(),
          numero_serie: (m.numero_serie || "").trim(),
          reference_apple: (m.reference_apple || "").trim(),
          authenticator: !!m.authenticator,
          notes: (m.notes || "").trim(),
          resolvedClientId: m.client_id || resolvedClientId,
          sessions: loadedSessions.map(s => ({ login_session: s.login_session.trim(), pass_session: s.pass_session.trim() }))
        }));
      }
    } catch (err: any) {
      console.error("Error loading material details:", err);
      setErrorMsg("Impossible de charger les données de l'appareil.");
    } finally {
      setLoadingInitial(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const targetRef = reference.trim() || `MAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    if (isDuplicate) {
      setErrorMsg(`Ce client possède déjà un appareil avec la référence "${reference.trim()}".`);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      let savedMatId = activeMatId;
      let resultData: CreatedMaterialData;

      if (isEditMode && savedMatId) {
        // 1. UPDATE EXISTING MATERIEL
        const { data: matData, error: matErr } = await supabase
          .from("materiels" as any)
          .update({
            reference: targetRef,
            marque: marque.trim() || null,
            modele: modele.trim() || null,
            emc: isApple ? (emc.trim() || null) : null,
            annee: isApple ? (annee.trim() || null) : null,
            taille_ecran: tailleEcran.trim() || null,
            numero_serie: numeroSerie.trim() || null,
            reference_apple: isApple && referenceApple.trim() ? `A${referenceApple.trim()}` : null,
            authenticator: !!authenticator,
            notes: notes.trim() || null,
            client_id: resolvedClientId || null
          })
          .eq("id", savedMatId)
          .select("*")
          .single();

        if (matErr) throw matErr;
        const updatedMat: any = matData;

        // 2. Refresh Sessions
        await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", savedMatId);
        const validSessions = sessions
          .filter(s => s.login_session.trim() || s.pass_session.trim())
          .map(s => ({
            materiel_id: savedMatId,
            login_session: s.login_session.trim() || "User",
            pass_session: s.pass_session.trim()
          }));

        if (validSessions.length > 0) {
          await supabase.from("sessions_materiel" as any).insert(validSessions);
        }

        resultData = {
          id: updatedMat.id,
          reference: updatedMat.reference,
          marque: updatedMat.marque,
          modele: updatedMat.modele,
          emc: updatedMat.emc,
          annee: updatedMat.annee,
          taille_ecran: updatedMat.taille_ecran,
          numero_serie: updatedMat.numero_serie,
          reference_apple: updatedMat.reference_apple,
          notes: updatedMat.notes,
          authenticator: updatedMat.authenticator,
          sessions_materiel: validSessions
        };

        if (onUpdated) await onUpdated(resultData);
        if (onSaved) await onSaved(resultData);
        if (onCreated) await onCreated(resultData);
      } else {
        // CREATE NEW MATERIEL
        const { data: matData, error: matErr } = await supabase
          .from("materiels" as any)
          .insert([{
            reference: targetRef,
            marque: marque.trim() || null,
            modele: modele.trim() || null,
            emc: isApple ? (emc.trim() || null) : null,
            annee: isApple ? (annee.trim() || null) : null,
            taille_ecran: tailleEcran.trim() || null,
            numero_serie: numeroSerie.trim() || null,
            reference_apple: isApple && referenceApple.trim() ? `A${referenceApple.trim()}` : null,
            authenticator: !!authenticator,
            notes: notes.trim() || null,
            client_id: resolvedClientId || null
          }])
          .select("*")
          .single();

        if (matErr) throw matErr;
        const createdMat: any = matData;
        savedMatId = createdMat.id;

        // 2. Insert Sessions if valid
        const validSessions = sessions
          .filter(s => s.login_session.trim() || s.pass_session.trim())
          .map(s => ({
            materiel_id: createdMat.id,
            login_session: s.login_session.trim() || "User",
            pass_session: s.pass_session.trim()
          }));

        if (validSessions.length > 0) {
          await supabase.from("sessions_materiel" as any).insert(validSessions);
        }

        resultData = {
          id: createdMat.id,
          reference: createdMat.reference,
          marque: createdMat.marque,
          modele: createdMat.modele,
          emc: createdMat.emc,
          annee: createdMat.annee,
          taille_ecran: createdMat.taille_ecran,
          numero_serie: createdMat.numero_serie,
          reference_apple: createdMat.reference_apple,
          notes: createdMat.notes,
          authenticator: createdMat.authenticator,
          sessions_materiel: validSessions
        };

        if (onCreated) await onCreated(resultData);
        if (onSaved) await onSaved(resultData);

        dbHistoryManager.pushExecuted(
          new CreateMaterielCommand(
            createdMat,
            validSessions,
            () => {
              if (onSaved) onSaved(resultData);
              if (onCreated) onCreated(resultData);
            }
          )
        );
      }

      onClose();
    } catch (err: any) {
      console.error("Error saving material:", err);
      setErrorMsg(err.message || "Erreur lors de l'enregistrement de l'appareil.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-2 sm:p-4 animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh] sm:max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2 sm:p-2.5 rounded-xl shadow-lg border ${
              isEditMode 
                ? "bg-amber-500/20 border-amber-500/40 text-amber-400" 
                : "bg-blue-600/20 border-blue-500/40 text-blue-400"
            }`}>
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2 flex-wrap">
                <span>{isEditMode ? "Modifier l'Appareil" : "Nouvel Appareil"}</span>
                {resolvedClientName && (
                  <span className="text-xs font-normal text-[#8b949e]">
                    pour <strong className="text-blue-400">{resolvedClientName}</strong>
                  </span>
                )}
              </h3>
              <p className="text-[11px] sm:text-xs text-[#8b949e]">
                {isEditMode 
                  ? `Gestion des accès et configuration pour ${reference || "cet équipement"}`
                  : "Création complète d'un PC ou équipement avec sessions et accès"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isEditMode && activeMatId && (
              <LockTimerBadge
                remainingSeconds={remainingSeconds}
                formattedCountdown={formattedCountdown}
                isLockedByOther={isLockedByOther}
                lockedByEmail={lockedByEmail}
              />
            )}
            {activeMatId && (
              <Link
                href={`/materiel/${activeMatId}`}
                onClick={onClose}
                className="px-2 sm:px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border border-[#30363d] shadow-sm"
                title="Ouvrir la page complète de cet appareil"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pleine page</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleRequestClose}
              className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Realtime Entity Lock Warning Banner */}
        {isLockedByOther && (
          <div className="px-4 sm:px-6 pt-3">
            <LockWarningBanner
              isLocked={isLockedByOther}
              lockedByEmail={lockedByEmail}
              entityLabel="Cet équipement / appareil"
            />
          </div>
        )}

        {/* Section Navigation Tabs */}
        <div className="flex border-b border-[#30363d] bg-[#0d1117]/60 px-3 sm:px-6 pt-2 gap-1 sm:gap-2 flex-shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveSection("general")}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeSection === "general"
                ? "border-blue-500 text-blue-400 bg-blue-500/10 rounded-t-lg"
                : "border-transparent text-[#8b949e] hover:text-white"
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>Général</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("sessions")}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeSection === "sessions"
                ? "border-amber-500 text-amber-400 bg-amber-500/10 rounded-t-lg"
                : "border-transparent text-[#8b949e] hover:text-white"
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>Sessions ({sessions.length})</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* SECTION 1: GENERAL */}
          {activeSection === "general" && (
            loadingInitial && !reference ? (
              <div className="py-20 flex flex-col items-center justify-center space-y-3">
                <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs text-[#8b949e]">Chargement des données de l'appareil...</span>
              </div>
            ) : (
            <div className="space-y-4">
              
              {/* ASSIGNATION CLIENT (OBLIGATOIRE) */}
              <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-2xl space-y-3 shadow-inner">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Building className="w-4 h-4 text-blue-400" />
                    <span>Client Assigné <span className="text-red-400 font-bold">* (Obligatoire)</span></span>
                  </label>
                  {resolvedClientId && !isChangingClient && (
                    <button
                      type="button"
                      onClick={() => setIsChangingClient(true)}
                      className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-blue-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Changer d'assignation</span>
                    </button>
                  )}
                </div>

                {resolvedClientId && !isChangingClient ? (
                  <div className="flex items-center justify-between p-3.5 bg-blue-950/30 border border-blue-800/60 rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-900/50 rounded-xl text-blue-300">
                        <UserCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">{resolvedClientName || "Client sélectionné"}</div>
                        <div className="text-[10px] text-blue-300">Cet appareil appartient à ce client</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#8b949e]">
                      Recherchez et sélectionnez le client pour assigner cet appareil :
                    </p>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-[#8b949e]" />
                      <input
                        type="text"
                        placeholder="Taper le nom, prénom ou raison sociale..."
                        value={clientSearchQuery}
                        onChange={(e) => setClientSearchQuery(e.target.value)}
                        className="w-full bg-[#161b22] border border-blue-500/60 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:ring-1 focus:ring-blue-500"
                        autoFocus={!resolvedClientId}
                      />
                      {clientSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setClientSearchQuery("")}
                          className="absolute right-2.5 top-2.5 p-0.5 text-[#8b949e] hover:text-white rounded cursor-pointer transition-colors"
                          title="Effacer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden divide-y divide-[#30363d]/50 max-h-48 overflow-y-auto">
                      {filteredClients.length > 0 ? (
                        filteredClients.map((c) => {
                          const clientFullName = [c.nom?.toUpperCase(), c.prenom].filter(Boolean).join(" ");
                          const isSelected = c.id === resolvedClientId;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => handleSelectClient(c)}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer ${
                                isSelected ? "bg-blue-600/30 text-white font-bold" : "hover:bg-blue-600/15 text-gray-200"
                              }`}
                            >
                              <div className="overflow-hidden">
                                {c.societe ? (
                                  <>
                                    <span className="font-semibold text-white truncate block">{c.societe}</span>
                                    <span className="text-[11px] text-[#8b949e] truncate block">{clientFullName}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="font-semibold text-white truncate block">{clientFullName || "Client sans nom"}</span>
                                    <span className="text-[10px] text-[#8b949e]">Particulier</span>
                                  </>
                                )}
                              </div>
                              {isSelected ? (
                                <span className="text-[10px] bg-blue-900 text-blue-300 px-2 py-0.5 rounded border border-blue-700 font-bold shrink-0">Actuel</span>
                              ) : (
                                <span className="text-[10px] text-blue-400 hover:underline shrink-0">Assigner</span>
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-3 text-center text-xs text-[#8b949e] italic">
                          Aucun client trouvé pour "{clientSearchQuery}"
                        </div>
                      )}
                    </div>

                    {resolvedClientId && isChangingClient && (
                      <button
                        type="button"
                        onClick={() => setIsChangingClient(false)}
                        className="text-[11px] text-[#8b949e] hover:text-white underline cursor-pointer pt-1"
                      >
                        Annuler et conserver l'assignation actuelle
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#8b949e] uppercase flex items-center gap-1.5">
                      <span>Netbios *</span>
                      <NetbiosLogo typeOrNetbios={reference} size={15} />
                    </label>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      placeholder="Ex: GIACOMONI-J-PC01"
                      value={reference}
                      onChange={(e) => setReference(sanitizeNetbios(e.target.value))}
                      className={`w-full rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-mono font-bold placeholder-[#8b949e] focus:outline-none transition-all ${
                        isDuplicate
                          ? "border-2 border-red-500 ring-2 ring-red-500/40 bg-red-950/20 text-red-200"
                          : "bg-[#0d1117] border border-[#30363d] text-white focus:border-blue-500"
                      }`}
                    />
                    <div className="absolute right-3 pointer-events-none flex items-center">
                      <NetbiosLogo typeOrNetbios={reference} size={18} />
                    </div>
                  </div>

                  {/* Fast device type selection chips */}
                  <NetbiosTypeChips
                    currentNetbios={reference}
                    onSelectType={handleSelectMaterielType}
                    isCreateMode={!isEditMode}
                  />

                  {/* Duplicate warning & Next Available Suggestion Button */}
                  {isDuplicate && (
                    <div className="mt-2 p-2.5 bg-red-950/50 border border-red-800/80 rounded-xl space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>Ce client possède déjà un appareil avec ce Netbios</span>
                      </div>
                      {suggestedNextRef && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-red-800/40">
                          <span className="text-[11px] text-gray-300">Suivant libre pour ce client :</span>
                          <button
                            type="button"
                            onClick={() => {
                              setReference(sanitizeNetbios(suggestedNextRef));
                              setErrorMsg(null);
                            }}
                            className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md shadow-red-950/50 cursor-pointer"
                            title={`Remplacer par ${suggestedNextRef}`}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                            <span>Utiliser {suggestedNextRef}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">
                    Numéro de Série (S/N) <span className="text-[#8b949e]/60 font-normal lowercase">(optionnel)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: K3QFVJ6GXM..."
                    value={numeroSerie}
                    onChange={(e) => setNumeroSerie(e.target.value)}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs text-emerald-400 font-mono font-bold placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 uppercase"
                  />
                </div>
              </div>

              <div className={`grid grid-cols-1 ${isApple ? "md:grid-cols-3" : "md:grid-cols-2"} gap-4`}>
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Marque</label>
                  <input
                    type="text"
                    placeholder="Ex: Apple, Asus, HP, Dell..."
                    value={marque}
                    onChange={(e) => setMarque(e.target.value)}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {COMMON_BRANDS.map(b => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setMarque(b)}
                        className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                          marque?.toLowerCase() === b.toLowerCase()
                            ? "bg-blue-600/30 text-blue-400 border border-blue-500/50 font-medium"
                            : "bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white"
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Année (Conditionnel Apple) */}
                {isApple && (
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">
                      Année <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: 2020, Mi-2021..."
                      value={annee}
                      onChange={(e) => setAnnee(e.target.value)}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                {/* 3. Taille écran */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Taille écran</label>
                  <input
                    type="text"
                    placeholder='Ex: 13", 15.6", 27"...'
                    value={tailleEcran}
                    onChange={(e) => setTailleEcran(e.target.value)}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* 4. Modèle */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Modèle</label>
                  <input
                    type="text"
                    placeholder="Ex: Macbook Air, Vivobook 15..."
                    value={modele}
                    onChange={(e) => setModele(e.target.value)}
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* 5. EMC (Conditionnel Apple) */}
                {isApple && (
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">
                      EMC <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: 8624, 3194..."
                      value={emc}
                      onChange={(e) => setEmc(e.target.value)}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                )}

                {/* 6. Référence Apple (Conditionnel Apple) */}
                {isApple && (
                  <div>
                    <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">
                      Réf. Apple <span className="text-[#8b949e]/60 font-normal lowercase">(Apple)</span>
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-xs font-mono font-bold text-blue-400 select-none pointer-events-none">
                        A
                      </span>
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="1234"
                        value={referenceApple}
                        onChange={(e) => setReferenceApple(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-7 pr-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 font-mono font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Authenticator Toggle */}
              <div className="flex items-center justify-between p-3.5 bg-[#0d1117] border border-[#30363d] rounded-xl">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className={`w-5 h-5 ${authenticator ? "text-emerald-400" : "text-[#8b949e]"}`} />
                  <div>
                    <div className="text-xs font-bold text-white">Authenticator / 2FA actif</div>
                    <div className="text-[10px] text-[#8b949e]">L'appareil utilise-t-il une double authentification requise ?</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={authenticator}
                  onChange={(e) => setAuthenticator(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-[#161b22] border-[#30363d] cursor-pointer"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Notes / Consignes</label>
                <textarea
                  rows={3}
                  placeholder="Informations supplémentaires, état physique, particularités..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
            </div>
            )
          )}

          {/* SECTION 2: SESSIONS */}
          {activeSection === "sessions" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-white">Sessions</h4>
                  <p className="text-[10px] text-[#8b949e]">Identifiants de compte et mots de passe d'ouverture de session</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSessions(prev => [...prev, { login_session: "User", pass_session: "" }])}
                  className="px-2.5 py-1.5 bg-amber-950/40 border border-amber-600/40 hover:bg-amber-900/50 text-amber-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter une session
                </button>
              </div>

              <div className="space-y-2">
                {sessions.map((sess, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl">
                    <div className="w-1/2">
                      <label className="block text-[9px] font-bold text-[#8b949e] uppercase mb-0.5">Nom d'utilisateur</label>
                      <input
                        type="text"
                        placeholder="Ex: User, Admin, Jean..."
                        value={sess.login_session}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSessions(prev => prev.map((s, i) => i === idx ? { ...s, login_session: val } : s));
                        }}
                        className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="w-1/2">
                      <label className="block text-[9px] font-bold text-[#8b949e] uppercase mb-0.5">Mot de passe session</label>
                      <input
                        type="text"
                        placeholder="Ex: 6464, azerty..."
                        value={sess.pass_session}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSessions(prev => prev.map((s, i) => i === idx ? { ...s, pass_session: val } : s));
                        }}
                        className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-amber-300 font-mono font-bold placeholder-[#8b949e] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSessions(prev => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors mt-3.5 cursor-pointer"
                        title="Supprimer cette session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-[#30363d]/70">
            <div className="flex items-center gap-2">
              {activeSection !== "general" ? (
                <button
                  type="button"
                  onClick={() => setActiveSection("general")}
                  className="text-xs text-[#8b949e] hover:text-white transition-colors cursor-pointer"
                >
                  ← Retour au général
                </button>
              ) : isEditMode ? (
                <button
                  type="button"
                  onClick={() => setIsConfirmDeleteOpen(true)}
                  disabled={loading}
                  className="px-3 py-1.5 bg-red-950/40 border border-red-800/60 hover:bg-red-900/60 text-red-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer</span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading || loadingInitial}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-600/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <span>Enregistrement...</span>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{isEditMode ? "Enregistrer les modifications" : "Créer l'Appareil"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* CONFIRM DELETE MODAL */}
      <ConfirmDeleteModal
        isOpen={isConfirmDeleteOpen}
        title="Supprimer l'appareil"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'appareil "${reference}" ?\n\nToutes les interventions liées seront conservées mais déliées de cet appareil.`}
        confirmLabel="Supprimer l'appareil"
        isDeleting={loading}
        onConfirm={async () => {
          if (!activeMatId) return;
          setLoading(true);
          try {
            await supabase.from("interventions_materiels" as any).delete().eq("materiel_id", activeMatId);
            await supabase.from("sessions_materiel" as any).delete().eq("materiel_id", activeMatId);
            const { error: delErr } = await supabase.from("materiels" as any).delete().eq("id", activeMatId);
            if (delErr) throw delErr;

            setIsConfirmDeleteOpen(false);
            if (onDeleted) await onDeleted(activeMatId);
            onClose();
          } catch (err: any) {
            console.error("Error deleting material:", err);
            setErrorMsg(err.message || "Erreur lors de la suppression.");
          } finally {
            setLoading(false);
          }
        }}
        onClose={() => setIsConfirmDeleteOpen(false)}
      />

      {/* UNSAVED CHANGES CONFIRMATION MODAL */}
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        onSaveAndClose={async () => {
          setIsUnsavedModalOpen(false);
          await handleSubmit();
        }}
        onDiscardAndClose={() => {
          setIsUnsavedModalOpen(false);
          onClose();
        }}
        onCancel={() => setIsUnsavedModalOpen(false)}
      />
    </div>
  );
}
