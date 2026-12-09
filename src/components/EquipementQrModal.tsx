"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  QrCode,
  X,
  Copy,
  Check,
  Download,
  Printer,
  ExternalLink,
  Cpu,
  Sparkles,
  UserCheck,
  Calendar,
  Layers
} from "lucide-react";

import { printEquipementLabel, generateRotatedEquipementLabelDataUrl, EquipementQrPrintData } from "@/lib/qrPrintUtils";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";
import { formatParisDate } from "@/lib/dateUtils";

interface EquipementQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipement: {
    id: string;
    nom: string;
    type: string;
    etat: string;
    date_equipement?: string | null;
    client_id?: string | null;
  } | null;
  clientName?: string | null;
}

export default function EquipementQrModal({
  isOpen,
  onClose,
  equipement,
  clientName = null
}: EquipementQrModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [labelDataUrl, setLabelDataUrl] = useState<string>("");
  const [targetUrl, setTargetUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !equipement) return;

    setLoading(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/equipements/${equipement.id}`;
    setTargetUrl(url);

    const payload: EquipementQrPrintData = {
      id: equipement.id,
      nom: equipement.nom,
      type: equipement.type,
      etat: equipement.etat,
      clientName: clientName || null,
      dateEquipement: equipement.date_equipement || null
    };

    Promise.all([
      QRCode.toDataURL(url, {
        width: 320,
        margin: 2,
        color: {
          dark: "#0a0d12",
          light: "#ffffff"
        },
        errorCorrectionLevel: "H"
      }),
      generateRotatedEquipementLabelDataUrl(payload)
    ])
      .then(([qrUrl, lblUrl]) => {
        setQrDataUrl(qrUrl);
        setLabelDataUrl(lblUrl);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error generating equipement QR/Label:", err);
        setLoading(false);
      });
  }, [isOpen, equipement, clientName]);

  if (!isOpen || !equipement) return null;

  const handleCopyLink = () => {
    if (!targetUrl) return;
    navigator.clipboard.writeText(targetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `QR_Equipement_${equipement.nom.replace(/[^a-zA-Z0-9]/g, "_")}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadLabel = () => {
    if (!labelDataUrl) return;
    const a = document.createElement("a");
    a.href = labelDataUrl;
    a.download = `Etiquette_Equipement_${equipement.nom.replace(/[^a-zA-Z0-9]/g, "_")}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = async () => {
    if (!equipement) return;
    setIsPrinting(true);
    try {
      await printEquipementLabel({
        id: equipement.id,
        nom: equipement.nom,
        type: equipement.type,
        etat: equipement.etat,
        clientName: clientName || null,
        dateEquipement: equipement.date_equipement || null
      });
    } catch (err) {
      console.error("Print error:", err);
    } finally {
      setIsPrinting(false);
    }
  };

  const getEtatBadge = (etat: string) => {
    switch (etat) {
      case "Fonctionnel":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-950/60 border border-emerald-800/80 text-emerald-300">
            🟢 Fonctionnel
          </span>
        );
      case "A tester":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-950/60 border border-amber-800/80 text-amber-300">
            🟡 À tester
          </span>
        );
      case "HS":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-950/60 border border-rose-800/80 text-rose-300">
            🔴 HS
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-800 text-gray-300">
            {etat}
          </span>
        );
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        
        {/* Modal Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-600/20 text-purple-400 rounded-xl border border-purple-500/30">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>Étiquette QR Équipement</span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                Format thermique 60x40mm & scan direct
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          {/* Equipment Identity */}
          <div className="space-y-1.5 w-full">
            <div className="text-white font-bold text-base line-clamp-2 px-2">
              {equipement.nom}
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 bg-purple-950/60 border border-purple-800/80 rounded-full text-purple-300 font-semibold text-xs flex items-center gap-1">
                <Layers className="w-3 h-3 text-purple-400" />
                <span>{equipement.type}</span>
              </span>
              {getEtatBadge(equipement.etat)}
            </div>
            {clientName && (
              <div className="text-xs text-[#8b949e] flex items-center justify-center gap-1 mt-1">
                <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-gray-300 font-medium">{clientName}</span>
              </div>
            )}
          </div>

          {/* QR Code Container */}
          <div className="p-4 bg-white rounded-2xl shadow-xl border-4 border-purple-500/30 flex items-center justify-center">
            {loading || !qrDataUrl ? (
              <div className="w-48 h-48 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <img
                src={qrDataUrl}
                alt={`QR Code pour ${equipement.nom}`}
                className="w-48 h-48 rounded-lg object-contain"
              />
            )}
          </div>

          <p className="text-xs text-[#8b949e] max-w-xs leading-relaxed">
            Scannez pour ouvrir la fiche de cet équipement ou imprimez l'étiquette thermique autocollante.
          </p>

          {/* URL with Copy */}
          <div className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-gray-300 truncate text-left pl-1">
              {targetUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-purple-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all shrink-0 cursor-pointer border border-[#30363d]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Modal Footer / Actions */}
        <div className="bg-[#0d1117] border-t border-[#30363d] p-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownloadLabel}
            disabled={loading || !labelDataUrl}
            className="w-full py-2.5 px-4 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all border border-[#30363d] cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-purple-400" />
            <span>Télécharger PNG</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={loading || isPrinting}
            className="w-full py-2.5 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-purple-900/30 transition-all border border-purple-500/30 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>{isPrinting ? "Préparation..." : "Imprimer Étiquette"}</span>
          </button>
        </div>

      </div>
    </div>
  );
}
