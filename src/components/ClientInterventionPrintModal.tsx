"use client";

import React, { useState, useEffect, useMemo } from "react";
import QRCode from "qrcode";
import {
  Printer,
  X,
  MapPin,
  Check,
  Smartphone,
  Eye,
  FileText,
  Loader2,
  ChevronRight,
  ArrowLeft
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { calculateDaysRemaining, calculateMonthsRemaining } from "@/components/BDFCalendarModal";

export type PointDeVenteType = "Ascain" | "Saint-Jean-de-Luz";

export interface ClientInterventionPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  intervention: any;
  client?: any | null;
  materiel?: any | null;
  prestations?: any[];
  produits?: any[];
  tickets?: any[];
  abonnements?: any[];
  partenaires?: any[];
  defaultPointDeVente?: PointDeVenteType | string | null;
  initialStep?: "choice" | "a4";
  onPrintThermalLabel?: () => void;
}

export default function ClientInterventionPrintModal({
  isOpen,
  onClose,
  intervention,
  client: propClient,
  materiel: propMateriel,
  prestations: propPrestations,
  produits: propProduits,
  tickets: propTickets,
  abonnements: propAbonnements,
  partenaires: propPartenaires,
  defaultPointDeVente,
  initialStep,
  onPrintThermalLabel
}: ClientInterventionPrintModalProps) {
  // Step state: "choice" (pick between A4 and Thermal) or "a4" (configure A4 and print)
  const [step, setStep] = useState<"choice" | "a4">("choice");

  // Determine initial POS
  const initialPos: PointDeVenteType = useMemo(() => {
    const raw = (defaultPointDeVente || intervention?.point_de_vente?.nom || intervention?.point_de_vente_nom || "").toLowerCase();
    if (raw.includes("luz") || raw.includes("jean")) return "Saint-Jean-de-Luz";
    return "Ascain";
  }, [defaultPointDeVente, intervention]);

  const [selectedPos, setSelectedPos] = useState<PointDeVenteType>(initialPos);
  const [materialQrDataUrl, setMaterialQrDataUrl] = useState<string>("");
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(true);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  // Dynamic lines loaded from DB if not provided via props
  const [loadedPrestas, setLoadedPrestas] = useState<any[]>(propPrestations || []);
  const [loadedProds, setLoadedProds] = useState<any[]>(propProduits || []);
  const [loadedVenteAbos, setLoadedVenteAbos] = useState<any[]>([]);
  const [loadedTickets, setLoadedTickets] = useState<any[]>(propTickets || []);
  const [loadedAbos, setLoadedAbos] = useState<any[]>(propAbonnements || []);
  const [loadedPartenaires, setLoadedPartenaires] = useState<any[]>(propPartenaires || []);
  const [loadedMaterial, setLoadedMaterial] = useState<any>(propMateriel || null);
  const [loadedClient, setLoadedClient] = useState<any>(propClient || null);

  // Track open state transition to prevent resetting step on parent re-renders
  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setStep(initialStep || (onPrintThermalLabel ? "choice" : "a4"));
      setSelectedPos(initialPos);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialStep, initialPos, onPrintThermalLabel]);

  useEffect(() => {
    if (propPrestations && propPrestations.length > 0) {
      setLoadedPrestas(propPrestations);
    }
    if (propProduits && propProduits.length > 0) {
      setLoadedProds(propProduits);
    }
    if (propTickets && propTickets.length > 0) {
      setLoadedTickets(propTickets);
    }
    if (propAbonnements && propAbonnements.length > 0) {
      setLoadedAbos(propAbonnements.map((a: any) => ({
        ...a,
        date_end: a.date_end || a.packs?.date_end
      })));
    }
    if (propPartenaires && propPartenaires.length > 0) {
      setLoadedPartenaires(propPartenaires);
    }
    if (propMateriel) {
      setLoadedMaterial(propMateriel);
    }
    if (propClient) {
      setLoadedClient(propClient);
    }
  }, [propPrestations, propProduits, propTickets, propAbonnements, propPartenaires, propMateriel, propClient]);

  // Fetch missing details from DB if needed
  useEffect(() => {
    if (!isOpen || !intervention?.id) return;

    let isMounted = true;
    const fetchLines = async () => {
      try {
        const needsPrestas = !propPrestations || propPrestations.length === 0;
        const needsProds = !propProduits || propProduits.length === 0;
        const needsTickets = !propTickets || propTickets.length === 0;
        const needsAbos = !propAbonnements || propAbonnements.length === 0 || propAbonnements.some((a: any) => !a.date_end && !a.packs?.date_end);
        const needsPartenaires = !propPartenaires || propPartenaires.length === 0;
        const needsMat = !propMateriel;
        const needsClient = !propClient;

        const [prestasRes, prodsRes, venteAbosRes, ticketsRes, abosRes, partenairesRes, matRes, clientRes] = (await Promise.all([
          needsPrestas
            ? Promise.resolve(supabase.from("interventions_lignes_sur_site" as any).select("*").eq("intervention_id", intervention.id))
            : Promise.resolve({ data: propPrestations }),
          needsProds
            ? Promise.resolve(supabase.from("produits_intervention" as any).select("*").eq("intervention_sur_site_id", intervention.id))
            : Promise.resolve({ data: propProduits }),
          Promise.resolve(supabase.from("abonnements_vente_intervention" as any).select("*").eq("intervention_sur_site_id", intervention.id)),
          needsTickets
            ? Promise.resolve(supabase.from("magic_tickets" as any).select("*").eq("intervention_id", intervention.id))
            : Promise.resolve({ data: propTickets }),
          needsAbos
            ? Promise.resolve(supabase.from("abonnements" as any).select("*, packs(*)").eq("intervention_id", intervention.id))
            : Promise.resolve({ data: propAbonnements }),
          needsPartenaires
            ? Promise.resolve(supabase.from("inter_presta" as any).select("*, prestataire(*)").eq("intervention_sur_site_id", intervention.id))
            : Promise.resolve({ data: propPartenaires }),
          needsMat
            ? Promise.resolve(supabase.from("interventions_materiels" as any).select("materiels(*)").eq("intervention_id", intervention.id))
            : Promise.resolve({ data: null }),
          (needsClient && intervention.client_id)
            ? Promise.resolve(supabase.from("clients" as any).select("*").eq("id", intervention.client_id).single())
            : Promise.resolve({ data: propClient })
        ])) as any[];

        if (!isMounted) return;

        if (needsPrestas && prestasRes?.data) {
          setLoadedPrestas(prestasRes.data);
        }
        if (needsProds && prodsRes?.data) {
          setLoadedProds(prodsRes.data);
        }
        if (venteAbosRes?.data) {
          setLoadedVenteAbos(venteAbosRes.data);
        }
        if (needsTickets && ticketsRes?.data) {
          setLoadedTickets(ticketsRes.data);
        }
        if (needsAbos && abosRes?.data) {
          const mappedAbos = abosRes.data.map((a: any) => ({
            ...a,
            date_end: a.date_end || a.packs?.date_end,
            pack_nom: a.packs?.nom || a.pack_nom || "",
            nom_abonnement: a.nom_abonnement || a.packs?.nom || "AntiVirus BDF"
          }));
          setLoadedAbos(mappedAbos);
        }
        if (needsPartenaires && partenairesRes?.data) {
          setLoadedPartenaires(partenairesRes.data);
        }
        if (needsMat && matRes?.data && matRes.data.length > 0) {
          const firstMat = matRes.data[0]?.materiels;
          if (firstMat) setLoadedMaterial(firstMat);
        }
        if (needsClient && clientRes?.data) {
          setLoadedClient(clientRes.data);
        }
      } catch (err) {
        console.error("Error fetching intervention details for print:", err);
      }
    };

    fetchLines();

    return () => {
      isMounted = false;
    };
  }, [isOpen, intervention?.id, propPrestations, propProduits, propTickets, propAbonnements, propPartenaires, propMateriel, propClient]);

  // Generate QR Code for linked Material
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const generateQr = async () => {
      try {
        setIsGeneratingQr(true);
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const targetUrl = loadedMaterial?.id
          ? `${origin}/materiel/${loadedMaterial.id}`
          : `${origin}/interventions/${intervention?.id || ""}`;

        const dataUrl = await QRCode.toDataURL(targetUrl, {
          width: 380,
          margin: 1,
          color: {
            dark: "#000000",
            light: "#ffffff"
          },
          errorCorrectionLevel: "M"
        });

        if (isMounted) {
          setMaterialQrDataUrl(dataUrl);
        }
      } catch (err) {
        console.error("Error generating Material QR Code:", err);
      } finally {
        if (isMounted) setIsGeneratingQr(false);
      }
    };

    generateQr();

    return () => {
      isMounted = false;
    };
  }, [isOpen, loadedMaterial?.id, intervention?.id]);

  if (!isOpen || !intervention) return null;

  // Calculations
  const isSansTva = Boolean(intervention.is_sans_tva || intervention.is_trsh);

  // Group 1: Prestations de service (Intervention lines + Magic Tickets + Partenaires)
  const serviceLinesCalculated: { nom: string; prix_ttc: number; is_offert: boolean }[] = [];

  (loadedPrestas || []).forEach((p: any) => {
    const qty = Number(p.quantite) || (p.is_hourly ? Number(p.quantite_heures) || 1 : 1);
    const rawNom = p.nom_prestation || p.nom || "Prestation";
    const nom = qty > 1 ? `${qty}x ${rawNom}` : rawNom;
    const unitPrix = Math.max(0, (Number(p.prix_ht) || 0) - (Number(p.remise) || 0));
    const lineHt = p.is_offert ? 0 : unitPrix * qty;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    serviceLinesCalculated.push({
      nom,
      prix_ttc: lineTtc,
      is_offert: Boolean(p.is_offert)
    });
  });

  (loadedTickets || []).forEach((t: any) => {
    const rawNom = t.nom || `Ticket ${t.minutes_achetees || t.minutes || 60} min`;
    const basePrice = Number(t.prix_ht) || Number(t.prix) || Number(t.minutes_achetees) || 60;
    const unitPrix = Math.max(0, basePrice - (Number(t.remise) || 0));
    const lineHt = t.is_offert ? 0 : unitPrix;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    serviceLinesCalculated.push({
      nom: rawNom,
      prix_ttc: lineTtc,
      is_offert: Boolean(t.is_offert)
    });
  });

  (loadedPartenaires || []).forEach((p: any) => {
    const rawNom = p.nom_prestation || p.prestataire?.nom || "Prestation externe";
    const basePrice = Number(p.prix_vente) || Number(p.cout_prestation) || Number(p.prix_ht) || 0;
    const unitPrix = Math.max(0, basePrice - (Number(p.remise) || 0));
    const lineHt = p.is_offert ? 0 : unitPrix;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    serviceLinesCalculated.push({
      nom: rawNom,
      prix_ttc: lineTtc,
      is_offert: Boolean(p.is_offert)
    });
  });

  const totalPrestationsTTC = serviceLinesCalculated.reduce((acc, p) => acc + p.prix_ttc, 0);

  // Group 2: Produits (Produits intervention + Abonnements Bitdefender / Licences)
  const productLinesCalculated: { nom: string; prix_ttc: number; is_offert: boolean }[] = [];

  (loadedProds || []).forEach((p: any) => {
    const qty = Number(p.quantite) || 1;
    const rawNom = p.nom_produit || p.nom || "Produit";
    const nom = qty > 1 ? `${qty}x ${rawNom}` : rawNom;
    const unitPrix = (Number(p.prix_unitaire) || 0) - (Number(p.remise) || 0);
    const lineHt = p.is_offert ? 0 : (p.type_transaction === "reprise" ? -1 : 1) * unitPrix * qty;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    productLinesCalculated.push({
      nom: unitPrix < 0 ? `[Remboursement] ${nom}` : nom,
      prix_ttc: lineTtc,
      is_offert: Boolean(p.is_offert)
    });
  });

  (loadedVenteAbos || []).forEach((av: any) => {
    const qty = Number(av.quantite) || 1;
    const rawNom = av.nom_abonnement || "Abonnement";
    const fmtDate = (d?: string) => {
      if (!d) return "";
      const [y, m, day] = d.slice(0, 10).split("-");
      return y && m && day ? `${day}/${m}/${y}` : d;
    };
    const period = av.date_debut && av.date_fin ? ` (${fmtDate(av.date_debut)} - ${fmtDate(av.date_fin)})` : "";
    const nom = `${qty > 1 ? `${qty}x ` : ""}${rawNom}${period}`;
    const unitPrix = Math.max(0, (Number(av.prix_unitaire) || 0) - (Number(av.remise) || 0));
    const lineHt = av.is_offert ? 0 : unitPrix * qty;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    productLinesCalculated.push({
      nom,
      prix_ttc: lineTtc,
      is_offert: Boolean(av.is_offert)
    });
  });

  (loadedAbos || []).forEach((a: any) => {
    const dateEnd = a.date_end || a.packs?.date_end;
    const displayDays = calculateDaysRemaining(dateEnd);
    const monthsRemaining = calculateMonthsRemaining(dateEnd);

    let durationLabel = "12 mois";
    if (displayDays !== null) {
      if (displayDays <= 0) {
        durationLabel = "Expiré";
      } else {
        const m = monthsRemaining ?? Math.max(1, Math.round(displayDays / 30.4375));
        durationLabel = `${m} mois`;
      }
    } else if (a.duree_mois) {
      durationLabel = `${a.duree_mois} mois`;
    } else {
      const match = (a.pack_nom || a.nom_abonnement || a.packs?.nom || a.subtitle || "").match(/(\d+)\s*(?:mois|jours?)/i);
      if (match) {
        durationLabel = match[0];
      }
    }

    const nom = `Abonnement Antivirus (${durationLabel})`;
    const basePrice = Number(a.prix_client) || Number(a.prix_ht) || 0;
    const unitPrix = Math.max(0, basePrice - (Number(a.remise) || 0));
    const isOffert = Boolean(a.is_offert || a.is_gift);
    const lineHt = isOffert ? 0 : unitPrix;
    const lineTtc = isSansTva ? lineHt : lineHt * 1.20;
    productLinesCalculated.push({
      nom,
      prix_ttc: lineTtc,
      is_offert: isOffert
    });
  });

  const totalProduitsTTC = productLinesCalculated.reduce((acc, p) => acc + p.prix_ttc, 0);
  const grandTotalTTC = totalPrestationsTTC + totalProduitsTTC;

  // POS Review QR Path
  const posQrSrc = selectedPos === "Ascain"
    ? "/images/Ascain.png"
    : "/images/Saint_jean_de_Luz.png";

  const handlePrintA4 = () => {
    setIsPrinting(true);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const logoUrl = `${origin}/images/logo_ift.png`;
      const fullPosQrUrl = `${origin}${posQrSrc}`;

      // Build Prestations HTML
      let prestationsBlockHtml = "";
      if (serviceLinesCalculated.length > 0) {
        const lines = serviceLinesCalculated.map(p => `
          <li class="item-row">
            <span class="item-label">
              <span class="item-bullet">&bull;</span>
              <span class="item-text">${p.nom}${p.is_offert ? " <em>(Offert)</em>" : ""}</span>
            </span>
            <span class="item-price">${p.prix_ttc.toFixed(2)}&euro; TTC</span>
          </li>
        `).join("");

        prestationsBlockHtml = `
          <div class="section-card">
            <div class="section-header">
              <span class="section-title">Prestation :</span>
              <span class="section-price">${totalPrestationsTTC.toFixed(2)}&euro; TTC</span>
            </div>
            <ul class="items-list">
              ${lines}
            </ul>
          </div>
        `;
      }

      // Build Produits HTML
      let produitsBlockHtml = "";
      if (productLinesCalculated.length > 0) {
        const lines = productLinesCalculated.map(p => `
          <li class="item-row">
            <span class="item-label">
              <span class="item-bullet">&bull;</span>
              <span class="item-text">${p.nom}${p.is_offert ? " <em>(Offert)</em>" : ""}</span>
            </span>
            <span class="item-price">${p.prix_ttc.toFixed(2)}&euro; TTC</span>
          </li>
        `).join("");

        produitsBlockHtml = `
          <div class="section-card">
            <div class="section-header">
              <span class="section-title">Produit :</span>
              <span class="section-price">${totalProduitsTTC.toFixed(2)}&euro; TTC</span>
            </div>
            <ul class="items-list">
              ${lines}
            </ul>
          </div>
        `;
      }

      // Build Total HTML
      const totalBlockHtml = `
        <div class="total-card">
          <span class="total-title">Total :</span>
          <span class="total-price">${grandTotalTTC.toFixed(2)}&euro; TTC</span>
        </div>
      `;

      const fullHtml = `
        <!DOCTYPE html>
        <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>Fiche Client - Intervention</title>
          <style>
            @page {
              size: A5 portrait;
              margin: 8mm 10mm 10mm 10mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0;
              padding: 0;
              height: 100%;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #000000;
              background: #ffffff;
              font-size: 11px;
              line-height: 1.35;
            }
            table.print-container {
              width: 100%;
              border-collapse: collapse;
              border: none;
            }
            table.print-container thead {
              display: table-header-group;
            }
            table.print-container tfoot {
              display: table-footer-group;
            }
            table.print-container tbody {
              display: table-row-group;
            }

            /* Spacer to prevent body content from overlapping fixed bottom footer */
            .footer-spacer {
              height: 96px;
              border: none;
              background: transparent;
            }

            /* Header styling (repeats at the top of every page) */
            .header-content {
              padding-bottom: 12px;
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 1px solid transparent;
            }
            .header-left {
              display: flex;
              flex-direction: column;
              align-items: flex-start;
              max-width: 220px;
            }
            .header-logo {
              height: 48px;
              object-fit: contain;
            }
            .header-right {
              display: flex;
              flex-direction: column;
              align-items: center;
              max-width: 170px;
            }
            .material-qr {
              width: 78px;
              height: 78px;
              object-fit: contain;
            }
            .header-scan-text {
              font-size: 9.5px;
              font-weight: 800;
              text-align: center;
              color: #000000;
              line-height: 1.25;
              margin-top: 4px;
            }

            /* Body Cards styling */
            .body-content {
              padding: 6px 0 12px 0;
            }
            .section-card {
              border: 1.5px solid #000000;
              border-radius: 12px;
              padding: 8px 12px;
              margin-bottom: 10px;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .section-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 6px;
            }
            .section-header .section-title {
              font-size: 13px;
              font-weight: 800;
              color: #000000;
            }
            .section-header .section-price {
              font-size: 12px;
              font-weight: 800;
              color: #000000;
            }
            .items-list {
              list-style: none;
              padding-left: 0;
              margin: 0;
            }
            .item-row {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 3px 0;
              font-size: 10.5px;
            }
            .item-label {
              display: flex;
              align-items: baseline;
              gap: 6px;
              color: #111111;
              max-width: 80%;
            }
            .item-bullet {
              font-size: 12px;
              line-height: 1;
              color: #000000;
            }
            .item-text {
              font-weight: 500;
            }
            .item-price {
              font-weight: 700;
              color: #111111;
              white-space: nowrap;
              margin-left: 10px;
            }
            .total-card {
              border: 1.5px solid #000000;
              border-radius: 12px;
              padding: 9px 14px;
              margin-bottom: 10px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .total-title {
              font-size: 14px;
              font-weight: 900;
              color: #000000;
            }
            .total-price {
              font-size: 14px;
              font-weight: 900;
              color: #000000;
              text-decoration: underline;
              text-underline-offset: 3px;
            }

            /* Fixed bottom footer container (anchored at the very bottom of every page) */
            .footer-fixed-container {
              position: fixed;
              bottom: 0;
              left: 0;
              right: 0;
              width: 100%;
              background: transparent;
            }
            .footer-card {
              border: 2.5px solid #e86e24;
              border-radius: 16px;
              padding: 8px 16px;
              display: flex;
              align-items: center;
              gap: 16px;
              background: #ffffff;
            }
            .footer-qr {
              width: 68px;
              height: 68px;
              object-fit: contain;
              flex-shrink: 0;
            }
            .footer-text {
              font-size: 18px;
              font-weight: 900;
              color: #000000;
              letter-spacing: -0.3px;
            }
          </style>
        </head>
        <body>
          <table class="print-container">
            <thead>
              <tr>
                <td>
                  <div class="header-content">
                    <div class="header-left">
                      <img class="header-logo" src="${logoUrl}" alt="InformaTYT" />
                    </div>
                    <div class="header-right">
                      <img class="material-qr" src="${materialQrDataUrl}" alt="QR Suivi Appareil" />
                      <div class="header-scan-text">
                        Scannez ce QR code pour suivre votre intervention
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </thead>
            <tfoot>
              <tr>
                <td class="footer-spacer"></td>
              </tr>
            </tfoot>
            <tbody>
              <tr>
                <td>
                  <div class="body-content">
                    ${prestationsBlockHtml}
                    ${produitsBlockHtml}
                    ${totalBlockHtml}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Anchored at the absolute bottom of every page -->
          <div class="footer-fixed-container">
            <div class="footer-card">
              <img class="footer-qr" src="${fullPosQrUrl}" alt="Avis Google ${selectedPos}" />
              <div class="footer-text">
                Laissez nous un avis !
              </div>
            </div>
          </div>
        </body>
        </html>
      `;

      // Create isolated invisible iframe for printing
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        setIsPrinting(false);
        return;
      }

      doc.open();
      doc.write(fullHtml);
      doc.close();

      const win = iframe.contentWindow;
      const doPrint = () => {
        setTimeout(() => {
          win?.focus();
          win?.print();
          setIsPrinting(false);
          setTimeout(() => {
            iframe.remove();
          }, 1500);
        }, 350);
      };

      if (win?.document.readyState === "complete") {
        doPrint();
      } else {
        win?.addEventListener("load", doPrint);
      }
    } catch (err) {
      console.error("Print A4 error:", err);
      setIsPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-55 p-3 sm:p-5 animate-in fade-in duration-200">
      
      {/* STEP 1: INITIAL PRINT TYPE SELECTION MODAL */}
      {step === "choice" ? (
        <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
          
          {/* Top Bar */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600/15 text-blue-400 rounded-2xl border border-blue-500/30">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Choisir le format d&apos;impression
                </h2>
                <p className="text-xs text-gray-400">
                  Sélectionnez le document à générer pour cette intervention
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-[#30363d]/60 rounded-xl text-gray-400 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body: Choice Cards */}
          <div className="p-6 space-y-4">
            
            {/* Option 1: Fiche Client A4 */}
            <button
              type="button"
              onClick={() => setStep("a4")}
              className="w-full flex items-center justify-between p-4.5 rounded-2xl border border-[#30363d] bg-[#0d1117] hover:border-orange-500 hover:bg-orange-500/10 hover:shadow-lg hover:shadow-orange-950/30 transition-all text-left group cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="p-3 bg-orange-500/20 text-orange-400 rounded-2xl border border-orange-500/30 group-hover:scale-105 transition-transform shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-white group-hover:text-orange-300 transition-colors">
                      Fiche Client (Format A5 Couleur)
                    </span>
                    <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                      A5 Couleur
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Récapitulatif complet des prestations & produits au format A5 avec QR codes de suivi et avis Google
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-500 group-hover:text-orange-400 group-hover:translate-x-1 transition-all shrink-0" />
            </button>

            {/* Option 2: Thermal Device Label */}
            {onPrintThermalLabel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPrintThermalLabel();
                }}
                className="w-full flex items-center justify-between p-4.5 rounded-2xl border border-[#30363d] bg-[#0d1117] hover:border-blue-500 hover:bg-blue-500/10 hover:shadow-lg hover:shadow-blue-950/30 transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-blue-600/20 text-blue-400 rounded-2xl border border-blue-500/30 group-hover:scale-105 transition-transform shrink-0">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-white group-hover:text-blue-300 transition-colors">
                        Étiquette Appareil (Thermique)
                      </span>
                      <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        60x40 mm
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      Étiquette QR Code autocollante pour identifier l&apos;appareil sur imprimante thermique
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-500 group-hover:text-blue-400 group-hover:translate-x-1 transition-all shrink-0" />
              </button>
            )}

          </div>

          {/* Footer */}
          <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3.5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#30363d] text-gray-400 hover:text-white hover:bg-[#21262d] text-sm font-semibold transition-all cursor-pointer"
            >
              Fermer
            </button>
          </div>

        </div>
      ) : (
        /* STEP 2: A4 SHEET CONFIGURATION & PRINT PREVIEW */
        <div className="bg-[#161b22] border border-[#30363d] w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
          
          {/* Modal Top Bar */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-5 sm:px-6 py-4 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              {onPrintThermalLabel && (
                <button
                  type="button"
                  onClick={() => setStep("choice")}
                  className="p-2 hover:bg-[#30363d]/60 rounded-xl text-gray-400 hover:text-white transition-all cursor-pointer mr-1"
                  title="Retour au choix du format"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
              <div className="p-2.5 bg-orange-500/15 text-orange-400 rounded-2xl border border-orange-500/30">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  Impression Fiche Client (A5 Couleur)
                  <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 font-semibold">
                    A5 Couleur
                  </span>
                </h2>
                <p className="text-xs text-gray-400">
                  Sélectionnez le magasin pour le QR Code Google Review & lancez l&apos;impression A5
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-[#30363d]/60 rounded-xl text-gray-400 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body: POS Selector & Live A4 Preview */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
            
            {/* POS Selector Cards */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-400" />
                Point de vente (QR Code Avis Google) :
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                
                {/* Ascain */}
                <button
                  type="button"
                  onClick={() => setSelectedPos("Ascain")}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left cursor-pointer ${
                    selectedPos === "Ascain"
                      ? "bg-orange-500/15 border-orange-500 ring-2 ring-orange-500/40 shadow-lg shadow-orange-950/30"
                      : "bg-[#0d1117] border-[#30363d] hover:border-gray-500 text-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-white p-1 rounded-xl border border-gray-300 flex items-center justify-center shrink-0">
                      <img
                        src="/images/Ascain.png"
                        alt="QR Ascain"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <span className="font-bold text-sm block text-white">Ascain</span>
                      <span className="text-xs text-gray-400">Avis Google Magasin Ascain</span>
                    </div>
                  </div>
                  {selectedPos === "Ascain" && (
                    <div className="w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center shadow">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  )}
                </button>

                {/* Saint Jean de Luz */}
                <button
                  type="button"
                  onClick={() => setSelectedPos("Saint-Jean-de-Luz")}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left cursor-pointer ${
                    selectedPos === "Saint-Jean-de-Luz"
                      ? "bg-orange-500/15 border-orange-500 ring-2 ring-orange-500/40 shadow-lg shadow-orange-950/30"
                      : "bg-[#0d1117] border-[#30363d] hover:border-gray-500 text-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-white p-1 rounded-xl border border-gray-300 flex items-center justify-center shrink-0">
                      <img
                        src="/images/Saint_jean_de_Luz.png"
                        alt="QR St Jean de Luz"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <span className="font-bold text-sm block text-white">Saint-Jean-de-Luz</span>
                      <span className="text-xs text-gray-400">Avis Google Magasin St-Jean-de-Luz</span>
                    </div>
                  </div>
                  {selectedPos === "Saint-Jean-de-Luz" && (
                    <div className="w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center shadow">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  )}
                </button>

              </div>
            </div>

            {/* Live Document Preview Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-blue-400" />
                  Aperçu Fiche Client A5 (Couleur) :
                </span>
                <span className="text-xs text-gray-500">
                  {serviceLinesCalculated.length} prestation(s) &bull; {productLinesCalculated.length} produit(s)
                </span>
              </div>

              {/* A5 Sheet Container: proportional to A5 format (148x210mm) */}
              <div className="bg-[#0d1117] p-4 sm:p-6 rounded-2xl border border-[#30363d] flex justify-center overflow-x-auto">
                <div className="bg-white text-black w-full max-w-[480px] min-h-[600px] rounded-xl p-5 shadow-2xl flex flex-col justify-between space-y-4">
                  
                  {/* Top: Header & Body Content */}
                  <div className="space-y-4">
                    {/* Header preview */}
                    <div className="flex items-start justify-between border-b border-gray-200 pb-3">
                      <div className="flex flex-col items-start max-w-[200px]">
                        <img
                          src="/images/logo_ift.png"
                          alt="Logo InformaTYT"
                          className="h-10 object-contain"
                        />
                      </div>
                      <div className="flex flex-col items-center max-w-[160px]">
                        {isGeneratingQr || !materialQrDataUrl ? (
                          <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center">
                            <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                          </div>
                        ) : (
                          <img
                            src={materialQrDataUrl}
                            alt="QR Matériel"
                            className="w-16 h-16 object-contain"
                          />
                        )}
                        <span className="text-[9.5px] font-black text-center text-black leading-tight mt-1">
                          Scannez ce QR code pour suivre votre intervention
                        </span>
                        {loadedMaterial?.reference && (
                          <span className="text-[8.5px] font-mono text-gray-500 mt-0.5">
                            {loadedMaterial.reference}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Central Body preview */}
                    <div className="space-y-2.5">
                      {/* Prestation Box */}
                      {serviceLinesCalculated.length > 0 && (
                        <div className="border border-black rounded-xl p-2.5 space-y-1.5">
                          <div className="flex justify-between items-center text-xs font-black">
                            <span>Prestation :</span>
                            <span>{totalPrestationsTTC.toFixed(2)}€ TTC</span>
                          </div>
                          <div className="space-y-1 text-[11px]">
                            {serviceLinesCalculated.map((p, idx) => (
                              <div key={idx} className="flex justify-between items-center text-gray-800">
                                <span className="flex items-center gap-1.5">
                                  <span className="text-black font-bold">&bull;</span>
                                  <span>{p.nom}{p.is_offert ? " (Offert)" : ""}</span>
                                </span>
                                <span className="font-semibold">{p.prix_ttc.toFixed(2)}€ TTC</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Produit Box */}
                      {productLinesCalculated.length > 0 && (
                        <div className="border border-black rounded-xl p-2.5 space-y-1.5">
                          <div className="flex justify-between items-center text-xs font-black">
                            <span>Produit :</span>
                            <span>{totalProduitsTTC.toFixed(2)}€ TTC</span>
                          </div>
                          <div className="space-y-1 text-[11px]">
                            {productLinesCalculated.map((p, idx) => (
                              <div key={idx} className="flex justify-between items-center text-gray-800">
                                <span className="flex items-center gap-1.5">
                                  <span className="text-black font-bold">&bull;</span>
                                  <span>{p.nom}{p.is_offert ? " (Offert)" : ""}</span>
                                </span>
                                <span className="font-semibold">{p.prix_ttc.toFixed(2)}€ TTC</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Total Box */}
                      <div className="border border-black rounded-xl p-2.5 flex justify-between items-center text-sm font-black">
                        <span>Total :</span>
                        <span className="underline decoration-2 underline-offset-3">
                          {grandTotalTTC.toFixed(2)}€ TTC
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom: Orange Footer anchored all the way down */}
                  <div className="border-[2.5px] border-[#e86e24] rounded-xl p-2.5 flex items-center gap-3.5 mt-auto">
                    <img
                      src={posQrSrc}
                      alt={`Avis Google ${selectedPos}`}
                      className="w-14 h-14 object-contain shrink-0"
                    />
                    <span className="text-base sm:text-lg font-black text-black">
                      Laissez nous un avis !
                    </span>
                  </div>

                </div>
              </div>
            </div>

          </div>

          {/* Modal Footer Actions (Without thermal button) */}
          <div className="bg-[#0d1117] border-t border-[#30363d] px-5 sm:px-6 py-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 flex-shrink-0">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {onPrintThermalLabel && (
                <button
                  type="button"
                  onClick={() => setStep("choice")}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#30363d] text-gray-300 hover:bg-[#21262d] text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Changer de format</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#30363d] text-gray-400 hover:text-white hover:bg-[#21262d] text-sm font-semibold transition-all cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintA4}
              disabled={isPrinting || isGeneratingQr}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-bold text-sm shadow-lg shadow-orange-950/40 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPrinting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Préparation de l&apos;impression...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>Imprimer la Fiche Client (A5 Couleur)</span>
                </>
              )}
            </button>
          </div>

        </div>
      )}

    </div>
  );
}
