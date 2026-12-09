"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  X,
  Check,
  Star,
  FolderPlus,
  AlertCircle
} from "lucide-react";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

export interface CatalogueGroupItem {
  id: string;
  nom: string;
  description?: string | null;
  color?: string | null;
  is_default: boolean;
  created_at?: string | null;
}

interface ManageCatalogueGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: CatalogueGroupItem[];
  onGroupsUpdated: () => void;
}

const COLOR_PRESETS = [
  "#3b82f6", // Blue
  "#10b981", // Emerald
  "#8b5cf6", // Purple
  "#f59e0b", // Amber
  "#ec4899", // Pink
  "#06b6d4", // Cyan
  "#f97316", // Orange
  "#64748b", // Slate
];

export default function ManageCatalogueGroupsModal({
  isOpen,
  onClose,
  groups,
  onGroupsUpdated
}: ManageCatalogueGroupsModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [isEditing, setIsEditing] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);

  const [form, setForm] = useState({
    nom: "",
    description: "",
    color: "#3b82f6",
    is_default: false
  });

  const [loading, setLoading] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<CatalogueGroupItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleStartCreate = () => {
    setEditingGroupId(null);
    setForm({
      nom: "",
      description: "",
      color: "#3b82f6",
      is_default: groups.length === 0
    });
    setIsEditing(true);
    setErrorMsg(null);
  };

  const handleStartEdit = (group: CatalogueGroupItem) => {
    setEditingGroupId(group.id);
    setForm({
      nom: group.nom,
      description: group.description || "",
      color: group.color || "#3b82f6",
      is_default: !!group.is_default
    });
    setIsEditing(true);
    setErrorMsg(null);
  };

  const handleCancelForm = () => {
    setIsEditing(false);
    setEditingGroupId(null);
    setErrorMsg(null);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim()) {
      setErrorMsg("Le nom du groupe est obligatoire.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      if (form.is_default) {
        // If this group is set as default, unset is_default for other groups
        await supabase
          .from("catalogue_groupes" as any)
          .update({ is_default: false })
          .neq("id", editingGroupId || "00000000-0000-0000-0000-000000000000");
      }

      if (editingGroupId) {
        // Update
        const { error } = await supabase
          .from("catalogue_groupes" as any)
          .update({
            nom: form.nom.trim(),
            description: form.description.trim() || null,
            color: form.color,
            is_default: form.is_default
          })
          .eq("id", editingGroupId);

        if (error) throw error;
      } else {
        // Insert
        const { error } = await supabase
          .from("catalogue_groupes" as any)
          .insert([{
            nom: form.nom.trim(),
            description: form.description.trim() || null,
            color: form.color,
            is_default: form.is_default
          }]);

        if (error) throw error;
      }

      setIsEditing(false);
      setEditingGroupId(null);
      onGroupsUpdated();
    } catch (err: any) {
      console.error("Error saving catalogue group:", err);
      setErrorMsg(err.message || "Erreur lors de la sauvegarde du groupe.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!groupToDelete) return;
    setIsDeleting(true);

    try {
      const { error } = await supabase
        .from("catalogue_groupes" as any)
        .delete()
        .eq("id", groupToDelete.id);

      if (error) throw error;

      setGroupToDelete(null);
      onGroupsUpdated();
    } catch (err: any) {
      console.error("Error deleting catalogue group:", err);
      setErrorMsg(err.message || "Erreur lors de la suppression du groupe.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        {...backdropHandlers}
      >
        <div 
          className="w-full max-w-2xl bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 text-left"
        >
          {/* Header */}
          <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-tr from-indigo-600 to-indigo-500 rounded-lg text-white shadow-lg">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Gestion des Groupes de Catalogue</h3>
                <p className="text-xs text-[#8b949e]">
                  Créez et organisez vos catalogues spécialisés (VIP, Entreprise, etc.)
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

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-6">
            {errorMsg && (
              <div className="p-3 bg-red-950/40 border border-red-800/60 rounded-xl text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* If not in create/edit mode, show group list */}
            {!isEditing ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#8b949e]">
                    {groups.length} {groups.length > 1 ? "groupes configurés" : "groupe configuré"}
                  </span>
                  <button
                    type="button"
                    onClick={handleStartCreate}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-indigo-900/40 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Créer un Groupe
                  </button>
                </div>

                {groups.length === 0 ? (
                  <div className="py-8 text-center text-[#8b949e] bg-[#0d1117] rounded-xl border border-[#30363d] p-6 space-y-2">
                    <FolderPlus className="w-8 h-8 mx-auto text-[#30363d]" />
                    <p className="font-bold text-white text-sm">Aucun groupe de catalogue</p>
                    <p className="text-xs">Cliquez sur le bouton ci-dessus pour créer le premier groupe.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {groups.map(grp => (
                      <div
                        key={grp.id}
                        className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between hover:border-[#484f58] transition-all group"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-4 h-4 rounded-full flex-shrink-0 shadow-sm"
                            style={{ backgroundColor: grp.color || "#3b82f6" }}
                          />
                          <div>
                            <h4 className="font-bold text-white text-sm">{grp.nom}</h4>
                            {grp.description && (
                              <p className="text-xs text-[#8b949e] mt-0.5 line-clamp-1">
                                {grp.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(grp)}
                            className="p-2 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
                            title="Modifier le groupe"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGroupToDelete(grp)}
                            className="p-2 text-[#8b949e] hover:text-red-400 rounded-lg hover:bg-red-500/10 transition-all cursor-pointer"
                            title="Supprimer le groupe"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Create / Edit Form */
              <form onSubmit={handleSaveGroup} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#30363d]">
                  <h4 className="font-bold text-white text-sm">
                    {editingGroupId ? "Modifier le groupe" : "Nouveau groupe de catalogue"}
                  </h4>
                  <button
                    type="button"
                    onClick={handleCancelForm}
                    className="text-xs text-[#8b949e] hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                    Nom du groupe *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nom}
                    onChange={e => setForm(prev => ({ ...prev, nom: e.target.value }))}
                    placeholder="Ex: VIP Entreprise, Particuliers, Pack Premium..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                    Description (optionnelle)
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Détails sur l'usage de ce groupe..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                {/* Color Selection */}
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                    Couleur du badge
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      {COLOR_PRESETS.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, color: c }))}
                          className={`w-7 h-7 rounded-lg border-2 transition-all cursor-pointer ${
                            form.color === c ? "border-white scale-110 shadow-lg" : "border-transparent opacity-70 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <input
                      type="color"
                      value={form.color}
                      onChange={e => setForm(prev => ({ ...prev, color: e.target.value }))}
                      className="w-8 h-8 rounded-lg bg-transparent border-0 cursor-pointer"
                      title="Choisir une couleur personnalisée"
                    />
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#30363d]">
                  <button
                    type="button"
                    onClick={handleCancelForm}
                    className="px-4 py-2.5 bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-white hover:bg-[#30363d] transition-all cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-indigo-900/40 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>{editingGroupId ? "Mettre à jour" : "Créer le groupe"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Footer */}
          <div className="bg-[#0d1117] border-t border-[#30363d] px-6 py-4 flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-white hover:bg-[#30363d] transition-all cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(groupToDelete)}
        title="Supprimer le groupe de catalogue"
        message={`Êtes-vous sûr de vouloir supprimer le groupe "${groupToDelete?.nom}" ? Les articles et clients associés perdront cette assignation.`}
        confirmLabel="Supprimer définitivement"
        isDeleting={isDeleting}
        onConfirm={handleDeleteGroup}
        onClose={() => setGroupToDelete(null)}
      />
    </>
  );
}
