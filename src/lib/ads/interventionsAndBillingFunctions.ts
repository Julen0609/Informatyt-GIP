"use client";

import { MasterFunctionDefinition } from "@/components/FeedbackWidget/useNemesIA";
import { supabase } from "@/lib/supabase";
import { syncInterventionPayments } from "@/lib/paymentService";
import { PaymentInstallmentLine } from "@/components/PaymentInstallmentsDrawer";
import {
  validationError,
  emitRadiation,
  resolveIdRef,
  resolveClient,
  resolveTechnicien,
  resolveProduitType,
  resolvePrestationType,
  resolveMateriel,
  recalcAndSyncInterventionHeader,
  formatClientDisplayName,
} from "@/lib/adsSearchHelpers";

export function getInterventionsAndBillingFunctions(router: any): MasterFunctionDefinition[] {
  return [
    // =========================================================
    // 1. INTERVENTIONS (Lecture, Création, Modification, Statut, Suppression)
    // =========================================================
    {
      name: "lister_interventions",
      group: "Interventions",
      description:
        "Liste les interventions selon client, statut (en_cours / termine / tous), période ou technicien. Utile pour retrouver l'UUID d'une intervention.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string" },
          statut: { type: "string", enum: ["tous", "en_cours", "termine"] },
          technicien_id_ou_nom: { type: "string" },
          date_debut: { type: "string", description: "YYYY-MM-DD" },
          date_fin: { type: "string", description: "YYYY-MM-DD" },
          limit: { type: "number", description: "Défaut: 20." },
        },
      },
      execute: async (params, refMap) => {
        let q = supabase
          .from("interventions_sur_site" as any)
          .select("id, client_id, date_du_bon, total_ca_ht, total_marge_ht, is_termine, is_sans_tva, is_trsh, numero_facture, notes, clients(nom, prenom, societe)")
          .order("date_du_bon", { ascending: false })
          .limit(Math.min(Number(params.limit) || 20, 100));

        if (params.client_id_ou_nom) {
          const cl = await resolveClient(params.client_id_ou_nom, refMap);
          q = q.eq("client_id", cl.id);
        }
        if (params.statut === "en_cours") q = q.eq("is_termine", false);
        if (params.statut === "termine") q = q.eq("is_termine", true);
        if (params.date_debut) q = q.gte("date_du_bon", params.date_debut);
        if (params.date_fin) q = q.lte("date_du_bon", `${params.date_fin.slice(0, 10)}T23:59:59.999Z`);
        if (params.technicien_id_ou_nom) {
          const tech = await resolveTechnicien(params.technicien_id_ou_nom, refMap);
          q = q.or(`vendeur_id.eq.${tech.id},beneficiaire_id.eq.${tech.id}`);
        }

        const { data, error } = await q;
        if (error) throw error;
        const rows = (data as any[]) || [];
        return {
          description: `${rows.length} intervention(s) trouvée(s).`,
          interventions: rows,
        };
      },
    },
    {
      name: "get_intervention",
      group: "Interventions",
      description:
        "Récupère tous les détails d'une intervention : en-tête, client, lignes de prestations, produits, antivirus, tickets, tâches, matériels liés et échéances de paiement.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string", description: "UUID (ou temp:...) de l'intervention." },
        },
        required: ["intervention_id"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        if (!interId) throw validationError("intervention_id est requis.");

        const [
          { data: inter, error: iErr },
          { data: lines },
          { data: prods },
          { data: abos },
          { data: tickets },
          { data: taches },
          { data: mats },
          { data: payments },
        ] = await Promise.all([
          supabase.from("interventions_sur_site" as any).select("*, clients(id, nom, prenom, societe, email)").eq("id", interId).maybeSingle(),
          supabase.from("interventions_lignes_sur_site" as any).select("*").eq("intervention_id", interId),
          supabase.from("produits_intervention" as any).select("*").eq("intervention_sur_site_id", interId),
          supabase.from("abonnements" as any).select("*").eq("intervention_id", interId),
          supabase.from("magic_tickets" as any).select("*").eq("intervention_id", interId),
          supabase.from("intervention_taches" as any).select("*").eq("intervention_id", interId),
          supabase.from("interventions_materiels" as any).select("*, materiels(*)").eq("intervention_id", interId),
          supabase.from("paiement_interventions" as any).select("*").eq("intervention_id", interId).order("date_paiement", { ascending: true }),
        ]);
        if (iErr) throw iErr;
        if (!inter) throw validationError(`Aucune intervention trouvée avec l'ID "${interId}".`);

        return {
          description: `Détails de l'intervention #${interId.slice(0, 8)} chargés.`,
          intervention: inter,
          prestations: lines || [],
          produits: prods || [],
          abonnements: abos || [],
          magic_tickets: tickets || [],
          taches: taches || [],
          materiels: mats || [],
          echeances: payments || [],
        };
      },
    },
    {
      name: "creer_intervention",
      group: "Interventions",
      description:
        "Crée une nouvelle intervention complète pour un client (existant ou créé via temp:...), avec prestations, produits, matériels liés et échéances de paiement optionnelles. Retourne realId utilisable via temp:... dans les étapes suivantes.",
      parameters: {
        type: "object",
        properties: {
          client_id_ou_nom: { type: "string", description: "UUID (ou temp:...) ou nom/société du client." },
          date_du_bon: { type: "string", description: "Date de l'intervention (ISO ou YYYY-MM-DD, défaut: aujourd'hui)." },
          date_retour_estimee: { type: "string" },
          notes: { type: "string" },
          vendeur_id_ou_nom: { type: "string" },
          beneficiaire_id_ou_nom: { type: "string" },
          is_trsh: { type: "boolean" },
          is_sans_tva: { type: "boolean" },
          is_termine: { type: "boolean" },
          is_paye: { type: "boolean" },
          numero_facture: { type: "string" },
          materiel_ids_ou_noms: {
            type: "array",
            description: "Appareils à lier.",
            items: { type: "string" },
          },
          prestations: {
            type: "array",
            description: "Lignes de services/prestations à inclure.",
            items: {
              type: "object",
              properties: {
                nom_ou_id: { type: "string", description: "Nom du service catalogue (ou personnalisé) ou UUID." },
                quantite: { type: "number" },
                prix_ht: { type: "number" },
                remise: { type: "number" },
                is_offert: { type: "boolean" },
                is_hourly: { type: "boolean" },
              },
              required: ["nom_ou_id"],
            },
          },
          produits: {
            type: "array",
            description: "Lignes de produits à inclure.",
            items: {
              type: "object",
              properties: {
                nom_ou_id: { type: "string", description: "Nom du produit catalogue (ou personnalisé) ou UUID." },
                quantite: { type: "number" },
                prix_unitaire_ht: { type: "number" },
                prix_achat_ht: { type: "number" },
                remise: { type: "number" },
                is_offert: { type: "boolean" },
              },
              required: ["nom_ou_id"],
            },
          },
          echeances: {
            type: "array",
            description: "Échéances de paiement personnalisées (optionnel, sinon 1x comptant).",
            items: {
              type: "object",
              properties: {
                date_paiement: { type: "string", description: "YYYY-MM-DD ou ISO." },
                montant_ttc: { type: "number" },
                statut: { type: "string", enum: ["paye", "en_attente"] },
                notes: { type: "string" },
              },
              required: ["date_paiement", "montant_ttc"],
            },
          },
        },
        required: ["client_id_ou_nom"],
      },
      execute: async (params, refMap) => {
        const client = await resolveClient(params.client_id_ou_nom, refMap);
        const vendeur = params.vendeur_id_ou_nom ? await resolveTechnicien(params.vendeur_id_ou_nom, refMap) : null;
        const benef = params.beneficiaire_id_ou_nom ? await resolveTechnicien(params.beneficiaire_id_ou_nom, refMap) : null;

        const dateDuBonIso = params.date_du_bon ? new Date(params.date_du_bon).toISOString() : new Date().toISOString();

        const { data: createdInter, error: interErr } = await supabase
          .from("interventions_sur_site" as any)
          .insert([
            {
              client_id: client.id,
              date_du_bon: dateDuBonIso,
              date_retour_estimee: params.date_retour_estimee ? new Date(params.date_retour_estimee).toISOString() : null,
              notes: params.notes || "",
              vendeur_id: vendeur?.id || null,
              beneficiaire_id: benef?.id || null,
              is_trsh: Boolean(params.is_trsh),
              is_sans_tva: Boolean(params.is_sans_tva),
              is_termine: Boolean(params.is_termine),
              numero_facture: params.numero_facture || null,
            },
          ])
          .select("*")
          .single();
        if (interErr) throw interErr;
        const interId = (createdInter as any).id;

        if (Array.isArray(params.materiel_ids_ou_noms) && params.materiel_ids_ou_noms.length > 0) {
          const matRows: any[] = [];
          for (const mRef of params.materiel_ids_ou_noms) {
            const mat = await resolveMateriel(mRef, client.id, refMap);
            matRows.push({ intervention_id: interId, materiel_id: mat.id });
          }
          if (matRows.length > 0) {
            const { error: mErr } = await supabase.from("interventions_materiels" as any).insert(matRows);
            if (mErr) throw mErr;
          }
        }

        if (Array.isArray(params.prestations) && params.prestations.length > 0) {
          const pRows: any[] = [];
          for (const p of params.prestations) {
            let catalogSvc: any = null;
            try {
              catalogSvc = await resolvePrestationType(p.nom_ou_id, refMap);
            } catch {
              catalogSvc = null;
            }
            const qty = Number(p.quantite) || 1;
            const isHourly = p.is_hourly !== undefined ? Boolean(p.is_hourly) : Boolean(catalogSvc?.is_hourly);
            const prixHt = p.is_offert ? 0 : p.prix_ht !== undefined ? Number(p.prix_ht) : Number(catalogSvc?.prix_ht || 0);
            pRows.push({
              intervention_id: interId,
              inter_type_id: catalogSvc?.id || null,
              nom_prestation: catalogSvc?.nom || String(p.nom_ou_id).trim(),
              prix_ht: prixHt,
              quantite: qty,
              duree_minutes: isHourly ? Math.round(qty * 60) : 0,
              is_hourly: isHourly,
              is_temp: !catalogSvc,
              remise: Number(p.remise) || 0,
              is_offert: Boolean(p.is_offert),
              is_aligned: false,
            });
          }
          const { error: pErr } = await supabase.from("interventions_lignes_sur_site" as any).insert(pRows);
          if (pErr) throw pErr;
        }

        if (Array.isArray(params.produits) && params.produits.length > 0) {
          const prRows: any[] = [];
          for (const pr of params.produits) {
            let catalogProd: any = null;
            try {
              catalogProd = await resolveProduitType(pr.nom_ou_id, refMap);
            } catch {
              catalogProd = null;
            }
            prRows.push({
              intervention_sur_site_id: interId,
              produit_type_id: catalogProd?.id || null,
              nom_produit: catalogProd?.nom || String(pr.nom_ou_id).trim(),
              type_transaction: "vente",
              prix_unitaire: pr.prix_unitaire_ht !== undefined ? Number(pr.prix_unitaire_ht) : Number(catalogProd?.prix_vente_ht || 0),
              prix_achat: pr.prix_achat_ht !== undefined ? Number(pr.prix_achat_ht) : Number(catalogProd?.prix_achat_ht || 0),
              quantite: Number(pr.quantite) || 1,
              remise: Number(pr.remise) || 0,
              is_offert: Boolean(pr.is_offert),
              is_aligned: false,
            });
          }
          const { error: prErr } = await supabase.from("produits_intervention" as any).insert(prRows);
          if (prErr) throw prErr;
        }

        const { totalCaHt, totalTtc } = await recalcAndSyncInterventionHeader(interId);

        const installments: PaymentInstallmentLine[] = Array.isArray(params.echeances)
          ? params.echeances.map((e: any) => ({
              date_paiement: e.date_paiement,
              montant_ttc: Number(e.montant_ttc) || 0,
              montant_ht: params.is_sans_tva ? Number(e.montant_ttc) : Math.round((Number(e.montant_ttc) / 1.2) * 100) / 100,
              statut: e.statut || (params.is_paye ? "paye" : "en_attente"),
              notes: e.notes || "",
            }))
          : [];

        await syncInterventionPayments(
          interId,
          installments,
          dateDuBonIso,
          totalTtc,
          totalCaHt,
          params.is_paye,
          params.numero_facture || null
        );

        emitRadiation("intervention", interId, `Intervention ${formatClientDisplayName(client)}`, "creer_intervention", params);
        return {
          realId: interId,
          targetType: "intervention",
          targetId: interId,
          description: `Intervention créée pour ${formatClientDisplayName(client)} (${totalCaHt.toFixed(2)} € HT / ${totalTtc.toFixed(2)} € TTC).`,
          highlight: () => router.push(`/interventions/${interId}`),
          intervention_id: interId,
        };
      },
    },
    {
      name: "modifier_intervention",
      group: "Interventions",
      description:
        "Modifie les métadonnées d'une intervention existante (date_du_bon, date_retour_estimee, notes, vendeur, bénéficiaire, is_trsh, is_sans_tva, numero_facture). NE PAS utiliser pour changer le statut (Terminé/En cours) : utiliser 'changer_statut_intervention'. NE PAS utiliser pour ajouter des lignes ou des échéances : utiliser 'ajouter_ligne_intervention' ou 'ajouter_echeance_paiement'.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string", description: "UUID (ou temp:...) de l'intervention." },
          date_du_bon: { type: "string" },
          date_retour_estimee: { type: "string" },
          notes: { type: "string" },
          vendeur_id_ou_nom: { type: "string" },
          beneficiaire_id_ou_nom: { type: "string" },
          is_trsh: { type: "boolean" },
          is_sans_tva: { type: "boolean" },
          numero_facture: { type: "string" },
        },
        required: ["intervention_id"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        if (!interId) throw validationError("intervention_id est requis.");
        const updates: Record<string, any> = {};
        if (params.date_du_bon !== undefined) updates.date_du_bon = new Date(params.date_du_bon).toISOString();
        if (params.date_retour_estimee !== undefined) {
          updates.date_retour_estimee = params.date_retour_estimee ? new Date(params.date_retour_estimee).toISOString() : null;
        }
        if (params.notes !== undefined) updates.notes = params.notes;
        if (params.is_trsh !== undefined) updates.is_trsh = Boolean(params.is_trsh);
        if (params.is_sans_tva !== undefined) updates.is_sans_tva = Boolean(params.is_sans_tva);
        if (params.numero_facture !== undefined) updates.numero_facture = params.numero_facture || null;
        if (params.vendeur_id_ou_nom !== undefined) {
          updates.vendeur_id = params.vendeur_id_ou_nom ? (await resolveTechnicien(params.vendeur_id_ou_nom, refMap)).id : null;
        }
        if (params.beneficiaire_id_ou_nom !== undefined) {
          updates.beneficiaire_id = params.beneficiaire_id_ou_nom
            ? (await resolveTechnicien(params.beneficiaire_id_ou_nom, refMap)).id
            : null;
        }
        const { error } = await supabase.from("interventions_sur_site" as any).update(updates).eq("id", interId);
        if (error) throw error;
        await recalcAndSyncInterventionHeader(interId);
        emitRadiation("intervention", interId, `Intervention #${interId.slice(0, 8)}`, "modifier_intervention", params);
        return {
          targetType: "intervention",
          targetId: interId,
          description: `Intervention #${interId.slice(0, 8)} mise à jour.`,
          highlight: () => router.push(`/interventions/${interId}`),
        };
      },
    },
    {
      name: "changer_statut_intervention",
      group: "Interventions",
      description: "Change le statut d'avancement (terminée / en cours) et/ou le statut de paiement d'une intervention.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string" },
          is_termine: { type: "boolean", description: "true = Terminé, false = En cours." },
          is_paye: { type: "boolean", description: "Si fourni, met à jour toutes les échéances en 'paye' ou 'en_attente'." },
        },
        required: ["intervention_id"],
      },
      formatConfirmation: (params) => ({
        title: `Changer statut intervention #${String(params.intervention_id).slice(0, 8)}`,
        details: [
          ...(params.is_termine !== undefined ? [{ label: "Terminée", value: params.is_termine ? "Oui" : "Non" }] : []),
          ...(params.is_paye !== undefined ? [{ label: "Payée", value: params.is_paye ? "Oui" : "Non" }] : []),
        ],
      }),
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        if (!interId) throw validationError("intervention_id est requis.");
        if (params.is_termine !== undefined) {
          const { error } = await supabase
            .from("interventions_sur_site" as any)
            .update({ is_termine: Boolean(params.is_termine) })
            .eq("id", interId);
          if (error) throw error;
        }
        if (params.is_paye !== undefined) {
          const newStatut = params.is_paye ? "paye" : "en_attente";
          const { error } = await supabase
            .from("paiement_interventions" as any)
            .update({ statut: newStatut, updated_at: new Date().toISOString() })
            .eq("intervention_id", interId);
          if (error) throw error;
        }
        emitRadiation("intervention", interId, `Statut #${interId.slice(0, 8)}`, "changer_statut_intervention", params);
        return {
          targetType: "intervention",
          targetId: interId,
          description: `Statut de l'intervention #${interId.slice(0, 8)} mis à jour.`,
          highlight: () => router.push(`/interventions/${interId}`),
        };
      },
    },
    {
      name: "supprimer_intervention",
      group: "Interventions",
      description: "Supprime une intervention existante et ses lignes associées.",
      parameters: {
        type: "object",
        properties: { intervention_id: { type: "string" } },
        required: ["intervention_id"],
      },
      formatConfirmation: (params) => ({
        title: `Supprimer l'intervention #${String(params.intervention_id).slice(0, 8)}`,
      }),
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        if (!interId) throw validationError("intervention_id est requis.");
        const { error } = await supabase.from("interventions_sur_site" as any).delete().eq("id", interId);
        if (error) throw error;
        return { description: `Intervention #${interId.slice(0, 8)} supprimée.` };
      },
    },

    // =========================================================
    // 2. LIGNES D'INTERVENTION (Prestations, Produits, Tâches, Matériels)
    // =========================================================
    {
      name: "ajouter_ligne_intervention",
      group: "Interventions",
      description:
        "Ajoute une ligne (prestation/service, produit ou tâche) à une intervention existante, recalcule automatiquement le total HT/TTC de l'intervention et met à jour l'échéance unique si applicable.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string", description: "UUID (ou temp:...) de l'intervention." },
          type_ligne: { type: "string", enum: ["prestation", "produit", "tache"], description: "Type de ligne à ajouter." },
          nom_ou_id: { type: "string", description: "Nom ou UUID catalogue (pour prestation/produit) ou titre (pour tâche)." },
          quantite: { type: "number", description: "Quantité ou heures (défaut: 1)." },
          prix_ht: { type: "number", description: "Tarif unitaire HT (optionnel si trouvé dans le catalogue)." },
          prix_achat_ht: { type: "number", description: "Prix d'achat HT (pour produit)." },
          remise: { type: "number", description: "Remise HT en euros." },
          is_offert: { type: "boolean" },
          is_hourly: { type: "boolean" },
        },
        required: ["intervention_id", "type_ligne", "nom_ou_id"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        if (!interId) throw validationError("intervention_id est requis.");
        let createdLine: any = null;

        if (params.type_ligne === "tache") {
          const { data, error } = await supabase
            .from("intervention_taches" as any)
            .insert([{ intervention_id: interId, titre: params.nom_ou_id.trim(), est_fait: false }])
            .select("*")
            .single();
          if (error) throw error;
          createdLine = data;
          return {
            realId: createdLine.id,
            description: `Tâche "${createdLine.titre}" ajoutée à l'intervention #${interId.slice(0, 8)}.`,
            ligne: createdLine,
          };
        }

        if (params.type_ligne === "prestation") {
          let catalogSvc: any = null;
          try {
            catalogSvc = await resolvePrestationType(params.nom_ou_id, refMap);
          } catch {
            catalogSvc = null;
          }
          const qty = Number(params.quantite) || 1;
          const isHourly = params.is_hourly !== undefined ? Boolean(params.is_hourly) : Boolean(catalogSvc?.is_hourly);
          const prixHt = params.is_offert ? 0 : params.prix_ht !== undefined ? Number(params.prix_ht) : Number(catalogSvc?.prix_ht || 0);
          const { data, error } = await supabase
            .from("interventions_lignes_sur_site" as any)
            .insert([
              {
                intervention_id: interId,
                inter_type_id: catalogSvc?.id || null,
                nom_prestation: catalogSvc?.nom || params.nom_ou_id.trim(),
                prix_ht: prixHt,
                quantite: qty,
                duree_minutes: isHourly ? Math.round(qty * 60) : 0,
                is_hourly: isHourly,
                is_temp: !catalogSvc,
                remise: Number(params.remise) || 0,
                is_offert: Boolean(params.is_offert),
                is_aligned: false,
              },
            ])
            .select("*")
            .single();
          if (error) throw error;
          createdLine = data;
        } else {
          let catalogProd: any = null;
          try {
            catalogProd = await resolveProduitType(params.nom_ou_id, refMap);
          } catch {
            catalogProd = null;
          }
          const { data, error } = await supabase
            .from("produits_intervention" as any)
            .insert([
              {
                intervention_sur_site_id: interId,
                produit_type_id: catalogProd?.id || null,
                nom_produit: catalogProd?.nom || params.nom_ou_id.trim(),
                type_transaction: "vente",
                prix_unitaire: params.prix_ht !== undefined ? Number(params.prix_ht) : Number(catalogProd?.prix_vente_ht || 0),
                prix_achat: params.prix_achat_ht !== undefined ? Number(params.prix_achat_ht) : Number(catalogProd?.prix_achat_ht || 0),
                quantite: Number(params.quantite) || 1,
                remise: Number(params.remise) || 0,
                is_offert: Boolean(params.is_offert),
                is_aligned: false,
              },
            ])
            .select("*")
            .single();
          if (error) throw error;
          createdLine = data;
        }

        const { inter, totalCaHt, totalTtc } = await recalcAndSyncInterventionHeader(interId);
        // If there is 0 or 1 unpaid installment, keep payment in sync with updated total
        const { data: existingPays } = await supabase
          .from("paiement_interventions" as any)
          .select("*")
          .eq("intervention_id", interId);
        const payList = (existingPays as any[]) || [];
        if (payList.length === 0 || (payList.length === 1 && payList[0].statut !== "paye")) {
          await syncInterventionPayments(
            interId,
            payList.map((p) => ({
              id: p.id,
              date_paiement: p.date_paiement,
              montant_ttc: totalTtc,
              montant_ht: totalCaHt,
              statut: p.statut,
              notes: p.notes,
              numero_facture: inter.numero_facture,
            })),
            inter.date_du_bon,
            totalTtc,
            totalCaHt,
            undefined,
            inter.numero_facture
          );
        }

        emitRadiation("intervention", interId, `Ligne ajoutée #${interId.slice(0, 8)}`, "ajouter_ligne_intervention", params);
        return {
          realId: createdLine.id,
          targetType: "intervention",
          targetId: interId,
          description: `Ligne ajoutée à l'intervention #${interId.slice(0, 8)} (nouveau total : ${totalCaHt.toFixed(2)} € HT / ${totalTtc.toFixed(2)} € TTC).`,
          highlight: () => router.push(`/interventions/${interId}`),
          ligne: createdLine,
        };
      },
    },
    {
      name: "modifier_ligne_intervention",
      group: "Interventions",
      description: "Modifie une ligne existante (prestation, produit ou tâche) d'une intervention et recalcule les totaux.",
      parameters: {
        type: "object",
        properties: {
          type_ligne: { type: "string", enum: ["prestation", "produit", "tache"] },
          ligne_id: { type: "string", description: "UUID (ou temp:...) de la ligne." },
          nom: { type: "string" },
          quantite: { type: "number" },
          prix_ht: { type: "number" },
          prix_achat_ht: { type: "number" },
          remise: { type: "number" },
          is_offert: { type: "boolean" },
          est_fait: { type: "boolean", description: "Pour une tâche uniquement." },
        },
        required: ["type_ligne", "ligne_id"],
      },
      execute: async (params, refMap) => {
        const lineId = resolveIdRef(params.ligne_id, refMap);
        if (!lineId) throw validationError("ligne_id est requis.");

        if (params.type_ligne === "tache") {
          const updates: Record<string, any> = {};
          if (params.nom !== undefined) updates.titre = params.nom.trim();
          if (params.est_fait !== undefined) updates.est_fait = Boolean(params.est_fait);
          const { data, error } = await supabase.from("intervention_taches" as any).update(updates).eq("id", lineId).select("*").single();
          if (error) throw error;
          return { description: `Tâche mise à jour.`, ligne: data };
        }

        if (params.type_ligne === "prestation") {
          const updates: Record<string, any> = {};
          if (params.nom !== undefined) updates.nom_prestation = params.nom.trim();
          if (params.quantite !== undefined) updates.quantite = Number(params.quantite) || 1;
          if (params.prix_ht !== undefined) updates.prix_ht = Number(params.prix_ht) || 0;
          if (params.remise !== undefined) updates.remise = Number(params.remise) || 0;
          if (params.is_offert !== undefined) updates.is_offert = Boolean(params.is_offert);
          const { data, error } = await supabase
            .from("interventions_lignes_sur_site" as any)
            .update(updates)
            .eq("id", lineId)
            .select("*")
            .single();
          if (error) throw error;
          const { totalCaHt, totalTtc } = await recalcAndSyncInterventionHeader((data as any).intervention_id);
          return { description: `Prestation mise à jour (total intervention : ${totalCaHt.toFixed(2)} € HT / ${totalTtc.toFixed(2)} € TTC).`, ligne: data };
        }

        const updates: Record<string, any> = {};
        if (params.nom !== undefined) updates.nom_produit = params.nom.trim();
        if (params.quantite !== undefined) updates.quantite = Number(params.quantite) || 1;
        if (params.prix_ht !== undefined) updates.prix_unitaire = Number(params.prix_ht) || 0;
        if (params.prix_achat_ht !== undefined) updates.prix_achat = Number(params.prix_achat_ht) || 0;
        if (params.remise !== undefined) updates.remise = Number(params.remise) || 0;
        if (params.is_offert !== undefined) updates.is_offert = Boolean(params.is_offert);
        const { data, error } = await supabase.from("produits_intervention" as any).update(updates).eq("id", lineId).select("*").single();
        if (error) throw error;
        const { totalCaHt, totalTtc } = await recalcAndSyncInterventionHeader((data as any).intervention_sur_site_id);
        return { description: `Produit mis à jour (total intervention : ${totalCaHt.toFixed(2)} € HT / ${totalTtc.toFixed(2)} € TTC).`, ligne: data };
      },
    },
    {
      name: "supprimer_ligne_intervention",
      group: "Interventions",
      description: "Supprime une ligne (prestation, produit ou tâche) d'une intervention et recalcule les totaux.",
      parameters: {
        type: "object",
        properties: {
          type_ligne: { type: "string", enum: ["prestation", "produit", "tache"] },
          ligne_id: { type: "string" },
        },
        required: ["type_ligne", "ligne_id"],
      },
      execute: async (params, refMap) => {
        const lineId = resolveIdRef(params.ligne_id, refMap);
        if (!lineId) throw validationError("ligne_id est requis.");
        if (params.type_ligne === "tache") {
          const { error } = await supabase.from("intervention_taches" as any).delete().eq("id", lineId);
          if (error) throw error;
          return { description: `Tâche supprimée.` };
        }
        const table = params.type_ligne === "prestation" ? "interventions_lignes_sur_site" : "produits_intervention";
        const interCol = params.type_ligne === "prestation" ? "intervention_id" : "intervention_sur_site_id";
        const { data: row } = await supabase.from(table as any).select(interCol).eq("id", lineId).maybeSingle();
        const { error } = await supabase.from(table as any).delete().eq("id", lineId);
        if (error) throw error;
        if (row && (row as any)[interCol]) {
          await recalcAndSyncInterventionHeader((row as any)[interCol]);
        }
        return { description: `Ligne supprimée et totaux recalculés.` };
      },
    },
    {
      name: "lier_materiel_intervention",
      group: "Interventions",
      description: "Associe ou dissocie un appareil/matériel d'une intervention.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string" },
          materiel_id_ou_nom: { type: "string" },
          action: { type: "string", enum: ["lier", "delier"] },
        },
        required: ["intervention_id", "materiel_id_ou_nom", "action"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        const mat = await resolveMateriel(params.materiel_id_ou_nom, undefined, refMap);
        if (params.action === "delier") {
          const { error } = await supabase
            .from("interventions_materiels" as any)
            .delete()
            .eq("intervention_id", interId)
            .eq("materiel_id", mat.id);
          if (error) throw error;
          return { description: `Appareil dissocié de l'intervention.` };
        }
        const { error } = await supabase
          .from("interventions_materiels" as any)
          .insert([{ intervention_id: interId, materiel_id: mat.id }]);
        if (error) throw error;
        return { description: `Appareil "${mat.marque} ${mat.modele || ""}" lié à l'intervention.` };
      },
    },

    // =========================================================
    // 3. FACTURATION & ÉCHÉANCES DE PAIEMENT
    // =========================================================
    {
      name: "lister_echeances_intervention",
      group: "Paiements & Échéances",
      description: "Liste toutes les échéances de paiement (factures) d'une intervention avec dates, montants HT/TTC et statuts.",
      parameters: {
        type: "object",
        properties: { intervention_id: { type: "string" } },
        required: ["intervention_id"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        const { data, error } = await supabase
          .from("paiement_interventions" as any)
          .select("*")
          .eq("intervention_id", interId)
          .order("date_paiement", { ascending: true });
        if (error) throw error;
        return { description: `${(data || []).length} échéance(s) trouvée(s).`, echeances: data || [] };
      },
    },
    {
      name: "ajouter_echeance_paiement",
      group: "Paiements & Échéances",
      description:
        "Ajoute une nouvelle échéance de paiement à une intervention. Si la somme des échéances dépasse le total de l'intervention, utiliser plutôt 'echelonner_paiements_intervention' pour répartir le total exact.",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string" },
          date_paiement: { type: "string", description: "Date de l'échéance (YYYY-MM-DD ou ISO)." },
          montant_ttc: { type: "number", description: "Montant TTC (ou HT si sans TVA)." },
          statut: { type: "string", enum: ["en_attente", "paye"], description: "Défaut: en_attente." },
          notes: { type: "string" },
          numero_facture: { type: "string" },
          compter_date_intervention: { type: "boolean" },
        },
        required: ["intervention_id", "date_paiement", "montant_ttc"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        const { inter, totalCaHt, totalTtc, isSansTva } = await recalcAndSyncInterventionHeader(interId);
        const { data: existing, error: exErr } = await supabase
          .from("paiement_interventions" as any)
          .select("*")
          .eq("intervention_id", interId)
          .order("date_paiement", { ascending: true });
        if (exErr) throw exErr;

        const montantTtc = Math.round((Number(params.montant_ttc) || 0) * 100) / 100;
        const currentList: PaymentInstallmentLine[] = ((existing as any[]) || []).map((p) => ({
          id: p.id,
          date_paiement: p.date_paiement,
          montant_ttc: Number(p.montant_ttc) || 0,
          montant_ht: Number(p.montant_ht) || 0,
          statut: p.statut || "en_attente",
          notes: p.notes || "",
          compter_date_intervention: Boolean(p.compter_date_intervention),
          numero_facture: p.numero_facture || "",
        }));

        currentList.push({
          date_paiement: new Date(params.date_paiement).toISOString(),
          montant_ttc: montantTtc,
          montant_ht: isSansTva ? montantTtc : Math.round((montantTtc / 1.2) * 100) / 100,
          statut: params.statut || "en_attente",
          notes: params.notes || "",
          compter_date_intervention: Boolean(params.compter_date_intervention),
          numero_facture: params.numero_facture || null,
        });

        await syncInterventionPayments(interId, currentList, inter.date_du_bon, totalTtc, totalCaHt, undefined, inter.numero_facture);
        emitRadiation("intervention", interId, `Échéance ajoutée #${interId.slice(0, 8)}`, "ajouter_echeance_paiement", params);
        return {
          targetType: "intervention",
          targetId: interId,
          description: `Échéance de ${montantTtc.toFixed(2)} € ajoutée au ${params.date_paiement.slice(0, 10)}.`,
          highlight: () => router.push(`/interventions/${interId}`),
        };
      },
    },
    {
      name: "modifier_echeance_paiement",
      group: "Paiements & Échéances",
      description:
        "Modifie directement une échéance de paiement existante (notamment sa date_paiement, son montant_ttc, son statut paye/en_attente, ses notes ou compter_date_intervention).",
      parameters: {
        type: "object",
        properties: {
          echeance_id: { type: "string", description: "UUID (ou temp:...) de l'échéance dans paiement_interventions." },
          date_paiement: { type: "string", description: "Nouvelle date (YYYY-MM-DD ou ISO)." },
          montant_ttc: { type: "number" },
          statut: { type: "string", enum: ["paye", "en_attente"] },
          notes: { type: "string" },
          compter_date_intervention: { type: "boolean" },
        },
        required: ["echeance_id"],
      },
      formatConfirmation: (params) => ({
        title: `Modifier l'échéance #${String(params.echeance_id).slice(0, 8)}`,
        details: [
          ...(params.date_paiement ? [{ label: "Nouvelle date", value: params.date_paiement }] : []),
          ...(params.montant_ttc !== undefined ? [{ label: "Montant TTC", value: `${params.montant_ttc} €` }] : []),
          ...(params.statut ? [{ label: "Statut", value: params.statut }] : []),
        ],
      }),
      execute: async (params, refMap) => {
        const echId = resolveIdRef(params.echeance_id, refMap);
        if (!echId) throw validationError("echeance_id est requis.");
        const { data: existing, error: fErr } = await supabase
          .from("paiement_interventions" as any)
          .select("*, interventions_sur_site(is_sans_tva)")
          .eq("id", echId)
          .maybeSingle();
        if (fErr) throw fErr;
        if (!existing) throw validationError(`Échéance "${echId}" introuvable.`);

        const isSansTva = Boolean((existing as any).interventions_sur_site?.is_sans_tva);
        const updates: Record<string, any> = { updated_at: new Date().toISOString() };
        if (params.date_paiement !== undefined) {
          updates.date_paiement = new Date(params.date_paiement).toISOString();
        }
        if (params.montant_ttc !== undefined) {
          const ttc = Math.round((Number(params.montant_ttc) || 0) * 100) / 100;
          updates.montant_ttc = ttc;
          updates.montant_ht = isSansTva ? ttc : Math.round((ttc / 1.2) * 100) / 100;
        }
        if (params.statut !== undefined) updates.statut = params.statut;
        if (params.notes !== undefined) updates.notes = params.notes;
        if (params.compter_date_intervention !== undefined) {
          updates.compter_date_intervention = Boolean(params.compter_date_intervention);
        }

        const { data: updated, error: uErr } = await supabase
          .from("paiement_interventions" as any)
          .update(updates)
          .eq("id", echId)
          .select("*")
          .single();
        if (uErr) throw uErr;

        const interId = (updated as any).intervention_id;
        emitRadiation("intervention", interId, `Échéance modifiée #${interId.slice(0, 8)}`, "modifier_echeance_paiement", params);
        return {
          targetType: "intervention",
          targetId: interId,
          description: `Échéance mise à jour (${(updated as any).date_paiement?.slice(0, 10)} — ${(updated as any).montant_ttc} € TTC, ${(updated as any).statut}).`,
          highlight: () => router.push(`/interventions/${interId}`),
          echeance: updated,
        };
      },
    },
    {
      name: "supprimer_echeance_paiement",
      group: "Paiements & Échéances",
      description: "Supprime une échéance de paiement par son ID.",
      parameters: {
        type: "object",
        properties: { echeance_id: { type: "string" } },
        required: ["echeance_id"],
      },
      formatConfirmation: (params) => ({ title: `Supprimer l'échéance #${String(params.echeance_id).slice(0, 8)}` }),
      execute: async (params, refMap) => {
        const echId = resolveIdRef(params.echeance_id, refMap);
        const { error } = await supabase.from("paiement_interventions" as any).delete().eq("id", echId);
        if (error) throw error;
        return { description: `Échéance supprimée.` };
      },
    },
    {
      name: "echelonner_paiements_intervention",
      group: "Paiements & Échéances",
      description:
        "Remplace l'échelonnement complet d'une intervention par une liste exacte d'échéances (la somme doit correspondre au total TTC de l'intervention).",
      parameters: {
        type: "object",
        properties: {
          intervention_id: { type: "string" },
          echeances: {
            type: "array",
            description: "Liste complète des échéances.",
            items: {
              type: "object",
              properties: {
                date_paiement: { type: "string", description: "YYYY-MM-DD ou ISO." },
                montant_ttc: { type: "number" },
                statut: { type: "string", enum: ["paye", "en_attente"] },
                notes: { type: "string" },
                numero_facture: { type: "string" },
                compter_date_intervention: { type: "boolean" },
              },
              required: ["date_paiement", "montant_ttc"],
            },
          },
        },
        required: ["intervention_id", "echeances"],
      },
      execute: async (params, refMap) => {
        const interId = resolveIdRef(params.intervention_id, refMap);
        const { inter, totalCaHt, totalTtc, isSansTva } = await recalcAndSyncInterventionHeader(interId);
        const lines: PaymentInstallmentLine[] = (params.echeances || []).map((e: any) => {
          const ttc = Math.round((Number(e.montant_ttc) || 0) * 100) / 100;
          return {
            date_paiement: new Date(e.date_paiement).toISOString(),
            montant_ttc: ttc,
            montant_ht: isSansTva ? ttc : Math.round((ttc / 1.2) * 100) / 100,
            statut: e.statut || "en_attente",
            notes: e.notes || "",
            numero_facture: e.numero_facture || null,
            compter_date_intervention: Boolean(e.compter_date_intervention),
          };
        });
        await syncInterventionPayments(interId, lines, inter.date_du_bon, totalTtc, totalCaHt, undefined, inter.numero_facture);
        emitRadiation("intervention", interId, `Échelonnement #${interId.slice(0, 8)}`, "echelonner_paiements_intervention", params);
        return {
          targetType: "intervention",
          targetId: interId,
          description: `Échelonnement de l'intervention #${interId.slice(0, 8)} mis à jour (${lines.length} échéance(s)).`,
          highlight: () => router.push(`/interventions/${interId}`),
        };
      },
    },
  ];
}

