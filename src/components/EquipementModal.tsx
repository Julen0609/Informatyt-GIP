"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import {
  X,
  Laptop,
  CheckCircle2,
  AlertCircle,
  XCircle,
  User,
  Calendar,
  FileText,
  Tag,
  Save,
  Loader2,
  Search,
  Cpu
} from "lucide-react";
import CustomDatePicker from "@/components/CustomDatePicker";
import { Equipement, EquipementEtat, COMMON_EQUIPEMENT_TYPES, ETAT_CONFIG } from "@/types/equipement";
import { searchAndSortClients } from "@/lib/clientSearchUtils";
import { dbHistoryManager } from "@/lib/history";
import { CreateEquipementCommand } from "@/lib/materielCommands";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface ClientOption {
  id: string;
  nom: string | null;
  prenom: string | null;
  societe?: string | null;
  email?: string | null;
  en_lien_avec?: any;
  telephones_client?: { numero: string }[];
}

interface EquipementModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipement?: Equipement | null;
  preselectedClientId?: string | null;
  preselectedClientName?: string | null;
  onSaved?: (savedEquipement: Equipement) => void;
}

export default function EquipementModal({
  isOpen,
  onClose,
  equipement,
  preselectedClientId,
  preselectedClientName,
  onSaved
}: EquipementModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const isEditMode = Boolean(equipement?.id);

  // Form states
  const [type, setType] = useState("");
  const [nom, setNom] = useState("");
  const [etat, setEtat] = useState<EquipementEtat>("Fonctionnel");
  const [clientId, setClientId] = useState<string | null>(null);
  const [dateEquipement, setDateEquipement] = useState<string>(() => new Date().toISOString().substring(0, 10));
  const [notes, setNotes] = useState("");

  // Client search states
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [isChangingClient, setIsChangingClient] = useState(false);

  // Submission & loading state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize or reset form when modal opens or equipement changes
  useEffect(() => {
    if (!isOpen) return;

    setErrorMsg(null);
    setIsChangingClient(false);
    if (equipement) {
      setType(equipement.type || "");
      setNom(equipement.nom || "");
      setEtat(equipement.etat || "Fonctionnel");
      setClientId(equipement.client_id || null);
      setDateEquipement(
        equipement.date_equipement ? equipement.date_equipement.substring(0, 10) : new Date().toISOString().substring(0, 10)
      );
      setNotes(equipement.notes || "");
      if (equipement.clients) {
        const c = equipement.clients;
        setClientSearchQuery(c.societe ? `${c.societe} (${c.nom || ""} ${c.prenom || ""})` : `${c.nom || ""} ${c.prenom || ""}`.trim());
      } else {
        setClientSearchQuery("");
      }
    } else {
      setType("");
      setNom("");
      setEtat("Fonctionnel");
      setClientId(preselectedClientId || null);
      setDateEquipement(new Date().toISOString().substring(0, 10));
      setNotes("");
      setClientSearchQuery(preselectedClientName || "");
    }
  }, [isOpen, equipement, preselectedClientId, preselectedClientName]);

  // Fetch clients for autocomplete
  useEffect(() => {
    if (!isOpen) return;

    async function loadClients() {
      try {
        const { data, error } = await supabase
          .from("clients")
          .select("id, nom, prenom, societe, email, en_lien_avec, telephones_client(numero)")
          .order("nom", { ascending: true })
          .limit(500);

        if (!error && data) {
          setClients(data as unknown as ClientOption[]);
          if (preselectedClientId && !clientSearchQuery) {
            const found = (data as unknown as ClientOption[]).find(c => c.id === preselectedClientId);
            if (found) {
              setClientSearchQuery(found.societe ? `${found.societe} (${found.nom || ""} ${found.prenom || ""})` : `${found.nom || ""} ${found.prenom || ""}`.trim());
            }
          }
        }
      } catch (err) {
        console.error("Error loading clients:", err);
      }
    }

    loadClients();
  }, [isOpen, preselectedClientId]);

  // Filter clients based on search query with priority
  const filteredClients = useMemo(() => {
    if (!clientSearchQuery) return clients.slice(0, 15);
    return searchAndSortClients(clients, clientSearchQuery).slice(0, 15);
  }, [clients, clientSearchQuery]);

  const selectedClient = useMemo(() => {
    return clients.find(c => c.id === clientId) || null;
  }, [clients, clientId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!type.trim()) {
      setErrorMsg("Le type d'équipement est obligatoire.");
      return;
    }
    if (!nom.trim()) {
      setErrorMsg("Le nom de l'équipement est obligatoire.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        type: type.trim(),
        nom: nom.trim(),
        etat,
        client_id: clientId || null,
        date_equipement: dateEquipement,
        notes: notes.trim() || null,
        updated_at: new Date().toISOString()
      };

      if (isEditMode && equipement?.id) {
        const { data, error } = await supabase
          .from("equipements")
          .update(payload)
          .eq("id", equipement.id)
          .select("*, clients(id, nom, prenom, societe, email, telephones_client(numero))")
          .single();

        if (error) throw error;
        if (onSaved && data) onSaved(data as unknown as Equipement);
      } else {
        const { data, error } = await supabase
          .from("equipements")
          .insert([payload])
          .select("*, clients(id, nom, prenom, societe, email, telephones_client(numero))")
          .single();

        if (error) throw error;
        if (onSaved && data) onSaved(data as unknown as Equipement);

        dbHistoryManager.pushExecuted(
          new CreateEquipementCommand(data, () => {
            if (onSaved && data) onSaved(data as unknown as Equipement);
          })
        );
      }

      onClose();
    } catch (err: any) {
      console.error("Error saving equipement:", err);
      setErrorMsg(err.message || "Une erreur est survenue lors de l'enregistrement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
      {...backdropHandlers}
    >
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]/60">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-xl">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {isEditMode ? "Modifier l'équipement" : "Nouvel équipement"}
              </h2>
              <p className="text-xs text-[#8b949e]">
                {isEditMode
                  ? "Modifiez les caractéristiques et l'état de l'équipement"
                  : "Enregistrez un nouvel équipement informatique rattaché à un client"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
          {errorMsg && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Type d'équipement */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
              Type d'équipement <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex: Processeur (CPU), Carte Graphique, RAM, Écran, Clavier..."
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-colors"
            />
            {/* Quick Type Presets */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COMMON_EQUIPEMENT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    type.toLowerCase() === t.toLowerCase()
                      ? "bg-blue-600/30 text-blue-400 border border-blue-500/50 font-medium"
                      : "bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white border border-[#30363d]/50"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Nom de l'équipement */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
              Nom / Modèle <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex: AMD Ryzen 7 7800X3D, RTX 4070, Corsair Vengeance 32GB DDR5..."
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          {/* État de l'équipement */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
              État de l'équipement <span className="text-red-400">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(["Fonctionnel", "A tester", "HS"] as EquipementEtat[]).map((eKey) => {
                const conf = ETAT_CONFIG[eKey];
                const isSelected = etat === eKey;
                return (
                  <button
                    key={eKey}
                    type="button"
                    onClick={() => setEtat(eKey)}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? `${conf.bg} ${conf.border} ${conf.text} ring-2 ring-blue-500/40 shadow-lg`
                        : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${conf.dot}`} />
                    {conf.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date d'équipement */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
              Date d'équipement
            </label>
            <CustomDatePicker
              value={dateEquipement}
              onChange={(val) => setDateEquipement(val.substring(0, 10))}
              placeholder="Sélectionner une date"
            />
          </div>

          {/* Client assigné (Discret & Optionnel) */}
          <div className="bg-[#0d1117]/60 border border-[#30363d]/60 rounded-xl p-3 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-[#8b949e] min-w-0">
                <User className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">
                  Client assigné :{" "}
                  {clientId ? (
                    <strong className="text-white font-medium">
                      {clientSearchQuery || "Client sélectionné"}
                    </strong>
                  ) : (
                    <span className="text-[#8b949e] italic">Non assigné (En stock / libre)</span>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {clientId && (
                  <button
                    type="button"
                    onClick={() => {
                      setClientId(null);
                      setClientSearchQuery("");
                      setIsChangingClient(false);
                    }}
                    className="text-[11px] text-red-400 hover:text-red-300 hover:underline cursor-pointer"
                  >
                    Détacher
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsChangingClient(!isChangingClient)}
                  className="text-[11px] text-blue-400 hover:text-blue-300 hover:underline cursor-pointer font-semibold"
                >
                  {isChangingClient ? "Fermer" : clientId ? "Changer de client" : "+ Assigner un client"}
                </button>
              </div>
            </div>

            {/* Collapsible search when user wants to change or assign */}
            {isChangingClient && (
              <div className="pt-2 border-t border-[#30363d]/50 space-y-1.5 relative animate-in fade-in duration-150">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Rechercher un client (nom, société, téléphone)..."
                    value={clientSearchQuery}
                    onFocus={() => setIsClientDropdownOpen(true)}
                    onChange={(e) => {
                      setClientSearchQuery(e.target.value);
                      setIsClientDropdownOpen(true);
                    }}
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  <Search className="w-3.5 h-3.5 text-[#8b949e] absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {isClientDropdownOpen && (
                  <div
                    className="absolute left-0 right-0 top-full mt-1 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl z-30 max-h-44 overflow-y-auto custom-scrollbar p-1"
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setClientId(null);
                        setClientSearchQuery("");
                        setIsClientDropdownOpen(false);
                        setIsChangingClient(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-[#8b949e] hover:bg-[#21262d] hover:text-white rounded-lg transition-colors"
                    >
                      -- Aucun client (Non attribué / En stock) --
                    </button>
                    {filteredClients.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setClientId(c.id);
                          setClientSearchQuery(c.societe ? `${c.societe} (${c.nom || ""} ${c.prenom || ""})` : `${c.nom || ""} ${c.prenom || ""}`.trim());
                          setIsClientDropdownOpen(false);
                          setIsChangingClient(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs rounded-lg transition-colors flex items-center justify-between ${
                          clientId === c.id
                            ? "bg-blue-600/20 text-blue-400 font-medium"
                            : "text-white hover:bg-[#21262d]"
                        }`}
                      >
                        <span>
                          {c.societe ? (
                            <>
                              <strong className="text-white">{c.societe}</strong>{" "}
                              <span className="text-[#8b949e]">({c.nom} {c.prenom})</span>
                            </>
                          ) : (
                            `${c.nom || ""} ${c.prenom || ""}`.trim() || "Client sans nom"
                          )}
                        </span>
                        {c.telephones_client && c.telephones_client[0]?.numero && (
                          <span className="text-[10px] text-[#8b949e]">{c.telephones_client[0].numero}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes / Remarques */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
              Notes & Remarques
            </label>
            <textarea
              rows={3}
              placeholder="Ex: Câble HDMI fourni, écran présente une légère rayure sur le pied, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-colors custom-scrollbar"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[#30363d] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-blue-900/30 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEditMode ? "Mettre à jour" : "Créer l'équipement"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
