import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { X, Search, GitMerge, Check, ArrowRight, UserCheck, Tag, AlertTriangle } from "lucide-react";
import { useEntityLock } from "@/lib/useEntityLock";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";
import LockWarningBanner from "./LockWarningBanner";
import { dbHistoryManager } from "@/lib/history";
import { MergeClientsCommand, ClientMergeSnapshot } from "@/lib/clientCommands";
import { searchAndSortClients, normalizeEnLienAvec, mergeEnLienAvecArrays, matchClientWithPriority } from "@/lib/clientSearchUtils";

export interface Client {
  id: string;
  nom: string | null;
  prenom: string | null;
  email?: string | null;
  phone?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  pays?: string | null;
  societe?: string | null;
  siren?: string | null;
  siret?: string | null;
  numero_tva?: string | null;
  pass?: string | null;
  memo_pass?: string | null;
  note?: string | null;
  en_lien_avec?: any;
}

export function ClientMergeModal({
  sourceClient,
  allClients,
  onClose,
  onSuccess
}: {
  sourceClient: Client;
  allClients: Client[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [targetClient, setTargetClient] = useState<Client | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Realtime Entity Locks for merge participants
  const mergeEntitiesToLock = React.useMemo(() => {
    const list: { entityType: string; entityId: string }[] = [];
    if (sourceClient?.id) list.push({ entityType: "client", entityId: sourceClient.id });
    if (targetClient?.id) list.push({ entityType: "client", entityId: targetClient.id });
    return list;
  }, [sourceClient?.id, targetClient?.id]);

  const { isLockedByOther, lockedByEmail } = useEntityLock({
    entities: mergeEntitiesToLock,
    enabled: Boolean(sourceClient?.id),
    onSessionExpired: () => {
      showSessionExpiredModal("la fusion client");
      onClose();
    }
  });

  // Selections state for each field ('target' or 'source')
  const [selections, setSelections] = useState<Record<string, "target" | "source">>({
    prenom: "target",
    nom: "target",
    email: "target",
    adresse: "target",
    code_postal: "target",
    ville: "target",
    pays: "target",
    societe: "target",
    siren: "target",
    siret: "target",
    numero_tva: "target",
    pass: "target",
    memo_pass: "target"
  });

  // Select target client & pre-select non-empty source fields
  const handleSelectTarget = (target: Client) => {
    setTargetClient(target);

    const getBestChoice = (field: keyof Client) =>
      !target[field] && sourceClient[field] ? "source" : "target";

    setSelections({
      prenom: getBestChoice("prenom"),
      nom: getBestChoice("nom"),
      email: getBestChoice("email"),
      adresse: getBestChoice("adresse"),
      code_postal: getBestChoice("code_postal"),
      ville: getBestChoice("ville"),
      pays: getBestChoice("pays"),
      societe: getBestChoice("societe"),
      siren: getBestChoice("siren"),
      siret: getBestChoice("siret"),
      numero_tva: getBestChoice("numero_tva"),
      pass: getBestChoice("pass"),
      memo_pass: getBestChoice("memo_pass")
    });
    setStep(2);
  };

  // Execute client merge
  const executeMerge = async () => {
    if (!targetClient) return;
    setIsMerging(true);
    setErrorMessage(null);

    try {
      const getVal = (field: keyof Client) =>
        (selections[field] === "target" ? targetClient[field] : sourceClient[field]) || null;

      const mergedNom = getVal("nom");
      const mergedPrenom = getVal("prenom");
      const mergedEmail = getVal("email");
      const mergedPhone = targetClient.phone || sourceClient.phone || null;
      const mergedAdresse = getVal("adresse");
      const mergedCodePostal = getVal("code_postal");
      const mergedVille = getVal("ville");
      const mergedPays = getVal("pays") || "France";
      const mergedSociete = getVal("societe");
      const mergedSiren = getVal("siren");
      const mergedSiret = getVal("siret");
      const mergedNumeroTva = getVal("numero_tva");
      const mergedPass = getVal("pass");
      const mergedMemoPass = getVal("memo_pass");

      // Combined Notes
      let combinedNote = targetClient.note || "";
      if (sourceClient.note && sourceClient.note.trim() !== "") {
        combinedNote = combinedNote
          ? `${combinedNote}\n${sourceClient.note}`
          : sourceClient.note;
      }

      // Merge en_lien_avec tags from both clients
      const mergedEnLienAvec = mergeEnLienAvecArrays(targetClient.en_lien_avec, sourceClient.en_lien_avec);

      // Pre-capture relationships before merge to allow instant CTRL+Z undo
      const [
        { data: sInterventions },
        { data: sMateriels },
        { data: sEquipements },
        { data: sTickets },
        { data: sAbos },
        { data: sMagic },
        { data: sTelephones },
        { data: tTelephones },
        { data: sComptes },
        { data: tComptes }
      ] = await Promise.all([
        supabase.from("interventions_sur_site" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("materiels" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("equipements" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("magic_tickets" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("abonnements" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("magic_interventions" as any).select("id").eq("client_id", sourceClient.id),
        supabase.from("telephones_client" as any).select("*").eq("client_id", sourceClient.id),
        supabase.from("telephones_client" as any).select("*").eq("client_id", targetClient.id),
        supabase.from("comptes_client" as any).select("*").eq("client_id", sourceClient.id),
        supabase.from("comptes_client" as any).select("*").eq("client_id", targetClient.id),
      ]);

      const mergeSnapshot: ClientMergeSnapshot = {
        sourceClient: { ...sourceClient },
        targetClientPrevious: { ...targetClient },
        targetClientUpdated: {
          id: targetClient.id,
          nom: mergedNom,
          prenom: mergedPrenom,
          email: mergedEmail,
          adresse: mergedAdresse,
          code_postal: mergedCodePostal,
          ville: mergedVille,
          pays: mergedPays,
          societe: mergedSociete,
          siren: mergedSiren,
          siret: mergedSiret,
          numero_tva: mergedNumeroTva,
          pass: mergedPass,
          memo_pass: mergedMemoPass,
          note: combinedNote,
          en_lien_avec: mergedEnLienAvec
        },
        reassignedInterventionIds: (sInterventions || []).map((i: any) => i.id),
        reassignedMaterielIds: (sMateriels || []).map((m: any) => m.id),
        reassignedEquipementIds: (sEquipements || []).map((e: any) => e.id),
        reassignedMagicTicketIds: (sTickets || []).map((t: any) => t.id),
        reassignedAbonnementIds: (sAbos || []).map((a: any) => a.id),
        reassignedMagicInterventionIds: (sMagic || []).map((mi: any) => mi.id),
        sourceTelephones: sTelephones || (sourceClient as any).telephones_client || [],
        targetTelephones: tTelephones || (targetClient as any).telephones_client || [],
        sourceComptes: sComptes || [],
        targetComptes: tComptes || []
      };

      // Exécution directe et exclusive via la fonction RPC serveur - STRICTEMENT AUCUN FALLBACK
      const { error: rpcErr } = await supabase.rpc("merge_clients", {
        p_source_id: sourceClient.id,
        p_target_id: targetClient.id,
        p_chosen_nom: mergedNom || undefined,
        p_chosen_prenom: mergedPrenom || undefined,
        p_chosen_email: mergedEmail || undefined,
        p_chosen_pays: mergedPays || undefined,
        p_chosen_adresse: mergedAdresse || undefined,
        p_chosen_code_postal: mergedCodePostal || undefined,
        p_chosen_ville: mergedVille || undefined,
        p_chosen_societe: mergedSociete || undefined,
        p_chosen_siren: mergedSiren || undefined,
        p_chosen_siret: mergedSiret || undefined,
        p_chosen_numero_tva: mergedNumeroTva || undefined,
        p_chosen_pass: mergedPass || undefined,
        p_chosen_memo_pass: mergedMemoPass || undefined,
        p_chosen_note: combinedNote || undefined,
        p_chosen_en_lien_avec: (mergedEnLienAvec && mergedEnLienAvec.length > 0) ? (mergedEnLienAvec as any) : undefined
      } as any);

      if (rpcErr) {
        throw new Error(`Échec critique RPC merge_clients : ${rpcErr.message}`);
      }

      dbHistoryManager.pushExecuted(new MergeClientsCommand(mergeSnapshot, onSuccess));
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Error during client merge:", err);
      setErrorMessage(err.message || "Une erreur est survenue lors de la fusion.");
    } finally {
      setIsMerging(false);
    }
  };

  const fieldsToCompare: { key: keyof Client; label: string }[] = [
    { key: "societe", label: "Société" },
    { key: "prenom", label: "Prénom" },
    { key: "nom", label: "Nom" },
    { key: "email", label: "Email" },
    { key: "pays", label: "Pays" },
    { key: "adresse", label: "Adresse" },
    { key: "code_postal", label: "Code Postal" },
    { key: "ville", label: "Ville" },
    { key: "pass", label: "Pass Session" },
    { key: "memo_pass", label: "Memo Pass" },
    { key: "siren", label: "SIREN" },
    { key: "numero_tva", label: "N° TVA" },
    { key: "siret", label: "SIRET" }
  ];

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[#30363d] bg-[#161b22] text-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-xl">
              <GitMerge className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Fusionner le client</h3>
              <p className="text-[11px] text-[#8b949e]">
                Source : <span className="text-purple-300 font-semibold">{sourceClient.prenom} {sourceClient.nom}</span> {sourceClient.societe ? `(${sourceClient.societe})` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8b949e] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Realtime Entity Lock Warning Banner */}
          <LockWarningBanner
            isLocked={isLockedByOther}
            lockedByEmail={lockedByEmail}
            entityLabel="L'un des clients à fusionner"
          />

          {errorMessage && (
            <div className="p-4 bg-red-950/70 border-2 border-red-600 rounded-xl text-red-200 text-xs shadow-lg flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="font-bold text-red-300 text-sm">Échec de la fusion — Aucune donnée n'a été modifiée</div>
                <div className="text-red-200 font-mono text-[11px] bg-red-900/40 p-2 rounded border border-red-800/60 select-all break-words">
                  {errorMessage}
                </div>
                <div className="text-[11px] text-red-300/80">
                  L'opération a été stoppée net pour protéger vos données. Aucun fallback n'est exécuté.
                </div>
              </div>
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-4">
              <p className="text-xs text-[#8b949e]">
                Sélectionnez le client <strong className="text-blue-400 font-semibold">Cible</strong> (le client principal qui sera conservé) dans lequel fusionner les données et appareils de <span className="text-purple-300 font-semibold">{sourceClient.prenom} {sourceClient.nom}</span> :
              </p>
              
              <div className="relative">
                <Search className="absolute left-3 top-3 w-4 h-4 text-[#8b949e]" />
                <input
                  type="text"
                  placeholder="Rechercher le client cible (nom, prénom, société, email)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-9 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-2.5 text-[#8b949e] hover:text-white cursor-pointer p-0.5"
                    title="Effacer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {searchAndSortClients(
                  allClients.filter(c => c.id !== sourceClient.id),
                  searchQuery
                ).map(c => {
                  const matchInfo = searchQuery.trim() ? matchClientWithPriority(c, searchQuery) : null;
                  const tags = normalizeEnLienAvec(c.en_lien_avec);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectTarget(c)}
                      className="w-full text-left p-3 rounded-xl bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] flex justify-between items-center transition-all cursor-pointer group"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors flex items-center gap-1.5 flex-wrap">
                          <span>{c.societe ? `${c.societe} - ` : ""}{c.prenom} {c.nom}</span>
                          {matchInfo?.priority === 2 && matchInfo.matchedTag && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-950/60 border border-blue-800/60 text-blue-300 flex items-center gap-1 font-normal">
                              <Tag className="w-2.5 h-2.5" />
                              Lié : {matchInfo.matchedTag}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#8b949e] truncate">
                          {c.email || "Pas d'email"} • {c.phone || "Pas de tél."} • {c.ville || "Pas de ville"}
                          {tags.length > 0 && ` • ${tags.length} contact(s) lié(s)`}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-blue-400 group-hover:translate-x-1 transition-transform flex items-center gap-1 shrink-0">
                        Sélectionner <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl flex justify-between items-center text-xs">
                <div>
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Client Cible (Principal)</span>
                  <span className="text-blue-400 font-bold">{targetClient?.prenom} {targetClient?.nom} {targetClient?.societe ? `(${targetClient.societe})` : ""}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#8b949e] uppercase font-bold block">Client Source (A supprimer)</span>
                  <span className="text-purple-300 font-bold">{sourceClient.prenom} {sourceClient.nom} {sourceClient.societe ? `(${sourceClient.societe})` : ""}</span>
                </div>
              </div>

              {/* En lien avec automatic merge info */}
              {targetClient && (
                <div className="p-3 bg-[#0d1117] border border-blue-900/40 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" />
                      <span>Contacts liés (En lien avec) — Fusion cumulée automatique</span>
                    </span>
                    <span className="text-[10px] text-[#8b949e]">Les tags des 2 fiches sont combinés</span>
                  </div>
                  {mergeEnLienAvecArrays(targetClient.en_lien_avec, sourceClient.en_lien_avec).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {mergeEnLienAvecArrays(targetClient.en_lien_avec, sourceClient.en_lien_avec).map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-lg text-xs font-medium bg-blue-950/50 border border-blue-800/40 text-blue-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8b949e] italic">Aucun contact lié sur ces deux profils.</p>
                  )}
                </div>
              )}

              <p className="text-xs text-[#8b949e]">
                Choisissez pour chaque champ quelle valeur conserver :
              </p>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {fieldsToCompare.map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between border-b border-[#30363d]/50 pb-2">
                    <span className="text-[10px] font-bold text-[#8b949e] uppercase w-1/4">{label}</span>
                    <div className="grid grid-cols-2 gap-2 w-3/4">
                      {/* Target Option */}
                      <label
                        className={`p-2 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition-all ${
                          selections[key] === "target"
                            ? "border-blue-500 bg-blue-600/10 text-white font-medium"
                            : "border-[#30363d] bg-[#0d1117] text-[#8b949e] hover:text-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name={key}
                          checked={selections[key] === "target"}
                          onChange={() => setSelections(prev => ({ ...prev, [key]: "target" }))}
                          className="hidden"
                        />
                        <span className="truncate mx-1">{targetClient?.[key] || <em className="text-gray-600 text-[10px]">[Vide]</em>}</span>
                        <span className="text-[9px] bg-blue-900/60 text-blue-300 px-1.5 py-0.5 rounded font-bold uppercase shrink-0">Cible</span>
                      </label>

                      {/* Source Option */}
                      <label
                        className={`p-2 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition-all ${
                          selections[key] === "source"
                            ? "border-purple-500 bg-purple-600/10 text-white font-medium"
                            : "border-[#30363d] bg-[#0d1117] text-[#8b949e] hover:text-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name={key}
                          checked={selections[key] === "source"}
                          onChange={() => setSelections(prev => ({ ...prev, [key]: "source" }))}
                          className="hidden"
                        />
                        <span className="truncate mx-1">{sourceClient[key] || <em className="text-gray-600 text-[10px]">[Vide]</em>}</span>
                        <span className="text-[9px] bg-purple-900/60 text-purple-300 px-1.5 py-0.5 rounded font-bold uppercase shrink-0">Source</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              {/* Concat note information */}
              <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl text-[11px] text-[#8b949e]">
                💡 <strong className="text-white">Remarque :</strong> Les notes des deux fiches clients seront automatiquement fusionnées et conservées. Tous les appareils du client source seront réattribués au client cible.
              </div>

              <div className="pt-3 flex justify-between items-center border-t border-[#30363d]/50">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs text-[#8b949e] hover:text-white cursor-pointer font-medium"
                >
                  ← Retour au choix du client
                </button>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl font-semibold text-white transition-all cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={executeMerge}
                    disabled={isMerging}
                    className="px-4 py-2 text-xs bg-indigo-600 hover:bg-indigo-500 rounded-xl font-semibold text-white transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {isMerging ? "Fusion en cours..." : "Confirmer et Fusionner"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
