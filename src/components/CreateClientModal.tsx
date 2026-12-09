"use client";

import React, { useState, useMemo } from "react";
import { X, Plus, Trash2, Phone, User, Key, Lock, MapPin, Building, Mail, CheckCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import CustomSelect from "@/components/CustomSelect";
import { fetchCitiesByPostalCode, EUROPEAN_COUNTRIES } from "@/lib/geo";
import { ClientTelephone } from "@/components/ClientDetailsModal";
import { EnLienAvecTagsInput } from "@/components/EnLienAvecTagsInput";
import { ClientAccountsSection } from "@/components/ClientAccountsSection";
import { CompteClient } from "@/types/compteClient";
import { dbHistoryManager } from "@/lib/history";
import { CreateClientCommand } from "@/lib/clientCommands";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface CreateClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClientCreated: (newClient: any) => void;
  onReload?: () => Promise<void> | void;
  clientGroups: { id: string; nom: string; couleur?: string | null }[];
  catalogueGroups: { id: string; nom: string; color?: string | null; is_default: boolean }[];
  pointsDeVente: { id: string; nom: string }[];
  showToast: (message: string, type?: "success" | "error") => void;
}

export function CreateClientModal({
  isOpen,
  onClose,
  onClientCreated,
  onReload,
  clientGroups,
  catalogueGroups,
  pointsDeVente,
  showToast
}: CreateClientModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [createForm, setCreateForm] = useState({
    nom: "",
    prenom: "",
    societe: "",
    group_id: "",
    catalogue_group_id: "",
    email: "",
    pays: "France",
    adresse: "",
    code_postal: "",
    ville: "",
    point_de_vente_id: "",
    siren: "",
    siret: "",
    numero_tva: "",
    pass: "",
    memo_pass: "",
    date_anniversaire: "",
    note: ""
  });

  const [createTelephones, setCreateTelephones] = useState<ClientTelephone[]>([
    { titre: "Portable", numero: "", nom: "", prenom: "" }
  ]);
  const [createAccounts, setCreateAccounts] = useState<CompteClient[]>([]);
  const [enLienAvecTags, setEnLienAvecTags] = useState<string[]>([]);
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  if (!isOpen) return null;

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.nom.trim() && !createForm.societe.trim() && !createForm.prenom.trim()) {
      showToast("Veuillez renseigner au moins un Nom, Prénom ou Société.", "error");
      return;
    }

    try {
      setIsSubmitting(true);
      const seenTels = new Set<string>();
      const validTels = createTelephones.filter(t => {
        const norm = (t.numero || "").replace(/[\s.-]/g, "");
        if (!norm || seenTels.has(norm)) return false;
        seenTels.add(norm);
        return true;
      });
      const primaryPhone = validTels.length > 0 ? validTels[0].numero.trim() : null;

      const payload: any = {
        nom: createForm.nom ? createForm.nom.trim().toUpperCase() : (createForm.societe ? createForm.societe.trim() : (createForm.prenom ? createForm.prenom.trim() : "")),
        prenom: createForm.prenom ? createForm.prenom.trim() : null,
        societe: createForm.societe ? createForm.societe.trim() : null,
        group_id: createForm.group_id || null,
        catalogue_group_id: createForm.catalogue_group_id || null,
        email: createForm.email ? createForm.email.trim() : null,
        pays: createForm.pays || "France",
        adresse: createForm.adresse ? createForm.adresse.trim() : null,
        code_postal: createForm.code_postal ? createForm.code_postal.trim() : null,
        ville: createForm.ville ? createForm.ville.trim() : null,
        point_de_vente_id: createForm.point_de_vente_id || null,
        siren: createForm.siren ? createForm.siren.trim() : null,
        siret: createForm.siret ? createForm.siret.trim() : null,
        numero_tva: createForm.numero_tva ? createForm.numero_tva.trim() : null,
        pass: createForm.pass ? createForm.pass.trim() : null,
        memo_pass: createForm.memo_pass ? createForm.memo_pass.trim() : null,
        date_anniversaire: createForm.date_anniversaire || null,
        note: createForm.note ? createForm.note.trim() : null,
        en_lien_avec: enLienAvecTags,
        ca_total: 0,
        nombre_interventions: 0,
        solde_restant_minutes: 0,
        total_minutes_achetees: 0,
        total_minutes_consommees: 0,
        duree_moyenne_intervention: 0
      };

      const { data, error } = await supabase
        .from("clients")
        .insert([payload])
        .select("*")
        .single();

      if (error) throw error;

      // Save telephones
      if (validTels.length > 0 && data) {
        const telPayloads = validTels.map(t => ({
          client_id: data.id,
          titre: t.titre || "Portable",
          numero: t.numero.trim(),
          nom: t.nom ? t.nom.trim() : null,
          prenom: t.prenom ? t.prenom.trim() : null
        }));
        await supabase.from("telephones_client" as any).insert(telPayloads);
        (data as any).telephones_client = validTels;
      }

      // Save client accounts (Google, Apple, Mail)
      const validAccounts = createAccounts.filter(a => {
        const e = a.email.trim();
        const p = (a.password || "").trim();
        const isOnlySuffix = e === "@gmail.com" || e === "@icloud.com";
        return (!isOnlySuffix && e.length > 0) || p.length > 0;
      });
      if (validAccounts.length > 0 && data) {
        const accPayloads = validAccounts.map(a => ({
          client_id: data.id,
          type: a.type,
          nom_boite: a.type === "Mail" ? (a.nom_boite?.trim() || null) : null,
          email: a.email.trim(),
          password: a.password ? a.password.trim() : null
        }));
        const { error: accErr } = await supabase.from("comptes_client" as any).insert(accPayloads);
        if (accErr) console.warn("Error inserting comptes_client:", accErr);
        (data as any).comptes_client = validAccounts;
      }

      onClientCreated(data);
      dbHistoryManager.pushExecuted(
        new CreateClientCommand(data, validTels, () => {
          if (onReload) {
            onReload();
          } else {
            onClientCreated(data);
          }
        })
      );
      showToast(`Client "${data.nom || data.societe}" créé avec succès !`);
      onClose();
    } catch (err: any) {
      console.error("Error creating client:", err);
      showToast(`Erreur lors de la création : ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div
        className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#0d1117] shrink-0">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-blue-500" />
            <span>Nouveau Client</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8b949e] hover:text-white transition-colors cursor-pointer p-1 rounded-lg hover:bg-[#21262d]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleCreateClient} className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">
                Nom <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                placeholder="Nom de famille"
                value={createForm.nom}
                onChange={(e) => setCreateForm(prev => ({ ...prev, nom: e.target.value.toUpperCase() }))}
                className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Prénom</label>
              <input
                type="text"
                placeholder="Prénom"
                value={createForm.prenom}
                onChange={(e) => setCreateForm(prev => ({ ...prev, prenom: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Société</label>
              <input
                type="text"
                placeholder="Nom de l'entreprise"
                value={createForm.societe}
                onChange={(e) => setCreateForm(prev => ({ ...prev, societe: e.target.value.toUpperCase() }))}
                className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Groupe Client</label>
              <CustomSelect
                value={createForm.group_id}
                options={groupOptions}
                placeholder="Sans groupe"
                onChange={(val) => setCreateForm(prev => ({ ...prev, group_id: val }))}
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Groupe Catalogue</label>
              <CustomSelect
                value={createForm.catalogue_group_id}
                options={catalogueGroupOptions}
                placeholder="Catalogue par défaut"
                onChange={(val) => setCreateForm(prev => ({ ...prev, catalogue_group_id: val }))}
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Point de Vente</label>
              <CustomSelect
                value={createForm.point_de_vente_id}
                options={pdvOptions}
                placeholder="Aucun point de vente"
                onChange={(val) => setCreateForm(prev => ({ ...prev, point_de_vente_id: val }))}
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Mail</label>
              <input
                type="email"
                placeholder="email@exemple.com"
                value={createForm.email}
                onChange={(e) => setCreateForm(prev => ({ ...prev, email: e.target.value }))}
                className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Multiple Phone Numbers */}
            <div className="col-span-1 md:col-span-3 space-y-2 border-t border-[#30363d]/50 pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Numéros de Téléphone</span>
                </label>
                <button
                  type="button"
                  onClick={() => setCreateTelephones(prev => [...prev, { titre: "Perso", numero: "", nom: "", prenom: "" }])}
                  className="px-2.5 py-1 bg-emerald-950/40 border border-emerald-800/50 hover:bg-emerald-900/60 text-emerald-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Ajouter un numéro
                </button>
              </div>

              <div className="space-y-1.5">
                {createTelephones.map((tel, idx) => {
                  const isPreset = ["Perso", "Pro", "Whats'app"].includes(tel.titre);
                  const selectVal = isPreset ? tel.titre : "Autre";

                  return (
                    <div key={idx} className="flex flex-col sm:flex-row items-center gap-1.5 p-2 bg-[#0d1117] border border-[#30363d] rounded-lg">
                      <div className="flex items-center gap-1 w-full sm:w-auto shrink-0">
                        <CustomSelect
                          value={selectVal}
                          options={phoneTypeOptions}
                          className="min-w-[125px]"
                          onChange={(selected) => {
                            setCreateTelephones(prev => prev.map((t, i) => {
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
                              setCreateTelephones(prev => prev.map((t, i) => i === idx ? { ...t, titre: val } : t));
                            }}
                            className="w-24 bg-[#161b22] border border-[#30363d] rounded-xl px-2 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-purple-500 animate-in fade-in"
                          />
                        )}
                      </div>
                      <div className="w-full sm:w-36 shrink-0">
                        <input
                          type="tel"
                          placeholder="Numéro"
                          value={tel.numero}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCreateTelephones(prev => prev.map((t, i) => i === idx ? { ...t, numero: val } : t));
                          }}
                          className="w-full bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 font-mono"
                        />
                      </div>
                      <div className="w-full sm:flex-1">
                        <input
                          type="text"
                          placeholder="Prénom"
                          value={tel.prenom || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCreateTelephones(prev => prev.map((t, i) => i === idx ? { ...t, prenom: val } : t));
                          }}
                          className="w-full bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="w-full sm:flex-1">
                        <input
                          type="text"
                          placeholder="Nom"
                          value={tel.nom || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCreateTelephones(prev => prev.map((t, i) => i === idx ? { ...t, nom: val } : t));
                          }}
                          className="w-full bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      {createTelephones.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCreateTelephones(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/30 rounded transition-all cursor-pointer"
                          title="Supprimer ce numéro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Comptes Clients (Google, Apple, Mail) */}
            <ClientAccountsSection
              accounts={createAccounts}
              onChange={setCreateAccounts}
              className="col-span-1 md:col-span-3 border-t border-[#30363d]/50 pt-3"
            />

            {/* Address */}
            <div className="col-span-1 md:col-span-3 grid grid-cols-1 md:grid-cols-4 gap-3 border-t border-[#30363d]/50 pt-3">
              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Pays</label>
                <CustomSelect
                  value={createForm.pays || "France"}
                  options={countryOptions}
                  placeholder="Sélectionner le pays"
                  onChange={async (newPays) => {
                    setCreateForm(prev => ({ ...prev, pays: newPays }));
                    if (createForm.code_postal && createForm.code_postal.trim().length >= 2) {
                      const cities = await fetchCitiesByPostalCode(createForm.code_postal, newPays);
                      setCitySuggestions(cities);
                      if (cities.length === 1) {
                        setCreateForm(prev => ({ ...prev, pays: newPays, ville: cities[0] }));
                      }
                    }
                  }}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Adresse</label>
                <input
                  type="text"
                  placeholder="123 Rue Exemple"
                  value={createForm.adresse}
                  onChange={(e) => setCreateForm(prev => ({ ...prev, adresse: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Code Postal</label>
                <input
                  type="text"
                  placeholder="Code postal"
                  value={createForm.code_postal}
                  onChange={async (e) => {
                    const cp = e.target.value;
                    setCreateForm(prev => ({ ...prev, code_postal: cp }));
                    if (cp.trim().length >= 2) {
                      const cities = await fetchCitiesByPostalCode(cp, createForm.pays);
                      setCitySuggestions(cities);
                      if (cities.length === 1) {
                        setCreateForm(prev => ({ ...prev, ville: cities[0] }));
                      }
                    } else {
                      setCitySuggestions([]);
                    }
                  }}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                />
                {citySuggestions.length > 1 && (
                  <div className="mt-1 bg-[#161b22] border border-[#30363d] rounded-lg overflow-hidden shadow-lg">
                    {citySuggestions.map((c, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setCreateForm(prev => ({ ...prev, ville: c }));
                          setCitySuggestions([]);
                        }}
                        className="w-full text-left px-2.5 py-1 text-xs text-white hover:bg-blue-600/30 transition-colors"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="col-span-1 md:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-[#8b949e] uppercase mb-1">Ville</label>
                <input
                  type="text"
                  placeholder="Ville"
                  value={createForm.ville}
                  onChange={(e) => setCreateForm(prev => ({ ...prev, ville: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-amber-400 uppercase mb-1 flex items-center gap-1">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pass Session Client</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: 6464, TIT000..."
                  value={createForm.pass}
                  onChange={(e) => setCreateForm(prev => ({ ...prev, pass: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-amber-500/40 rounded-lg text-amber-300 font-mono font-bold text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-cyan-400 uppercase mb-1 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Memo Pass</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: Code, MP-1234..."
                  value={createForm.memo_pass}
                  onChange={(e) => setCreateForm(prev => ({ ...prev, memo_pass: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-cyan-500/40 rounded-lg text-cyan-300 font-mono font-bold text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* En lien avec / Contacts associés */}
            <div className="col-span-1 md:col-span-3 p-3.5 bg-[#0d1117] border border-[#30363d]/80 rounded-xl">
              <EnLienAvecTagsInput
                tags={enLienAvecTags}
                onChange={setEnLienAvecTags}
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#30363d]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-900/30 transition-all cursor-pointer flex items-center gap-2"
            >
              {isSubmitting ? (
                <span>Création...</span>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Créer le client</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
export default CreateClientModal;
