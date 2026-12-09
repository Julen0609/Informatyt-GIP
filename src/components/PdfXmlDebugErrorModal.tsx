"use client";

import React, { useState } from "react";
import { AlertCircle, X, Copy, Check, FileCode, Database, Terminal } from "lucide-react";

interface PdfXmlDebugErrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  errorMessage: string;
  xmlRaw?: string | null;
  partialData?: any | null;
}

export default function PdfXmlDebugErrorModal({
  isOpen,
  onClose,
  errorMessage,
  xmlRaw,
  partialData
}: PdfXmlDebugErrorModalProps) {
  const [activeTab, setActiveTab] = useState<"error" | "xml" | "partial">("error");
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopyXml = () => {
    if (!xmlRaw) return;
    navigator.clipboard.writeText(xmlRaw);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#0d1117] border border-red-500/40 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl shadow-red-950/30 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#30363d] bg-[#161b22]/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Échec de l&apos;import Factur-X
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30 font-medium">
                  Zéro Fallback Silencieux
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Diagnostic de l&apos;extraction du flux XML Factur-X / ZUGFeRD
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#30363d] bg-[#161b22]/50 px-6 gap-2 pt-2">
          <button
            onClick={() => setActiveTab("error")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg transition border-b-2 ${
              activeTab === "error"
                ? "border-red-500 text-red-400 bg-[#0d1117]"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="w-4 h-4" />
            Message & Diagnostic
          </button>
          <button
            onClick={() => setActiveTab("partial")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg transition border-b-2 ${
              activeTab === "partial"
                ? "border-amber-500 text-amber-400 bg-[#0d1117]"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Database className="w-4 h-4" />
            Données décryptées ({partialData?.produits_et_prestations?.length || 0} items)
          </button>
          <button
            onClick={() => setActiveTab("xml")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg transition border-b-2 ${
              activeTab === "xml"
                ? "border-cyan-500 text-cyan-400 bg-[#0d1117]"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <FileCode className="w-4 h-4" />
            Fichier XML brut {xmlRaw ? `(${xmlRaw.length} car.)` : "(Absent)"}
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeTab === "error" && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-950/30 border border-red-500/30 text-red-200 text-sm leading-relaxed">
                <span className="font-bold text-red-400">Erreur : </span>
                {errorMessage}
              </div>

              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-300 space-y-2">
                <p className="font-semibold text-slate-200">🔍 Pourquoi cette interruption bloquante ?</p>
                <p>
                  Le système utilise une cascade déterministe à 2 niveaux : le flux XML normé Factur-X / ZUGFeRD (Niveau 1), puis le moteur géométrique 2D et mathématique (Niveau 2 &amp; 3).
                </p>
                <p>
                  Si cette interruption survient, cela signifie que le PDF ne contient pas de fichier XML embarqué et que l&apos;analyse géométrique 2D n&apos;a pas pu valider avec certitude le tableau de facturation (lignes mathématiquement cohérentes, en-tête introuvable ou scan rasterisé).
                </p>
              </div>
            </div>
          )}

          {activeTab === "partial" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                État des informations que le parseur avait réussi à extraire avant l&apos;interruption :
              </p>
              <pre className="p-4 rounded-xl bg-black/60 border border-slate-800 text-xs font-mono text-emerald-400 overflow-x-auto max-h-[50vh]">
                {JSON.stringify(partialData || { info: "Aucune donnée partielle" }, null, 2)}
              </pre>
            </div>
          )}

          {activeTab === "xml" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">
                  Flux XML complet extrait du conteneur PDF :
                </p>
                {xmlRaw && (
                  <button
                    onClick={handleCopyXml}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white border border-slate-700 transition"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copié !
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        Copier le XML
                      </>
                    )}
                  </button>
                )}
              </div>
              {xmlRaw ? (
                <pre className="p-4 rounded-xl bg-black/60 border border-slate-800 text-xs font-mono text-cyan-300 overflow-x-auto max-h-[50vh] whitespace-pre-wrap break-all">
                  {xmlRaw}
                </pre>
              ) : (
                <div className="p-6 text-center text-slate-500 bg-slate-900/40 rounded-xl border border-slate-800">
                  Aucun contenu XML n&apos;a pu être extrait du fichier PDF.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-[#30363d] bg-[#161b22]/80 gap-3">
          {xmlRaw && (
            <button
              onClick={handleCopyXml}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700 transition"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  XML copié dans le presse-papier
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-400" />
                  Copier le XML brut
                </>
              )}
            </button>
          )}
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition shadow-lg shadow-red-900/30"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
