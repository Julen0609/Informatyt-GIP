"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  QrCode,
  X,
  Copy,
  Check,
  Download,
  Phone,
  Mail,
  MapPin,
  User,
  Building,
  Smartphone
} from "lucide-react";
import { generateVCard, ClientContactData } from "@/lib/clientContactUtils";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface ClientVCardQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: ClientContactData | null;
}

export default function ClientVCardQrModal({
  isOpen,
  onClose,
  client
}: ClientVCardQrModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [vCardString, setVCardString] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen || !client) return;

    setLoading(true);
    const vcf = generateVCard(client);
    setVCardString(vcf);

    QRCode.toDataURL(vcf, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0a0d12",
        light: "#ffffff"
      },
      errorCorrectionLevel: "M"
    })
      .then((url) => {
        setQrDataUrl(url);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error generating vCard QR Code:", err);
        setLoading(false);
      });
  }, [isOpen, client]);

  if (!isOpen || !client) return null;

  const clientDisplayName = client.societe
    ? (client.nom || client.prenom ? `${client.societe} (${[client.prenom, client.nom?.toUpperCase()].filter(Boolean).join(" ")})` : client.societe)
    : [client.prenom, client.nom?.toUpperCase()].filter(Boolean).join(" ") || "Client";

  const primaryPhone = client.telephones_client?.[0]?.numero || client.phone || "";

  const handleCopyVCard = () => {
    if (!vCardString) return;
    navigator.clipboard.writeText(vCardString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadVcf = () => {
    if (!vCardString) return;
    const blob = new Blob([vCardString], { type: "text/vcard;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const filename = `${(client.nom || client.societe || "contact").replace(/[^a-zA-Z0-9]/g, "_")}.vcf`;
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div
        className="relative w-full max-w-md bg-[#161b22] border border-[#30363d] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#0d1117]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Fiche Contact vCard
              </h2>
              <p className="text-xs text-[#8b949e]">
                Scanner pour ajouter aux contacts du smartphone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-xl hover:bg-[#21262d] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Client summary badge */}
          <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              {client.societe ? (
                <Building className="w-4 h-4 text-purple-400 shrink-0" />
              ) : (
                <User className="w-4 h-4 text-blue-400 shrink-0" />
              )}
              <span className="font-bold text-sm text-white truncate">
                {clientDisplayName}
              </span>
            </div>

            <div className="text-xs space-y-1 text-[#8b949e] pl-6">
              {primaryPhone && (
                <div className="flex items-center gap-1.5 text-emerald-400 font-mono">
                  <Phone className="w-3 h-3" />
                  <span>{primaryPhone}</span>
                </div>
              )}
              {client.email && (
                <div className="flex items-center gap-1.5 truncate">
                  <Mail className="w-3 h-3 text-blue-400" />
                  <span className="truncate">{client.email}</span>
                </div>
              )}
              {(client.ville || client.adresse) && (
                <div className="flex items-center gap-1.5 truncate text-amber-400/90">
                  <MapPin className="w-3 h-3" />
                  <span className="truncate">{[client.adresse, client.ville].filter(Boolean).join(", ")}</span>
                </div>
              )}
            </div>
          </div>

          {/* QR Code Container */}
          <div className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl shadow-inner mx-auto max-w-[280px]">
            {loading ? (
              <div className="w-64 h-64 flex items-center justify-center text-gray-500 text-sm">
                Génération du QR code vCard...
              </div>
            ) : qrDataUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrDataUrl}
                alt="QR Code vCard Contact"
                className="w-64 h-64 object-contain rounded-lg"
              />
            ) : (
              <div className="w-64 h-64 flex items-center justify-center text-red-500 text-sm">
                Erreur lors de la génération
              </div>
            )}
          </div>

          {/* Instructions */}
          <div className="flex items-center gap-2.5 px-3 py-2 bg-purple-950/30 border border-purple-800/40 rounded-xl text-purple-200 text-xs">
            <Smartphone className="w-4 h-4 text-purple-400 shrink-0" />
            <span>Ouvrez l&apos;appareil photo de votre téléphone pour ajouter instantanément ce contact dans votre carnet d&apos;adresses.</span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleDownloadVcf}
              disabled={loading || !vCardString}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-purple-600/20 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger (.vcf)</span>
            </button>

            <button
              type="button"
              onClick={handleCopyVCard}
              disabled={loading || !vCardString}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-[#21262d] hover:bg-[#30363d] disabled:opacity-50 text-gray-200 hover:text-white rounded-xl text-xs font-semibold border border-[#30363d] transition-all cursor-pointer"
              title="Copier le format brut vCard"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-400">Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copier vCard</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
