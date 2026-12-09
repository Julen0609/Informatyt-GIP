"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import {
  Laptop,
  Search,
  Plus,
  X,
  Check,
  Key,
  ShieldCheck,
  ExternalLink,
  ChevronRight,
  Sparkles
} from "lucide-react";
import CreateMaterielModal, { CreatedMaterialData } from "./CreateMaterielModal";

export interface ClientMaterialItem {
  id: string;
  reference: string;
  marque?: string | null;
  modele?: string | null;
  emc?: string | null;
  annee?: string | null;
  taille_ecran?: string | null;
  notes?: string | null;
  authenticator?: boolean;
  created_at?: string | null;
  sessions_materiel?: { login_session: string; pass_session: string }[];
}

interface LinkMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string;
  clientName: string;
  interventionId: string;
  onMaterialLinked: (material: ClientMaterialItem) => Promise<void> | void;
  currentlyLinkedIds?: string[];
}

export default function LinkMaterialModal({
  isOpen,
  onClose,
  clientId,
  clientName,
  interventionId,
  onMaterialLinked,
  currentlyLinkedIds = []
}: LinkMaterialModalProps) {
  const [materials, setMaterials] = useState<ClientMaterialItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [linking, setLinking] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // 1. Fetch materials for this client
  const loadClientMaterials = async () => {
    if (!clientId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("materiels" as any)
        .select(`
          id,
          reference,
          marque,
          modele,
          emc,
          annee,
          taille_ecran,
          notes,
          authenticator,
          created_at,
          sessions_materiel (
            login_session,
            pass_session
          )
        `)
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setMaterials((data as any) || []);
    } catch (err: any) {
      console.error("Error loading client materials:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && clientId) {
      loadClientMaterials();
      setSearchQuery("");
    }
  }, [isOpen, clientId]);

  // 2. Filter materials (excluding already linked ones) and sort by created_at descending
  const filteredMaterials = useMemo(() => {
    const linkedSet = new Set(currentlyLinkedIds || []);
    const unlinked = materials.filter(m => !linkedSet.has(m.id));
    if (!searchQuery.trim()) {
      return unlinked.sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
    }
    const q = searchQuery.toLowerCase().trim();
    const matched = unlinked.filter(m => {
      const refMatch = (m.reference || "").toLowerCase().includes(q);
      const marqueMatch = (m.marque || "").toLowerCase().includes(q);
      const modeleMatch = (m.modele || "").toLowerCase().includes(q);
      return refMatch || marqueMatch || modeleMatch;
    });

    // Plus récent en premier
    return matched.sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA;
    });
  }, [materials, searchQuery, currentlyLinkedIds]);

  // 3. Link an existing material to the intervention
  const handleSelectMaterial = async (mat: ClientMaterialItem) => {
    setLinking(true);
    try {
      const { error } = await supabase
        .from("interventions_materiels" as any)
        .upsert(
          [{ intervention_id: interventionId, materiel_id: mat.id }],
          { onConflict: "intervention_id,materiel_id" }
        );

      if (error) throw error;

      await onMaterialLinked(mat);
      showToast(`Appareil ${mat.reference} lié avec succès !`);
      onClose();
    } catch (err: any) {
      console.error("Error linking material to intervention:", err);
      showToast("Erreur lors de la liaison de l'appareil: " + (err.message || err), "error");
    } finally {
      setLinking(false);
    }
  };

  // 4. Handle newly created material
  const handleCreatedMaterial = async (newMat: CreatedMaterialData) => {
    // Automatically link the newly created material to the intervention
    try {
      const { error } = await supabase
        .from("interventions_materiels" as any)
        .upsert(
          [{ intervention_id: interventionId, materiel_id: newMat.id }],
          { onConflict: "intervention_id,materiel_id" }
        );

      if (error) throw error;

      await onMaterialLinked({
        id: newMat.id,
        reference: newMat.reference,
        marque: newMat.marque,
        modele: newMat.modele,
        emc: newMat.emc,
        annee: newMat.annee,
        taille_ecran: newMat.taille_ecran,
        notes: newMat.notes,
        authenticator: newMat.authenticator,
        sessions_materiel: newMat.sessions_materiel
      });

      showToast(`Nouvel appareil ${newMat.reference} créé et lié avec succès !`);
      setShowCreateModal(false);
      onClose();
    } catch (err: any) {
      console.error("Error linking newly created material:", err);
      showToast("Erreur lors de la liaison du nouvel appareil: " + (err.message || err), "error");
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
        <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
          
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-sky-600/20 border border-sky-500/40 rounded-xl text-sky-400 shadow-lg">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Lier un Appareil</h3>
                <p className="text-xs text-[#8b949e]">
                  Appareils du client <strong className="text-sky-400">{clientName || "Sélectionné"}</strong>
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

          {/* Search Bar */}
          <div className="p-4 border-b border-[#30363d] bg-[#161b22] flex-shrink-0 space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#8b949e]" />
              <input
                type="text"
                autoFocus
                placeholder="Rechercher par Netbios, marque, modèle..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-3 text-[#8b949e] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Direct creation action if search doesn't match or to add new */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#8b949e]">
                {materials.length} appareil(s) enregistré(s)
              </span>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 text-blue-400" />
                <span>Nouvel appareil {searchQuery.trim() ? `"${searchQuery.trim()}"` : ""}</span>
              </button>
            </div>
          </div>

          {/* Materials List */}
          <div className="p-4 overflow-y-auto flex-1 space-y-2">
            {loading ? (
              <div className="text-center py-12 text-xs text-[#8b949e]">
                Chargement des appareils...
              </div>
            ) : filteredMaterials.length === 0 ? (
              <div className="p-8 border border-dashed border-[#30363d] rounded-2xl text-center space-y-3 my-2">
                <Laptop className="w-8 h-8 text-[#8b949e] mx-auto opacity-50" />
                <div>
                  <div className="text-white font-bold text-xs">
                    {materials.length === 0
                      ? "Aucun appareil enregistré pour ce client."
                      : `Aucun appareil ne correspond à "${searchQuery}".`}
                  </div>
                  <p className="text-[11px] text-[#8b949e] mt-1">
                    Créez un nouvel appareil pour l'associer immédiatement à cette intervention.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-blue-600/20 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer l'appareil {searchQuery.trim() ? `"${searchQuery.trim()}"` : ""}</span>
                </button>
              </div>
            ) : (
              filteredMaterials.map(mat => {
                const sess = mat.sessions_materiel || [];
                return (
                  <div
                    key={mat.id}
                    onClick={() => !linking && handleSelectMaterial(mat)}
                    className="p-3.5 bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] hover:border-sky-500/60 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sky-400 text-xs group-hover:text-sky-300 transition-colors">
                          {mat.reference}
                        </span>
                        {(mat.marque || mat.modele || mat.annee || mat.taille_ecran || mat.emc) && (
                          <span className="text-xs text-white font-medium truncate">
                            {[mat.marque, mat.annee ? `(${mat.annee})` : null, mat.taille_ecran ? `${mat.taille_ecran}` : null, mat.modele, mat.emc ? `EMC ${mat.emc}` : null].filter(Boolean).join(" ")}
                          </span>
                        )}
                        {mat.authenticator && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-950/50 text-emerald-300 border border-emerald-800/60">
                            <ShieldCheck className="w-2.5 h-2.5" /> 2FA
                          </span>
                        )}
                      </div>

                      {/* Sessions list summary */}
                      {sess.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 items-center pt-0.5">
                          <Key className="w-3 h-3 text-amber-400 shrink-0" />
                          {sess.map((s, i) => (
                            <span key={i} className="text-[10px] bg-[#161b22] border border-[#30363d] px-2 py-0.5 rounded text-[#8b949e]">
                              <strong className="text-white">{s.login_session || "User"}</strong>: <span className="font-mono text-amber-300 font-bold">{s.pass_session || "Aucun"}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={linking}
                      className="px-3 py-1.5 bg-[#161b22] group-hover:bg-sky-600 text-[#8b949e] group-hover:text-white border border-[#30363d] group-hover:border-sky-500 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 shrink-0"
                    >
                      <span>Lier</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-3 flex justify-between items-center flex-shrink-0">
            <span className="text-[11px] text-[#8b949e]">
              Cliquez sur un appareil pour l'associer instantanément.
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>

      {/* Complete Material Creation Modal */}
      {showCreateModal && (
        <CreateMaterielModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          clientId={clientId}
          clientName={clientName}
          initialReference={searchQuery}
          onCreated={handleCreatedMaterial}
        />
      )}
    </>
  );
}
