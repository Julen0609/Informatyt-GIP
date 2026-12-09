"use client";

import React, { useState, useEffect, useRef, useMemo, memo } from "react";
import {
  Search,
  Sparkles,
  X,
  ChevronDown,
  Plus,
  Ticket,
  ShieldCheck,
  Laptop,
  Wrench,
  Package,
  Clock,
  Briefcase,
  Repeat
} from "lucide-react";

export interface AutocompleteItem {
  type:
    | "materiel"
    | "prestation"
    | "produit"
    | "abonnement_vente"
    | "antivirus"
    | "ticket"
    | "partenaire"
    | "create_materiel"
    | "create_prestation"
    | "create_produit"
    | "create_abonnement_vente"
    | "link_ticket"
    | "link_antivirus"
    | "create_magic"
    | "link_magic";
  id: string;
  title: string;
  description?: string | null;
  subtitle: string;
  payload: any;
}

interface UniversalSearchBarProps {
  readOnly: boolean;
  totalItemsCount: number;
  client: any;
  assignedMaterials: any[];
  availableMaterials: any[];
  availablePrestations: any[];
  availableProduits: any[];
  availableVentesAbonnements?: any[];
  availableStatuses: any[];
  availablePrestataires: any[];
  catalogueGroups: any[];
  onSelectSuggestion: (item: AutocompleteItem) => void;
  onOpenBDFModal: () => void;
  onOpenLinkTicketModal: () => void;
  onOpenLinkAbonnementModal: () => void;
  onOpenCreateMagicModal: () => void;
  onOpenLinkMagicModal: () => void;
}

const CATEGORY_MENU_ROWS = [
  { key: "materiel", label: "Lier un appareil", color: "border-blue-500/40 text-blue-400 bg-blue-950/20 hover:bg-blue-900/30", icon: Laptop },
  { key: "produit", label: "Ajouter un produit", color: "border-emerald-500/40 text-emerald-400 bg-emerald-950/20 hover:bg-emerald-900/30", icon: Package },
  { key: "abonnement_vente", label: "Ajouter une vente abonnement", color: "border-violet-500/40 text-violet-400 bg-violet-950/20 hover:bg-violet-900/30", icon: Repeat },
  { key: "prestation", label: "Ajouter un service", color: "border-sky-500/40 text-sky-400 bg-sky-950/20 hover:bg-sky-900/30", icon: Wrench },
  { key: "create_magic", label: 'Ajouter une intervention sur "Magic Ticket"', color: "border-purple-500/40 text-purple-400 bg-purple-950/20 hover:bg-purple-900/30", icon: Sparkles },
  { key: "link_magic", label: 'Lier une intervention existante sur "Magic Ticket"', color: "border-fuchsia-500/40 text-fuchsia-300 bg-fuchsia-950/20 hover:bg-fuchsia-900/30", icon: Sparkles },
  { key: "ticket", label: 'Ajouter un ticket sur "Magic Ticket"', color: "border-purple-500/40 text-purple-400 bg-purple-950/20 hover:bg-purple-900/30", icon: Clock },
  { key: "link_ticket", label: 'Lier un ticket existant sur "Magic Ticket"', color: "border-indigo-500/40 text-indigo-300 bg-indigo-950/20 hover:bg-indigo-900/30", icon: Ticket },
  { key: "antivirus", label: 'Ajouter un antivirus sur "BDF"', color: "border-amber-500/40 text-amber-400 bg-amber-950/20 hover:bg-amber-900/30", icon: ShieldCheck },
  { key: "link_antivirus", label: 'Lier un antivirus existant sur "BDF"', color: "border-cyan-500/40 text-cyan-400 bg-cyan-950/20 hover:bg-cyan-900/30", icon: ShieldCheck },
  { key: "partenaire", label: "Travailler avec un prestataire / partenaire", color: "border-indigo-500/40 text-indigo-400 bg-indigo-950/20 hover:bg-indigo-900/30", icon: Briefcase }
];

const CREATION_KEYWORDS = ["add", "ajouter", "créer", "creer", "nouveau", "new", "create", "plus"];
const GENERIC_TYPE_KEYWORDS = [
  "produit", "produits", "product", "products", "marchandise", "marchandises",
  "abonnement", "abonnements", "abonnement_vente",
  "appareil", "appareils", "materiel", "matériel", "materiels", "matériels", "device", "devices", "equipement", "équipement",
  "service", "services", "prestation", "prestations"
];

function UniversalSearchBarComponent({
  readOnly,
  totalItemsCount,
  client,
  assignedMaterials,
  availableMaterials,
  availablePrestations,
  availableProduits,
  availableVentesAbonnements = [],
  availableStatuses,
  availablePrestataires,
  catalogueGroups,
  onSelectSuggestion,
  onOpenBDFModal,
  onOpenLinkTicketModal,
  onOpenLinkAbonnementModal,
  onOpenCreateMagicModal,
  onOpenLinkMagicModal
}: UniversalSearchBarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Reset selectedIndex when searchQuery changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Click Outside Handler
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Autocomplete Suggestions computation
  const autocompleteSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: AutocompleteItem[] = [];

    const hasPrefix = (p: string) => q.startsWith(p.toLowerCase());
    const isLierMode = q.includes("lier") || q.includes("link");

    // 0. Liens vers Tickets, Antivirus, et Interventions Ticket existants
    if (isLierMode || q.includes("tick") || hasPrefix("ticket:") || hasPrefix("lier ticket:") || hasPrefix("lier un ticket:")) {
      results.push({
        type: "link_ticket",
        id: "link-ticket-action",
        title: "🔗 Lier un Ticket existant",
        subtitle: `Sélectionner un ticket dans l'historique BDD (du plus récent au plus ancien)`,
        payload: null
      });
    }

    if (isLierMode || q.includes("anti") || q.includes("bdf") || q.includes("abo") || hasPrefix("antivirus:") || hasPrefix("lier antivirus:") || hasPrefix("lier un antivirus:") || hasPrefix("lier bdf:")) {
      results.push({
        type: "link_antivirus",
        id: "link-antivirus-action",
        title: "🔗 Lier un AntiVirus / Abonnement existant",
        subtitle: `Sélectionner un abonnement dans l'historique BDF (du plus récent au plus ancien)`,
        payload: null
      });
    }

    if (isLierMode || q.includes("magic") || q.includes("inter") || q.includes("ticket") || q.includes("télé") || q.includes("tele") || hasPrefix("magic:") || hasPrefix("inter:") || hasPrefix("intervention ticket:") || hasPrefix("lier intervention ticket:") || hasPrefix("lier une intervention:") || hasPrefix("ajouter une intervention:")) {
      results.push({
        type: "link_magic",
        id: "link-magic-action",
        title: "🔗 Lier une Intervention Ticket existante",
        subtitle: `Sélectionner une intervention ticket non rattachée`,
        payload: null
      });
      results.push({
        type: "create_magic",
        id: "create-magic-action",
        title: "✨ Intervention Ticket",
        subtitle: `Saisir une intervention décomptée en temps de ticket`,
        payload: null
      });
    }

    // 1. Appareils (exclure ceux qui sont déjà liés à l'intervention)
    if (q.includes("mat") || q.includes("app") || hasPrefix("appareil:") || hasPrefix("lier appareil:") || hasPrefix("lier un appareil:") || hasPrefix("materiel:") || hasPrefix("lier matériel:") || q.length > 0) {
      const assignedIds = new Set((assignedMaterials || []).map(m => m.id));
      const matResults: typeof results = [];
      (availableMaterials || [])
        .filter(m => !assignedIds.has(m.id))
        .forEach(m => {
          if (
            hasPrefix("appareil:") ||
            hasPrefix("lier appareil:") ||
            hasPrefix("lier un appareil:") ||
            hasPrefix("materiel:") ||
            hasPrefix("lier matériel:") ||
            m.reference.toLowerCase().includes(q) ||
            (m.marque && m.marque.toLowerCase().includes(q)) ||
            (m.modele && m.modele.toLowerCase().includes(q))
          ) {
            matResults.push({
              type: "materiel",
              id: m.id,
              title: `Lier un appareil - ${m.reference}`,
              description: m.notes || null,
              subtitle: `${m.marque || ""} ${m.modele || ""}`.trim() || "Appareil client",
              payload: m
            });
          }
        });

      matResults.sort((a, b) => {
        const dateA = a.payload?.created_at || "";
        const dateB = b.payload?.created_at || "";
        return dateB.localeCompare(dateA);
      });

      results.push(...matResults);
    }

    const clientCatGroupId = client?.catalogue_group_id;

    const isItemVisibleForClient = (itemCatGroupId?: string | null) => {
      if (clientCatGroupId) {
        return itemCatGroupId === clientCatGroupId;
      }
      return !itemCatGroupId;
    };

    // 2. Prestations (Services)
    if (q.includes("prest") || q.includes("serv") || hasPrefix("service:") || hasPrefix("prestation:") || hasPrefix("ajouter service:") || hasPrefix("ajouter un service:") || hasPrefix("ajouter prestation:") || q.length > 0) {
      (availablePrestations || [])
        .filter(p => isItemVisibleForClient(p.catalogue_group_id))
        .forEach(p => {
          if (hasPrefix("service:") || hasPrefix("prestation:") || hasPrefix("ajouter service:") || hasPrefix("ajouter un service:") || hasPrefix("ajouter prestation:") || p.nom.toLowerCase().includes(q)) {
            const grp = p.catalogue_group_id && catalogueGroups ? catalogueGroups.find(g => g.id === p.catalogue_group_id) : null;
            const groupSuffix = grp && !grp.is_default ? ` [${grp.nom}]` : "";
            results.push({
              type: "prestation",
              id: p.id,
              title: `Ajouter un service - ${p.nom}${groupSuffix}`,
              description: (p as any).description || null,
              subtitle: `${p.prix_ht.toFixed(2)} € HT ${p.is_hourly ? "/h" : ""}`,
              payload: p
            });
          }
        });
    }

    // 3. Produits Types
    if (q.includes("prod") || hasPrefix("produit:") || hasPrefix("ajouter produit:") || hasPrefix("ajouter un produit:") || q.length > 0) {
      (availableProduits || [])
        .filter(pr => isItemVisibleForClient(pr.catalogue_group_id))
        .forEach(pr => {
          if (hasPrefix("produit:") || hasPrefix("ajouter produit:") || hasPrefix("ajouter un produit:") || pr.nom.toLowerCase().includes(q)) {
            const grp = pr.catalogue_group_id && catalogueGroups ? catalogueGroups.find(g => g.id === pr.catalogue_group_id) : null;
            const groupSuffix = grp && !grp.is_default ? ` [${grp.nom}]` : "";
            results.push({
              type: "produit",
              id: pr.id,
              title: `Ajouter un produit - ${pr.nom}${groupSuffix}`,
              description: pr.description || null,
              subtitle: `${pr.prix_vente_ht.toFixed(2)} € HT (Prix Achat: ${pr.prix_achat_ht.toFixed(2)} €)`,
              payload: pr
            });
          }
        });
    }

    // 3b. Ventes Abonnements Types
    if (q.includes("abo") || hasPrefix("abonnement:") || hasPrefix("abonnement_vente:") || hasPrefix("vente abonnement:") || hasPrefix("ajouter abonnement:") || q.length > 0) {
      (availableVentesAbonnements || [])
        .filter(av => isItemVisibleForClient(av.catalogue_group_id))
        .forEach(av => {
          if (
            hasPrefix("abonnement:") ||
            hasPrefix("abonnement_vente:") ||
            hasPrefix("vente abonnement:") ||
            hasPrefix("ajouter abonnement:") ||
            av.nom.toLowerCase().includes(q)
          ) {
            const grp = av.catalogue_group_id && catalogueGroups ? catalogueGroups.find(g => g.id === av.catalogue_group_id) : null;
            const groupSuffix = grp && !grp.is_default ? ` [${grp.nom}]` : "";
            const freqLabel = av.frequence === "mensuel" ? "Mensuel" : "Annuel";
            results.push({
              type: "abonnement_vente",
              id: av.id,
              title: `Vente Abonnement - ${av.nom}${groupSuffix}`,
              description: av.description || null,
              subtitle: `${Number(av.prix_vente_ht || 0).toFixed(2)} € HT • ${freqLabel} (Achat: ${Number(av.prix_achat_ht || 0).toFixed(2)} €)`,
              payload: av
            });
          }
        });
    }

    // 4. AntiVirus (BDF Calendrier)
    if (q.includes("anti") || q.includes("bdf") || hasPrefix("antivirus:") || hasPrefix("ajouter antivirus:") || hasPrefix("ajouter un antivirus:") || (availableStatuses || []).some(st => st.libelle.toLowerCase().includes(q))) {
      if (availableStatuses && availableStatuses.length > 0) {
        availableStatuses.forEach(st => {
          if (hasPrefix("antivirus:") || hasPrefix("ajouter antivirus:") || hasPrefix("ajouter un antivirus:") || q.includes("anti") || q.includes("bdf") || st.libelle.toLowerCase().includes(q)) {
            results.push({
              type: "antivirus",
              id: `bdf-status-${st.id}`,
              title: `Ajouter un antivirus BDF - Statut: ${st.libelle}`,
              subtitle: `Ouvrir le calendrier et affecter au statut "${st.libelle}"`,
              payload: { statusId: st.id, statusLibelle: st.libelle }
            });
          }
        });
      } else {
        results.push({
          type: "antivirus",
          id: "bdf-calendar-trigger",
          title: "Ajouter un antivirus BDF - Ouvrir le Calendrier",
          subtitle: "Placer un abonnement AntiVirus par Pack & Dates",
          payload: null
        });
      }
    }

    // 5. Custom Ticket on numeric input
    const isNumeric = /^\d+$/.test(q);
    if (isNumeric || q.includes("tick") || hasPrefix("ticket:") || hasPrefix("ajouter ticket:") || hasPrefix("ajouter un ticket:")) {
      const minutesCount = isNumeric ? parseInt(q, 10) : 60;
      results.push({
        type: "ticket",
        id: `ticket-custom-${minutesCount}`,
        title: `Ajouter un ticket - ${minutesCount} Minute(s)`,
        subtitle: `Décompte de solde prépayé pour ${client?.nom || "le client"}`,
        payload: { minutes: minutesCount, nom: `Ticket ${minutesCount} min`, prix_ht: minutesCount * 1.00 }
      });
    }

    // 6. Partenaires Externe
    if (q.includes("part") || q.includes("fourn") || q.includes("prest") || hasPrefix("partenaire:") || hasPrefix("prestataire:") || hasPrefix("travailler avec un partenaire:") || hasPrefix("travailler avec un prestataire:") || hasPrefix("travailler avec un prestataire / partenaire:") || q.length > 0) {
      const cleanSubQuery = q.replace(/^(partenaire:|prestataire:|travailler avec un partenaire:|travailler avec un prestataire:|travailler avec un prestataire \/ partenaire:)\s*/i, "").trim();
      (availablePrestataires || []).forEach(pr => {
        const matchesQuery = !cleanSubQuery || pr.nom.toLowerCase().includes(cleanSubQuery) || (pr.specialite && pr.specialite.toLowerCase().includes(cleanSubQuery));
        if (matchesQuery) {
          results.push({
            type: "partenaire",
            id: pr.id,
            title: `Travailler avec un prestataire / partenaire - ${pr.nom}`,
            subtitle: pr.specialite ? `Spécialité: ${pr.specialite}` : (pr.email || "Sous-traitant / Prestataire externe"),
            payload: pr
          });
        }
      });
    }

    const words = q.split(/\s+/);
    const hasCreationKeyword = words.some(w => CREATION_KEYWORDS.includes(w) || GENERIC_TYPE_KEYWORDS.includes(w));

    let rawTitle = searchQuery.trim();
    CREATION_KEYWORDS.forEach(kw => {
      const reg = new RegExp(`^${kw}\\s*:?\\s*`, "i");
      rawTitle = rawTitle.replace(reg, "");
    });
    GENERIC_TYPE_KEYWORDS.forEach(kw => {
      const reg = new RegExp(`^${kw}\\s*:?\\s*`, "i");
      rawTitle = rawTitle.replace(reg, "");
    });

    const isGenericKeywordOnly = (str: string) => {
      const clean = str.toLowerCase().trim();
      return !clean || GENERIC_TYPE_KEYWORDS.includes(clean) || CREATION_KEYWORDS.includes(clean);
    };

    const displayTitle = isGenericKeywordOnly(rawTitle) ? "" : rawTitle.trim();

    const creationSuggestions: AutocompleteItem[] = [
      {
        type: "create_materiel",
        id: "create-materiel-opt",
        title: "Nouvel appareil",
        subtitle: displayTitle ? `Créer et assigner l'appareil "${displayTitle}"` : "Créer et assigner un nouvel appareil au client",
        payload: { name: displayTitle }
      },
      {
        type: "create_prestation",
        id: "create-prestation-opt",
        title: "Nouveau : Service",
        subtitle: displayTitle ? `Créer le service "${displayTitle}"` : "Créer un nouveau service",
        payload: { name: displayTitle }
      },
      {
        type: "create_produit",
        id: "create-produit-opt",
        title: "Nouveau : Produit",
        subtitle: displayTitle ? `Créer le produit "${displayTitle}"` : "Créer un nouveau produit / marchandise",
        payload: { name: displayTitle }
      },
      {
        type: "create_abonnement_vente",
        id: "create-abonnement-vente-opt",
        title: "Nouveau : Vente Abonnement",
        subtitle: displayTitle ? `Créer l'abonnement "${displayTitle}"` : "Créer un nouvel abonnement revendu",
        payload: { name: displayTitle }
      }
    ];

    if (results.length === 0 || hasCreationKeyword) {
      return [...creationSuggestions, ...results].slice(0, 15);
    } else {
      return [...results.slice(0, 12), ...creationSuggestions];
    }
  }, [
    searchQuery,
    availableMaterials,
    availablePrestations,
    availableProduits,
    availableVentesAbonnements,
    availableStatuses,
    availablePrestataires,
    client,
    assignedMaterials,
    catalogueGroups
  ]);

  const handleSelect = (item: AutocompleteItem) => {
    setSearchQuery("");
    setIsSearchOpen(false);
    onSelectSuggestion(item);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSearchOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setIsSearchOpen(true);
      }
      return;
    }

    if (autocompleteSuggestions.length === 0) {
      if (e.key === "Enter") {
        e.preventDefault();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(prev => (prev < autocompleteSuggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : autocompleteSuggestions.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const targetItem = autocompleteSuggestions[selectedIndex] || autocompleteSuggestions[0];
      if (targetItem) {
        handleSelect(targetItem);
      }
    } else if (e.key === "Escape") {
      setIsSearchOpen(false);
    }
  };

  return (
    <div
      className={`transition-all duration-300 ease-in-out relative ${isSearchOpen ? "z-[60]" : "z-10"} ${
        readOnly
          ? "max-h-0 opacity-0 -translate-y-4 pointer-events-none overflow-hidden my-0 py-0"
          : "max-h-[900px] opacity-100 translate-y-0"
      }`}
    >
      <div
        ref={searchContainerRef}
        className={`relative ${isSearchOpen ? "z-[60]" : "z-10"} transition-all duration-300 ease-out ${
          totalItemsCount === 0
            ? `py-6 md:py-8 max-w-2xl mx-auto space-y-4 text-center transform translate-y-0 scale-100 ${isSearchOpen ? "min-h-[580px] pb-12" : ""}`
            : "w-full space-y-4 transform -translate-y-1 scale-100"
        }`}
      >
        {totalItemsCount === 0 && (
          <div className="space-y-1 animate-in fade-in duration-300">
            <h3 className="text-xl font-bold text-white flex items-center justify-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              <span>Ajouter les éléments de l'intervention</span>
            </h3>
            <p className="text-xs text-[#8b949e]">
              Recherchez ci-dessous ou cliquez sur une catégorie pour démarrer le bon.
            </p>
          </div>
        )}

        <div className={`relative ${isSearchOpen ? "z-[60]" : "z-10"}`}>
          <Search className="w-5 h-5 text-[#8b949e] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchOpen(true)}
            onKeyDown={handleSearchKeyDown}
            onChange={e => {
              setSearchQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            placeholder="Rechercher ou ajouter un Appareil, Prestation, Produit, Antivirus, Ticket..."
            className="w-full bg-[#161b22] border-2 border-blue-500/50 hover:border-blue-500 rounded-2xl pl-12 pr-4 py-4 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:ring-4 focus:ring-blue-500/20 shadow-2xl transition-all font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-xs bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 font-semibold"
              title="Effacer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Effacer</span>
            </button>
          )}
        </div>

        {/* FOLDABLE CATEGORY DROPDOWN MENU */}
        {isSearchOpen && (
          <div className="absolute left-0 right-0 mt-2 bg-[#161b22] border-2 border-[#30363d] rounded-2xl shadow-2xl overflow-hidden z-[70] p-3 space-y-2 max-h-[55vh] overflow-y-auto">
            {/* If Query is Empty: Display full-width Category Menu Rows */}
            {!searchQuery.trim() ? (
              <div className="space-y-1.5 text-left">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b949e] px-3 py-1">
                  Catégories d'Éléments Disponibles :
                </div>
                {CATEGORY_MENU_ROWS.map(row => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => {
                        if (row.key === "antivirus") {
                          onOpenBDFModal();
                          setIsSearchOpen(false);
                        } else if (row.key === "link_ticket") {
                          onOpenLinkTicketModal();
                          setIsSearchOpen(false);
                        } else if (row.key === "link_antivirus") {
                          onOpenLinkAbonnementModal();
                          setIsSearchOpen(false);
                        } else if (row.key === "create_magic") {
                          onOpenCreateMagicModal();
                          setIsSearchOpen(false);
                        } else if (row.key === "link_magic") {
                          onOpenLinkMagicModal();
                          setIsSearchOpen(false);
                        } else {
                          setSearchQuery(`${row.key.charAt(0).toUpperCase() + row.key.slice(1)}: `);
                        }
                      }}
                      className={`w-full text-left px-4 py-3 rounded-xl border font-bold text-xs transition-all flex items-center justify-between cursor-pointer ${row.color}`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{row.label}</span>
                      </div>
                      <ChevronDown className="w-4 h-4 opacity-60 -rotate-90" />
                    </button>
                  );
                })}
              </div>
            ) : (
              /* If Query is Typed: Display Matched Autocomplete Suggestions */
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1 text-left">
                {autocompleteSuggestions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#8b949e]">
                    Aucun résultat trouvé pour "{searchQuery}".
                  </div>
                ) : (
                  autocompleteSuggestions.map((item, idx) => {
                    const isSelected = idx === selectedIndex;
                    let Icon = Plus;
                    let colorClasses = "text-blue-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-blue-500/80";

                    if (item.type === "link_ticket") {
                      Icon = Ticket;
                      colorClasses = "text-purple-300 bg-gradient-to-r from-purple-950 to-[#1c2128] border-purple-500/80 hover:border-purple-400 font-bold shadow-md";
                    } else if (item.type === "link_antivirus") {
                      Icon = ShieldCheck;
                      colorClasses = "text-cyan-300 bg-gradient-to-r from-cyan-950 to-[#1c2128] border-cyan-500/80 hover:border-cyan-400 font-bold shadow-md";
                    } else if (item.type === "create_materiel") {
                      Icon = Laptop;
                      colorClasses = "text-blue-300 bg-gradient-to-r from-blue-950 to-[#1c2128] border-blue-500/80 hover:border-blue-400 font-bold shadow-md";
                    } else if (item.type === "create_prestation") {
                      Icon = Wrench;
                      colorClasses = "text-sky-300 bg-gradient-to-r from-sky-950 to-[#1c2128] border-sky-500/80 hover:border-sky-400 font-bold shadow-md";
                    } else if (item.type === "create_produit") {
                      Icon = Package;
                      colorClasses = "text-emerald-300 bg-gradient-to-r from-emerald-950 to-[#1c2128] border-emerald-500/80 hover:border-emerald-400 font-bold shadow-md";
                    } else if (item.type === "create_abonnement_vente") {
                      Icon = Repeat;
                      colorClasses = "text-violet-300 bg-gradient-to-r from-violet-950 to-[#1c2128] border-violet-500/80 hover:border-violet-400 font-bold shadow-md";
                    } else if (item.type === "materiel") {
                      Icon = Laptop;
                      colorClasses = "text-blue-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-blue-500/80";
                    } else if (item.type === "prestation") {
                      Icon = Wrench;
                      colorClasses = "text-sky-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-sky-500/80";
                    } else if (item.type === "produit") {
                      Icon = Package;
                      colorClasses = "text-emerald-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-emerald-500/80";
                    } else if (item.type === "abonnement_vente") {
                      Icon = Repeat;
                      colorClasses = "text-violet-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-violet-500/80";
                    } else if (item.type === "antivirus") {
                      Icon = ShieldCheck;
                      colorClasses = "text-amber-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-amber-500/80";
                    } else if (item.type === "ticket") {
                      Icon = Clock;
                      colorClasses = "text-purple-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-purple-500/80";
                    } else if (item.type === "partenaire") {
                      Icon = Briefcase;
                      colorClasses = "text-indigo-300 bg-[#1c2128] border-[#30363d] hover:bg-[#252b35] hover:border-indigo-500/80";
                    }

                    return (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onClick={() => handleSelect(item)}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between group cursor-pointer ${colorClasses} ${
                          isSelected ? "ring-2 ring-blue-400 scale-[1.01] bg-[#252b35] shadow-lg" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg border border-current bg-black/40">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="space-y-0.5">
                            <div className="text-xs font-bold text-white group-hover:text-current transition-colors flex items-center gap-2">
                              <span>{item.title}</span>
                              {isSelected && (
                                <span className="text-[10px] bg-blue-900/80 text-blue-300 border border-blue-600 px-1.5 py-0.5 rounded font-mono font-normal">
                                  ↵ Entrée
                                </span>
                              )}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-gray-400 line-clamp-1 italic">
                                {item.description}
                              </div>
                            )}
                            <div className="text-[11px] text-[#8b949e]">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const UniversalSearchBar = memo(UniversalSearchBarComponent);
