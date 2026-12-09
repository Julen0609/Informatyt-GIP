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
  Laptop,
  Sparkles
} from "lucide-react";

import { printMaterialQrLabel } from "@/lib/qrPrintUtils";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface MaterialQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: {
    id: string;
    reference: string;
    marque?: string | null;
    annee?: string | null;
    taille_ecran?: string | null;
    modele?: string | null;
    emc?: string | null;
    clientName?: string | null;
  } | null;
  clientName?: string | null;
}

export default function MaterialQrModal({
  isOpen,
  onClose,
  material,
  clientName = null
}: MaterialQrModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [targetUrl, setTargetUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen || !material) return;

    setLoading(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/materiel/${material.id}`;
    setTargetUrl(url);

    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0a0d12",
        light: "#ffffff"
      },
      errorCorrectionLevel: "H"
    })
      .then((dataUrl) => {
        setQrDataUrl(dataUrl);
        setLoading(false);
      })
      .catch((err) => {
        console.error("QR Code generation error:", err);
        setLoading(false);
      });
  }, [isOpen, material]);

  if (!isOpen || !material) return null;

  const handleCopyLink = () => {
    if (!targetUrl) return;
    navigator.clipboard.writeText(targetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `QR_${material.reference || material.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = async () => {
    if (!material) return;
    try {
      await printMaterialQrLabel({
        id: material.id,
        reference: material.reference,
        marque: material.marque,
        annee: material.annee,
        taille_ecran: material.taille_ecran,
        modele: material.modele,
        emc: material.emc,
        clientName: material.clientName || clientName || null
      });
    } catch (err) {
      console.error("Print error:", err);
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
            <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>QR Code Appareil</span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                Accès direct à la fiche de cet équipement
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
        <div className="p-6 flex flex-col items-center text-center space-y-5">
          {/* Material Identity */}
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-950/60 border border-blue-800/80 rounded-full text-blue-300 font-mono font-bold text-sm">
              <Laptop className="w-4 h-4 text-blue-400" />
              <span>{material.reference}</span>
            </div>
            {(material.marque || material.modele || material.annee || material.taille_ecran || material.emc) && (
              <p className="text-xs text-[#8b949e] mt-1.5 font-semibold">
                {[material.marque, material.annee ? `(${material.annee})` : null, material.taille_ecran ? `${material.taille_ecran}` : null, material.modele, material.emc ? `EMC ${material.emc}` : null].filter(Boolean).join(" - ")}
              </p>
            )}
          </div>

          {/* QR Code Container */}
          <div className="p-4 bg-white rounded-2xl shadow-xl border-4 border-blue-500/30 flex items-center justify-center">
            {loading || !qrDataUrl ? (
              <div className="w-56 h-56 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <img
                src={qrDataUrl}
                alt={`QR Code pour ${material.reference}`}
                className="w-56 h-56 rounded-lg object-contain"
              />
            )}
          </div>

          <p className="text-xs text-[#8b949e] max-w-xs leading-relaxed">
            Scannez ce QR Code avec un smartphone ou une douchette pour ouvrir directement la fiche de cet appareil.
          </p>

          {/* URL with Copy */}
          <div className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-gray-300 truncate text-left pl-1">
              {targetUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-blue-400 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all shrink-0 cursor-pointer border border-[#30363d]"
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

        {/* Modal Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border border-[#30363d] cursor-pointer"
          >
            <Printer className="w-4 h-4 text-purple-400" />
            <span>Imprimer l'étiquette</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger (PNG)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
