"use client";

import React, { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { formatParisDate, getParisTimeString } from "@/lib/dateUtils";
import {
  History,
  Laptop,
  FileText,
  Wrench,
  Package,
  ShieldCheck,
  Tag,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  ExternalLink,
  Loader2,
  Calendar,
} from "lucide-react";
import TechnicianRoleHint from "@/components/TechnicianRoleHint";

interface Technicien {
  id: string;
  nom: string;
  prenom: string;
  is_auto_entrepreneur?: boolean | null;
  couleur?: string | null;
}

const TECH_PALETTES: { bg: string; border: string; text: string }[] = [
  { bg: "bg-blue-900/40", border: "border-blue-700/60", text: "text-blue-200" },
  { bg: "bg-emerald-900/40", border: "border-emerald-700/60", text: "text-emerald-200" },
  { bg: "bg-purple-900/40", border: "border-purple-700/60", text: "text-purple-200" },
  { bg: "bg-amber-900/40", border: "border-amber-700/60", text: "text-amber-200" },
  { bg: "bg-rose-900/40", border: "border-rose-700/60", text: "text-rose-200" },
  { bg: "bg-cyan-900/40", border: "border-cyan-700/60", text: "text-cyan-200" },
  { bg: "bg-indigo-900/40", border: "border-indigo-700/60", text: "text-indigo-200" },
  { bg: "bg-teal-900/40", border: "border-teal-700/60", text: "text-teal-200" }
];

function getTechBadgeStyle(tech: Technicien | undefined, techniciansList: Technicien[]) {
  if (!tech) {
    return {
      className: "bg-gray-800/40 border border-gray-700/60 text-gray-400",
      style: {}
    };
  }
  if (tech.couleur) {
    return {
      className: "border font-semibold",
      style: {
        backgroundColor: `${tech.couleur}25`,
        borderColor: `${tech.couleur}60`,
        color: tech.couleur
      }
    };
  }
  const idx = techniciansList.findIndex(t => t.id === tech.id);
  const palette = TECH_PALETTES[idx >= 0 ? idx % TECH_PALETTES.length : 0];
  return {
    className: `${palette.bg} border ${palette.border} ${palette.text}`,
    style: {}
  };
}

interface ClientRecentInterventionsProps {
  clientId?: string | null;
  technicians?: Technicien[];
}

export default function ClientRecentInterventions({
  clientId,
  technicians = [],
}: ClientRecentInterventionsProps) {
  const [loading, setLoading] = useState(false);
  const [interventions, setInterventions] = useState<any[]>([]);
  const [produitsList, setProduitsList] = useState<any[]>([]);
  const [ventesAbonnementsList, setVentesAbonnementsList] = useState<any[]>([]);
  const [abonnementsList, setAbonnementsList] = useState<any[]>([]);
  const [ticketsList, setTicketsList] = useState<any[]>([]);
  const [prestasList, setPrestasList] = useState<any[]>([]);
  const [magicInterventionsList, setMagicInterventionsList] = useState<any[]>([]);
  const [tasksList, setTasksList] = useState<any[]>([]);

  useEffect(() => {
    if (!clientId) {
      setInterventions([]);
      return;
    }

    let isCancelled = false;

    const fetchRecentInterventions = async () => {
      setLoading(true);
      try {
        // 1. Fetch last 3 interventions for this client ordered by created_at DESC
        const { data: intersData, error: intersErr } = await supabase
          .from("interventions_sur_site" as any)
          .select(`
            *,
            interventions_materiels (
              materiel_id,
              materiels (
                id,
                reference,
                modele,
                marque,
                emc,
                annee,
                taille_ecran
              )
            ),
            interventions_lignes_sur_site (
              id,
              nom_prestation,
              prix_ht,
              quantite,
              is_offert,
              remise
            ),
            paiement_interventions (
              id,
              statut,
              montant_ht,
              montant_ttc,
              numero_facture
            )
          `)
          .eq("client_id", clientId)
          .order("created_at", { ascending: false })
          .limit(3);

        if (intersErr) {
          console.error("Erreur récupération interventions récentes client:", intersErr);
          if (!isCancelled) setInterventions([]);
          return;
        }

        const inters = (intersData as any[]) || [];
        if (inters.length === 0) {
          if (!isCancelled) {
            setInterventions([]);
            setLoading(false);
          }
          return;
        }

        const interIds = inters.map(i => i.id);

        // 2. Fetch linked items for these 3 interventions in parallel
        const [
          prodRes,
          venteAboRes,
          aboRes,
          tktRes,
          prestaRes,
          magicRes,
          tasksRes
        ] = await Promise.all([
          supabase.from("produits_intervention" as any).select("*").in("intervention_sur_site_id", interIds),
          supabase.from("abonnements_vente_intervention" as any).select("*").in("intervention_sur_site_id", interIds),
          supabase.from("abonnements" as any).select("*").in("intervention_id", interIds),
          supabase.from("magic_tickets" as any).select("*").in("intervention_id", interIds),
          supabase.from("inter_presta" as any).select("*").in("intervention_sur_site_id", interIds),
          supabase.from("magic_interventions" as any).select("*").in("intervention_id", interIds),
          (async () => {
            try {
              return await supabase.from("intervention_taches" as any).select("*").in("intervention_id", interIds);
            } catch {
              return { data: [] };
            }
          })()
        ]);

        if (!isCancelled) {
          setInterventions(inters);
          setProduitsList(prodRes.data || []);
          setVentesAbonnementsList(venteAboRes.data || []);
          setAbonnementsList(aboRes.data || []);
          setTicketsList(tktRes.data || []);
          setPrestasList(prestaRes.data || []);
          setMagicInterventionsList(magicRes.data || []);
          setTasksList(tasksRes.data || []);
        }
      } catch (err) {
        console.error("Erreur générale récupération dernières interventions:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchRecentInterventions();

    return () => {
      isCancelled = true;
    };
  }, [clientId]);

  if (!clientId) {
    return null;
  }

  if (loading) {
    return (
      <div className="pt-2 border-t border-[#30363d]/60 flex items-center justify-center py-4 text-xs text-[#8b949e]">
        <Loader2 className="w-4 h-4 animate-spin text-blue-400 mr-2" />
        <span>Chargement des 3 dernières interventions...</span>
      </div>
    );
  }

  if (interventions.length === 0) {
    return (
      <div className="pt-2 border-t border-[#30363d]/60 text-xs text-[#8b949e] flex items-center gap-1.5 py-1">
        <History className="w-3.5 h-3.5 text-[#8b949e]" />
        <span>Aucune intervention précédente pour ce client.</span>
      </div>
    );
  }

  return (
    <div className="pt-2 border-t border-[#30363d]/60">
      <div className="bg-[#1e293b] border-2 border-blue-400/40 rounded-xl p-3.5 space-y-3 shadow-lg shadow-black/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xs font-bold text-white uppercase tracking-wider">
            <div className="p-1.5 rounded-lg bg-blue-500/25 border border-blue-400 text-blue-300 shadow-sm">
              <History className="w-4 h-4" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
              <span className="text-white font-black tracking-wide">3 Dernières Interventions du client</span>
              <span className="text-[11px] text-blue-200/90 font-medium normal-case">
                (triées par date de création)
              </span>
            </div>
          </div>
          <span className="text-[11px] text-slate-300 font-medium hidden sm:inline-block">
            Cliquer sur une ligne pour l'ouvrir dans un nouvel onglet ↗
          </span>
        </div>

        <div className="bg-[#0f172a] border border-slate-600/70 rounded-lg overflow-x-auto shadow-inner">
          <table className="w-full text-left border-collapse table-fixed min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-600/80 text-slate-200 font-bold tracking-wider uppercase text-[10px] bg-[#1e293b]">
                <th className="w-[15%] px-2.5 py-2.5 text-slate-200">Date</th>
                <th className="w-[18%] px-2 py-2.5 text-slate-200">Appareils</th>
                <th className="w-[12%] px-2 py-2.5 text-slate-200">N° Facture</th>
                <th className="w-[17%] px-2 py-2.5 text-slate-200">Prestation</th>
                <th className="w-[16%] px-2 py-2.5 text-slate-200">Techniciens</th>
                <th className="w-[11%] px-1.5 py-2.5 text-center text-slate-200">Facture / Statut</th>
                <th className="w-[11%] px-2.5 py-2.5 text-right text-slate-200">Prix TTC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/80 text-xs">
              {interventions.map((inter) => {
                const isTermine = Boolean(inter.is_termine || inter.date_retrait);
                const dateVal = (isTermine && (inter.date_retrait || inter.date_retour_estimee))
                  ? (inter.date_retrait || inter.date_retour_estimee)
                  : (inter.date_du_bon || inter.created_at || new Date().toISOString());

              // Technicians
              const techBeneficiaire = technicians.find(t => t.id === inter.beneficiaire_id);
              const techVendeur = technicians.find(t => t.id === inter.vendeur_id);
              const techTechnicien = technicians.find(t => t.id === inter.technicien_id);
              const benefStyle = getTechBadgeStyle(techBeneficiaire, technicians);
              const vendStyle = getTechBadgeStyle(techVendeur, technicians);
              const techStyle = getTechBadgeStyle(techTechnicien, technicians);

              // Devices
              let devs: any[] = [];
              if (Array.isArray(inter.interventions_materiels) && inter.interventions_materiels.length > 0) {
                devs = inter.interventions_materiels.map((im: any) => im.materiels).filter(Boolean);
              } else if (inter.materiels) {
                devs = [inter.materiels];
              }

              // Prestations / badges
              const hasServices = (inter.interventions_lignes_sur_site && inter.interventions_lignes_sur_site.length > 0) || (Number(inter.ca_prestations_ht) !== 0);
              const hasProduits = produitsList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.ca_produits_ht) !== 0);
              const hasVentesAbos = ventesAbonnementsList.some(av => av.intervention_sur_site_id === inter.id) || (Number(inter.ca_vente_abonnements_ht) !== 0);
              const hasAntivirus = abonnementsList.some(a => a.intervention_id === inter.id) || (Number(inter.ca_antivirus_ht) !== 0);
              const hasTickets = ticketsList.some(t => t.intervention_id === inter.id) || (Number(inter.ca_tickets_ht) !== 0);
              const hasPrestas = prestasList.some(p => p.intervention_sur_site_id === inter.id) || (Number(inter.charges_prestations_ht) !== 0);
              const magicInters = magicInterventionsList.filter(m => m.intervention_id === inter.id);
              const hasMagic = magicInters.length > 0;
              const totalMagicMinutes = magicInters.reduce((acc, m) => acc + (Number(m.duree_minutes) || 0), 0);

              // Task progress
              const interTasks = tasksList.filter(t => t.intervention_id === inter.id);
              const totalTasks = interTasks.length;
              const completedTasks = interTasks.filter(t => t.statut === "termine" || t.is_completed).length;

              // Financial amounts
              const isZeroTva = !!techBeneficiaire?.is_auto_entrepreneur || !!inter.is_trsh || !!inter.is_sans_tva;
              const srvTotal = (inter.interventions_lignes_sur_site || []).reduce((acc: number, l: any) => {
                if (l.is_offert) return acc;
                const unitPrix = (Number(l.prix_ht) || 0) - (Number(l.remise) || 0);
                return acc + unitPrix * (Number(l.quantite) || 1);
              }, 0) || (Number(inter.ca_prestations_ht) || 0);

              const prdTotal = produitsList.filter(p => p.intervention_sur_site_id === inter.id).reduce((acc: number, p: any) => {
                if (p.is_offert) return acc;
                const unitPrix = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
                const lineTotal = unitPrix * (Number(p.quantite) || 1);
                return acc + (p.type_transaction === "reprise" ? -lineTotal : lineTotal);
              }, 0) || (Number(inter.ca_produits_ht) || 0);

              const venteAboTotal = ventesAbonnementsList.filter(av => av.intervention_sur_site_id === inter.id).reduce((acc: number, av: any) => {
                if (av.is_offert) return acc;
                const unitPrix = Math.max(0, (Number(av.prix_unitaire) || 0) - (Number(av.remise) || 0));
                return acc + unitPrix * (Number(av.quantite) || 1);
              }, 0) || (Number(inter.ca_vente_abonnements_ht) || 0);

              const tktTotal = ticketsList.filter(t => t.intervention_id === inter.id).reduce((acc: number, t: any) => {
                if (t.is_offert) return acc;
                const basePrice = Number(t.prix) || Number(t.minutes_achetees) || 0;
                const unitPrix = basePrice - (Number(t.remise) || 0);
                return acc + unitPrix;
              }, 0) || (Number(inter.ca_tickets_ht) || 0);

              const aboTotal = abonnementsList.filter(a => a.intervention_id === inter.id).reduce((acc: number, a: any) => {
                if (a.is_gift) return acc;
                const basePrice = Number(a.prix_client) || 0;
                const unitPrix = basePrice - (Number(a.remise) || 0);
                return acc + unitPrix;
              }, 0) || (Number(inter.ca_antivirus_ht) || 0);

              const prestaTotal = prestasList.filter(p => p.intervention_sur_site_id === inter.id).reduce((acc: number, p: any) => {
                if (p.is_offert) return acc;
                const basePrice = Number(p.prix_vente) || Number(p.cout_prestation) || 0;
                const unitPrix = basePrice - (Number(p.remise) || 0);
                return acc + unitPrix;
              }, 0) || (Number(inter.charges_prestations_ht) || 0);

              const dynamicTotalHT = srvTotal + prdTotal + venteAboTotal + tktTotal + aboTotal + prestaTotal;
              const caHT = (hasServices || hasProduits || hasVentesAbos || hasAntivirus || hasTickets || hasPrestas)
                ? dynamicTotalHT
                : (inter.total_ca_ht !== undefined && inter.total_ca_ht !== null ? Number(inter.total_ca_ht) : (Number(inter.prix) || 0));
              const displayTTC = isZeroTva ? caHT : (caHT * 1.20);
              const chargesHT = inter.total_charges_ht ? Number(inter.total_charges_ht) : 0;

              // Payments
              const payments = inter.paiement_interventions || [];
              const totalPayments = payments.length;
              const paidPaymentsCount = payments.filter((p: any) => p.statut === "paye").length;
              const isFullyPaid = totalPayments > 0 && paidPaymentsCount === totalPayments;
              const isPartiallyPaid = totalPayments > 1 && paidPaymentsCount > 0 && paidPaymentsCount < totalPayments;

              return (
                <tr
                  key={inter.id}
                  onClick={() => {
                    window.open(`/interventions/${inter.id}`, "_blank");
                  }}
                  className="hover:bg-[#1e293b]/50 transition-colors cursor-pointer group"
                  title="Ouvrir cette fiche intervention dans un nouvel onglet"
                >
                  {/* Date & Heure */}
                  <td className="px-2.5 py-2.5 font-mono overflow-hidden">
                    <div className="flex flex-col gap-0.5 items-start">
                      <span className="font-semibold text-white group-hover:text-blue-300 transition-colors whitespace-nowrap text-[11px] flex items-center gap-1">
                        <span>{formatParisDate(dateVal)}</span>
                        <ExternalLink className="w-3 h-3 text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </span>
                      <span className="text-[10px] text-[#8b949e] whitespace-nowrap">
                        à {getParisTimeString(dateVal)}
                      </span>
                      {isTermine ? (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/90 text-emerald-300 border border-emerald-600">
                          <PackageCheck className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                          <span>Fin : {formatParisDate(dateVal)}</span>
                        </span>
                      ) : inter.date_retour_estimee ? (
                        <span className="inline-flex items-center gap-1 text-[9px] font-medium px-1.5 py-0.5 rounded bg-blue-950/80 text-blue-300 border border-blue-800">
                          <Calendar className="w-2.5 h-2.5 text-blue-400 shrink-0" />
                          <span>Est. {formatParisDate(inter.date_retour_estimee)}</span>
                        </span>
                      ) : null}
                      {inter.is_urgent && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-red-950/90 text-red-400 border border-red-700 animate-pulse">
                          <AlertCircle className="w-2.5 h-2.5" /> URGENT
                        </span>
                      )}
                      {inter.chargeur && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                          <Tag className="w-2.5 h-2.5" /> + Chargeur
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Appareils */}
                  <td className="px-2 py-2.5 overflow-hidden">
                    {devs.length === 0 ? (
                      <span className="text-[#8b949e] text-[11px] font-mono">—</span>
                    ) : devs.length === 1 ? (
                      <div className="overflow-hidden">
                        <div className="font-semibold text-white group-hover:text-blue-300 font-mono text-[11px] truncate flex items-center gap-1.5 transition-colors">
                          <Laptop className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span className="truncate">{devs[0].reference || "Appareil"}</span>
                        </div>
                        {(devs[0].marque || devs[0].modele) && (
                          <div className="text-[10px] text-[#8b949e] truncate pl-5">
                            {[devs[0].marque, devs[0].modele].filter(Boolean).join(" ")}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-blue-950/60 border border-blue-800 text-blue-300 font-mono text-[11px] font-bold">
                        <Laptop className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span>{devs.length} appareils</span>
                      </div>
                    )}
                  </td>

                  {/* N° Facture */}
                  <td className="px-2 py-2.5 overflow-hidden">
                    {(() => {
                      const paymentInvoices = (inter.paiement_interventions || [])
                        .map((p: any) => p?.numero_facture)
                        .filter((n: any): n is string => Boolean(n && typeof n === "string" && n.trim() && n.trim() !== "F-"));
                      const headerInvoices = (inter.numero_facture && typeof inter.numero_facture === "string")
                        ? inter.numero_facture.split(/[\n,;]+/).map((s: string) => s.trim()).filter((s: string) => s && s !== "F-")
                        : [];
                      const allInvoices = Array.from(new Set([...paymentInvoices, ...headerInvoices]));

                      if (allInvoices.length === 0) {
                        return <span className="text-[#8b949e] text-[11px] font-mono">—</span>;
                      }

                      return (
                        <div className="flex flex-col gap-1 items-start">
                          {allInvoices.map((num, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-950/40 border border-blue-800/60 rounded-md text-blue-300 font-mono text-[11px] font-bold shadow-sm"
                            >
                              <FileText className="w-3 h-3 shrink-0" />
                              <span className="truncate">{num}</span>
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </td>

                  {/* Prestation */}
                  <td className="px-2 py-2.5 overflow-hidden">
                    <div className="flex flex-col gap-1 items-start">
                      {hasServices && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-800/60 text-cyan-300">
                          <Wrench className="w-3 h-3 shrink-0" />
                          <span>Services</span>
                        </span>
                      )}
                      {hasProduits && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-300">
                          <Package className="w-3 h-3 shrink-0" />
                          <span>Produit</span>
                        </span>
                      )}
                      {hasAntivirus && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-amber-950/60 border border-amber-800/60 text-amber-300">
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                          <span>Antivirus</span>
                        </span>
                      )}
                      {hasTickets && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-purple-950/60 border border-purple-800/60 text-purple-300">
                          <Tag className="w-3 h-3 shrink-0" />
                          <span>Tickets</span>
                        </span>
                      )}
                      {hasPrestas && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-indigo-950/60 border border-indigo-800/60 text-indigo-300">
                          <Users className="w-3 h-3 shrink-0" />
                          <span>Partenaire</span>
                        </span>
                      )}
                      {hasMagic && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-purple-950/80 border border-purple-500/80 text-purple-300" title={totalMagicMinutes > 0 ? `${totalMagicMinutes} min déduites` : "Minutes déduites"}>
                          <Clock className="w-3 h-3 text-purple-400 shrink-0" />
                          <span>Minutes déduites</span>
                        </span>
                      )}
                      {!hasServices && !hasProduits && !hasAntivirus && !hasTickets && !hasPrestas && !hasMagic && (
                        <span className="text-[10px] text-[#8b949e] italic">—</span>
                      )}

                      {totalTasks > 0 && (
                        <div className="flex items-center gap-1 text-[9px] text-[#8b949e]">
                          <span className={`px-1.5 py-0.2 rounded font-mono font-bold ${completedTasks === totalTasks ? "bg-emerald-950/60 text-emerald-300 border border-emerald-700/60" : "bg-[#21262d] text-gray-300"}`}>
                            {completedTasks}/{totalTasks}
                          </span>
                          {completedTasks === totalTasks && (
                            <span className="text-emerald-400 font-bold flex items-center gap-0.5">
                              <PackageCheck className="w-2.5 h-2.5" /> Fin
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Techniciens */}
                  <td className="px-2 py-2.5 overflow-hidden">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1 text-[10px]">
                        <TechnicianRoleHint role="beneficiaire">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-800/80 text-emerald-300 font-mono uppercase text-[9px] font-bold shrink-0">
                            <span className="hidden xl:inline">BÉNEF</span>
                            <span className="inline xl:hidden">B</span>
                          </span>
                        </TechnicianRoleHint>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${benefStyle.className}`}
                          style={benefStyle.style}
                        >
                          {techBeneficiaire ? (techBeneficiaire.prenom || techBeneficiaire.nom) : "Non assigné"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px]">
                        <TechnicianRoleHint role="vendeur">
                          <span className="px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-800/80 text-purple-300 font-mono uppercase text-[9px] font-bold shrink-0">
                            <span className="hidden xl:inline">VEND</span>
                            <span className="inline xl:hidden">V</span>
                          </span>
                        </TechnicianRoleHint>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${vendStyle.className}`}
                          style={vendStyle.style}
                        >
                          {techVendeur ? (techVendeur.prenom || techVendeur.nom) : "Non assigné"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px]">
                        <TechnicianRoleHint role="technicien">
                          <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 font-mono uppercase text-[9px] font-bold shrink-0">
                            <span className="hidden xl:inline">TECH</span>
                            <span className="inline xl:hidden">T</span>
                          </span>
                        </TechnicianRoleHint>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] truncate max-w-[95px] xl:max-w-[110px] ${techStyle.className}`}
                          style={techStyle.style}
                        >
                          {techTechnicien ? (techTechnicien.prenom || techTechnicien.nom) : "Non assigné"}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Paiement / Statut */}
                  <td className="px-1.5 py-2.5 text-center overflow-hidden">
                    <div className="flex flex-col items-center gap-1">
                      {totalPayments <= 1 ? (
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 uppercase tracking-wider ${isFullyPaid
                            ? "bg-emerald-950/40 text-emerald-400 border border-emerald-800/80"
                            : "bg-rose-950/40 text-rose-400 border border-rose-800/80"
                          }`}
                        >
                          {isFullyPaid ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span>PAYÉ</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                              <span>NON PAYÉ</span>
                            </>
                          )}
                        </span>
                      ) : (
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 uppercase tracking-wider border ${isFullyPaid
                            ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/80"
                            : isPartiallyPaid
                              ? "bg-amber-950/40 text-amber-300 border-amber-800/80"
                              : "bg-rose-950/40 text-rose-400 border-rose-800/80"
                          }`}
                        >
                          {isFullyPaid ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : isPartiallyPaid ? (
                            <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                          )}
                          <span>{paidPaymentsCount}/{totalPayments}</span>
                        </span>
                      )}

                      {/* Statut En cours / Terminé */}
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 uppercase tracking-wider ${isTermine
                          ? "bg-emerald-950/40 text-emerald-400 border border-emerald-800/80"
                          : "bg-[#21262d] text-[#8b949e] border border-[#30363d]"
                        }`}
                      >
                        {isTermine ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>TERMINÉ</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                            <span>EN COURS</span>
                          </>
                        )}
                      </span>

                      {inter.is_trsh && (
                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-purple-950/80 text-purple-300 border border-purple-800 uppercase tracking-wider">
                          TRSH
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Prix TTC */}
                  <td className="px-2.5 py-2.5 text-right overflow-hidden">
                    <div className={`font-mono font-bold text-xs truncate ${displayTTC < 0 ? "text-rose-400 font-black" : "text-emerald-400"}`}>
                      {displayTTC.toFixed(2)} € TTC
                    </div>
                    <div className={`font-mono text-[10px] truncate ${caHT < 0 ? "text-rose-400/90 font-bold" : "text-[#8b949e]"}`}>
                      CA HT: {caHT.toFixed(2)}€
                    </div>
                    {chargesHT > 0 && (
                      <div className="font-mono text-[10px] text-rose-400 truncate">
                        Charges: {chargesHT.toFixed(2)}€
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
