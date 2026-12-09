"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Printer, Laptop, X, Check, Loader2, Sparkles, ExternalLink } from "lucide-react";
import { printMaterialQrLabel } from "@/lib/qrPrintUtils";

export interface DevicePrintItem {
  id: string;
  reference: string;
  marque?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  modele?: string | null;
  emc?: string | null;
}

interface MultiDevicePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  devices: DevicePrintItem[];
  clientName?: string | null;
  interventionRef?: string | null;
  title?: string | null;
}

export default function MultiDevicePrintModal({
  isOpen,
  onClose,
  devices,
  clientName,
  interventionRef,
  title,
}: MultiDevicePrintModalProps) {
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [isPrintingAll, setIsPrintingAll] = useState(false);
  const [printedIds, setPrintedIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  if (!isOpen) return null;

  const handlePrintDevice = async (device: DevicePrintItem) => {
    try {
      setPrintingId(device.id);
      await printMaterialQrLabel({
        id: device.id,
        reference: device.reference,
        marque: device.marque,
        annee: device.annee,
        taille_ecran: device.taille_ecran,
        modele: device.modele,
        emc: device.emc,
        clientName: clientName || null,
      });
      setPrintedIds((prev) => ({ ...prev, [device.id]: true }));
      showToast(`Étiquette imprimée pour ${device.reference}`);
    } catch (err: any) {
      console.error("Erreur d'impression:", err);
      showToast(`Erreur d'impression : ${err.message || err}`, "error");
    } finally {
      setPrintingId(null);
    }
  };

  const handlePrintAll = async () => {
    if (devices.length === 0) return;
    setIsPrintingAll(true);
    try {
      for (let i = 0; i < devices.length; i++) {
        const device = devices[i];
        setPrintingId(device.id);
        await printMaterialQrLabel({
          id: device.id,
          reference: device.reference,
          marque: device.marque,
          annee: device.annee,
          taille_ecran: device.taille_ecran,
          modele: device.modele,
          emc: device.emc,
          clientName: clientName || null,
        });
        setPrintedIds((prev) => ({ ...prev, [device.id]: true }));
        if (i < devices.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
      showToast(`Toutes les étiquettes (${devices.length}) ont été envoyées à l'impression !`);
    } catch (err: any) {
      console.error("Erreur impression groupée:", err);
      showToast(`Erreur lors de l'impression groupée : ${err.message || err}`, "error");
    } finally {
      setIsPrintingAll(false);
      setPrintingId(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-55 p-4 animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>{title || "Appareils de l'intervention"}</span>
                <span className="text-xs font-mono font-normal text-blue-400 bg-blue-950/60 border border-blue-800/60 px-2 py-0.5 rounded-full">
                  {devices.length} appareil{devices.length > 1 ? "s" : ""}
                </span>
              </h3>
              <p className="text-xs text-[#8b949e]">
                {clientName ? `Client : ${clientName}` : "Consultez la fiche ou imprimez les étiquettes QR"}
                {interventionRef ? ` • ${interventionRef}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-[#8b949e] hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className={`px-6 py-2.5 text-xs font-semibold flex items-center justify-between transition-all ${
            toast.type === "error" ? "bg-rose-950/80 text-rose-300 border-b border-rose-800" : "bg-emerald-950/80 text-emerald-300 border-b border-emerald-800"
          }`}>
            <span>{toast.message}</span>
            <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content: Device list */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1 text-xs">
          <p className="text-xs text-[#8b949e] mb-3">
            Consultez la fiche détaillée ou imprimez l'étiquette QR Code de chaque appareil.
          </p>

          {devices.map((device, idx) => {
            const isPrinting = printingId === device.id;
            const isPrinted = !!printedIds[device.id];

            return (
              <div
                key={device.id || idx}
                className="bg-[#0d1117] border border-[#30363d] hover:border-blue-500/50 rounded-xl p-3.5 flex items-center justify-between gap-3 transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#161b22] border border-[#30363d] rounded-lg text-blue-400 shrink-0">
                    <Laptop className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-white text-sm truncate flex items-center gap-2">
                      <Link
                        href={`/materiel/${device.id}`}
                        className="hover:text-blue-400 hover:underline transition-colors truncate"
                        title={`Ouvrir la fiche de ${device.reference}`}
                      >
                        {device.reference}
                      </Link>
                      {isPrinted && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-1.5 py-0.2 rounded font-sans font-normal">
                          <Check className="w-3 h-3" /> Imprimé
                        </span>
                      )}
                    </div>
                    {(device.marque || device.modele || device.annee || device.taille_ecran || device.emc) && (
                      <p className="text-[11px] text-[#8b949e] truncate">
                        {[device.marque, device.annee ? `(${device.annee})` : null, device.taille_ecran ? `${device.taille_ecran}` : null, device.modele, device.emc ? `EMC ${device.emc}` : null].filter(Boolean).join(" - ")}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/materiel/${device.id}`}
                    className="px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer bg-[#161b22] hover:bg-[#21262d] text-blue-400 hover:text-white border border-[#30363d] hover:border-blue-500/50 shadow-sm"
                    title={`Ouvrir la fiche de ${device.reference}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ouvrir</span>
                  </Link>
                  <button
                    type="button"
                    disabled={isPrinting || isPrintingAll}
                    onClick={() => handlePrintDevice(device)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm border ${
                      isPrinted
                        ? "bg-[#21262d] hover:bg-[#30363d] text-emerald-400 border-[#30363d]"
                        : "bg-blue-600 hover:bg-blue-500 text-white border-blue-500 hover:shadow-blue-500/20"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {isPrinting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    ) : (
                      <Printer className="w-3.5 h-3.5" />
                    )}
                    <span>{isPrinting ? "Impression..." : "Imprimer"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex items-center justify-between gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-semibold border border-[#30363d] transition-all cursor-pointer"
          >
            Fermer
          </button>

          {devices.length > 1 && (
            <button
              type="button"
              disabled={isPrintingAll}
              onClick={handlePrintAll}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isPrintingAll ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <Sparkles className="w-4 h-4 text-blue-200" />
              )}
              <span>
                {isPrintingAll
                  ? "Impression en cours..."
                  : `Imprimer tous les tickets (${devices.length})`}
              </span>
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
