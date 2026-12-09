"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import { formatParisDate, formatParisDateTime, getParisTimeString } from "@/lib/dateUtils";

export interface PrintMaterialInfo {
  id?: string | null;
  reference?: string | null;
  marque?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  modele?: string | null;
  emc?: string | null;
}

export interface PrintClientInfo {
  id?: string | null;
  nom?: string | null;
  prenom?: string | null;
  societe?: string | null;
  email?: string | null;
  phone?: string | null;
  telephones_client?: { id?: string; numero: string; titre?: string | null }[] | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
}

export interface InterventionPrintData {
  interventionId?: string | null;
  dateDuBon?: string | null;
  dateRetourEstimee?: string | null;
  totalPriceTTC?: number;
  totalPriceHT?: number;
  isSansTva?: boolean;
  isBeneficiaryAutoAE?: boolean;
  isUrgent?: boolean;
  chargeur?: boolean;
  notes?: string | null;
  prediagnosticClient?: string | null;
  diagnosticInft?: string | null;
  client?: PrintClientInfo | null;
  material?: PrintMaterialInfo | null;
  prestationsList?: { nom: string; prix_ht?: number; quantite?: number }[] | null;
  signatureDepot?: string | null;
  signataireDepot?: string | null;
  dateDepot?: string | null;
}

interface InterventionPrintDocumentProps {
  data: InterventionPrintData;
}

export default function InterventionPrintDocument({ data }: InterventionPrintDocumentProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const material = data.material;
  const client = data.client;

  useEffect(() => {
    if (!material) {
      setQrDataUrl("");
      return;
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const targetUrl = material.id 
      ? `${origin}/materiel/${material.id}`
      : (material.reference ? `${origin}/materiel?search=${encodeURIComponent(material.reference)}` : origin);

    QRCode.toDataURL(targetUrl, {
      width: 220,
      margin: 1,
      color: {
        dark: "#000000",
        light: "#ffffff"
      },
      errorCorrectionLevel: "H"
    })
      .then((url) => {
        setQrDataUrl(url);
      })
      .catch((err) => {
        console.error("Erreur de génération QR Code pour impression:", err);
      });
  }, [material]);

  // Client display names & phone
  const clientDisplayName = client
    ? (client.societe
        ? `${client.societe}${client.nom || client.prenom ? ` (${[client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ")})` : ""}`
        : [client.nom?.toUpperCase(), client.prenom].filter(Boolean).join(" ") || "Client non renseigné")
    : "Client non renseigné";

  const clientPhone = client
    ? (client.telephones_client && client.telephones_client.length > 0
        ? client.telephones_client.map(t => `${t.numero}${t.titre ? ` (${t.titre})` : ""}`).join(", ")
        : (client.phone || ""))
    : "";

  const isZeroTva = !!data.isSansTva || !!data.isBeneficiaryAutoAE;
  const rawPriceTTC = data.totalPriceTTC !== undefined
    ? data.totalPriceTTC
    : (data.totalPriceHT !== undefined ? (isZeroTva ? data.totalPriceHT : data.totalPriceHT * 1.20) : 0);

  const formattedDateDuBon = data.dateDuBon ? formatParisDate(data.dateDuBon) : formatParisDate(new Date().toISOString());

  return (
    <>
      <style>{`
        @media print {
          /* Masquer la navigation et les éléments écran */
          aside, nav, .sidebar, [class*="Sidebar"], .no-print {
            display: none !important;
          }
          .min-h-full.flex {
            display: block !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          main.flex-1 {
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
            width: 100% !important;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print-only {
            display: block !important;
          }
          @page {
            size: A4 landscape;
            margin: 0 !important;
          }
          .a4-landscape-wrapper {
            display: flex !important;
            flex-direction: row !important;
            width: 297mm;
            height: 210mm;
            box-sizing: border-box;
            background: #ffffff !important;
            color: #000000 !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
          .half-page {
            width: 148.5mm;
            height: 210mm;
            box-sizing: border-box;
            padding: 10mm 10mm;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            position: relative;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: Arial, Helvetica, sans-serif;
          }
        }
        @media screen {
          .print-only {
            display: none !important;
          }
        }
      `}</style>

      <div className="print-only">
        <div className="a4-landscape-wrapper">
          
          {/* ================= RECTO (GAUCHE) : BON DE DÉPÔT ================= */}
          <div className="half-page border-r-2 border-dashed border-gray-400">
            <div className="space-y-3">
              {/* Header Band InformaTyt */}
              <div className="bg-[#b57a4e] p-3.5 -mx-[10mm] -mt-[10mm] flex items-center justify-between text-white">
                <div className="flex items-center gap-3">
                  <svg className="w-10 h-10 text-white" viewBox="0 0 100 100" fill="currentColor">
                    <path d="M50 15c-15 0-25 10-25 25 0 8 3 15 8 20l-3 15 15-5c5 2 10 3 15 3 15 0 25-10 25-25S65 15 50 15zm0 8c11 0 17 8 17 17 0 6-2 11-5 13l2 7-8-3c-2 1-4 1-6 1-11 0-17-8-17-17s6-17 17-17z" />
                  </svg>
                  <div>
                    <span className="text-xl font-black tracking-wide block">inform@Tyt</span>
                    <span className="text-[9px] text-orange-100 uppercase tracking-widest font-semibold block">
                      Services Informatiques & Réparations
                    </span>
                  </div>
                </div>
                <div className="text-right text-[10px] text-orange-100 font-mono">
                  <div>Date : {formattedDateDuBon}</div>
                  {data.interventionId && (
                    <div className="font-bold text-white">N° #{data.interventionId.substring(0, 8)}</div>
                  )}
                </div>
              </div>

              {/* Title Header */}
              <div className="text-center py-1 border-b-2 border-black">
                <h1 className="text-xl font-black tracking-wider text-black uppercase">
                  BON DE DÉPÔT
                </h1>
                <div className="flex items-center justify-center gap-2 mt-0.5">
                  {data.isUrgent && (
                    <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-red-100 text-red-800 border border-red-400 rounded">
                      ⚠️ URGENT
                    </span>
                  )}
                  {data.chargeur && (
                    <span className="text-[9px] font-bold uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-400 rounded">
                      🔌 + Chargeur inclus
                    </span>
                  )}
                </div>
              </div>

              {/* Grid 2 colonnes : Informations Client / Matériel + QR Code */}
              <div className="grid grid-cols-12 gap-3 text-black text-xs">
                
                {/* Colonne gauche (Infos Client & Prestation) */}
                <div className="col-span-7 space-y-2">
                  <div className="bg-gray-50 border border-gray-300 p-2 rounded">
                    <span className="text-[9px] text-gray-500 uppercase font-bold block">Client</span>
                    <span className="text-sm font-bold text-black block leading-tight">
                      {clientDisplayName}
                    </span>
                    {clientPhone && (
                      <span className="text-[11px] font-semibold text-gray-800 block mt-0.5">
                        📞 {clientPhone}
                      </span>
                    )}
                    {client?.email && (
                      <span className="text-[10px] text-gray-600 block truncate">
                        ✉️ {client.email}
                      </span>
                    )}
                  </div>

                  <div className="bg-gray-50 border border-gray-300 p-2 rounded space-y-1">
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold block">
                        Estimation du montant
                      </span>
                      <span className="text-base font-black text-blue-900">
                        {rawPriceTTC.toFixed(2)} € {isZeroTva ? "TTC (TVA non applicable)" : "TTC"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold block">
                        Retour prévu le
                      </span>
                      <span className="text-xs font-bold text-emerald-900">
                        {data.dateRetourEstimee ? (data.dateRetourEstimee.includes("T") && !data.dateRetourEstimee.includes("T00:00:00") ? formatParisDateTime(data.dateRetourEstimee) : formatParisDate(data.dateRetourEstimee)) : "À définir"}
                      </span>
                    </div>
                  </div>

                  {(data.prediagnosticClient || data.diagnosticInft || data.notes) && (
                    <div className="bg-gray-50 border border-gray-300 p-2 rounded text-[10px] space-y-0.5">
                      <span className="text-[9px] text-gray-500 uppercase font-bold block">Motif / Diagnostic</span>
                      <p className="text-gray-800 line-clamp-2 italic">
                        {data.prediagnosticClient || data.diagnosticInft || data.notes}
                      </p>
                    </div>
                  )}
                </div>

                {/* Colonne droite (Matériel & QR Code Haute Visibilité) */}
                <div className="col-span-5 flex flex-col items-center justify-between bg-gray-50 border border-gray-300 p-2 rounded text-center">
                  <div className="w-full">
                    <span className="text-[9px] text-gray-500 uppercase font-bold block">Réf Appareil</span>
                    <span className="text-sm font-black font-mono text-black block tracking-tight">
                      {material?.reference || "Non renseigné"}
                    </span>
                    {(material?.marque || material?.modele || material?.annee || material?.taille_ecran || material?.emc) && (
                      <span className="text-[10px] text-gray-700 font-semibold block leading-tight mt-0.5">
                        {[material.marque, material.annee ? `(${material.annee})` : null, material.taille_ecran ? `${material.taille_ecran}` : null, material.modele, material.emc ? `EMC ${material.emc}` : null].filter(Boolean).join(" ")}
                      </span>
                    )}
                  </div>

                  {/* QR Code Container */}
                  <div className="my-1 p-1.5 bg-white border-2 border-black rounded flex flex-col items-center">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code ${material?.reference || ""}`}
                        className="w-24 h-24 object-contain"
                      />
                    ) : (
                      <div className="w-24 h-24 flex items-center justify-center text-[10px] text-gray-400">
                        Pas de QR Code
                      </div>
                    )}
                    <span className="text-[8px] font-bold text-gray-600 tracking-tighter uppercase mt-0.5">
                      Scan Fiche Appareil
                    </span>
                  </div>

                  <span className="text-[8px] text-gray-500 italic">
                    Accès direct au dossier technique
                  </span>
                </div>
              </div>
            </div>

            {/* Signature Client / Accord (Bas de page Recto) */}
            <div className="border-t-2 border-gray-400 pt-2 space-y-1.5 text-black text-xs">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Bon pour Accord le : {formattedDateDuBon}</span>
                {data.signataireDepot && (
                  <span className="text-gray-700">Signé par : {data.signataireDepot}</span>
                )}
              </div>

              <div>
                <span className="font-bold text-[10px] block">Signature du Client :</span>
                {data.signatureDepot ? (
                  <div className="border border-gray-400 rounded h-14 mt-0.5 flex items-center justify-center p-1 bg-white">
                    <img
                      src={data.signatureDepot}
                      alt="Signature Dépôt"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="border border-gray-400 rounded h-14 mt-0.5 flex items-center justify-center text-[9px] text-gray-400 italic bg-gray-50">
                    Cadre de signature manuscrite du client
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ================= VERSO (DROITE) : CONDITIONS GÉNÉRALES ================= */}
          <div className="half-page">
            <div className="space-y-3">
              <h2 className="text-xs font-bold text-center text-black border-b-2 border-black pb-1.5 tracking-wide uppercase">
                CONDITIONS GÉNÉRALES DE RÉPARATION
              </h2>
              <ol className="text-[8.5px] text-gray-800 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Les présentes conditions générales s'appliquent à toute intervention réalisée par <strong>LEGLISE – informaTyt</strong> sur l'appareil identifié sur le présent bon de dépôt.
                </li>
                <li>
                  Un devis pourra être établi avant toute réparation lorsque cela est nécessaire. En cas de refus du devis, des frais de diagnostic pourront être facturés conformément au tarif en vigueur.
                </li>
                <li>
                  Le client est invité à effectuer une sauvegarde de ses données avant toute intervention. <strong>LEGLISE – informaTyt</strong> ne pourra être tenu responsable de la perte de données pouvant survenir lors d'une réparation, d'une réinstallation ou d'une défaillance matérielle.
                </li>
                <li>
                  L'appareil est conservé gratuitement pendant <strong>30 jours</strong> à compter de la date de notification de sa mise à disposition.
                </li>
                <li>
                  Au-delà de cette période, des frais de gardiennage de <strong>1 € TTC par jour</strong> pourront être facturés.
                </li>
                <li>
                  Tout appareil non récupéré dans un délai de <strong>6 mois</strong> à compter de sa mise à disposition ou de la notification du devis sera considéré comme abandonné. <strong>LEGLISE – informaTyt</strong> pourra alors en disposer librement, sans indemnité ni recours de la part du client.
                </li>
                <li>
                  Le règlement des réparations, pièces, prestations et éventuels frais de gardiennage est exigible lors de la restitution de l'appareil.
                </li>
              </ol>
            </div>

            <div className="text-center text-[8px] text-gray-500 border-t border-gray-300 pt-2 font-medium">
              LEGLISE - informaTyt &copy; {new Date().getFullYear()} — Tous droits réservés
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
