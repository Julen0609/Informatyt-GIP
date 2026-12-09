"use client";

import { MasterFunctionDefinition } from "@/components/FeedbackWidget/useNemesIA";
import { nemesiaFormRegistry } from "@/components/FeedbackWidget/nemesiaFormRegistry";
import { supabase } from "@/lib/supabase";
import {
  validationError,
  emitRadiation,
  resolveIdRef,
  resolveProduitType,
  resolvePrestationType,
  resolveCatalogueGroup,
  findBestEntityMatch,
} from "@/lib/adsSearchHelpers";

export function getNavigationAndCatalogueFunctions(router: any): MasterFunctionDefinition[] {
  return [
    // =========================================================
    // 1. NAVIGATION & INTERFACE (Couche 1 & 4)
    // =========================================================
    {
      name: "naviguer_page",
      group: "Navigation & Interface",
      description:
        "Navigue vers une page ou une fiche précise de GIP (tableau de bord, liste ou fiche d'intervention, clients, matériel, équipements, catalogue, statistiques, techniciens, paramètres). NE PAS utiliser pour modifier des données en base.",
      parameters: {
        type: "object",
        properties: {
          page: {
            type: "string",
            enum: [
              "dashboard",
              "interventions",
              "intervention",
              "clients",
              "client",
              "materiel",
              "appareil",
              "equipement",
              "catalogue",
              "stats",
              "technicians",
              "settings",
            ],
            description: "Page cible à ouvrir.",
          },
          entity_id: {
            type: "string",
            description: "UUID de l'entité (requis pour intervention, client, appareil, equipement).",
          },
          tab: {
            type: "string",
            description: "Onglet optionnel (ex: 'produits' ou 'prestations' sur catalogue, ou paramètre URL).",
          },
        },
        required: ["page"],
      },
      execute: async (params, refMap) => {
        const eid = resolveIdRef(params.entity_id, refMap);
        let url = "/";
        switch (params.page) {
          case "dashboard":
            url = "/";
            break;
          case "interventions":
            url = "/interventions";
            break;
          case "intervention":
            if (!eid) throw validationError("Veuillez préciser l'UUID de l'intervention (entity_id).");
            url = `/interventions/${eid}`;
            break;
          case "clients":
            url = "/clients";
            break;
          case "client":
            if (!eid) throw validationError("Veuillez préciser l'UUID du client (entity_id).");
            url = `/clients/${eid}`;
            break;
          case "materiel":
            url = "/materiel";
            break;
          case "appareil":
            if (!eid) throw validationError("Veuillez préciser l'UUID de l'appareil (entity_id).");
            url = `/materiel/${eid}`;
            break;
          case "equipement":
            if (!eid) throw validationError("Veuillez préciser l'UUID de l'équipement (entity_id).");
            url = `/equipements/${eid}`;
            break;
          case "catalogue":
            url = "/catalogue";
            break;
          case "stats":
            url = "/stats";
            break;
          case "technicians":
            url = "/technicians";
            break;
          case "settings":
            url = "/settings";
            break;
        }
        if (params.tab) {
          url += `${url.includes("?") ? "&" : "?"}tab=${encodeURIComponent(params.tab)}`;
        }
        router.push(url);
        return { description: `Navigation vers ${url}.`, url };
      },
    },
    {
      name: "inspecter_champs_page",
      group: "Navigation & Interface",
      description:
        "Liste les champs de formulaire actuellement visibles ou déclarés sur l'écran actif de GIP afin de connaître leurs libellés et valeurs actuelles avant de les modifier avec 'modifier_champs_page'.",
      parameters: {
        type: "object",
        properties: {},
      },
      execute: async () => {
        const declared = nemesiaFormRegistry.getFieldsSummary();
        const domFields: Array<{ label: string; type: string; value: string }> = [];
        if (typeof document !== "undefined") {
          const els = document.querySelectorAll("input:not([type='hidden']):not([type='password']):not([type='file']), textarea, select");
          els.forEach((el: any) => {
            if (el.closest("[data-nemesia-widget='true']")) return;
            const label =
              el.getAttribute("data-nemesia-label") ||
              el.getAttribute("aria-label") ||
              el.getAttribute("placeholder") ||
              el.id ||
              "Champ";
            const value = el.type === "checkbox" ? String(el.checked) : String(el.value ?? "");
            domFields.push({ label, type: el.type || el.tagName.toLowerCase(), value });
          });
        }
        return {
          description: `${declared.length} champ(s) déclaratif(s) et ${domFields.length} champ(s) DOM visibles inspectés.`,
          declared,
          domFields: domFields.slice(0, 60),
        };
      },
    },
    {
      name: "modifier_champs_page",
      group: "Navigation & Interface",
      description:
        "Modifie un ou plusieurs champs affichés sur le formulaire actif à l'écran (via libellé, id ou valeur courante) et déclenche la sauvegarde si demandé. NE PAS utiliser pour des actions métier ayant un outil dédié (ex: créer client, intervention, échéance).",
      parameters: {
        type: "object",
        properties: {
          champs: {
            type: "array",
            description: "Liste des champs à modifier.",
            items: {
              type: "object",
              properties: {
                cible: { type: "string", description: "Libellé, id ou valeur courante du champ." },
                nouvelle_valeur: { type: "string", description: "Nouvelle valeur à appliquer." },
              },
              required: ["cible", "nouvelle_valeur"],
            },
          },
          sauvegarder: {
            type: "boolean",
            description: "Si true, déclenche onSave du formulaire après modification (défaut: true).",
          },
        },
        required: ["champs"],
      },
      execute: async (params) => {
        const list = Array.isArray(params.champs) ? params.champs : [];
        const updatesMap: Record<string, any> = {};
        for (const item of list) {
          if (item?.cible !== undefined) {
            updatesMap[String(item.cible)] = item.nouvelle_valeur;
          }
        }
        const res = await nemesiaFormRegistry.updateFields({ champs: updatesMap }, params.sauvegarder !== false);
        return {
          description:
            res.updatedCount > 0
              ? `${res.updatedCount} champ(s) mis à jour (${res.updatedFields.join(", ")})${res.saved ? " et sauvegardés" : ""}.`
              : "Aucun champ correspondant trouvé sur l'écran actif.",
          highlight: res.highlight,
          ...res,
        };
      },
    },
    {
      name: "afficher_notification",
      group: "Navigation & Interface",
      description: "Affiche une notification toast visuelle dans l'interface GIP.",
      parameters: {
        type: "object",
        properties: {
          message: { type: "string", description: "Message à afficher." },
          type: { type: "string", enum: ["info", "success", "warning", "error"], description: "Type de notification." },
        },
        required: ["message"],
      },
      execute: async (params) => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("gip-toast", { detail: { message: params.message, type: params.type || "info" } })
          );
        }
        return { description: `Notification affichée : "${params.message}".` };
      },
    },

    // =========================================================
    // 2. CATALOGUE (Produits, Services, Groupes)
    // =========================================================
    {
      name: "lister_catalogue",
      group: "Catalogue",
      description:
        "Liste ou recherche les produits, services (prestations) et groupes du catalogue GIP. Utiliser avant d'ajouter ou modifier un élément du catalogue si son ID exact est inconnu.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["tous", "produit", "prestation"], description: "Filtrer par type (défaut: tous)." },
          query: { type: "string", description: "Terme de recherche optionnel." },
          include_archived: { type: "boolean", description: "Inclure les éléments archivés (défaut: false)." },
        },
      },
      execute: async (params) => {
        const typeFilter = params.type || "tous";
        const includeArchived = Boolean(params.include_archived);
        const query = (params.query || "").trim();

        const [{ data: groups }, { data: prods }, { data: prests }] = await Promise.all([
          supabase.from("catalogue_groupes" as any).select("*").order("nom"),
          typeFilter === "prestation"
            ? Promise.resolve({ data: [] })
            : supabase.from("produits_types" as any).select("*").order("nom"),
          typeFilter === "produit"
            ? Promise.resolve({ data: [] })
            : supabase.from("interventions_types_sur_site" as any).select("*").order("nom"),
        ]);

        let produits = ((prods as any[]) || []).filter((p) => includeArchived || !p.is_archived);
        let prestations = ((prests as any[]) || []).filter((p) => includeArchived || !p.is_archived);

        if (query) {
          produits = findBestEntityMatch(query, produits, (p) => [p.nom, p.description], 0.25).topCandidates.map((c) => c.item);
          prestations = findBestEntityMatch(query, prestations, (p) => [p.nom, p.description], 0.25).topCandidates.map((c) => c.item);
        }

        return {
          description: `${produits.length} produit(s), ${prestations.length} service(s) et ${((groups as any[]) || []).length} groupe(s) trouvés.`,
          groupes: groups || [],
          produits: produits.slice(0, 50),
          prestations: prestations.slice(0, 50),
        };
      },
    },
    {
      name: "creer_produit_catalogue",
      group: "Catalogue",
      description:
        "Crée un nouveau produit type dans le catalogue GIP (nom, prix vente HT, prix achat HT, description, groupe). NE PAS utiliser pour ajouter un produit directement sur une intervention existante : utiliser 'ajouter_ligne_intervention'.",
      parameters: {
        type: "object",
        properties: {
          nom: { type: "string", description: "Nom du produit (ex: 'SSD NVMe 1To Samsung')." },
          prix_vente_ht: { type: "number", description: "Prix de vente HT en euros." },
          prix_achat_ht: { type: "number", description: "Prix d'achat HT en euros (défaut: 0)." },
          description: { type: "string", description: "Description optionnelle." },
          catalogue_group_id_ou_nom: { type: "string", description: "ID (ou temp:...) ou nom du groupe de catalogue." },
        },
        required: ["nom", "prix_vente_ht"],
      },
      execute: async (params, refMap) => {
        let groupId: string | null = null;
        if (params.catalogue_group_id_ou_nom) {
          const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
          groupId = grp.id;
        }
        const { data, error } = await supabase
          .from("produits_types" as any)
          .insert([
            {
              nom: params.nom.trim(),
              description: params.description?.trim() || null,
              prix_vente_ht: Number(params.prix_vente_ht) || 0,
              prix_achat_ht: Number(params.prix_achat_ht) || 0,
              catalogue_group_id: groupId,
              is_archived: false,
            },
          ])
          .select("*")
          .single();
        if (error) throw error;
        const created = data as any;
        emitRadiation("produit_catalogue", created.id, created.nom, "creer_produit_catalogue", params);
        return {
          realId: created.id,
          targetType: "produit_catalogue",
          targetId: created.id,
          description: `Produit "${created.nom}" créé au catalogue (${created.prix_vente_ht}€ HT).`,
          highlight: () => router.push("/catalogue"),
          produit: created,
        };
      },
    },
    {
      name: "modifier_produit_catalogue",
      group: "Catalogue",
      description:
        "Modifie un produit existant du catalogue (nom, tarifs HT, description, groupe, archivage). NE PAS utiliser pour archiver/supprimer définitivement sans intention explicite : préférer 'supprimer_produit_catalogue' pour supprimer.",
      parameters: {
        type: "object",
        properties: {
          produit_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom du produit à modifier." },
          nom: { type: "string" },
          prix_vente_ht: { type: "number" },
          prix_achat_ht: { type: "number" },
          description: { type: "string" },
          catalogue_group_id_ou_nom: { type: "string", description: "ID ou nom du groupe, ou 'default' pour aucun." },
          is_archived: { type: "boolean" },
        },
        required: ["produit_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const prod = await resolveProduitType(params.produit_id_ou_nom, refMap);
        const updates: Record<string, any> = {};
        if (params.nom !== undefined) updates.nom = params.nom.trim();
        if (params.prix_vente_ht !== undefined) updates.prix_vente_ht = Number(params.prix_vente_ht) || 0;
        if (params.prix_achat_ht !== undefined) updates.prix_achat_ht = Number(params.prix_achat_ht) || 0;
        if (params.description !== undefined) updates.description = params.description?.trim() || null;
        if (params.is_archived !== undefined) updates.is_archived = Boolean(params.is_archived);
        if (params.catalogue_group_id_ou_nom !== undefined) {
          if (params.catalogue_group_id_ou_nom === "" || params.catalogue_group_id_ou_nom === "default") {
            updates.catalogue_group_id = null;
          } else {
            const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
            updates.catalogue_group_id = grp.id;
          }
        }
        const { data, error } = await supabase
          .from("produits_types" as any)
          .update(updates)
          .eq("id", prod.id)
          .select("*")
          .single();
        if (error) throw error;
        emitRadiation("produit_catalogue", prod.id, (data as any).nom, "modifier_produit_catalogue", params);
        return {
          targetType: "produit_catalogue",
          targetId: prod.id,
          description: `Produit catalogue "${(data as any).nom}" mis à jour.`,
          highlight: () => router.push("/catalogue"),
          produit: data,
        };
      },
    },
    {
      name: "supprimer_produit_catalogue",
      group: "Catalogue",
      description: "Archive (ou supprime définitivement si definitif=true) un produit du catalogue.",
      parameters: {
        type: "object",
        properties: {
          produit_id_ou_nom: { type: "string", description: "UUID ou nom du produit." },
          definitif: { type: "boolean", description: "true pour suppression définitive, false pour archiver (défaut: false)." },
        },
        required: ["produit_id_ou_nom"],
      },
      formatConfirmation: (params) => ({
        title: params.definitif ? `Supprimer définitivement "${params.produit_id_ou_nom}"` : `Archiver le produit "${params.produit_id_ou_nom}"`,
        details: [{ label: "Produit", value: String(params.produit_id_ou_nom) }],
      }),
      execute: async (params, refMap) => {
        const prod = await resolveProduitType(params.produit_id_ou_nom, refMap);
        if (params.definitif) {
          const { error } = await supabase.from("produits_types" as any).delete().eq("id", prod.id);
          if (error) throw error;
          return { description: `Produit "${prod.nom}" supprimé définitivement du catalogue.` };
        }
        const { error } = await supabase.from("produits_types" as any).update({ is_archived: true }).eq("id", prod.id);
        if (error) throw error;
        return { description: `Produit "${prod.nom}" archivé.` };
      },
    },
    {
      name: "creer_service_catalogue",
      group: "Catalogue",
      description:
        "Crée un nouveau service (prestation type) dans le catalogue GIP. NE PAS utiliser pour ajouter une prestation sur une intervention : utiliser 'ajouter_ligne_intervention'.",
      parameters: {
        type: "object",
        properties: {
          nom: { type: "string", description: "Nom du service." },
          prix_ht: { type: "number", description: "Tarif HT en euros." },
          is_hourly: { type: "boolean", description: "true si tarif horaire (défaut: false)." },
          description: { type: "string" },
          catalogue_group_id_ou_nom: { type: "string" },
        },
        required: ["nom", "prix_ht"],
      },
      execute: async (params, refMap) => {
        let groupId: string | null = null;
        if (params.catalogue_group_id_ou_nom) {
          const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
          groupId = grp.id;
        }
        const { data, error } = await supabase
          .from("interventions_types_sur_site" as any)
          .insert([
            {
              nom: params.nom.trim(),
              description: params.description?.trim() || null,
              prix_ht: Number(params.prix_ht) || 0,
              is_hourly: Boolean(params.is_hourly),
              is_temp: false,
              catalogue_group_id: groupId,
              is_archived: false,
            },
          ])
          .select("*")
          .single();
        if (error) throw error;
        const created = data as any;
        emitRadiation("service_catalogue", created.id, created.nom, "creer_service_catalogue", params);
        return {
          realId: created.id,
          targetType: "service_catalogue",
          targetId: created.id,
          description: `Service "${created.nom}" créé au catalogue (${created.prix_ht}€ HT).`,
          highlight: () => router.push("/catalogue"),
          service: created,
        };
      },
    },
    {
      name: "modifier_service_catalogue",
      group: "Catalogue",
      description: "Modifie un service (prestation type) existant du catalogue GIP.",
      parameters: {
        type: "object",
        properties: {
          service_id_ou_nom: { type: "string" },
          nom: { type: "string" },
          prix_ht: { type: "number" },
          is_hourly: { type: "boolean" },
          description: { type: "string" },
          catalogue_group_id_ou_nom: { type: "string" },
          is_archived: { type: "boolean" },
        },
        required: ["service_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const svc = await resolvePrestationType(params.service_id_ou_nom, refMap);
        const updates: Record<string, any> = {};
        if (params.nom !== undefined) updates.nom = params.nom.trim();
        if (params.prix_ht !== undefined) updates.prix_ht = Number(params.prix_ht) || 0;
        if (params.is_hourly !== undefined) updates.is_hourly = Boolean(params.is_hourly);
        if (params.description !== undefined) updates.description = params.description?.trim() || null;
        if (params.is_archived !== undefined) updates.is_archived = Boolean(params.is_archived);
        if (params.catalogue_group_id_ou_nom !== undefined) {
          if (params.catalogue_group_id_ou_nom === "" || params.catalogue_group_id_ou_nom === "default") {
            updates.catalogue_group_id = null;
          } else {
            const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
            updates.catalogue_group_id = grp.id;
          }
        }
        const { data, error } = await supabase
          .from("interventions_types_sur_site" as any)
          .update(updates)
          .eq("id", svc.id)
          .select("*")
          .single();
        if (error) throw error;
        return {
          targetType: "service_catalogue",
          targetId: svc.id,
          description: `Service "${(data as any).nom}" mis à jour.`,
          service: data,
        };
      },
    },
    {
      name: "supprimer_service_catalogue",
      group: "Catalogue",
      description: "Archive ou supprime définitivement un service du catalogue.",
      parameters: {
        type: "object",
        properties: {
          service_id_ou_nom: { type: "string" },
          definitif: { type: "boolean" },
        },
        required: ["service_id_ou_nom"],
      },
      formatConfirmation: (params) => ({
        title: params.definitif ? `Supprimer définitivement le service "${params.service_id_ou_nom}"` : `Archiver le service "${params.service_id_ou_nom}"`,
      }),
      execute: async (params, refMap) => {
        const svc = await resolvePrestationType(params.service_id_ou_nom, refMap);
        if (params.definitif) {
          const { error } = await supabase.from("interventions_types_sur_site" as any).delete().eq("id", svc.id);
          if (error) throw error;
          return { description: `Service "${svc.nom}" supprimé définitivement.` };
        }
        const { error } = await supabase.from("interventions_types_sur_site" as any).update({ is_archived: true }).eq("id", svc.id);
        if (error) throw error;
        return { description: `Service "${svc.nom}" archivé.` };
      },
    },
    {
      name: "gerer_groupe_catalogue",
      group: "Catalogue",
      description: "Crée, modifie ou supprime un groupe de catalogue.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["creer", "modifier", "supprimer"] },
          group_id_ou_nom: { type: "string", description: "Requis pour modifier ou supprimer." },
          nom: { type: "string" },
          color: { type: "string", description: "Couleur hex (ex: #3b82f6)." },
        },
        required: ["action"],
      },
      execute: async (params, refMap) => {
        if (params.action === "creer") {
          if (!params.nom) throw validationError("Le nom du groupe est obligatoire.");
          const { data, error } = await supabase
            .from("catalogue_groupes" as any)
            .insert([{ nom: params.nom.trim(), color: params.color || "#3b82f6" }])
            .select("*")
            .single();
          if (error) throw error;
          return { realId: (data as any).id, description: `Groupe de catalogue "${(data as any).nom}" créé.`, groupe: data };
        }
        if (!params.group_id_ou_nom) throw validationError("Veuillez préciser group_id_ou_nom.");
        const grp = await resolveCatalogueGroup(params.group_id_ou_nom, refMap);
        if (params.action === "supprimer") {
          const { error } = await supabase.from("catalogue_groupes" as any).delete().eq("id", grp.id);
          if (error) throw error;
          return { description: `Groupe "${grp.nom}" supprimé.` };
        }
        const updates: Record<string, any> = {};
        if (params.nom !== undefined) updates.nom = params.nom.trim();
        if (params.color !== undefined) updates.color = params.color;
        const { data, error } = await supabase.from("catalogue_groupes" as any).update(updates).eq("id", grp.id).select("*").single();
        if (error) throw error;
        return { description: `Groupe "${(data as any).nom}" modifié.`, groupe: data };
      },
    },
  ];
}
