"use client";

import { MasterFunctionDefinition } from "@/components/FeedbackWidget/useNemesIA";
import { supabase } from "@/lib/supabase";
import {
  validationError,
  emitRadiation,
  resolveIdRef,
  resolveClient,
  resolveMateriel,
  resolveCatalogueGroup,
  resolveTechnicien,
  findBestEntityMatch,
  formatClientDisplayName,
} from "@/lib/adsSearchHelpers";

export function getClientsAndAssetsFunctions(router: any): MasterFunctionDefinition[] {
  return [
    // =========================================================
    // 1. CLIENTS & CONTACTS
    // =========================================================
    {
      name: "lister_ou_chercher_clients",
      group: "Clients & Contacts",
      description:
        "Recherche des clients par nom, prénom, société, email, téléphone ou ville avec tolérance aux fautes de frappe. Utiliser avant de créer un client pour éviter les doublons ou pour obtenir un client_id.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Nom, prénom, société, email, téléphone ou ville." },
          limit: { type: "number", description: "Nombre maximum de résultats (défaut: 15)." },
        },
      },
      execute: async (params) => {
        const limit = Math.min(Number(params.limit) || 15, 50);
        const { data, error } = await supabase
          .from("clients" as any)
          .select("id, nom, prenom, societe, email, ville, code_postal, is_archived, telephones_client(id, numero, titre, nom, prenom)")
          .order("created_at", { ascending: false })
          .limit(500);
        if (error) throw error;
        const active = ((data as any[]) || []).filter((c) => !c.is_archived);
        const query = (params.query || "").trim();
        if (!query) {
          return {
            description: `${active.slice(0, limit).length} client(s) récent(s) listés.`,
            clients: active.slice(0, limit),
          };
        }
        const { topCandidates } = findBestEntityMatch(
          query,
          active,
          (c) => [
            c.societe,
            c.nom,
            c.prenom,
            `${c.prenom || ""} ${c.nom || ""}`,
            c.email,
            c.ville,
            ...(c.telephones_client || []).map((t: any) => t.numero),
          ],
          0.2
        );
        const results = topCandidates.slice(0, limit).map((c) => c.item);
        return {
          description: `${results.length} client(s) trouvé(s) pour "${query}".`,
          clients: results,
        };
      },
    },
    {
      name: "get_client",
      group: "Clients & Contacts",
      description:
        "Récupère la fiche complète d'un client (coordonnées, téléphones, appareils/matériels, équipements et dernières interventions).",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom/société du client." },
        },
        required: ["client_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        const [{ data: tels }, { data: mats }, { data: equips }, { data: inters }] = await Promise.all([
          supabase.from("telephones_client" as any).select("*").eq("client_id", client.id),
          supabase.from("materiels" as any).select("*").eq("client_id", client.id),
          supabase.from("equipements" as any).select("*").eq("client_id", client.id),
          supabase
            .from("interventions_sur_site" as any)
            .select("id, date_du_bon, total_ca_ht, is_termine, numero_facture, notes")
            .eq("client_id", client.id)
            .order("date_du_bon", { ascending: false })
            .limit(10),
        ]);
        return {
          description: `Fiche client ${formatClientDisplayName(client)} chargée.`,
          client: {
            ...client,
            telephones_client: tels || client.telephones_client || [],
            materiels: mats || [],
            equipements: equips || [],
            dernieres_interventions: inters || [],
          },
        };
      },
    },
    {
      name: "creer_client",
      group: "Clients & Contacts",
      description:
        "Crée un nouveau client (particulier ou entreprise) avec ses coordonnées et numéros de téléphone. Retourne realId utilisable via temp:... dans creer_intervention ou creer_materiel. NE PAS utiliser pour modifier un client existant.",
      parameters: {
        type: "object",
        properties: {
          nom: { type: "string", description: "Nom de famille." },
          prenom: { type: "string", description: "Prénom." },
          societe: { type: "string", description: "Raison sociale / entreprise." },
          email: { type: "string" },
          telephone: { type: "string", description: "Numéro principal (sera aussi ajouté à telephones_client)." },
          telephones: {
            type: "array",
            description: "Liste de numéros détaillés.",
            items: {
              type: "object",
              properties: {
                numero: { type: "string" },
                titre: { type: "string", description: "Ex: Portable, Bureau, Perso." },
                prenom: { type: "string", description: "Prénom du contact." },
                nom: { type: "string", description: "Nom du contact." },
              },
              required: ["numero"],
            },
          },
          adresse: { type: "string" },
          code_postal: { type: "string" },
          ville: { type: "string" },
          pays: { type: "string", description: "Défaut: France." },
          note: { type: "string" },
          pass: { type: "string", description: "Pass session client." },
          memo_pass: { type: "string" },
          siret: { type: "string" },
          numero_tva: { type: "string" },
          catalogue_group_id_ou_nom: { type: "string" },
        },
      },
      execute: async (params, refMap) => {
        if (!params.nom && !params.societe && !params.prenom) {
          throw validationError("Renseignez au moins un nom, un prénom ou une société pour créer le client.");
        }
        let catalogueGroupId: string | null = null;
        if (params.catalogue_group_id_ou_nom) {
          const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
          catalogueGroupId = grp.id;
        }
        const { data, error } = await supabase
          .from("clients" as any)
          .insert([
            {
              nom: params.nom?.trim() || null,
              prenom: params.prenom?.trim() || null,
              societe: params.societe?.trim() || null,
              email: params.email?.trim() || null,
              adresse: params.adresse?.trim() || null,
              code_postal: params.code_postal?.trim() || null,
              ville: params.ville?.trim() || null,
              pays: params.pays?.trim() || "France",
              note: params.note?.trim() || null,
              pass: params.pass?.trim() || null,
              memo_pass: params.memo_pass?.trim() || null,
              siret: params.siret?.trim() || null,
              numero_tva: params.numero_tva?.trim() || null,
              catalogue_group_id: catalogueGroupId,
              is_archived: false,
            },
          ])
          .select("*")
          .single();
        if (error) throw error;
        const created = data as any;

        const telRows: any[] = [];
        if (Array.isArray(params.telephones) && params.telephones.length > 0) {
          for (const t of params.telephones) {
            if (t?.numero) {
              telRows.push({
                client_id: created.id,
                numero: String(t.numero).trim(),
                titre: t.titre?.trim() || "Principal",
                prenom: t.prenom?.trim() || null,
                nom: t.nom?.trim() || null,
              });
            }
          }
        } else if (params.telephone) {
          telRows.push({
            client_id: created.id,
            numero: String(params.telephone).trim(),
            titre: "Principal",
            prenom: params.prenom?.trim() || null,
            nom: params.nom?.trim() || null,
          });
        }
        if (telRows.length > 0) {
          const { error: telErr } = await supabase.from("telephones_client" as any).insert(telRows);
          if (telErr) throw telErr;
        }

        const label = formatClientDisplayName(created);
        emitRadiation("client", created.id, label, "creer_client", params);
        return {
          realId: created.id,
          targetType: "client",
          targetId: created.id,
          description: `Client "${label}" créé.`,
          highlight: () => router.push(`/clients/${created.id}`),
          client: created,
        };
      },
    },
    {
      name: "modifier_client",
      group: "Clients & Contacts",
      description:
        "Modifie les informations d'un client existant (nom, prénom, société, email, adresse, note, pass, groupe catalogue, etc.). NE PAS utiliser pour gérer les numéros de téléphone individuellement : préférer 'gerer_telephone_client'.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom du client." },
          nom: { type: "string" },
          prenom: { type: "string" },
          societe: { type: "string" },
          email: { type: "string" },
          adresse: { type: "string" },
          code_postal: { type: "string" },
          ville: { type: "string" },
          pays: { type: "string" },
          note: { type: "string" },
          pass: { type: "string" },
          memo_pass: { type: "string" },
          siret: { type: "string" },
          numero_tva: { type: "string" },
          date_anniversaire: { type: "string", description: "Date YYYY-MM-DD." },
          catalogue_group_id_ou_nom: { type: "string" },
        },
        required: ["client_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        const updates: Record<string, any> = {};
        for (const key of [
          "nom",
          "prenom",
          "societe",
          "email",
          "adresse",
          "code_postal",
          "ville",
          "pays",
          "note",
          "pass",
          "memo_pass",
          "siret",
          "numero_tva",
          "date_anniversaire",
        ]) {
          if (params[key] !== undefined) updates[key] = params[key] === "" ? null : params[key];
        }
        if (params.catalogue_group_id_ou_nom !== undefined) {
          if (!params.catalogue_group_id_ou_nom || params.catalogue_group_id_ou_nom === "default") {
            updates.catalogue_group_id = null;
          } else {
            const grp = await resolveCatalogueGroup(params.catalogue_group_id_ou_nom, refMap);
            updates.catalogue_group_id = grp.id;
          }
        }
        const { data, error } = await supabase
          .from("clients" as any)
          .update(updates)
          .eq("id", client.id)
          .select("*")
          .single();
        if (error) throw error;
        const label = formatClientDisplayName(data);
        emitRadiation("client", client.id, label, "modifier_client", params);
        return {
          targetType: "client",
          targetId: client.id,
          description: `Client "${label}" mis à jour.`,
          highlight: () => router.push(`/clients/${client.id}`),
          client: data,
        };
      },
    },
    {
      name: "gerer_telephone_client",
      group: "Clients & Contacts",
      description: "Ajoute, modifie ou supprime un numéro de téléphone (avec nom/prénom du contact et titre) sur la fiche d'un client.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom du client." },
          action: { type: "string", enum: ["ajouter", "modifier", "supprimer"] },
          telephone_id: { type: "string", description: "UUID du téléphone (requis pour modifier ou supprimer)." },
          numero: { type: "string" },
          titre: { type: "string", description: "Ex: Portable, Bureau, Perso." },
          prenom_contact: { type: "string", description: "Prénom de la personne associée au numéro." },
          nom_contact: { type: "string", description: "Nom de la personne associée au numéro." },
        },
        required: ["client_id_ou_nom", "action"],
      },
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        if (params.action === "ajouter") {
          if (!params.numero) throw validationError("Le numéro de téléphone est requis.");
          const { data, error } = await supabase
            .from("telephones_client" as any)
            .insert([
              {
                client_id: client.id,
                numero: params.numero.trim(),
                titre: params.titre?.trim() || "Portable",
                prenom: params.prenom_contact?.trim() || null,
                nom: params.nom_contact?.trim() || null,
              },
            ])
            .select("*")
            .single();
          if (error) throw error;
          return {
            realId: (data as any).id,
            description: `Numéro ${params.numero} ajouté à ${formatClientDisplayName(client)}.`,
            telephone: data,
          };
        }
        if (!params.telephone_id) throw validationError("Veuillez préciser telephone_id.");
        if (params.action === "supprimer") {
          const { error } = await supabase.from("telephones_client" as any).delete().eq("id", params.telephone_id);
          if (error) throw error;
          return { description: `Numéro supprimé de la fiche client.` };
        }
        const updates: Record<string, any> = {};
        if (params.numero !== undefined) updates.numero = params.numero.trim();
        if (params.titre !== undefined) updates.titre = params.titre.trim() || null;
        if (params.prenom_contact !== undefined) updates.prenom = params.prenom_contact.trim() || null;
        if (params.nom_contact !== undefined) updates.nom = params.nom_contact.trim() || null;
        const { data, error } = await supabase
          .from("telephones_client" as any)
          .update(updates)
          .eq("id", params.telephone_id)
          .select("*")
          .single();
        if (error) throw error;
        return { description: `Numéro mis à jour.`, telephone: data };
      },
    },
    {
      name: "supprimer_client",
      group: "Clients & Contacts",
      description: "Archive (ou supprime définitivement si definitif=true) un client.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string" },
          definitif: { type: "boolean", description: "Défaut: false (archive)." },
        },
        required: ["client_id_ou_nom"],
      },
      formatConfirmation: (params) => ({
        title: params.definitif ? `Supprimer définitivement le client "${params.client_id_ou_nom}"` : `Archiver le client "${params.client_id_ou_nom}"`,
        details: [{ label: "Client", value: String(params.client_id_ou_nom) }],
      }),
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        const label = formatClientDisplayName(client);
        if (params.definitif) {
          const { error } = await supabase.from("clients" as any).delete().eq("id", client.id);
          if (error) throw error;
          return { description: `Client "${label}" supprimé définitivement.` };
        }
        const { error } = await supabase.from("clients" as any).update({ is_archived: true }).eq("id", client.id);
        if (error) throw error;
        return { description: `Client "${label}" archivé.` };
      },
    },

    // =========================================================
    // 2. MATÉRIEL & ÉQUIPEMENTS
    // =========================================================
    {
      name: "lister_materiels",
      group: "Matériel & Équipements",
      description: "Liste ou recherche les appareils/matériels (PC, Mac, téléphone, etc.) d'un client ou du parc.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "Filtrer par client." },
          query: { type: "string", description: "Recherche par marque, modèle, référence, N° série." },
          limit: { type: "number" },
        },
      },
      execute: async (params, refMap) => {
        let clientId: string | undefined;
        if (params.client_id_ou_nom) {
          const cl = await resolveClient(params.client_id_ou_nom, refMap);
          clientId = cl.id;
        }
        let q = supabase.from("materiels" as any).select("*").order("created_at", { ascending: false }).limit(300);
        if (clientId) q = q.eq("client_id", clientId);
        const { data, error } = await q;
        if (error) throw error;
        let list = (data as any[]) || [];
        if (params.query) {
          list = findBestEntityMatch(params.query, list, (m) => [m.marque, m.modele, m.reference, m.numero_serie, m.emc], 0.2).topCandidates.map(
            (c) => c.item
          );
        }
        const max = Math.min(Number(params.limit) || 25, 100);
        return { description: `${list.slice(0, max).length} appareil(s) trouvé(s).`, materiels: list.slice(0, max) };
      },
    },
    {
      name: "creer_materiel",
      group: "Matériel & Équipements",
      description: "Crée un nouvel appareil/matériel rattaché à un client. Retourne realId utilisable via temp:...",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom du client." },
          marque: { type: "string" },
          modele: { type: "string" },
          reference: { type: "string", description: "Référence ou nom NetBIOS." },
          numero_serie: { type: "string" },
          notes: { type: "string" },
        },
        required: ["client_id_ou_nom", "marque"],
      },
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        const { data, error } = await supabase
          .from("materiels" as any)
          .insert([
            {
              client_id: client.id,
              marque: params.marque.trim(),
              modele: params.modele?.trim() || null,
              reference: params.reference?.trim() || null,
              numero_serie: params.numero_serie?.trim() || null,
              notes: params.notes?.trim() || null,
            },
          ])
          .select("*")
          .single();
        if (error) throw error;
        const created = data as any;
        emitRadiation("materiel", created.id, `${created.marque} ${created.modele || ""}`.trim(), "creer_materiel", params);
        return {
          realId: created.id,
          targetType: "materiel",
          targetId: created.id,
          description: `Appareil "${created.marque} ${created.modele || ""}" créé pour ${formatClientDisplayName(client)}.`,
          highlight: () => router.push(`/materiel/${created.id}`),
          materiel: created,
        };
      },
    },
    {
      name: "modifier_materiel",
      group: "Matériel & Équipements",
      description: "Modifie les caractéristiques d'un appareil/matériel existant.",
      parameters: {
        type: "object",
        properties: {
          materiel_id_ou_nom: { type: "string" },
          marque: { type: "string" },
          modele: { type: "string" },
          reference: { type: "string" },
          numero_serie: { type: "string" },
          notes: { type: "string" },
        },
        required: ["materiel_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const mat = await resolveMateriel(params.materiel_id_ou_nom, undefined, refMap);
        const updates: Record<string, any> = {};
        for (const k of ["marque", "modele", "reference", "numero_serie", "notes"]) {
          if (params[k] !== undefined) updates[k] = params[k] === "" ? null : params[k];
        }
        const { data, error } = await supabase.from("materiels" as any).update(updates).eq("id", mat.id).select("*").single();
        if (error) throw error;
        return { description: `Appareil "${(data as any).marque} ${(data as any).modele || ""}" mis à jour.`, materiel: data };
      },
    },
    {
      name: "supprimer_materiel",
      group: "Matériel & Équipements",
      description: "Supprime un appareil/matériel par son ID ou nom.",
      parameters: {
        type: "object",
        properties: { materiel_id_ou_nom: { type: "string" } },
        required: ["materiel_id_ou_nom"],
      },
      formatConfirmation: (params) => ({ title: `Supprimer l'appareil "${params.materiel_id_ou_nom}"` }),
      execute: async (params, refMap) => {
        const mat = await resolveMateriel(params.materiel_id_ou_nom, undefined, refMap);
        const { error } = await supabase.from("materiels" as any).delete().eq("id", mat.id);
        if (error) throw error;
        return { description: `Appareil "${mat.marque} ${mat.modele || ""}" supprimé.` };
      },
    },
    {
      name: "gerer_equipement",
      group: "Matériel & Équipements",
      description: "Crée, modifie ou supprime un équipement réseau/périphérique rattaché à un client.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["creer", "modifier", "supprimer"] },
          equipement_id: { type: "string", description: "UUID (requis pour modifier/supprimer)." },
          client_id_ou_nom: { type: "string", description: "Requis pour creer." },
          nom: { type: "string" },
          type: { type: "string" },
          etat: { type: "string" },
          notes: { type: "string" },
        },
        required: ["action"],
      },
      execute: async (params, refMap) => {
        if (params.action === "creer") {
          const client = await resolveClient(params.client_id_ou_nom, refMap);
          if (!params.nom) throw validationError("Le nom de l'équipement est requis.");
          const { data, error } = await supabase
            .from("equipements" as any)
            .insert([
              {
                client_id: client.id,
                nom: params.nom.trim(),
                type: params.type?.trim() || null,
                etat: params.etat?.trim() || null,
                notes: params.notes?.trim() || null,
              },
            ])
            .select("*")
            .single();
          if (error) throw error;
          return { realId: (data as any).id, description: `Équipement "${(data as any).nom}" créé.`, equipement: data };
        }
        const eid = resolveIdRef(params.equipement_id, refMap);
        if (!eid) throw validationError("equipement_id est requis.");
        if (params.action === "supprimer") {
          const { error } = await supabase.from("equipements" as any).delete().eq("id", eid);
          if (error) throw error;
          return { description: `Équipement supprimé.` };
        }
        const updates: Record<string, any> = {};
        for (const k of ["nom", "type", "etat", "notes"]) {
          if (params[k] !== undefined) updates[k] = params[k];
        }
        const { data, error } = await supabase.from("equipements" as any).update(updates).eq("id", eid).select("*").single();
        if (error) throw error;
        return { description: `Équipement "${(data as any).nom}" modifié.`, equipement: data };
      },
    },

    // =========================================================
    // 3. TECHNICIENS & STATISTIQUES
    // =========================================================
    {
      name: "lister_techniciens",
      group: "Techniciens & Statistiques",
      description: "Liste tous les techniciens, points de vente et prestataires disponibles dans GIP.",
      parameters: { type: "object", properties: {} },
      execute: async () => {
        const [{ data: techs }, { data: pdvs }, { data: prestas }] = await Promise.all([
          supabase.from("techniciens" as any).select("id, nom, prenom, email, role, is_auto_entrepreneur").order("nom"),
          supabase.from("points_de_vente" as any).select("*").order("nom"),
          supabase.from("prestataire" as any).select("*").order("nom"),
        ]);
        return {
          description: `${(techs || []).length} technicien(s), ${(pdvs || []).length} point(s) de vente et ${(prestas || []).length} prestataire(s) chargés.`,
          techniciens: techs || [],
          points_de_vente: pdvs || [],
          prestataires: prestas || [],
        };
      },
    },
    {
      name: "consulter_statistiques",
      group: "Techniciens & Statistiques",
      description: "Calcule les statistiques (CA HT, marge HT, nombre d'interventions, encaissé / en attente) sur une période et/ou pour un technicien.",
      parameters: {
        type: "object",
        properties: {
          date_debut: { type: "string", description: "Date début ISO ou YYYY-MM-DD." },
          date_fin: { type: "string", description: "Date fin ISO ou YYYY-MM-DD." },
          technicien_id_ou_nom: { type: "string" },
        },
      },
      execute: async (params, refMap) => {
        let q = supabase.from("interventions_sur_site" as any).select("id, date_du_bon, total_ca_ht, total_marge_ht, is_termine, vendeur_id, beneficiaire_id");
        if (params.date_debut) q = q.gte("date_du_bon", params.date_debut);
        if (params.date_fin) q = q.lte("date_du_bon", `${params.date_fin.slice(0, 10)}T23:59:59.999Z`);
        if (params.technicien_id_ou_nom) {
          const tech = await resolveTechnicien(params.technicien_id_ou_nom, refMap);
          q = q.or(`vendeur_id.eq.${tech.id},beneficiaire_id.eq.${tech.id}`);
        }
        const { data, error } = await q.limit(2000);
        if (error) throw error;
        const rows = (data as any[]) || [];
        const totalCaHt = Math.round(rows.reduce((s, r) => s + (Number(r.total_ca_ht) || 0), 0) * 100) / 100;
        const totalMargeHt = Math.round(rows.reduce((s, r) => s + (Number(r.total_marge_ht) || 0), 0) * 100) / 100;
        const terminees = rows.filter((r) => r.is_termine).length;
        return {
          description: `${rows.length} intervention(s) (${terminees} terminées) — CA HT: ${totalCaHt.toFixed(2)} €, Marge HT: ${totalMargeHt.toFixed(2)} €.`,
          nb_interventions: rows.length,
          nb_terminees: terminees,
          total_ca_ht: totalCaHt,
          total_marge_ht: totalMargeHt,
        };
      },
    },
  ];
}

