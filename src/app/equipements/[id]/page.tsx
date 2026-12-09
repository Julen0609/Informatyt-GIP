"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatParisDate, formatParisDateTime } from "@/lib/dateUtils";
import {
  ArrowLeft,
  User,
  Building,
  Phone,
  Mail,
  FileText,
  Edit,
  Trash2,
  Calendar,
  Layers,
  QrCode,
  Sparkles,
  ExternalLink,
  Printer,
  ShieldCheck,
  Tag,
  AlertCircle,
  Copy,
  Check,
  MapPin,
  Clock
} from "lucide-react";
import { Equipement } from "@/types/equipement";
import EquipementModal from "@/components/EquipementModal";
import EquipementQrModal from "@/components/EquipementQrModal";
import { handleSmartBack } from "@/lib/navigationHistory";
import { ClientDetailsModal } from "@/components/ClientDetailsModal";
import PhoneLink from "@/components/PhoneLink";
import WhatsAppButton from "@/components/WhatsAppButton";

interface ClientData {
  id: string;
  nom: string | null;
  prenom: string | null;
  societe: string | null;
  email: string | null;
  phone: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville: string | null;
}

export default function EquipementDetailPage() {
  const params = useParams();
  const router = useRouter();
  const equipementId = params?.id as string;

  const [equipement, setEquipement] = useState<Equipement | null>(null);
  const [client, setClient] = useState<ClientData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isClientModalOpen, setIsClientModalOpen] = useState<boolean>(false);

  // Copy feedback
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Fetch equipement and associated client
  const fetchEquipementData = useCallback(async () => {
    if (!equipementId) return;
    setLoading(true);
    setError(null);

    try {
      const { data: eqData, error: eqErr } = await supabase
        .from("equipements" as any)
        .select("*")
        .eq("id", equipementId)
        .single();

      if (eqErr) throw eqErr;
      if (!eqData) throw new Error("Équipement introuvable");

      const item = eqData as any as Equipement;
      setEquipement(item);

      if (item.client_id) {
        const { data: clData, error: clErr } = await supabase
          .from("clients" as any)
          .select("id, nom, prenom, societe, email, phone, adresse, code_postal, ville")
          .eq("id", item.client_id)
          .single();

        if (!clErr && clData) {
          setClient(clData as any);
        } else {
          setClient(null);
        }
      } else {
        setClient(null);
      }
    } catch (err: any) {
      console.error("Error fetching equipement details:", err);
      setError(err.message || "Impossible de charger cet équipement.");
    } finally {
      setLoading(false);
    }
  }, [equipementId]);

  useEffect(() => {
    fetchEquipementData();
  }, [fetchEquipementData]);

  const handleCopy = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleDeleteEquipement = async () => {
    if (!equipement) return;
    setIsDeleting(true);
    try {
      const { error: delErr } = await supabase
        .from("equipements" as any)
        .delete()
        .eq("id", equipement.id);

      if (delErr) throw delErr;
      router.push("/materiel");
    } catch (err: any) {
      console.error("Error deleting equipement:", err);
      setError("Erreur lors de la suppression : " + err.message);
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  };

  const clientDisplayName = client
    ? (client.societe?.trim()
      ? client.societe.trim()
      : [client.prenom, client.nom].filter(Boolean).join(" ") || "Client sans nom")
    : null;

  const getEtatBadge = (etat: string) => {
    switch (etat) {
      case "Fonctionnel":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/70 border border-emerald-800/90 text-emerald-300 flex items-center gap-1.5 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Fonctionnel</span>
          </span>
        );
      case "A tester":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-950/70 border border-amber-800/90 text-amber-300 flex items-center gap-1.5 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span>À tester</span>
          </span>
        );
      case "HS":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-950/70 border border-rose-800/90 text-rose-300 flex items-center gap-1.5 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
            <span>Hors Service (HS)</span>
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-800 text-gray-300">
            {etat}
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0d12] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-[#8b949e] font-medium">Chargement de l'équipement...</p>
        </div>
      </div>
    );
  }

  if (error || !equipement) {
    return (
      <div className="min-h-screen bg-[#0a0d12] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#161b22] border border-[#30363d] rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 bg-rose-950/60 border border-rose-800 text-rose-400 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-white">Équipement introuvable</h2>
          <p className="text-xs text-[#8b949e]">{error || "Cet équipement n'existe pas ou a été supprimé."}</p>
          <button
            type="button"
            onClick={() => handleSmartBack(router, "/materiel")}
            className="w-full py-2.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-bold rounded-xl transition-all border border-[#30363d] cursor-pointer"
          >
            Retour au parc matériel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0d12] text-white">
      {/* Top Header / Navigation */}
      <div className="bg-[#161b22] border-b border-[#30363d] sticky top-0 z-30 shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSmartBack(router, "/materiel")}
              className="p-2 bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-white rounded-xl border border-[#30363d] transition-all cursor-pointer"
              title="Retour"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#8b949e]">
              <Link href="/materiel" className="hover:text-white transition-colors">
                Matériel & Équipements
              </Link>
              <span>/</span>
              <span className="text-purple-400 font-semibold truncate max-w-[200px] sm:max-w-xs">
                {equipement.nom}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="px-3.5 py-2 bg-[#0d1117] hover:bg-purple-950/40 text-purple-300 hover:text-purple-200 border border-purple-800/60 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-purple-400" />
              <span className="hidden sm:inline">Étiquette QR</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-blue-900/30 transition-all border border-blue-500/30 cursor-pointer"
            >
              <Edit className="w-4 h-4" />
              <span>Modifier</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(true)}
              className="p-2 bg-[#0d1117] hover:bg-rose-950/40 text-[#8b949e] hover:text-rose-400 border border-[#30363d] hover:border-rose-800/60 rounded-xl transition-all cursor-pointer"
              title="Supprimer l'équipement"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Main Equipment Banner */}
        <div className="bg-gradient-to-r from-[#161b22] to-[#1c2128] border border-[#30363d] rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="px-3 py-1 bg-purple-950/70 border border-purple-800 text-purple-300 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-sm">
                  <Layers className="w-3.5 h-3.5 text-purple-400" />
                  <span>{equipement.type}</span>
                </span>
                {getEtatBadge(equipement.etat)}
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {equipement.nom}
              </h1>
              <div className="flex items-center gap-4 text-xs text-[#8b949e] flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-400" />
                  <span>Date équipement : <strong className="text-gray-200">{formatParisDate(equipement.date_equipement || equipement.created_at)}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-gray-500" />
                  <span>Enregistré le {formatParisDate(equipement.created_at)}</span>
                </div>
              </div>
            </div>

            {/* Quick QR preview trigger */}
            <div className="shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="p-3 bg-[#0d1117] hover:bg-[#161b22] border border-[#30363d] hover:border-purple-500/50 rounded-2xl flex items-center gap-3 transition-all cursor-pointer group shadow-md"
              >
                <div className="p-2 bg-purple-950/60 rounded-xl border border-purple-800/80 text-purple-400 group-hover:scale-105 transition-transform">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="text-left pr-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1">
                    <span>Imprimer Étiquette</span>
                    <Sparkles className="w-3 h-3 text-purple-400" />
                  </div>
                  <div className="text-[10px] text-[#8b949e]">Format 60x40mm</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* 2 Columns Grid: Client & Details */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* LEFT COLUMN: Client Card (1 Col) */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-blue-950/60 border border-blue-800/80 text-blue-400 rounded-lg">
                    <User className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-white">Client Associé</h3>
                </div>
                {client && (
                  <button
                    type="button"
                    onClick={() => setIsClientModalOpen(true)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>Fiche</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              {client ? (
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-bold text-white">{clientDisplayName}</div>
                    {client.societe && (client.nom || client.prenom) && (
                      <div className="text-[11px] text-[#8b949e] flex items-center gap-1 mt-0.5">
                        <Building className="w-3 h-3 text-gray-500" />
                        <span>Société : {client.societe}</span>
                      </div>
                    )}
                  </div>

                  {client.phone && (
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-gray-300">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <PhoneLink phone={client.phone} className="hover:text-emerald-400 font-mono transition-colors" />
                        <WhatsAppButton phone={client.phone} size="icon-only" />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(client.phone!, "phone")}
                        className="text-[#8b949e] hover:text-white transition-colors cursor-pointer p-1"
                        title="Copier le numéro"
                      >
                        {copiedField === "phone" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}

                  {client.email && (
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-gray-300 truncate mr-2">
                        <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <a href={`mailto:${client.email}`} className="hover:text-blue-400 truncate transition-colors">
                          {client.email}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(client.email!, "email")}
                        className="text-[#8b949e] hover:text-white transition-colors cursor-pointer p-1 shrink-0"
                        title="Copier l'email"
                      >
                        {copiedField === "email" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}

                  {client.adresse && (
                    <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-start gap-2 text-xs text-gray-300">
                      <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      <span>{[client.adresse, client.code_postal, client.ville].filter(Boolean).join(", ")}</span>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="w-full py-2 bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] text-xs font-semibold text-[#8b949e] hover:text-white rounded-xl transition-all cursor-pointer"
                    >
                      Changer l'assignation du client
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#0d1117] border border-dashed border-[#30363d] rounded-xl text-center space-y-2">
                  <p className="text-xs text-[#8b949e]">Cet équipement est actuellement en stock (aucun client assigné).</p>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(true)}
                    className="px-3 py-1.5 bg-blue-950/60 hover:bg-blue-900/60 border border-blue-800 text-blue-300 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Assigner un client</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Identifier & QR Info Card */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-sm">
              <h4 className="text-xs font-bold text-[#8b949e] uppercase tracking-wider">Identifiant Unique</h4>
              <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-purple-300 truncate">
                  {equipement.id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(equipement.id, "id")}
                  className="text-[#8b949e] hover:text-white p-1 cursor-pointer"
                  title="Copier l'identifiant"
                >
                  {copiedField === "id" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Notes & Specifications (2 Cols) */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Notes & Description Card */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-950/60 border border-amber-800/80 text-amber-400 rounded-lg">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-white">Notes & Remarques Techniques</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Modifier</span>
                </button>
              </div>

              {equipement.notes && equipement.notes.trim() ? (
                <div className="p-4 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-gray-300 whitespace-pre-wrap leading-relaxed">
                  {equipement.notes}
                </div>
              ) : (
                <div className="p-6 bg-[#0d1117] border border-dashed border-[#30363d] rounded-xl text-center">
                  <p className="text-xs text-[#8b949e] italic">Aucune note ou observation enregistrée pour cet équipement.</p>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(true)}
                    className="mt-2 text-xs text-blue-400 hover:underline font-medium cursor-pointer"
                  >
                    + Ajouter une note
                  </button>
                </div>
              )}
            </div>

            {/* Specifications Summary */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 border-b border-[#30363d]/60 pb-3">
                <div className="p-1.5 bg-indigo-950/60 border border-indigo-800/80 text-indigo-400 rounded-lg">
                  <Tag className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Fiche d'Équipement</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
                  <span className="text-[#8b949e] block mb-1 font-semibold">Type de composant / matériel</span>
                  <span className="font-bold text-white text-sm">{equipement.type}</span>
                </div>

                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
                  <span className="text-[#8b949e] block mb-1 font-semibold">Statut opérationnel</span>
                  <div className="mt-0.5">{getEtatBadge(equipement.etat)}</div>
                </div>

                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
                  <span className="text-[#8b949e] block mb-1 font-semibold">Date d'affectation / achat</span>
                  <span className="font-mono font-bold text-gray-200">
                    {formatParisDate(equipement.date_equipement || equipement.created_at)}
                  </span>
                </div>

                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl">
                  <span className="text-[#8b949e] block mb-1 font-semibold">Date d'enregistrement système</span>
                  <span className="font-mono text-gray-300">
                    {formatParisDateTime(equipement.created_at)}
                  </span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* EDIT MODAL */}
      <EquipementModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        equipement={equipement}
        onSaved={() => {
          fetchEquipementData();
          setIsEditModalOpen(false);
        }}
      />

      {/* QR CODE MODAL */}
      <EquipementQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        equipement={equipement}
        clientName={clientDisplayName}
      />

      {/* CLIENT DETAILS MODAL */}
      {client && (
        <ClientDetailsModal
          isOpen={isClientModalOpen}
          onClose={() => setIsClientModalOpen(false)}
          client={client as any}
        />
      )}

      {/* CONFIRM DELETE MODAL */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-rose-900/60 max-w-md w-full rounded-2xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-rose-950/60 border border-rose-800 text-rose-400 rounded-full flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-base font-bold text-white">Supprimer cet équipement ?</h3>
              <p className="text-xs text-[#8b949e] leading-relaxed">
                Êtes-vous sûr de vouloir supprimer définitivement <strong>"{equipement.nom}"</strong> ? Cette action est irréversible.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isDeleting}
                className="w-1/2 py-2.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl transition-all cursor-pointer border border-[#30363d]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDeleteEquipement}
                disabled={isDeleting}
                className="w-1/2 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-rose-950/50 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? "Suppression..." : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
