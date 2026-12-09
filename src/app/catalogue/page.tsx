"use client";

import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {
  Package,
  Wrench,
  Plus,
  Trash2,
  Edit2,
  Copy,
  Search,
  CheckCircle,
  X,
  Layers,
  Star,
  Archive,
  ArchiveRestore,
  ListTodo,
  ChevronDown,
  Calculator,
  Save,
  Repeat
} from "lucide-react";
import { NumericInput } from "@/components/NumericInput";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import ManageCatalogueGroupsModal, { CatalogueGroupItem } from "@/components/ManageCatalogueGroupsModal";
import ManageCatalogueTasksModal from "@/components/ManageCatalogueTasksModal";
import { useDbHistory, dbHistoryManager } from "@/lib/history";
import {
  DuplicateCatalogueItemCommand,
  DeleteCatalogueItemCommand,
  EditCatalogueItemCommand
} from "@/lib/catalogueCommands";
import { HistoryShortcuts, HistoryFloatingButtons } from "@/components/UndoRedoWidget";
import CatalogueGridSkeleton from "@/components/CatalogueGridSkeleton";
import CustomSelect from "@/components/CustomSelect";

interface ProduitTypeItem {
  id: string;
  nom: string;
  description?: string | null;
  prix_vente_ht: number;
  prix_achat_ht: number;
  catalogue_group_id?: string | null;
  is_archived?: boolean | null;
  created_at?: string | null;
}

interface PrestationTypeItem {
  id: string;
  nom: string;
  description?: string | null;
  prix_ht: number;
  is_hourly: boolean;
  catalogue_group_id?: string | null;
  is_temp?: boolean | null;
  is_archived?: boolean | null;
  created_at?: string | null;
}

interface AbonnementVenteTypeItem {
  id: string;
  nom: string;
  description?: string | null;
  prix_vente_ht: number;
  prix_achat_ht: number;
  frequence: "annuel" | "mensuel";
  catalogue_group_id?: string | null;
  is_archived?: boolean | null;
  created_at?: string | null;
}

export default function CataloguePage() {
  const [activeTab, setActiveTab] = useState<"produits" | "prestations" | "abonnements">("produits");
  const [loading, setLoading] = useState(true);

  // Data lists
  const [produits, setProduits] = useState<ProduitTypeItem[]>([]);
  const [prestations, setPrestations] = useState<PrestationTypeItem[]>([]);
  const [abonnementsVente, setAbonnementsVente] = useState<AbonnementVenteTypeItem[]>([]);
  const [catalogueGroups, setCatalogueGroups] = useState<CatalogueGroupItem[]>([]);

  // Filter by Group
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>("all");
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState<boolean>(false);
  const groupDropdownRef = useRef<HTMLDivElement>(null);
  const [showArchived, setShowArchived] = useState<boolean>(false);

  // Groups Management Modal
  const [isManageGroupsModalOpen, setIsManageGroupsModalOpen] = useState(false);

  // Tasks Management Modal
  const [selectedTaskItem, setSelectedTaskItem] = useState<{ id: string; type: "prestation" | "produit" | "abonnement_vente"; nom: string } | null>(null);

  // Highlighted Duplicated IDs (Glow in orange until hovered)
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set());

  const removeHighlight = (id: string) => {
    setHighlightedIds(prev => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(e.target as Node)) {
        setIsGroupDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getSelectedGroupInfo = () => {
    if (selectedGroupFilter === "all") {
      return { label: "Tous les groupes", color: "#8b949e" };
    }
    if (selectedGroupFilter === "default") {
      return { label: "Catalogue par défaut", color: "#3b82f6" };
    }
    const found = catalogueGroups.find(g => g.id === selectedGroupFilter);
    return { label: found?.nom || "Groupe personnalisé", color: found?.color || "#3b82f6" };
  };

  const selectedGroupInfo = getSelectedGroupInfo();
  const catalogueGroupOptions = [
    { value: "", label: "Catalogue par défaut" },
    ...catalogueGroups.map(g => ({ value: g.id, label: g.nom, color: g.color || "#3b82f6" }))
  ];

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [itemToArchive, setItemToArchive] = useState<{ item: ProduitTypeItem | PrestationTypeItem | AbonnementVenteTypeItem; type: "produit" | "prestation" | "abonnement_vente" } | null>(null);

  // Modals Add
  const [isAddProduitModalOpen, setIsAddProduitModalOpen] = useState(false);
  const [produitForm, setProduitForm] = useState({
    nom: "",
    description: "",
    prix_vente_ht: 0,
    prix_achat_ht: 0,
    catalogue_group_id: ""
  });

  const [isAddPrestaModalOpen, setIsAddPrestaModalOpen] = useState(false);
  const [prestaForm, setPrestaForm] = useState({
    nom: "",
    description: "",
    prix_ht: 0,
    is_hourly: false,
    catalogue_group_id: ""
  });

  const [isAddAbonnementModalOpen, setIsAddAbonnementModalOpen] = useState(false);
  const [abonnementForm, setAbonnementForm] = useState<{
    nom: string;
    description: string;
    prix_vente_ht: number;
    prix_achat_ht: number;
    frequence: "annuel" | "mensuel";
    catalogue_group_id: string;
  }>({
    nom: "",
    description: "",
    prix_vente_ht: 0,
    prix_achat_ht: 0,
    frequence: "annuel",
    catalogue_group_id: ""
  });

  // Modals Edit
  const [isEditProduitModalOpen, setIsEditProduitModalOpen] = useState(false);
  const [editProduitForm, setEditProduitForm] = useState<{
    id: string;
    nom: string;
    description: string;
    prix_vente_ht: number;
    prix_achat_ht: number;
    catalogue_group_id: string;
  } | null>(null);

  const [isEditPrestaModalOpen, setIsEditPrestaModalOpen] = useState(false);
  const [editPrestaForm, setEditPrestaForm] = useState<{
    id: string;
    nom: string;
    description: string;
    prix_ht: number;
    is_hourly: boolean;
    catalogue_group_id: string;
  } | null>(null);

  const [isEditAbonnementModalOpen, setIsEditAbonnementModalOpen] = useState(false);
  const [editAbonnementForm, setEditAbonnementForm] = useState<{
    id: string;
    nom: string;
    description: string;
    prix_vente_ht: number;
    prix_achat_ht: number;
    frequence: "annuel" | "mensuel";
    catalogue_group_id: string;
  } | null>(null);

  // Custom Delete Modal State
  const [itemToDelete, setItemToDelete] = useState<{ id: string; nom: string; type: "produit" | "prestation" | "abonnement_vente" } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Notification Toast
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const { undo, redo, canUndo, canRedo, pushExecuted } = useDbHistory();

  useEffect(() => {
    dbHistoryManager.setToastNotifier((msg) => showToast(msg));
    return () => dbHistoryManager.setToastNotifier(null);
  }, []);

  useEffect(() => {
    loadCatalogue();
  }, []);

  const loadCatalogue = async () => {
    setLoading(true);
    try {
      // Fetch Groups
      const { data: grpData } = await supabase
        .from("catalogue_groupes" as any)
        .select("*")
        .order("nom", { ascending: true });
      
      const groupsList: CatalogueGroupItem[] = (grpData as any) || [];
      setCatalogueGroups(groupsList);

      // Fetch Produits
      const { data: prData } = await supabase
        .from("produits_types" as any)
        .select("*")
        .order("nom", { ascending: true });
      setProduits((prData as any) || []);

      // Fetch Prestations
      const { data: psData } = await supabase
        .from("interventions_types_sur_site" as any)
        .select("*")
        .order("nom", { ascending: true });
      setPrestations((psData as any) || []);

      // Fetch Ventes Abonnements
      const { data: avData, error: avError } = await supabase
        .from("abonnements_vente_types" as any)
        .select("*")
        .order("nom", { ascending: true });
      if (avError) {
        console.error("Error loading abonnements_vente_types:", avError);
        showToast(`Erreur chargement Ventes Abonnements : ${avError.message || avError}`);
      } else {
        setAbonnementsVente((avData as any) || []);
      }
    } catch (err) {
      console.error("Error loading catalogue:", err);
    } finally {
      setLoading(false);
    }
  };

  // Find default group ID
  const defaultGroupId = catalogueGroups.find(g => g.is_default)?.id || "";

  // Add Produit Type
  const handleAddProduit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!produitForm.nom.trim()) return;

    try {
      const targetGroupId = produitForm.catalogue_group_id || (selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : null) || defaultGroupId || null;

      const { data, error } = await supabase
        .from("produits_types" as any)
        .insert([{
          nom: produitForm.nom.trim(),
          description: produitForm.description.trim() || null,
          prix_vente_ht: produitForm.prix_vente_ht,
          prix_achat_ht: produitForm.prix_achat_ht,
          catalogue_group_id: targetGroupId,
          is_archived: false
        }])
        .select("*")
        .single();

      if (error) throw error;

      showToast(`Produit "${produitForm.nom}" ajouté au catalogue.`);
      setIsAddProduitModalOpen(false);
      setProduitForm({ nom: "", description: "", prix_vente_ht: 0, prix_achat_ht: 0, catalogue_group_id: "" });
      loadCatalogue();
    } catch (err: any) {
      console.error("Error adding produit type:", err);
    }
  };

  // Duplicate Produit Type
  const handleDuplicateProduit = async (prod: ProduitTypeItem) => {
    const newNom = `Copie de ${prod.nom}`;
    try {
      const { data, error } = await supabase
        .from("produits_types" as any)
        .insert([{
          nom: newNom,
          description: prod.description || null,
          prix_vente_ht: prod.prix_vente_ht || 0,
          prix_achat_ht: prod.prix_achat_ht || 0,
          catalogue_group_id: prod.catalogue_group_id || null,
          is_archived: false
        }])
        .select("*")
        .single();

      if (error) throw error;

      if ((data as any)?.id) {
        setHighlightedIds(prev => new Set(prev).add((data as any).id));
        pushExecuted(new DuplicateCatalogueItemCommand("produit", data, loadCatalogue));
      }

      showToast(`Produit "${newNom}" dupliqué avec succès.`);
      await loadCatalogue();
    } catch (err: any) {
      console.error("Error duplicating produit type:", err);
    }
  };

  // Open Edit Produit
  const handleOpenEditProduit = (prod: ProduitTypeItem) => {
    setEditProduitForm({
      id: prod.id,
      nom: prod.nom,
      description: prod.description || "",
      prix_vente_ht: prod.prix_vente_ht || 0,
      prix_achat_ht: prod.prix_achat_ht || 0,
      catalogue_group_id: prod.catalogue_group_id || ""
    });
    setIsEditProduitModalOpen(true);
  };

  // Update Produit Type
  const handleUpdateProduit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduitForm || !editProduitForm.nom.trim()) return;

    try {
      const previous = produits.find(p => p.id === editProduitForm.id);
      const updatedFields = {
        nom: editProduitForm.nom.trim(),
        description: editProduitForm.description.trim() || null,
        prix_vente_ht: editProduitForm.prix_vente_ht,
        prix_achat_ht: editProduitForm.prix_achat_ht,
        catalogue_group_id: editProduitForm.catalogue_group_id || null
      };

      const { error } = await supabase
        .from("produits_types" as any)
        .update(updatedFields)
        .eq("id", editProduitForm.id);

      if (error) throw error;

      if (previous) {
        pushExecuted(new EditCatalogueItemCommand("produit", editProduitForm.id, previous, updatedFields, loadCatalogue));
      }

      showToast(`Produit "${editProduitForm.nom}" mis à jour.`);
      setIsEditProduitModalOpen(false);
      setEditProduitForm(null);
      loadCatalogue();
    } catch (err: any) {
      console.error("Error updating produit type:", err);
    }
  };

  // Add Prestation / Service Type
  const handleAddPresta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prestaForm.nom.trim()) return;

    try {
      const targetGroupId = prestaForm.catalogue_group_id || (selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : null) || defaultGroupId || null;

      const { data, error } = await supabase
        .from("interventions_types_sur_site" as any)
        .insert([{
          nom: prestaForm.nom.trim(),
          description: prestaForm.description.trim() || null,
          prix_ht: prestaForm.prix_ht,
          is_hourly: prestaForm.is_hourly,
          catalogue_group_id: targetGroupId,
          is_temp: false,
          is_archived: false
        }])
        .select("*")
        .single();

      if (error) throw error;

      showToast(`Service "${prestaForm.nom}" ajouté au catalogue.`);
      setIsAddPrestaModalOpen(false);
      setPrestaForm({ nom: "", description: "", prix_ht: 0, is_hourly: false, catalogue_group_id: "" });
      loadCatalogue();
    } catch (err: any) {
      console.error("Error adding prestation type:", err);
    }
  };

  // Duplicate Prestation / Service Type
  const handleDuplicatePresta = async (presta: PrestationTypeItem) => {
    const newNom = `Copie de ${presta.nom}`;
    try {
      const { data, error } = await supabase
        .from("interventions_types_sur_site" as any)
        .insert([{
          nom: newNom,
          description: presta.description || null,
          prix_ht: presta.prix_ht || 0,
          is_hourly: !!presta.is_hourly,
          catalogue_group_id: presta.catalogue_group_id || null,
          is_temp: false,
          is_archived: false
        }])
        .select("*")
        .single();

      if (error) throw error;

      if ((data as any)?.id) {
        setHighlightedIds(prev => new Set(prev).add((data as any).id));
        pushExecuted(new DuplicateCatalogueItemCommand("prestation", data, loadCatalogue));
      }

      showToast(`Service "${newNom}" dupliqué avec succès.`);
      await loadCatalogue();
    } catch (err: any) {
      console.error("Error duplicating prestation type:", err);
    }
  };

  // Open Edit Prestation / Service
  const handleOpenEditPresta = (presta: PrestationTypeItem) => {
    setEditPrestaForm({
      id: presta.id,
      nom: presta.nom,
      description: presta.description || "",
      prix_ht: presta.prix_ht || 0,
      is_hourly: !!presta.is_hourly,
      catalogue_group_id: presta.catalogue_group_id || ""
    });
    setIsEditPrestaModalOpen(true);
  };

  // Update Prestation / Service Type
  const handleUpdatePresta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPrestaForm || !editPrestaForm.nom.trim()) return;

    try {
      const previous = prestations.find(p => p.id === editPrestaForm.id);
      const updatedFields = {
        nom: editPrestaForm.nom.trim(),
        description: editPrestaForm.description.trim() || null,
        prix_ht: editPrestaForm.prix_ht,
        is_hourly: editPrestaForm.is_hourly,
        catalogue_group_id: editPrestaForm.catalogue_group_id || null
      };

      const { error } = await supabase
        .from("interventions_types_sur_site" as any)
        .update(updatedFields)
        .eq("id", editPrestaForm.id);

      if (error) throw error;

      if (previous) {
        pushExecuted(new EditCatalogueItemCommand("prestation", editPrestaForm.id, previous, updatedFields, loadCatalogue));
      }

      showToast(`Service "${editPrestaForm.nom}" mis à jour.`);
      setIsEditPrestaModalOpen(false);
      setEditPrestaForm(null);
      loadCatalogue();
    } catch (err: any) {
      console.error("Error updating service type:", err);
    }
  };

  // Add Vente Abonnement Type
  const handleAddAbonnement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonnementForm.nom.trim()) return;

    try {
      const targetGroupId = abonnementForm.catalogue_group_id || (selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : null) || defaultGroupId || null;

      const { error } = await supabase
        .from("abonnements_vente_types" as any)
        .insert([{
          nom: abonnementForm.nom.trim(),
          description: abonnementForm.description.trim() || null,
          prix_vente_ht: abonnementForm.prix_vente_ht,
          prix_achat_ht: abonnementForm.prix_achat_ht,
          frequence: abonnementForm.frequence,
          catalogue_group_id: targetGroupId,
          is_archived: false
        }]);

      if (error) throw error;

      showToast(`Vente abonnement "${abonnementForm.nom}" ajoutée au catalogue.`);
      setIsAddAbonnementModalOpen(false);
      setAbonnementForm({ nom: "", description: "", prix_vente_ht: 0, prix_achat_ht: 0, frequence: "annuel", catalogue_group_id: "" });
      loadCatalogue();
    } catch (err: any) {
      console.error("Error adding abonnement vente type:", err);
      showToast(`Erreur lors de l'ajout : ${err.message || err}`);
    }
  };

  // Duplicate Vente Abonnement Type
  const handleDuplicateAbonnement = async (abo: AbonnementVenteTypeItem) => {
    const newNom = `Copie de ${abo.nom}`;
    try {
      const { data, error } = await supabase
        .from("abonnements_vente_types" as any)
        .insert([{
          nom: newNom,
          description: abo.description || null,
          prix_vente_ht: abo.prix_vente_ht || 0,
          prix_achat_ht: abo.prix_achat_ht || 0,
          frequence: abo.frequence || "annuel",
          catalogue_group_id: abo.catalogue_group_id || null,
          is_archived: false
        }])
        .select("*")
        .single();

      if (error) throw error;

      if ((data as any)?.id) {
        setHighlightedIds(prev => new Set(prev).add((data as any).id));
        pushExecuted(new DuplicateCatalogueItemCommand("abonnement_vente", data, loadCatalogue));
      }

      showToast(`Vente abonnement "${newNom}" dupliquée avec succès.`);
      await loadCatalogue();
    } catch (err: any) {
      console.error("Error duplicating abonnement vente type:", err);
      showToast(`Erreur lors de la duplication : ${err.message || err}`);
    }
  };

  // Open Edit Vente Abonnement
  const handleOpenEditAbonnement = (abo: AbonnementVenteTypeItem) => {
    setEditAbonnementForm({
      id: abo.id,
      nom: abo.nom,
      description: abo.description || "",
      prix_vente_ht: abo.prix_vente_ht || 0,
      prix_achat_ht: abo.prix_achat_ht || 0,
      frequence: abo.frequence === "mensuel" ? "mensuel" : "annuel",
      catalogue_group_id: abo.catalogue_group_id || ""
    });
    setIsEditAbonnementModalOpen(true);
  };

  // Update Vente Abonnement Type
  const handleUpdateAbonnement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAbonnementForm || !editAbonnementForm.nom.trim()) return;

    try {
      const previous = abonnementsVente.find(a => a.id === editAbonnementForm.id);
      const updatedFields = {
        nom: editAbonnementForm.nom.trim(),
        description: editAbonnementForm.description.trim() || null,
        prix_vente_ht: editAbonnementForm.prix_vente_ht,
        prix_achat_ht: editAbonnementForm.prix_achat_ht,
        frequence: editAbonnementForm.frequence,
        catalogue_group_id: editAbonnementForm.catalogue_group_id || null
      };

      const { error } = await supabase
        .from("abonnements_vente_types" as any)
        .update(updatedFields)
        .eq("id", editAbonnementForm.id);

      if (error) throw error;

      if (previous) {
        pushExecuted(new EditCatalogueItemCommand("abonnement_vente", editAbonnementForm.id, previous, updatedFields, loadCatalogue));
      }

      showToast(`Vente abonnement "${editAbonnementForm.nom}" mise à jour.`);
      setIsEditAbonnementModalOpen(false);
      setEditAbonnementForm(null);
      loadCatalogue();
    } catch (err: any) {
      console.error("Error updating abonnement vente type:", err);
      showToast(`Erreur lors de la mise à jour : ${err.message || err}`);
    }
  };

  // Confirm and Execute Deletion (Custom Modal)
  const handleExecuteDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      if (itemToDelete.type === "produit") {
        const fullItem = produits.find(p => p.id === itemToDelete.id);
        const { error } = await supabase
          .from("produits_types" as any)
          .delete()
          .eq("id", itemToDelete.id);
        if (error) throw error;
        if (fullItem) {
          pushExecuted(new DeleteCatalogueItemCommand("produit", fullItem, loadCatalogue));
        }
        setProduits(prev => prev.filter(p => p.id !== itemToDelete.id));
        showToast(`Produit "${itemToDelete.nom}" supprimé du catalogue.`);
      } else if (itemToDelete.type === "abonnement_vente") {
        const fullItem = abonnementsVente.find(a => a.id === itemToDelete.id);
        const { error } = await supabase
          .from("abonnements_vente_types" as any)
          .delete()
          .eq("id", itemToDelete.id);
        if (error) throw error;
        if (fullItem) {
          pushExecuted(new DeleteCatalogueItemCommand("abonnement_vente", fullItem, loadCatalogue));
        }
        setAbonnementsVente(prev => prev.filter(a => a.id !== itemToDelete.id));
        showToast(`Vente abonnement "${itemToDelete.nom}" supprimée du catalogue.`);
      } else {
        const fullItem = prestations.find(p => p.id === itemToDelete.id);
        const { error } = await supabase
          .from("interventions_types_sur_site" as any)
          .delete()
          .eq("id", itemToDelete.id);
        if (error) throw error;
        if (fullItem) {
          pushExecuted(new DeleteCatalogueItemCommand("prestation", fullItem, loadCatalogue));
        }
        setPrestations(prev => prev.filter(p => p.id !== itemToDelete.id));
        showToast(`Service "${itemToDelete.nom}" supprimé du catalogue.`);
      }
      setItemToDelete(null);
    } catch (err: any) {
      console.error("Error deleting item:", err);
      showToast(`Erreur lors de la suppression: ${err.message || err}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Toggle Archive Status
  const handleToggleArchive = async (item: ProduitTypeItem | PrestationTypeItem | AbonnementVenteTypeItem, type: "produit" | "prestation" | "abonnement_vente") => {
    const nextArchived = !item.is_archived;
    try {
      if (type === "produit") {
        const { error } = await supabase
          .from("produits_types" as any)
          .update({ is_archived: nextArchived })
          .eq("id", item.id);
        if (error) throw error;
        setProduits(prev => prev.map(p => p.id === item.id ? { ...p, is_archived: nextArchived } : p));
      } else if (type === "abonnement_vente") {
        const { error } = await supabase
          .from("abonnements_vente_types" as any)
          .update({ is_archived: nextArchived })
          .eq("id", item.id);
        if (error) throw error;
        setAbonnementsVente(prev => prev.map(a => a.id === item.id ? { ...a, is_archived: nextArchived } : a));
      } else {
        const { error } = await supabase
          .from("interventions_types_sur_site" as any)
          .update({ is_archived: nextArchived })
          .eq("id", item.id);
        if (error) throw error;
        setPrestations(prev => prev.map(p => p.id === item.id ? { ...p, is_archived: nextArchived } : p));
      }
      const label = type === "produit" ? "Produit" : type === "abonnement_vente" ? "Vente abonnement" : "Service";
      showToast(`${label} "${item.nom}" ${nextArchived ? "archivé" : "restauré"}.`);
    } catch (err: any) {
      console.error("Error toggling archive status:", err);
      showToast(`Erreur : ${err.message || err}`);
    }
  };

  // Filtered Lists (by Search, by Group, and by Archive status)
  const filterByGroup = (groupId?: string | null) => {
    if (selectedGroupFilter === "all") return true;
    if (selectedGroupFilter === "default" || selectedGroupFilter === "none") {
      return !groupId || (defaultGroupId && groupId === defaultGroupId);
    }
    return groupId === selectedGroupFilter;
  };

  const filterByArchive = (isArchived?: boolean | null) => {
    if (showArchived) return true;
    return !isArchived;
  };

  const filteredProduits = produits.filter(p =>
    p.nom.toLowerCase().includes(searchQuery.toLowerCase()) &&
    filterByGroup(p.catalogue_group_id) &&
    filterByArchive(p.is_archived)
  );

  const filteredPrestations = prestations.filter(p =>
    p.nom.toLowerCase().includes(searchQuery.toLowerCase()) &&
    filterByGroup(p.catalogue_group_id) &&
    filterByArchive(p.is_archived)
  );

  const filteredAbonnements = abonnementsVente.filter(a =>
    a.nom.toLowerCase().includes(searchQuery.toLowerCase()) &&
    filterByGroup(a.catalogue_group_id) &&
    filterByArchive(a.is_archived)
  );

  const getGroupById = (groupId?: string | null) => {
    if (!groupId) return null;
    return catalogueGroups.find(g => g.id === groupId) || null;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border border-[#10b981] bg-[#1f2937]/90 text-[#10b981] backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
          <CheckCircle className="w-5 h-5" />
          <span className="font-semibold text-sm">{toast}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <Package className="w-7 h-7 text-emerald-400" />
            Catalogue des Produits & Services
          </h2>
          <p className="text-sm text-[#8b949e]">
            Gérez votre catalogue d'articles en vente, prestations de services et groupes de catalogue
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setIsManageGroupsModalOpen(true)}
            className="px-4 py-2.5 bg-[#21262d] hover:bg-[#30363d] text-indigo-300 hover:text-white border border-[#30363d] hover:border-indigo-500/50 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center gap-2 cursor-pointer"
          >
            <Layers className="w-4 h-4 text-indigo-400" />
            Gérer les Groupes ({catalogueGroups.length})
          </button>

          {activeTab === "produits" ? (
            <button
              type="button"
              onClick={() => {
                setProduitForm({
                  nom: "",
                  description: "",
                  prix_vente_ht: 0,
                  prix_achat_ht: 0,
                  catalogue_group_id: selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : (defaultGroupId || "")
                });
                setIsAddProduitModalOpen(true);
              }}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-emerald-900/40 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau Produit
            </button>
          ) : activeTab === "prestations" ? (
            <button
              type="button"
              onClick={() => {
                setPrestaForm({
                  nom: "",
                  description: "",
                  prix_ht: 0,
                  is_hourly: false,
                  catalogue_group_id: selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : (defaultGroupId || "")
                });
                setIsAddPrestaModalOpen(true);
              }}
              className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-sky-900/40 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau Service
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAbonnementForm({
                  nom: "",
                  description: "",
                  prix_vente_ht: 0,
                  prix_achat_ht: 0,
                  frequence: "annuel",
                  catalogue_group_id: selectedGroupFilter !== "all" && selectedGroupFilter !== "none" ? selectedGroupFilter : (defaultGroupId || "")
                });
                setIsAddAbonnementModalOpen(true);
              }}
              className="px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-violet-900/40 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouvel Abonnement
            </button>
          )}
        </div>
      </div>

      {/* Tabs Container */}
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl overflow-hidden">
        
        {/* Tab Headers */}
        <div className="flex border-b border-[#30363d] bg-[#0d1117]/50">
          <button
            type="button"
            onClick={() => setActiveTab("produits")}
            className={`flex-1 py-4 text-center font-bold text-sm transition-all border-b-2 flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === "produits"
                ? "border-emerald-500 text-emerald-400 bg-[#161b22]"
                : "border-transparent text-[#8b949e] hover:text-white"
            }`}
          >
            <Package className="w-4 h-4" />
            Produit ( Sauf BDF) ({produits.filter(p => showArchived || !p.is_archived).length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("prestations")}
            className={`flex-1 py-4 text-center font-bold text-sm transition-all border-b-2 flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === "prestations"
                ? "border-sky-500 text-sky-400 bg-[#161b22]"
                : "border-transparent text-[#8b949e] hover:text-white"
            }`}
          >
            <Wrench className="w-4 h-4" />
            Services ( Sauf Ticket) ({prestations.filter(p => showArchived || !p.is_archived).length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("abonnements")}
            className={`flex-1 py-4 text-center font-bold text-sm transition-all border-b-2 flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === "abonnements"
                ? "border-violet-500 text-violet-400 bg-[#161b22]"
                : "border-transparent text-[#8b949e] hover:text-white"
            }`}
          >
            <Repeat className="w-4 h-4" />
            Vente Abonnement ({abonnementsVente.filter(a => showArchived || !a.is_archived).length})
          </button>
        </div>

        {/* Search Bar & Custom Group Filter Dropdown & Deleted Items Toggle */}
        <div className="p-4 border-b border-[#30363d] bg-[#0d1117]/30 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[280px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "produits"
                    ? "Filtrer les produits (sauf BDF)..."
                    : activeTab === "prestations"
                    ? "Filtrer les services (sauf Ticket)..."
                    : "Filtrer les ventes abonnements (domaine, TV, etc.)..."
                }
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#8b949e] hover:text-white rounded cursor-pointer transition-colors"
                  title="Effacer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Custom Dropdown Menu Dépliant for Groups */}
            <div className="flex items-center gap-2 shrink-0 relative" ref={groupDropdownRef}>
              <span className="text-[11px] font-semibold text-[#8b949e] uppercase whitespace-nowrap hidden sm:inline">
                Groupe :
              </span>
              <button
                type="button"
                onClick={() => setIsGroupDropdownOpen(prev => !prev)}
                className="bg-[#161b22] hover:bg-[#21262d] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium cursor-pointer flex items-center gap-2 transition-all shadow-sm"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: selectedGroupInfo.color }}
                />
                <span className="truncate max-w-[150px]">{selectedGroupInfo.label}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#8b949e] transition-transform duration-200 ${isGroupDropdownOpen ? "rotate-180 text-white" : ""}`} />
              </button>

              {isGroupDropdownOpen && (
                <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-1.5 w-56 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl z-50 py-1.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGroupFilter("all");
                      setIsGroupDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[#21262d] transition-colors cursor-pointer ${
                      selectedGroupFilter === "all" ? "text-white bg-white/5 font-bold" : "text-gray-300"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-gray-400 shrink-0" />
                    <span>Tous les groupes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGroupFilter("default");
                      setIsGroupDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[#21262d] transition-colors cursor-pointer ${
                      selectedGroupFilter === "default" ? "text-blue-400 bg-blue-950/40 font-bold" : "text-gray-300"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                    <span>Catalogue par défaut</span>
                  </button>

                  {catalogueGroups.length > 0 && <div className="h-[1px] bg-[#30363d] my-1" />}

                  {catalogueGroups.map(grp => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => {
                        setSelectedGroupFilter(grp.id);
                        setIsGroupDropdownOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[#21262d] transition-colors cursor-pointer ${
                        selectedGroupFilter === grp.id ? "text-indigo-300 bg-indigo-950/40 font-bold" : "text-gray-300"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: grp.color || "#3b82f6" }}
                      />
                      <span className="truncate">{grp.nom}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Toggle for deleted items */}
          <button
            type="button"
            onClick={() => setShowArchived(prev => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
              showArchived
                ? "bg-red-950/50 text-red-300 border border-red-500/60 shadow-[0_0_12px_rgba(239,68,68,0.2)]"
                : "bg-[#161b22] text-[#8b949e] hover:text-white border border-[#30363d]"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{showArchived ? "Masquer les éléments supprimés" : "Afficher les éléments supprimés"}</span>
          </button>
        </div>

        {/* TAB 1: PRODUITS (SAUF BDF) */}
        {activeTab === "produits" && (
          <div className="p-6">
            {loading ? (
              <CatalogueGridSkeleton count={6} />
            ) : filteredProduits.length === 0 ? (
              <div className="py-12 text-center text-[#8b949e] bg-[#0d1117] rounded-xl border border-[#30363d] p-6">
                <Package className="w-10 h-10 mx-auto mb-2 text-[#30363d]" />
                <p className="font-bold text-white text-sm">Aucun produit trouvé</p>
                <p className="text-xs text-[#8b949e] mt-1">
                  Créez des articles dans votre catalogue pour les réutiliser dans vos interventions.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProduits.map(prod => {
                  const marge = (prod.prix_vente_ht || 0) - (prod.prix_achat_ht || 0);
                  const prixAchat = prod.prix_achat_ht || 0;
                  const tauxMarge = prixAchat > 0 ? (marge / prixAchat) * 100 : null;
                  const isHighlighted = highlightedIds.has(prod.id);
                  const group = getGroupById(prod.catalogue_group_id);

                  return (
                    <div
                      key={prod.id}
                      onMouseEnter={() => removeHighlight(prod.id)}
                      onClick={() => handleOpenEditProduit(prod)}
                      className={`bg-[#0d1117] rounded-xl p-4 space-y-3 transition-all flex flex-col justify-between cursor-pointer group ${
                        isHighlighted
                          ? "border-2 border-amber-500 ring-4 ring-amber-500/50 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                          : "border border-[#30363d] hover:border-emerald-500/60 shadow-lg"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className={`font-bold text-sm transition-colors ${prod.is_archived ? "text-gray-400 line-through" : "text-white group-hover:text-emerald-400"}`}>
                              {prod.nom}
                            </h4>
                            {prod.is_archived && (
                              <span className="text-[10px] bg-red-950/60 text-red-300 border border-red-800/80 px-2 py-0.5 rounded-full font-bold">
                                Supprimé
                              </span>
                            )}
                            {isHighlighted && (
                              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/50 px-2 py-0.5 rounded-full font-bold animate-bounce flex items-center gap-1">
                                ✨ Dupliqué
                              </span>
                            )}
                          </div>
                          {group && (
                            <span
                              className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 whitespace-nowrap"
                              style={{
                                color: group.color || "#3b82f6",
                                borderColor: `${group.color || "#3b82f6"}40`,
                                backgroundColor: `${group.color || "#3b82f6"}15`
                              }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: group.color || "#3b82f6" }} />
                              {group.nom}
                            </span>
                          )}
                        </div>
                        {prod.description && (
                          <p className="text-xs text-[#8b949e] line-clamp-2 leading-relaxed">
                            {prod.description}
                          </p>
                        )}
                      </div>

                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-3 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#8b949e]">Prix Achat HT :</span>
                          <span className="font-mono text-white">{(prod.prix_achat_ht || 0).toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span className="text-[#8b949e]">Prix Vente HT :</span>
                          <span className="font-mono text-emerald-400">{(prod.prix_vente_ht || 0).toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between items-center border-t border-[#30363d] pt-1.5 font-bold">
                          <span className="text-[#8b949e]">Marge :</span>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-mono ${marge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                              {marge.toFixed(2)} €
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${tauxMarge !== null ? (tauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-red-950/60 text-red-400 border border-red-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                              title={tauxMarge !== null ? `Taux de marge: ${tauxMarge.toFixed(1)}% (Marge / Prix d'achat)` : "Taux de marge non applicable (prix d'achat à 0€)"}
                            >
                              {tauxMarge !== null ? `Taux : ${tauxMarge.toFixed(1)}%` : "Taux : —"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-[#30363d]/50 gap-2" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskItem({ id: prod.id, type: "produit", nom: prod.nom })}
                            className="px-2.5 py-1 bg-blue-950/60 hover:bg-blue-900/60 text-blue-300 hover:text-white border border-blue-800/80 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Gérer les tâches modèles de ce produit"
                          >
                            <ListTodo className="w-3.5 h-3.5 text-blue-400" />
                            <span>Tâches</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateProduit(prod)}
                            className="px-2.5 py-1 bg-[#21262d] hover:bg-emerald-950/40 text-emerald-400 hover:text-emerald-300 border border-[#30363d] hover:border-emerald-500/50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Dupliquer ce produit"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Dupliquer</span>
                          </button>
                          {prod.is_archived ? (
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(prod, "produit")}
                              className="px-2.5 py-1 bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                              title="Restaurer ce produit"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Restaurer</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setItemToArchive({ item: prod, type: "produit" })}
                              className="p-1.5 bg-[#21262d] hover:bg-red-950/50 text-[#8b949e] hover:text-red-400 border border-[#30363d] hover:border-red-500/40 rounded-lg text-xs transition-all cursor-pointer"
                              title="Supprimer ce produit"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {prod.is_archived && (
                          <button
                            type="button"
                            onClick={() => setItemToDelete({ id: prod.id, nom: prod.nom, type: "produit" })}
                            className="p-1.5 text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer border border-[#30363d]"
                            title="Supprimer définitivement du catalogue"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SERVICES (SAUF TICKET) */}
        {activeTab === "prestations" && (
          <div className="p-6">
            {loading ? (
              <CatalogueGridSkeleton count={6} />
            ) : filteredPrestations.length === 0 ? (
              <div className="py-12 text-center text-[#8b949e] bg-[#0d1117] rounded-xl border border-[#30363d] p-6">
                <Wrench className="w-10 h-10 mx-auto mb-2 text-[#30363d]" />
                <p className="font-bold text-white text-sm">Aucun service trouvé</p>
                <p className="text-xs text-[#8b949e] mt-1">
                  Créez des types de services dans votre catalogue.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredPrestations.map(presta => {
                  const isHighlighted = highlightedIds.has(presta.id);
                  const group = getGroupById(presta.catalogue_group_id);

                  return (
                    <div
                      key={presta.id}
                      onMouseEnter={() => removeHighlight(presta.id)}
                      onClick={() => handleOpenEditPresta(presta)}
                      className={`bg-[#0d1117] rounded-xl p-4 space-y-3 transition-all flex flex-col justify-between cursor-pointer group ${
                        isHighlighted
                          ? "border-2 border-amber-500 ring-4 ring-amber-500/50 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                          : "border border-[#30363d] hover:border-sky-500/60 shadow-lg"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className={`font-bold text-sm transition-colors ${presta.is_archived ? "text-gray-400 line-through" : "text-white group-hover:text-sky-400"}`}>
                              {presta.nom}
                            </h4>
                            {presta.is_archived && (
                              <span className="text-[10px] bg-red-950/60 text-red-300 border border-red-800/80 px-2 py-0.5 rounded-full font-bold">
                                Supprimé
                              </span>
                            )}
                            {isHighlighted && (
                              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/50 px-2 py-0.5 rounded-full font-bold animate-bounce flex items-center gap-1">
                                ✨ Dupliqué
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {group && (
                              <span
                                className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 whitespace-nowrap"
                                style={{
                                  color: group.color || "#3b82f6",
                                  borderColor: `${group.color || "#3b82f6"}40`,
                                  backgroundColor: `${group.color || "#3b82f6"}15`
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: group.color || "#3b82f6" }} />
                                {group.nom}
                              </span>
                            )}
                            {presta.is_hourly ? (
                              <span className="text-[10px] bg-sky-950 text-sky-400 border border-sky-800 px-2 py-0.5 rounded-full font-bold">
                                Horaire
                              </span>
                            ) : (
                              <span className="text-[10px] bg-blue-950 text-blue-400 border border-blue-800 px-2 py-0.5 rounded-full font-bold">
                                Forfait
                              </span>
                            )}
                          </div>
                        </div>
                        {presta.description && (
                          <p className="text-xs text-[#8b949e] line-clamp-2 italic">
                            {presta.description}
                          </p>
                        )}
                      </div>

                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-3 flex items-center justify-between">
                        <span className="text-xs text-[#8b949e]">Tarif Référence HT :</span>
                        <span className="font-bold text-sm text-sky-400 font-mono">
                          {(presta.prix_ht || 0).toFixed(2)} € HT {presta.is_hourly ? "/h" : ""}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-[#30363d]/50 gap-2" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskItem({ id: presta.id, type: "prestation", nom: presta.nom })}
                            className="px-2.5 py-1 bg-sky-950/60 hover:bg-sky-900/60 text-sky-300 hover:text-white border border-sky-800/80 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Gérer les tâches modèles de ce service"
                          >
                            <ListTodo className="w-3.5 h-3.5 text-sky-400" />
                            <span>Tâches</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicatePresta(presta)}
                            className="px-2.5 py-1 bg-[#21262d] hover:bg-sky-950/40 text-sky-400 hover:text-sky-300 border border-[#30363d] hover:border-sky-500/50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Dupliquer ce service"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Dupliquer</span>
                          </button>
                          {presta.is_archived ? (
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(presta, "prestation")}
                              className="px-2.5 py-1 bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                              title="Restaurer ce service"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Restaurer</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setItemToArchive({ item: presta, type: "prestation" })}
                              className="p-1.5 bg-[#21262d] hover:bg-red-950/50 text-[#8b949e] hover:text-red-400 border border-[#30363d] hover:border-red-500/40 rounded-lg text-xs transition-all cursor-pointer"
                              title="Supprimer ce service"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {presta.is_archived && (
                          <button
                            type="button"
                            onClick={() => setItemToDelete({ id: presta.id, nom: presta.nom, type: "prestation" })}
                            className="p-1.5 text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer border border-[#30363d]"
                            title="Supprimer définitivement le service"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: VENTE ABONNEMENT */}
        {activeTab === "abonnements" && (
          <div className="p-6">
            {loading ? (
              <CatalogueGridSkeleton count={6} />
            ) : filteredAbonnements.length === 0 ? (
              <div className="py-12 text-center text-[#8b949e] bg-[#0d1117] rounded-xl border border-[#30363d] p-6">
                <Repeat className="w-10 h-10 mx-auto mb-2 text-[#30363d]" />
                <p className="font-bold text-white text-sm">Aucune vente abonnement trouvée</p>
                <p className="text-xs text-[#8b949e] mt-1">
                  Créez des abonnements revendus (noms de domaine, TV, licences...) avec prix d'achat, revente et fréquence.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredAbonnements.map(abo => {
                  const marge = (abo.prix_vente_ht || 0) - (abo.prix_achat_ht || 0);
                  const prixAchat = abo.prix_achat_ht || 0;
                  const tauxMarge = prixAchat > 0 ? (marge / prixAchat) * 100 : null;
                  const isHighlighted = highlightedIds.has(abo.id);
                  const group = getGroupById(abo.catalogue_group_id);

                  return (
                    <div
                      key={abo.id}
                      onMouseEnter={() => removeHighlight(abo.id)}
                      onClick={() => handleOpenEditAbonnement(abo)}
                      className={`bg-[#0d1117] rounded-xl p-4 space-y-3 transition-all flex flex-col justify-between cursor-pointer group ${
                        isHighlighted
                          ? "border-2 border-amber-500 ring-4 ring-amber-500/50 shadow-[0_0_35px_rgba(245,158,11,0.75)] animate-pulse"
                          : "border border-[#30363d] hover:border-violet-500/60 shadow-lg"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className={`font-bold text-sm transition-colors ${abo.is_archived ? "text-gray-400 line-through" : "text-white group-hover:text-violet-400"}`}>
                              {abo.nom}
                            </h4>
                            {abo.is_archived && (
                              <span className="text-[10px] bg-red-950/60 text-red-300 border border-red-800/80 px-2 py-0.5 rounded-full font-bold">
                                Supprimé
                              </span>
                            )}
                            {isHighlighted && (
                              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/50 px-2 py-0.5 rounded-full font-bold animate-bounce flex items-center gap-1">
                                ✨ Dupliqué
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {group && (
                              <span
                                className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 whitespace-nowrap"
                                style={{
                                  color: group.color || "#3b82f6",
                                  borderColor: `${group.color || "#3b82f6"}40`,
                                  backgroundColor: `${group.color || "#3b82f6"}15`
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: group.color || "#3b82f6" }} />
                                {group.nom}
                              </span>
                            )}
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                              abo.frequence === "mensuel"
                                ? "bg-fuchsia-950 text-fuchsia-300 border-fuchsia-800"
                                : "bg-violet-950 text-violet-300 border-violet-800"
                            }`}>
                              {abo.frequence === "mensuel" ? "Mensuel" : "Annuel"}
                            </span>
                          </div>
                        </div>
                        {abo.description && (
                          <p className="text-xs text-[#8b949e] line-clamp-2 leading-relaxed">
                            {abo.description}
                          </p>
                        )}
                      </div>

                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-3 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#8b949e]">Prix Achat HT :</span>
                          <span className="font-mono text-white">{(abo.prix_achat_ht || 0).toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span className="text-[#8b949e]">Prix Vente HT :</span>
                          <span className="font-mono text-violet-400">{(abo.prix_vente_ht || 0).toFixed(2)} €</span>
                        </div>
                        <div className="flex justify-between items-center border-t border-[#30363d] pt-1.5 font-bold">
                          <span className="text-[#8b949e]">Marge :</span>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-mono ${marge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                              {marge.toFixed(2)} €
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${tauxMarge !== null ? (tauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-red-950/60 text-red-400 border border-red-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}
                            >
                              {tauxMarge !== null ? `Taux : ${tauxMarge.toFixed(1)}%` : "Taux : —"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-[#30363d]/50 gap-2" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskItem({ id: abo.id, type: "abonnement_vente", nom: abo.nom })}
                            className="px-2.5 py-1 bg-violet-950/60 hover:bg-violet-900/60 text-violet-300 hover:text-white border border-violet-800/80 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Gérer les tâches modèles de cet abonnement"
                          >
                            <ListTodo className="w-3.5 h-3.5 text-violet-400" />
                            <span>Tâches</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateAbonnement(abo)}
                            className="px-2.5 py-1 bg-[#21262d] hover:bg-violet-950/40 text-violet-400 hover:text-violet-300 border border-[#30363d] hover:border-violet-500/50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Dupliquer cet abonnement"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Dupliquer</span>
                          </button>
                          {abo.is_archived ? (
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(abo, "abonnement_vente")}
                              className="px-2.5 py-1 bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                              title="Restaurer cet abonnement"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Restaurer</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setItemToArchive({ item: abo, type: "abonnement_vente" })}
                              className="p-1.5 bg-[#21262d] hover:bg-red-950/50 text-[#8b949e] hover:text-red-400 border border-[#30363d] hover:border-red-500/40 rounded-lg text-xs transition-all cursor-pointer"
                              title="Supprimer cet abonnement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {abo.is_archived && (
                          <button
                            type="button"
                            onClick={() => setItemToDelete({ id: abo.id, nom: abo.nom, type: "abonnement_vente" })}
                            className="p-1.5 text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer border border-[#30363d]"
                            title="Supprimer définitivement du catalogue"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>

      {/* MODAL ADD PRODUIT */}
      {isAddProduitModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-sm">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Nouveau Produit Type</h3>
                  <p className="text-xs text-[#8b949e]">Création d'un article au catalogue avec tarification achat et vente</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProduitModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddProduit} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom du produit <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={produitForm.nom}
                  onChange={e => setProduitForm(prev => ({ ...prev, nom: e.target.value }))}
                  placeholder="Ex: Câble HDMI 2m, Clé USB 64Go..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Groupe de Catalogue
                </label>
                <CustomSelect
                  value={produitForm.catalogue_group_id}
                  onChange={val => setProduitForm(prev => ({ ...prev, catalogue_group_id: val }))}
                  options={catalogueGroupOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix d'Achat HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={produitForm.prix_achat_ht}
                      onChange={val => setProduitForm(prev => ({ ...prev, prix_achat_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix de Vente HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={produitForm.prix_vente_ht}
                      onChange={val => setProduitForm(prev => ({ ...prev, prix_vente_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-emerald-400 font-bold font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-emerald-400 font-mono pointer-events-none">€</span>
                  </div>
                </div>
              </div>

              {(() => {
                const addMarge = (produitForm.prix_vente_ht || 0) - (produitForm.prix_achat_ht || 0);
                const addTauxMarge = produitForm.prix_achat_ht > 0 ? (addMarge / produitForm.prix_achat_ht) * 100 : null;
                return (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between text-xs shadow-inner">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400">
                        <Calculator className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-white font-bold">Marge brute estimée</div>
                        <div className="text-[11px] text-[#8b949e]">Calculée en temps réel selon le prix d'achat</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-base font-mono font-black ${addMarge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {addMarge >= 0 ? `+${addMarge.toFixed(2)}` : addMarge.toFixed(2)} €
                      </span>
                      <span className={`text-xs px-2.5 py-1 rounded-lg font-mono font-bold border ${addTauxMarge !== null ? (addTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border-emerald-800/60" : "bg-red-950/60 text-red-400 border-red-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}>
                        {addTauxMarge !== null ? `Marge : ${addTauxMarge.toFixed(1)}%` : "Taux : —"}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={produitForm.description}
                  onChange={e => setProduitForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Détails, spécifications techniques, référence fournisseur..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 transition-colors resize-none leading-relaxed"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsAddProduitModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer le Produit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT PRODUIT */}
      {isEditProduitModalOpen && editProduitForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-sm">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Modifier le Produit</h3>
                  <p className="text-xs text-[#8b949e]">Mise à jour des caractéristiques, tarifs et marges du produit type</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditProduitModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateProduit} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom du produit <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editProduitForm.nom}
                  onChange={e => setEditProduitForm(prev => prev ? ({ ...prev, nom: e.target.value }) : null)}
                  placeholder="Ex: Câble HDMI 2m, Clé USB 64Go..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Groupe de Catalogue
                </label>
                <CustomSelect
                  value={editProduitForm.catalogue_group_id}
                  onChange={val => setEditProduitForm(prev => prev ? ({ ...prev, catalogue_group_id: val }) : null)}
                  options={catalogueGroupOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix d'Achat HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={editProduitForm.prix_achat_ht}
                      onChange={val => setEditProduitForm(prev => prev ? ({ ...prev, prix_achat_ht: val }) : null)}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix de Vente HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={editProduitForm.prix_vente_ht}
                      onChange={val => setEditProduitForm(prev => prev ? ({ ...prev, prix_vente_ht: val }) : null)}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-emerald-400 font-bold font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-emerald-400 font-mono pointer-events-none">€</span>
                  </div>
                </div>
              </div>

              {(() => {
                const editMarge = (editProduitForm.prix_vente_ht || 0) - (editProduitForm.prix_achat_ht || 0);
                const editTauxMarge = editProduitForm.prix_achat_ht > 0 ? (editMarge / editProduitForm.prix_achat_ht) * 100 : null;
                return (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between text-xs shadow-inner">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400">
                        <Calculator className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-white font-bold">Marge brute dégagée</div>
                        <div className="text-[11px] text-[#8b949e]">Calculée en temps réel selon le prix d'achat</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-base font-mono font-black ${editMarge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {editMarge >= 0 ? `+${editMarge.toFixed(2)}` : editMarge.toFixed(2)} €
                      </span>
                      <span className={`text-xs px-2.5 py-1 rounded-lg font-mono font-bold border ${editTauxMarge !== null ? (editTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border-emerald-800/60" : "bg-red-950/60 text-red-400 border-red-800/60") : "bg-gray-800/60 text-gray-400 border border-gray-700"}`}>
                        {editTauxMarge !== null ? `Marge : ${editTauxMarge.toFixed(1)}%` : "Taux : —"}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={editProduitForm.description}
                  onChange={e => setEditProduitForm(prev => prev ? ({ ...prev, description: e.target.value }) : null)}
                  placeholder="Détails, spécifications techniques, référence fournisseur..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-emerald-500 transition-colors resize-none leading-relaxed"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsEditProduitModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADD PRESTATION / SERVICE */}
      {isAddPrestaModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 shadow-sm">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Nouveau Service / Prestation</h3>
                  <p className="text-xs text-[#8b949e]">Création d'une prestation au catalogue avec tarification horaire ou forfaitaire</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddPrestaModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddPresta} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom du service <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={prestaForm.nom}
                  onChange={e => setPrestaForm(prev => ({ ...prev, nom: e.target.value }))}
                  placeholder="Ex: Diagnostic atelier, Nettoyage système..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Groupe de Catalogue
                </label>
                <CustomSelect
                  value={prestaForm.catalogue_group_id}
                  onChange={val => setPrestaForm(prev => ({ ...prev, catalogue_group_id: val }))}
                  options={catalogueGroupOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Tarif HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={prestaForm.prix_ht}
                      onChange={val => setPrestaForm(prev => ({ ...prev, prix_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-sky-400 font-bold font-mono focus:outline-none focus:border-sky-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">Facturation Horaire</div>
                    <div className="text-[10px] text-[#8b949e]">Tarification calculée au temps passé</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={prestaForm.is_hourly}
                      onChange={e => setPrestaForm(prev => ({ ...prev, is_hourly: e.target.checked }))}
                      className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-[#161b22] border-[#30363d] cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={prestaForm.description}
                  onChange={e => setPrestaForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Détails du service, périmètre de l'intervention, temps estimé..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 resize-none leading-relaxed transition-colors"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsAddPrestaModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-sky-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer le Service</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT PRESTATION / SERVICE */}
      {isEditPrestaModalOpen && editPrestaForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 shadow-sm">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Modifier le Service</h3>
                  <p className="text-xs text-[#8b949e]">Mise à jour des informations, tarif et catalogue de la prestation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditPrestaModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdatePresta} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom du service <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editPrestaForm.nom}
                  onChange={e => setEditPrestaForm(prev => prev ? ({ ...prev, nom: e.target.value }) : null)}
                  placeholder="Ex: Diagnostic atelier, Nettoyage système..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Groupe de Catalogue
                </label>
                <CustomSelect
                  value={editPrestaForm.catalogue_group_id}
                  onChange={val => setEditPrestaForm(prev => prev ? ({ ...prev, catalogue_group_id: val }) : null)}
                  options={catalogueGroupOptions}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Tarif HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={editPrestaForm.prix_ht}
                      onChange={val => setEditPrestaForm(prev => prev ? ({ ...prev, prix_ht: val }) : null)}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-sky-400 font-bold font-mono focus:outline-none focus:border-sky-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-xl flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">Facturation Horaire</div>
                    <div className="text-[10px] text-[#8b949e]">Tarification calculée au temps passé</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editPrestaForm.is_hourly}
                      onChange={e => setEditPrestaForm(prev => prev ? ({ ...prev, is_hourly: e.target.checked }) : null)}
                      className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-[#161b22] border-[#30363d] cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={editPrestaForm.description}
                  onChange={e => setEditPrestaForm(prev => prev ? ({ ...prev, description: e.target.value }) : null)}
                  placeholder="Détails du service, périmètre de l'intervention, temps estimé..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-sky-500 resize-none leading-relaxed transition-colors"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsEditPrestaModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-sky-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADD VENTE ABONNEMENT */}
      {isAddAbonnementModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/30 text-violet-400 shadow-sm">
                  <Repeat className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Nouvelle Vente Abonnement</h3>
                  <p className="text-xs text-[#8b949e]">Abonnement revendu avec tarification achat, revente et fréquence</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddAbonnementModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddAbonnement} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom de l&apos;abonnement <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={abonnementForm.nom}
                  onChange={e => setAbonnementForm(prev => ({ ...prev, nom: e.target.value }))}
                  placeholder="Ex: Nom de domaine .fr, Abonnement TV, Licence Microsoft 365..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Fréquence par défaut
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAbonnementForm(prev => ({ ...prev, frequence: "annuel" }))}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        abonnementForm.frequence === "annuel"
                          ? "bg-violet-600/20 border-violet-500 text-violet-300 shadow-sm"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Annuel (N+1)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAbonnementForm(prev => ({ ...prev, frequence: "mensuel" }))}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        abonnementForm.frequence === "mensuel"
                          ? "bg-fuchsia-600/20 border-fuchsia-500 text-fuchsia-300 shadow-sm"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Mensuel (M+1)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Groupe de Catalogue
                  </label>
                  <CustomSelect
                    value={abonnementForm.catalogue_group_id}
                    onChange={val => setAbonnementForm(prev => ({ ...prev, catalogue_group_id: val }))}
                    options={catalogueGroupOptions}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix d&apos;Achat HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={abonnementForm.prix_achat_ht}
                      onChange={val => setAbonnementForm(prev => ({ ...prev, prix_achat_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix de Vente HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={abonnementForm.prix_vente_ht}
                      onChange={val => setAbonnementForm(prev => ({ ...prev, prix_vente_ht: val }))}
                      placeholder="0.00"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-violet-400 font-bold font-mono focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-violet-400 font-mono pointer-events-none">€</span>
                  </div>
                </div>
              </div>

              {(() => {
                const addMarge = (abonnementForm.prix_vente_ht || 0) - (abonnementForm.prix_achat_ht || 0);
                const addTauxMarge = abonnementForm.prix_achat_ht > 0 ? (addMarge / abonnementForm.prix_achat_ht) * 100 : null;
                return (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between text-xs shadow-inner">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-lg text-violet-400">
                        <Calculator className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-white font-bold">Marge brute estimée</div>
                        <div className="text-[11px] text-[#8b949e]">Calculée en temps réel selon le prix d&apos;achat</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-base font-mono font-black ${addMarge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {addMarge >= 0 ? `+${addMarge.toFixed(2)}` : addMarge.toFixed(2)} €
                      </span>
                      <span className={`text-xs px-2.5 py-1 rounded-lg font-mono font-bold border ${addTauxMarge !== null ? (addTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border-emerald-800/60" : "bg-red-950/60 text-red-400 border-red-800/60") : "bg-gray-800/60 text-gray-400 border-gray-700"}`}>
                        {addTauxMarge !== null ? `Marge : ${addTauxMarge.toFixed(1)}%` : "Taux : —"}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={abonnementForm.description}
                  onChange={e => setAbonnementForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Détails, fournisseur, notes..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 transition-colors resize-none leading-relaxed"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsAddAbonnementModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-violet-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter au catalogue</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT VENTE ABONNEMENT */}
      {isEditAbonnementModalOpen && editAbonnementForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-[#161b22] border border-[#30363d] w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#0d1117] border-b border-[#30363d] px-6 py-4 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/30 text-violet-400 shadow-sm">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Modifier la Vente Abonnement</h3>
                  <p className="text-xs text-[#8b949e]">Mettre à jour les informations et la fréquence catalogue</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditAbonnementModalOpen(false)}
                className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateAbonnement} className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Nom de l&apos;abonnement <span className="text-red-400 font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editAbonnementForm.nom}
                  onChange={e => setEditAbonnementForm(prev => prev ? ({ ...prev, nom: e.target.value }) : null)}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Fréquence par défaut
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditAbonnementForm(prev => prev ? ({ ...prev, frequence: "annuel" }) : null)}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        editAbonnementForm.frequence === "annuel"
                          ? "bg-violet-600/20 border-violet-500 text-violet-300 shadow-sm"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Annuel (N+1)
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditAbonnementForm(prev => prev ? ({ ...prev, frequence: "mensuel" }) : null)}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        editAbonnementForm.frequence === "mensuel"
                          ? "bg-fuchsia-600/20 border-fuchsia-500 text-fuchsia-300 shadow-sm"
                          : "bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white"
                      }`}
                    >
                      Mensuel (M+1)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Groupe de Catalogue
                  </label>
                  <CustomSelect
                    value={editAbonnementForm.catalogue_group_id}
                    onChange={val => setEditAbonnementForm(prev => prev ? ({ ...prev, catalogue_group_id: val }) : null)}
                    options={catalogueGroupOptions}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix d&apos;Achat HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={editAbonnementForm.prix_achat_ht}
                      onChange={val => setEditAbonnementForm(prev => prev ? ({ ...prev, prix_achat_ht: val }) : null)}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-[#8b949e] font-mono pointer-events-none">€</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                    Prix de Vente HT (€)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={editAbonnementForm.prix_vente_ht}
                      onChange={val => setEditAbonnementForm(prev => prev ? ({ ...prev, prix_vente_ht: val }) : null)}
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl pl-3.5 pr-8 py-2.5 text-sm text-violet-400 font-bold font-mono focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm font-bold text-violet-400 font-mono pointer-events-none">€</span>
                  </div>
                </div>
              </div>

              {(() => {
                const editMarge = (editAbonnementForm.prix_vente_ht || 0) - (editAbonnementForm.prix_achat_ht || 0);
                const editTauxMarge = editAbonnementForm.prix_achat_ht > 0 ? (editMarge / editAbonnementForm.prix_achat_ht) * 100 : null;
                return (
                  <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 flex items-center justify-between text-xs shadow-inner">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-lg text-violet-400">
                        <Calculator className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-white font-bold">Marge brute estimée</div>
                        <div className="text-[11px] text-[#8b949e]">Calculée en temps réel selon le prix d&apos;achat</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-base font-mono font-black ${editMarge >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {editMarge >= 0 ? `+${editMarge.toFixed(2)}` : editMarge.toFixed(2)} €
                      </span>
                      <span className={`text-xs px-2.5 py-1 rounded-lg font-mono font-bold border ${editTauxMarge !== null ? (editTauxMarge >= 0 ? "bg-emerald-950/60 text-emerald-400 border-emerald-800/60" : "bg-red-950/60 text-red-400 border-red-800/60") : "bg-gray-800/60 text-gray-400 border-gray-700"}`}>
                        {editTauxMarge !== null ? `Marge : ${editTauxMarge.toFixed(1)}%` : "Taux : —"}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] uppercase tracking-wider mb-1.5">
                  Description <span className="text-[#8b949e]/60 font-normal lowercase">(optionnelle)</span>
                </label>
                <textarea
                  value={editAbonnementForm.description}
                  onChange={e => setEditAbonnementForm(prev => prev ? ({ ...prev, description: e.target.value }) : null)}
                  placeholder="Détails, fournisseur, notes..."
                  rows={4}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-violet-500 resize-none leading-relaxed transition-colors"
                />
              </div>

              <div className="bg-[#0d1117]/60 border-t border-[#30363d] -mx-6 -mb-6 p-4 px-6 flex justify-end gap-3 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setIsEditAbonnementModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-xl text-xs font-semibold text-gray-300 hover:text-white transition-all cursor-pointer shadow-sm"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-violet-950/50 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE CATALOGUE TASKS MODAL */}
      {selectedTaskItem && (
        <ManageCatalogueTasksModal
          isOpen={!!selectedTaskItem}
          onClose={() => setSelectedTaskItem(null)}
          itemId={selectedTaskItem.id}
          itemType={selectedTaskItem.type}
          itemName={selectedTaskItem.nom}
        />
      )}

      {/* MANAGE CATALOGUE GROUPS MODAL */}
      <ManageCatalogueGroupsModal
        isOpen={isManageGroupsModalOpen}
        onClose={() => setIsManageGroupsModalOpen(false)}
        groups={catalogueGroups}
        onGroupsUpdated={loadCatalogue}
      />

      {/* CUSTOM CONFIRM DELETE MODAL */}
      <ConfirmDeleteModal
        isOpen={!!itemToDelete}
        title={
          itemToDelete?.type === "produit"
            ? "Supprimer le produit type"
            : itemToDelete?.type === "abonnement_vente"
            ? "Supprimer la vente abonnement"
            : "Supprimer le service"
        }
        message={
          itemToDelete?.type === "produit"
            ? `Êtes-vous sûr de vouloir supprimer définitivement le produit "${itemToDelete?.nom}" du catalogue ?`
            : itemToDelete?.type === "abonnement_vente"
            ? `Êtes-vous sûr de vouloir supprimer définitivement l'abonnement "${itemToDelete?.nom}" du catalogue ?`
            : `Êtes-vous sûr de vouloir supprimer définitivement le service "${itemToDelete?.nom}" du catalogue ?`
        }
        confirmLabel="Supprimer du catalogue"
        isDeleting={isDeleting}
        onConfirm={handleExecuteDelete}
        onClose={() => setItemToDelete(null)}
      />

      {/* CUSTOM CONFIRM ARCHIVE / TRASH MODAL */}
      <ConfirmDeleteModal
        isOpen={!!itemToArchive}
        title={
          itemToArchive?.type === "produit"
            ? "Supprimer le produit"
            : itemToArchive?.type === "abonnement_vente"
            ? "Supprimer la vente abonnement"
            : "Supprimer le service"
        }
        message={
          itemToArchive?.type === "produit"
            ? `Êtes-vous sûr de vouloir supprimer le produit "${itemToArchive?.item.nom}" ? Il sera déplacé dans les éléments archivés.`
            : itemToArchive?.type === "abonnement_vente"
            ? `Êtes-vous sûr de vouloir supprimer l'abonnement "${itemToArchive?.item.nom}" ? Il sera déplacé dans les éléments archivés.`
            : `Êtes-vous sûr de vouloir supprimer le service "${itemToArchive?.item.nom}" ? Il sera déplacé dans les éléments archivés.`
        }
        confirmLabel="Mettre à la corbeille"
        isDeleting={false}
        onConfirm={async () => {
          if (!itemToArchive) return;
          const target = itemToArchive;
          setItemToArchive(null);
          await handleToggleArchive(target.item, target.type);
        }}
        onClose={() => setItemToArchive(null)}
      />

      {/* Undo/Redo (CTRL+Z / CTRL+Y) on Catalogue Operations */}
      <HistoryShortcuts
        undo={undo}
        redo={redo}
        enabled={
          !isAddProduitModalOpen &&
          !isEditProduitModalOpen &&
          !isAddPrestaModalOpen &&
          !isEditPrestaModalOpen &&
          !isAddAbonnementModalOpen &&
          !isEditAbonnementModalOpen &&
          !isManageGroupsModalOpen &&
          !itemToDelete &&
          !itemToArchive &&
          !selectedTaskItem
        }
      />
      {!isAddProduitModalOpen &&
        !isEditProduitModalOpen &&
        !isAddPrestaModalOpen &&
        !isEditPrestaModalOpen &&
        !isAddAbonnementModalOpen &&
        !isEditAbonnementModalOpen &&
        !isManageGroupsModalOpen &&
        !itemToDelete &&
        !itemToArchive &&
        !selectedTaskItem && (
          <HistoryFloatingButtons
            undo={undo}
            redo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
          />
        )}
    </div>
  );
}
