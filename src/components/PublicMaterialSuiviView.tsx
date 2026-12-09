"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Laptop,
  CheckCircle2,
  Clock,
  Wrench,
  Sparkles,
  Calendar,
  CreditCard,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Shield,
  Layers,
  ArrowRight,
  Info,
  PackageCheck,
  CheckCircle
} from "lucide-react";
import { formatParisDate, formatParisDateTime } from "@/lib/dateUtils";

interface PublicMaterialSuiviProps {
  material: {
    id: string;
    reference?: string | null;
    marque?: string | null;
    annee?: string | null;
    taille_ecran?: string | null;
    modele?: string | null;
    emc?: string | null;
    type?: string | null;
    notes?: string | null;
  };
  clientName?: string | null;
  interventions: any[];
}

export default function PublicMaterialSuiviView({
  material,
  clientName,
  interventions
}: PublicMaterialSuiviProps) {
  // Sort interventions by date descending (latest first)
  const sortedInterventions = useMemo(() => {
    return [...interventions].sort((a, b) => {
      const dateA = new Date(a.date_du_bon || a.created_at || 0).getTime();
      const dateB = new Date(b.date_du_bon || b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [interventions]);

  const activeIntervention = useMemo(() => {
    // Look for intervention not fully finished or with remaining tasks
    return sortedInterventions.find(inter => {
      const allTasks = inter.intervention_taches || [];
      if (allTasks.length > 0) {
        const hasUncompletedTasks = allTasks.some((t: any) => !t.is_completed);
        return hasUncompletedTasks;
      }
      if (inter.date_retrait) return false;
      return false;
    }) || null;
  }, [sortedInterventions]);

  const isAllCompleted = !activeIntervention;
  const latestIntervention = sortedInterventions[0] || null;

  // Filter out the currently displayed top intervention to avoid any duplicate in the history list below
  const displayedTopInterventionId = isAllCompleted ? latestIntervention?.id : activeIntervention?.id;
  const pastInterventions = useMemo(() => {
    if (!displayedTopInterventionId) return [];
    return sortedInterventions.filter(i => i.id !== displayedTopInterventionId);
  }, [sortedInterventions, displayedTopInterventionId]);

  // Accordion open states for past interventions
  const [openAccordionIds, setOpenAccordionIds] = useState<Record<string, boolean>>({});

  const toggleAccordion = (id: string) => {
    setOpenAccordionIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Canvas confetti animation on completion
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isAllCompleted) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    // Generate confetti particles
    const confettiColors = ["#38bdf8", "#818cf8", "#c084fc", "#34d399", "#f59e0b", "#f43f5e", "#fbbf24"];
    const particles = Array.from({ length: 90 }).map(() => ({
      x: Math.random() * width,
      y: Math.random() * height - height,
      size: Math.random() * 8 + 4,
      color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 8,
      speedX: (Math.random() - 0.5) * 4,
      speedY: Math.random() * 3 + 2.5,
      opacity: Math.random() * 0.7 + 0.3
    }));

    let startTime = Date.now();

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      const elapsed = (Date.now() - startTime) / 1000;
      // Fade out smoothly after 6 seconds
      const globalAlpha = Math.max(0, 1 - (elapsed - 4) / 2);

      if (globalAlpha > 0) {
        particles.forEach(p => {
          p.x += p.speedX;
          p.y += p.speedY;
          p.rotation += p.rotationSpeed;

          if (p.y > height) {
            p.y = -20;
            p.x = Math.random() * width;
          }

          ctx.save();
          ctx.globalAlpha = p.opacity * globalAlpha;
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          ctx.restore();
        });

        animationFrameId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
    };
  }, [isAllCompleted]);

  // Compute Active Intervention Progress & Financials
  const activeStats = useMemo(() => {
    if (!activeIntervention) return null;

    const allTasks: any[] = activeIntervention.intervention_taches || [];
    const completedTasks = allTasks.filter(t => t.is_completed).length;
    const totalTasks = allTasks.length;

    const taskPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 15;

    // Time percentage calculation
    let timePercentage = 50;
    const dateDepot = activeIntervention.date_du_bon ? new Date(activeIntervention.date_du_bon).getTime() : null;
    const dateFinEstimee = activeIntervention.date_retour_estimee ? new Date(activeIntervention.date_retour_estimee).getTime() : null;
    const now = Date.now();

    if (dateDepot && dateFinEstimee && dateFinEstimee > dateDepot) {
      const elapsed = Math.max(0, now - dateDepot);
      const totalDuration = dateFinEstimee - dateDepot;
      timePercentage = Math.min(100, Math.max(5, Math.round((elapsed / totalDuration) * 100)));
    } else {
      timePercentage = taskPercentage;
    }

    // Conservative percentage: minimum between tasks and time progress
    const finalPercentage = totalTasks > 0 
      ? Math.min(taskPercentage, timePercentage)
      : Math.min(timePercentage, 40);

    // Payments & Total
    const payments = activeIntervention.paiements_interventions || [];
    const totalPaid = payments
      .filter((p: any) => p.is_paye)
      .reduce((sum: number, p: any) => sum + (Number(p.montant) || 0), 0);

    const isSansTva = Boolean(activeIntervention.is_sans_tva);
    const totalTTC = isSansTva
      ? Number(activeIntervention.total_ht || 0)
      : Number(activeIntervention.total_ttc || 0) || (Number(activeIntervention.total_ht || 0) * 1.20);

    const remainingDue = Math.max(0, Math.round((totalTTC - totalPaid) * 100) / 100);
    const isFullyPaid = remainingDue <= 0.01 && (totalTTC > 0 || payments.length > 0);

    return {
      taskPercentage,
      timePercentage,
      finalPercentage,
      completedTasks,
      totalTasks,
      allTasks,
      dateDepot: activeIntervention.date_du_bon,
      dateFinEstimee: activeIntervention.date_retour_estimee,
      totalTTC,
      totalPaid,
      remainingDue,
      isFullyPaid,
      prestations: activeIntervention.interventions_elements || activeIntervention.prestations || [],
      notes: activeIntervention.diagnostic_inft || activeIntervention.prediagnostic_client || activeIntervention.notes
    };
  }, [activeIntervention]);

  return (
    <div className="relative min-h-screen bg-[#0a0d12] text-[#c9d1d9] flex flex-col items-center justify-start p-4 sm:p-6 md:p-10 font-sans selection:bg-blue-600/30 overflow-x-hidden">
      {/* Confetti Canvas for Completed State */}
      {isAllCompleted && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 pointer-events-none z-50 w-full h-full"
        />
      )}

      {/* Decorative Background Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-80 bg-blue-600/10 blur-[130px] pointer-events-none rounded-full" />
      {isAllCompleted && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-full max-w-2xl h-72 bg-emerald-500/15 blur-[120px] pointer-events-none rounded-full" />
      )}

      {/* Main Container */}
      <div className="w-full max-w-3xl space-y-6 relative z-10">
        
        {/* Brand Header */}
        <header className="text-center space-y-2 pb-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#161b22] border border-[#30363d] shadow-inner text-xs font-semibold text-blue-400 mb-1">
            <Shield className="w-3.5 h-3.5 text-blue-400" />
            <span>Portail Suivi Client Informatyt</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Suivi de votre Appareil
          </h1>
          <p className="text-xs sm:text-sm text-[#8b949e] max-w-md mx-auto">
            Consultez en temps réel l'état d'avancement de vos réparations et l'historique complet de votre équipement.
          </p>
        </header>

        {/* Device Identity Badge Card */}
        <div className="p-4 sm:p-5 bg-[#161b22]/90 border border-[#30363d] rounded-2xl shadow-xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 w-full sm:w-auto">
            <div className="p-3 bg-blue-950/60 border border-blue-800/60 rounded-xl text-blue-400 shrink-0 shadow-sm">
              <Laptop className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                {material.marque || "Appareil"}
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                {[material.annee ? `(${material.annee})` : null, material.taille_ecran ? `${material.taille_ecran}` : null, material.modele, material.emc ? `EMC ${material.emc}` : null].filter(Boolean).join(" ") || material.modele || material.reference || "Équipement Informatique"}
              </h2>
              {material.reference && (
                <span className="text-[11px] font-mono text-[#8b949e] block">
                  Réf : {material.reference}
                </span>
              )}
            </div>
          </div>

          {clientName && (
            <div className="w-full sm:w-auto sm:text-right border-t sm:border-t-0 border-[#30363d]/60 pt-2 sm:pt-0">
              <span className="text-[11px] text-[#8b949e] block">Propriétaire</span>
              <span className="text-xs font-semibold text-gray-200">
                {clientName}
              </span>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* CASE 1: ACTIVE INTERVENTION IN PROGRESS                                    */}
        {/* ========================================================================= */}
        {activeIntervention && activeStats && (
          <section className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {/* Status Hero Card */}
            <div className="p-6 sm:p-7 bg-gradient-to-b from-[#161b22] to-[#0d1117] border border-blue-500/40 rounded-3xl shadow-2xl shadow-blue-950/20 space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

              {/* Status Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <span className="w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center animate-ping absolute inset-0 opacity-75" />
                    <span className="w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center relative">
                      <Wrench className="w-2.5 h-2.5 text-white" />
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Pris en charge par Informatyt
                    </h3>
                    <p className="text-xs text-blue-300 font-medium">
                      Intervention en cours dans nos ateliers
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1 bg-blue-950/80 border border-blue-700/60 text-blue-300 text-xs font-bold rounded-full">
                  Avancement : {activeStats.finalPercentage}%
                </span>
              </div>

              {/* Dynamic Progress Bar */}
              <div className="space-y-2">
                <div className="w-full bg-[#0d1117] border border-[#30363d] h-3.5 rounded-full overflow-hidden p-0.5 shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500 rounded-full transition-all duration-700 relative"
                    style={{ width: `${Math.max(5, activeStats.finalPercentage)}%` }}
                  >
                    <div className="absolute inset-0 bg-white/20 animate-pulse rounded-full" />
                  </div>
                </div>
                <div className="flex justify-between items-center text-[11px] text-[#8b949e]">
                  <span>Diagnostic & Réception</span>
                  <span>Opérations techniques</span>
                  <span>Contrôle qualité & Restitution</span>
                </div>
              </div>

              {/* Dates & Timeline Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="p-3.5 bg-[#0d1117] border border-[#30363d]/80 rounded-xl flex items-center gap-3">
                  <div className="p-2 bg-gray-800/80 rounded-lg text-gray-300 shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8b949e] block">
                      Date de dépôt
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {activeStats.dateDepot ? formatParisDateTime(activeStats.dateDepot) : "Date non précisée"}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#0d1117] border border-blue-900/40 rounded-xl flex items-center gap-3">
                  <div className="p-2 bg-blue-950/80 border border-blue-800/60 rounded-lg text-blue-400 shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-blue-400 block">
                      Fin estimée / Retrait
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {activeStats.dateFinEstimee ? formatParisDate(activeStats.dateFinEstimee) : "Estimation en cours"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tasks Progress (if any) */}
              {activeStats.totalTasks > 0 && (
                <div className="p-4 bg-[#0d1117]/80 border border-[#30363d]/60 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4 text-emerald-400" />
                      <span>Progression des tâches d'atelier</span>
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      {activeStats.completedTasks} / {activeStats.totalTasks} validées
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {activeStats.allTasks.map((t: any, idx: number) => (
                      <div
                        key={idx}
                        className={`flex items-center gap-2.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${
                          t.is_completed
                            ? "bg-emerald-950/20 border-emerald-800/40 text-emerald-300"
                            : "bg-[#161b22]/40 border-[#30363d]/40 text-[#8b949e]"
                        }`}
                      >
                        {t.is_completed ? (
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#8b949e] shrink-0" />
                        )}
                        <span className={t.is_completed ? "line-through opacity-80" : ""}>
                          {t.nom}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Financial & Payment Status */}
              <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className={`p-2.5 rounded-xl border shrink-0 ${
                    activeStats.isFullyPaid
                      ? "bg-emerald-950/60 border-emerald-800 text-emerald-400"
                      : "bg-amber-950/60 border-amber-800 text-amber-400"
                  }`}>
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8b949e] block">
                      Règlement de l'intervention
                    </span>
                    <span className={`text-xs font-bold ${
                      activeStats.isFullyPaid ? "text-emerald-400" : "text-amber-400"
                    }`}>
                      {activeStats.isFullyPaid ? "Intégralement Payé" : "Solde en attente"}
                    </span>
                  </div>
                </div>

                <div className="w-full sm:w-auto text-right border-t sm:border-t-0 border-[#30363d]/60 pt-2 sm:pt-0">
                  {activeStats.isFullyPaid ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-950/80 border border-emerald-800 text-emerald-300 font-bold text-xs rounded-full">
                      <Check className="w-3.5 h-3.5" /> Réglé ({activeStats.totalTTC.toFixed(2)} €)
                    </span>
                  ) : (
                    <div>
                      <span className="text-[10px] text-[#8b949e] block">Reste à payer au retrait</span>
                      <span className="text-base font-extrabold text-amber-400 font-mono">
                        {activeStats.remainingDue.toFixed(2)} € TTC
                      </span>
                    </div>
                  )}
                </div>
              </div>

            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* CASE 2: ALL INTERVENTIONS COMPLETED                                        */}
        {/* ========================================================================= */}
        {isAllCompleted && (
          <section className="space-y-6 animate-in fade-in zoom-in-95 duration-500">
            {/* Celebration Hero Box */}
            <div className="p-7 sm:p-9 bg-gradient-to-b from-[#161b22] via-[#121720] to-[#0d1117] border border-emerald-500/50 rounded-3xl shadow-2xl shadow-emerald-950/30 text-center space-y-4 relative overflow-hidden">
              <div className="w-16 h-16 rounded-2xl bg-emerald-950/80 border border-emerald-600/70 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-950/50">
                <CheckCircle2 className="w-9 h-9 animate-bounce" />
              </div>

              <div className="space-y-1.5">
                <span className="px-3 py-1 bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-xs font-bold rounded-full inline-block">
                  ✨ Appareil Prêt & Opérationnel
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Merci d'avoir choisi Informatyt !
                </h3>
                <p className="text-xs sm:text-sm text-[#8b949e] max-w-lg mx-auto leading-relaxed">
                  Toutes les interventions et contrôles techniques sur votre équipement ont été réalisés avec succès. Votre appareil est prêt à être récupéré.
                </p>
              </div>
            </div>

            {/* Latest Intervention Summary Card */}
            {latestIntervention && (() => {
              const items = [
                ...(latestIntervention.interventions_lignes_sur_site || latestIntervention.prestations || []).map((p: any) => ({
                  type: "prestation",
                  nom: p.nom_prestation || p.nom || "Prestation de service",
                  prix_ht: Number(p.prix_ht) || 0,
                  quantite: Number(p.quantite) || 1,
                  is_offert: !!p.is_offert,
                  description: p.description || null
                })),
                ...(latestIntervention.produits || latestIntervention.produits_intervention || []).map((pr: any) => ({
                  type: "produit",
                  nom: pr.nom_produit || pr.nom || "Pièce / Appareil",
                  prix_ht: Number(pr.prix_unitaire ?? pr.prix_ht) || 0,
                  quantite: Number(pr.quantite) || 1,
                  is_offert: !!pr.is_offert,
                  description: pr.description || null
                }))
              ];

              const tasks = latestIntervention.intervention_taches || [];
              const totalHT = Number(latestIntervention.total_ht ?? latestIntervention.total_ca_ht ?? 0);
              const totalTTC = Number(latestIntervention.total_ttc ?? (latestIntervention.is_sans_tva ? totalHT : totalHT * 1.2));

              return (
                <div className="p-6 bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl space-y-5 text-left">
                  <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3 flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-950/60 border border-blue-800/60 rounded-xl text-blue-400">
                        <Wrench className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-white text-sm sm:text-base">
                          Dernière intervention réalisée
                        </h4>
                        <span className="text-xs text-[#8b949e]">
                          {latestIntervention.date_du_bon ? formatParisDate(latestIntervention.date_du_bon) : "Date non précisée"}
                        </span>
                      </div>
                    </div>

                    <span className="px-3 py-1 bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs font-bold rounded-full flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Terminée & Validée</span>
                    </span>
                  </div>

                  {/* Prestations & Pieces List */}
                  <div className="space-y-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#8b949e] block">
                      Prestations & Pièces installées ({items.length})
                    </span>

                    {items.length > 0 ? (
                      <div className="space-y-2">
                        {items.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3 bg-[#0d1117] border border-[#30363d]/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-start gap-2.5">
                              <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                                item.type === "prestation"
                                  ? "bg-blue-950/80 text-blue-400 border border-blue-800/60"
                                  : "bg-emerald-950/80 text-emerald-400 border border-emerald-800/60"
                              }`}>
                                <Wrench className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <span className="text-xs font-semibold text-gray-100 block">
                                  {item.nom}
                                  {item.quantite > 1 && (
                                    <span className="text-[#8b949e] font-normal ml-1.5">
                                      (x{item.quantite})
                                    </span>
                                  )}
                                </span>
                                {item.description && (
                                  <p className="text-[11px] text-[#8b949e] mt-0.5 line-clamp-2">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              {item.is_offert ? (
                                <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded text-[10px] font-bold">
                                  Offert
                                </span>
                              ) : (
                                <span className="text-xs font-mono font-bold text-gray-200">
                                  {(item.prix_ht * item.quantite).toFixed(2)} € HT
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#8b949e] italic p-3 bg-[#0d1117] rounded-xl border border-[#30363d]/60">
                        Intervention technique complète et contrôle de l'appareil.
                      </p>
                    )}
                  </div>

                  {/* Total & Price Box */}
                  <div className="p-4 bg-gradient-to-r from-[#0d1117] to-[#121720] border border-blue-500/30 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#8b949e] block">Montant Total de l'intervention</span>
                      <span className="text-[11px] text-gray-400 font-mono">
                        {totalHT.toFixed(2)} € HT {latestIntervention.is_sans_tva ? "(Sans TVA)" : "+ TVA (20%)"}
                      </span>
                    </div>
                    <span className="text-lg sm:text-xl font-extrabold text-emerald-400 font-mono">
                      {totalTTC.toFixed(2)} € TTC
                    </span>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* ========================================================================= */}
        {/* PAST INTERVENTIONS HISTORY ACCORDION (EXCLUDING THE CURRENTLY DISPLAYED TOP ONE) */}
        {/* ========================================================================= */}
        {pastInterventions.length > 0 && (
          <section className="space-y-3 pt-6">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#8b949e] flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-400" />
                <span>Historique des interventions précédentes ({pastInterventions.length})</span>
              </h4>
              <span className="text-[11px] text-[#8b949e]">
                Cliquez pour déplier le détail
              </span>
            </div>

            <div className="space-y-3">
              {pastInterventions.map((inter, idx) => {
                const isOpen = !!openAccordionIds[inter.id || idx.toString()];
                const items = [
                  ...(inter.interventions_lignes_sur_site || inter.prestations || []).map((p: any) => ({
                    type: "prestation",
                    nom: p.nom_prestation || p.nom || "Prestation de service",
                    prix_ht: Number(p.prix_ht) || 0,
                    quantite: Number(p.quantite) || 1,
                    is_offert: !!p.is_offert,
                    description: p.description || null
                  })),
                  ...(inter.produits || inter.produits_intervention || []).map((pr: any) => ({
                    type: "produit",
                    nom: pr.nom_produit || pr.nom || "Pièce / Appareil",
                    prix_ht: Number(pr.prix_unitaire ?? pr.prix_ht) || 0,
                    quantite: Number(pr.quantite) || 1,
                    is_offert: !!pr.is_offert,
                    description: pr.description || null
                  }))
                ];

                const totalHT = Number(inter.total_ht ?? inter.total_ca_ht ?? 0);
                const totalTTC = Number(inter.total_ttc ?? (inter.is_sans_tva ? totalHT : totalHT * 1.2));

                return (
                  <div
                    key={inter.id || idx}
                    className="bg-[#161b22] border border-[#30363d] rounded-2xl overflow-hidden shadow-sm transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => toggleAccordion(inter.id || idx.toString())}
                      className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#21262d]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl border shrink-0 bg-emerald-950/50 border-emerald-800 text-emerald-400">
                          <Wrench className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-white text-xs sm:text-sm block">
                            Intervention du {inter.date_du_bon ? formatParisDate(inter.date_du_bon) : (inter.created_at ? formatParisDate(inter.created_at) : "Date inconnue")}
                          </span>
                          <span className="text-[11px] text-[#8b949e]">
                            {items.length} prestation(s) / pièce(s)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                          {totalTTC.toFixed(2)} € TTC
                        </span>
                        <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full border bg-emerald-950/80 border-emerald-800 text-emerald-300">
                          Terminée
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#8b949e]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#8b949e]" />
                        )}
                      </div>
                    </button>

                    {/* Accordion Content */}
                    {isOpen && (
                      <div className="p-4 bg-[#0d1117] border-t border-[#30363d] space-y-4 animate-in fade-in duration-200">
                        {/* Prestations & Pièces */}
                        {items.length > 0 && (
                          <div className="space-y-2">
                            <span className="text-[10px] uppercase font-bold text-[#8b949e] block">
                              Détail des prestations & pièces
                            </span>
                            <div className="space-y-1.5">
                              {items.map((item, elIdx) => (
                                <div
                                  key={elIdx}
                                  className="flex items-center justify-between p-2.5 bg-[#161b22] border border-[#30363d]/60 rounded-xl text-xs"
                                >
                                  <div>
                                    <span className="text-gray-200 font-medium">{item.nom}</span>
                                    {item.quantite > 1 && (
                                      <span className="text-[#8b949e] ml-1">(x{item.quantite})</span>
                                    )}
                                  </div>
                                  <div>
                                    {item.is_offert ? (
                                      <span className="text-[10px] text-emerald-400 font-bold">Offert</span>
                                    ) : (
                                      <span className="font-mono text-gray-300 font-bold">
                                        {(item.prix_ht * item.quantite).toFixed(2)} € HT
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Financial summary for this intervention */}
                        <div className="p-3 bg-[#161b22] border border-[#30363d]/60 rounded-xl flex items-center justify-between text-xs">
                          <span className="text-gray-400">Total intervention</span>
                          <span className="font-bold text-emerald-400 font-mono">
                            {totalHT.toFixed(2)} € HT • {totalTTC.toFixed(2)} € TTC
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Footer info */}
        <footer className="text-center pt-8 pb-4 text-xs text-[#8b949e] space-y-1">
          <p className="font-semibold text-gray-400">Informatyt Solutions Informatiques</p>
          <p className="text-[11px]">Pour toute question, contactez votre conseiller ou technicien référent.</p>
        </footer>

      </div>
    </div>
  );
}
