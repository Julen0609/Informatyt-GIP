import { supabase } from "@/lib/supabase";

export interface CatalogueTaskItem {
  id?: string;
  catalogue_item_id: string;
  catalogue_type: "prestation" | "produit" | "abonnement_vente";
  nom: string;
  description?: string | null;
  lien?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  ordre: number;
  level?: number;
  h_number?: string;
  parent_id?: string | null;
}

export interface CatalogueTaskInput {
  id?: string;
  nom: string;
  description?: string | null;
  lien?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  ordre?: number;
  level?: number;
  h_number?: string;
  parent_id?: string | null;
}

export interface InterventionTaskItem {
  id?: string;
  intervention_id: string;
  prestation_ligne_id?: string | null;
  produit_ligne_id?: string | null;
  abonnement_vente_ligne_id?: string | null;
  catalogue_item_id?: string | null;
  catalogue_type?: "prestation" | "produit" | "abonnement_vente" | "custom" | null;
  source_line_id?: string | null;
  nom: string;
  description?: string | null;
  lien?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  ordre: number;
  is_completed: boolean;
  completed_at?: string | null;
  technicien_id?: string | null;
  technicien_nom?: string | null;
  level?: number;
  h_number?: string;
  parent_id?: string | null;
}

function toValidUUID(val?: string | null): string | null {
  if (!val) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(val) ? val : null;
}

const META_REGEX = /<!--task-meta:([\s\S]*?)-->/;

/**
 * Encode les métadonnées (niveau hiérarchique, numéro h_number, url vidéo, image)
 * dans le texte de description pour persistance garantie sans dépendance DDL stricte.
 */
export function encodeTaskDescription(
  cleanDescription?: string | null,
  meta?: {
    level?: number;
    h_number?: string;
    video_url?: string | null;
    image_url?: string | null;
  }
): string | null {
  const parts: string[] = [];
  const desc = (cleanDescription || "").replace(META_REGEX, "").trim();
  if (desc) parts.push(desc);

  if (meta?.image_url && !desc.includes(meta.image_url)) {
    parts.push(`![image](${meta.image_url})`);
  }
  if (meta?.video_url && !desc.includes(meta.video_url)) {
    parts.push(`![video](${meta.video_url})`);
  }

  const metaPayload: Record<string, any> = {};
  if (meta?.level !== undefined) metaPayload.l = meta.level;
  if (meta?.h_number) metaPayload.h = meta.h_number;
  if (meta?.video_url) metaPayload.v = meta.video_url;

  if (Object.keys(metaPayload).length > 0) {
    parts.push(`<!--task-meta:${JSON.stringify(metaPayload)}-->`);
  }

  const result = parts.join("\n\n").trim();
  return result.length > 0 ? result : null;
}

/**
 * Décode la description et extrait les médias et métadonnées hiérarchiques.
 */
export function decodeTaskDescription(
  rawDescription?: string | null,
  rawImageUrl?: string | null,
  rawLien?: string | null
): {
  cleanDescription: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  level: number;
  hNumber?: string;
} {
  let desc = rawDescription || "";
  let level = 0;
  let hNumber: string | undefined = undefined;
  let videoUrl: string | null = null;

  // 1. Extraire les métadonnées JSON injectées
  const metaMatch = desc.match(META_REGEX);
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]);
      if (typeof parsed.l === "number") level = parsed.l;
      if (typeof parsed.h === "string") {
        hNumber = parsed.h;
        if (level === 0 && parsed.h.includes(".")) {
          level = Math.max(0, parsed.h.split(".").length - 1);
        }
      }
      if (typeof parsed.v === "string") videoUrl = parsed.v;
    } catch {}
    desc = desc.replace(META_REGEX, "").trim();
  }

  // 2. Extraire vidéo markdown ou lien vidéo
  const vidRegex = /!\[(?:video|vidéo)\]\((https?:\/\/[^\s)]+)\)/i;
  const vidMatch = desc.match(vidRegex);
  if (vidMatch) {
    videoUrl = vidMatch[1];
    desc = desc.replace(vidRegex, "").trim();
  } else if (!videoUrl && rawLien && /(youtube\.com|youtu\.be|vimeo\.com|loom\.com|\.mp4|\.webm)($|\?)/i.test(rawLien)) {
    videoUrl = rawLien;
  }

  // 3. Extraire image
  const { cleanDescription, imageUrl } = extractTaskImage(rawImageUrl, desc, rawLien);

  return {
    cleanDescription,
    imageUrl,
    videoUrl,
    level: Math.max(0, level),
    hNumber
  };
}

export function extractTaskImage(
  imageUrl?: string | null,
  description?: string | null,
  lien?: string | null
): { cleanDescription: string | null; imageUrl: string | null } {
  if (imageUrl) return { cleanDescription: description || null, imageUrl };
  if (!description && !lien) return { cleanDescription: null, imageUrl: null };

  const imgRegex = /!\[.*?\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)/;
  if (description) {
    const match = description.match(imgRegex);
    if (match) {
      const cleanDescription = description.replace(imgRegex, "").trim() || null;
      return { cleanDescription, imageUrl: match[1] };
    }
  }
  if (lien && /\.(jpeg|jpg|gif|png|webp|svg)($|\?)/i.test(lien)) {
    return { cleanDescription: description || null, imageUrl: lien };
  }
  return { cleanDescription: description || null, imageUrl: null };
}

/**
 * Calcule dynamiquement les numéros hiérarchiques (1, 1.1, 1.1.1, 1.2, 2, etc.)
 * en fonction du niveau d'indentation de chaque élément dans la liste ordonnée.
 */
export function computeHierarchicalNumbers<T extends { level?: number; h_number?: string }>(
  items: T[]
): (T & { h_number: string; level: number })[] {
  const counters: number[] = [];

  return items.map(item => {
    let rawLevel = typeof item.level === "number" ? Math.max(0, item.level) : 0;
    if (rawLevel === 0 && item.h_number && item.h_number.includes(".")) {
      rawLevel = Math.max(0, item.h_number.split(".").length - 1);
    }
    // Limiter la profondeur à counters.length pour ne pas sauter des niveaux
    const level = Math.min(rawLevel, counters.length);

    while (counters.length <= level) {
      counters.push(0);
    }
    counters.length = level + 1;
    counters[level] = (counters[level] || 0) + 1;

    const h_number = counters.slice(0, level + 1).join(".");
    return {
      ...item,
      level,
      h_number
    };
  });
}

/**
 * Détermine si un groupe parent avec sous-tâches est "entamé" pour l'état d'accordéon par défaut:
 * - Entamé (au moins 1 sous-tâche cochée et au moins 1 non-cochée) => OUVERT par défaut (true)
 * - Toutes cochées ou toutes non cochées => FERMÉ par défaut (false)
 */
export function getTaskDefaultAccordionState(
  task: InterventionTaskItem,
  allTasks: InterventionTaskItem[]
): boolean {
  if (!task.h_number) return false;
  const prefix = `${task.h_number}.`;
  const descendants = allTasks.filter(t => t.h_number && t.h_number.startsWith(prefix));
  if (descendants.length === 0) return false;

  const completedCount = descendants.filter(d => d.is_completed).length;

  // Entamé si plus de 0 complétées et moins que le total
  if (completedCount > 0 && completedCount < descendants.length) {
    return true;
  }

  return false;
}

/**
 * Validation en cascade: lorsqu'on coche/décoche une tâche parente (ex: 1.1),
 * toutes ses sous-tâches descendantes (1.1.1, 1.1.2, etc.) sont mises à jour instantanément.
 */
export function cascadeToggleCompletion(
  tasks: InterventionTaskItem[],
  targetIndex: number,
  newCompleted: boolean,
  technicienId?: string | null,
  technicienNom?: string | null
): InterventionTaskItem[] {
  const target = tasks[targetIndex];
  if (!target) return tasks;

  const targetHNumber = target.h_number || "";
  const now = new Date().toISOString();

  return tasks.map((t, idx) => {
    const isTarget = idx === targetIndex;
    const isDescendant = targetHNumber && t.h_number && t.h_number.startsWith(`${targetHNumber}.`);

    if (isTarget || isDescendant) {
      return {
        ...t,
        is_completed: newCompleted,
        completed_at: newCompleted ? (t.completed_at || now) : null,
        technicien_id: newCompleted ? (technicienId || t.technicien_id) : null,
        technicien_nom: newCompleted ? (technicienNom || t.technicien_nom) : null
      };
    }

    return t;
  });
}

/**
 * Récupère les tâches modèles (template) d'un élément du catalogue avec décodage hiérarchique.
 */
export async function fetchCatalogueTasks(
  itemId: string,
  type: "prestation" | "produit" | "abonnement_vente"
): Promise<CatalogueTaskItem[]> {
  try {
    const validId = toValidUUID(itemId);
    if (!validId) return [];

    const { data, error } = await (supabase
      .from("catalogue_taches" as any)
      .select("*")
      .eq("catalogue_item_id", validId)
      .eq("catalogue_type", type)
      .order("ordre", { ascending: true }) as any);

    if (error) {
      console.warn("Could not fetch catalogue tasks:", error);
      return [];
    }

    const rawList = (data || []).map((d: any, idx: number) => {
      const { cleanDescription, imageUrl, videoUrl, level, hNumber } = decodeTaskDescription(
        d.description,
        d.image_url,
        d.lien
      );

      return {
        id: d.id,
        catalogue_item_id: d.catalogue_item_id,
        catalogue_type: d.catalogue_type,
        nom: d.nom,
        description: cleanDescription,
        lien: d.lien || null,
        image_url: imageUrl,
        video_url: videoUrl,
        ordre: d.ordre ?? idx,
        level,
        h_number: hNumber
      };
    });

    return computeHierarchicalNumbers(rawList);
  } catch (err) {
    console.warn("fetchCatalogueTasks error:", err);
    return [];
  }
}

/**
 * Enregistre ou remplace la liste de tâches modèles d'un élément du catalogue avec hiérarchie.
 */
export async function saveCatalogueTasks(
  itemId: string,
  type: "prestation" | "produit" | "abonnement_vente",
  tasks: (string | CatalogueTaskInput)[]
): Promise<void> {
  try {
    const validId = toValidUUID(itemId);
    if (!validId) return;

    // Supprimer les tâches existantes pour cet article
    await (supabase
      .from("catalogue_taches" as any)
      .delete()
      .eq("catalogue_item_id", validId)
      .eq("catalogue_type", type) as any);

    if (!tasks || tasks.length === 0) return;

    // Préparer avec calcul des numéros hiérarchiques
    const structuredInputs: CatalogueTaskInput[] = tasks.map(t => {
      if (typeof t === "string") {
        return { nom: t.trim(), level: 0 };
      }
      return {
        ...t,
        nom: (t.nom || "").trim(),
        level: t.level ?? 0
      };
    }).filter(t => t.nom.length > 0);

    const numbered = computeHierarchicalNumbers(structuredInputs);

    const rows = numbered.map((t, index) => {
      const description = encodeTaskDescription(t.description, {
        level: t.level,
        h_number: t.h_number,
        video_url: t.video_url,
        image_url: t.image_url
      });

      return {
        catalogue_item_id: validId,
        catalogue_type: type,
        nom: t.nom,
        description,
        lien: t.lien?.trim() || null,
        ordre: index
      };
    });

    if (rows.length > 0) {
      await (supabase.from("catalogue_taches" as any).insert(rows) as any);
    }
  } catch (err) {
    console.error("saveCatalogueTasks error:", err);
    throw err;
  }
}

/**
 * Récupère les tâches actives associées à une intervention avec calcul hiérarchique.
 */
export async function fetchInterventionTasks(interventionId: string): Promise<InterventionTaskItem[]> {
  try {
    const validId = toValidUUID(interventionId);
    if (!validId) return [];

    const { data, error } = await (supabase
      .from("intervention_taches" as any)
      .select(`
        *,
        techniciens:technicien_id ( id, nom, prenom, email )
      `)
      .eq("intervention_id", validId)
      .order("ordre", { ascending: true }) as any);

    if (error) {
      console.warn("Could not fetch intervention tasks:", error);
      return [];
    }

    const rawList = (data || []).map((d: any, idx: number) => {
      const tech = d.techniciens;
      const techNom = tech ? (`${tech.prenom || ""} ${tech.nom || ""}`.trim() || tech.email || null) : null;
      const { cleanDescription, imageUrl, videoUrl, level, hNumber } = decodeTaskDescription(
        d.description,
        d.image_url,
        d.lien
      );

      return {
        id: d.id,
        intervention_id: d.intervention_id,
        prestation_ligne_id: d.prestation_ligne_id || null,
        produit_ligne_id: d.produit_ligne_id || null,
        abonnement_vente_ligne_id: d.abonnement_vente_ligne_id || null,
        catalogue_item_id: d.catalogue_item_id,
        catalogue_type: d.catalogue_type,
        source_line_id: d.source_line_id,
        nom: d.nom,
        description: cleanDescription,
        lien: d.lien || null,
        image_url: imageUrl,
        video_url: videoUrl,
        ordre: d.ordre ?? idx,
        is_completed: !!d.is_completed,
        completed_at: d.completed_at,
        technicien_id: d.technicien_id || null,
        technicien_nom: techNom,
        level,
        h_number: hNumber
      };
    });

    return computeHierarchicalNumbers(rawList);
  } catch (err) {
    console.warn("fetchInterventionTasks error:", err);
    return [];
  }
}

/**
 * Bascule l'état de complétion d'une tâche d'intervention existante.
 */
export async function toggleInterventionTask(
  taskId: string,
  isCompleted: boolean,
  technicienId?: string | null
): Promise<void> {
  try {
    const validId = toValidUUID(taskId);
    if (!validId) return;

    await (supabase
      .from("intervention_taches" as any)
      .update({
        is_completed: isCompleted,
        completed_at: isCompleted ? new Date().toISOString() : null,
        technicien_id: isCompleted ? toValidUUID(technicienId) : null
      })
      .eq("id", validId) as any);
  } catch (err) {
    console.error("toggleInterventionTask error:", err);
    throw err;
  }
}

/**
 * Enregistre / synchronise l'ensemble des tâches d'une intervention avec hiérarchie.
 */
export async function saveInterventionTasks(
  interventionId: string,
  tasks: InterventionTaskItem[],
  propagateToCatalogueItem?: { itemId: string; type: "prestation" | "produit" | "abonnement_vente" }
): Promise<InterventionTaskItem[]> {
  try {
    const validInterId = toValidUUID(interventionId);
    if (!validInterId) return tasks;

    // Supprimer les tâches existantes pour cette intervention
    await (supabase
      .from("intervention_taches" as any)
      .delete()
      .eq("intervention_id", validInterId) as any);

    let insertedTasks: InterventionTaskItem[] = [];

    if (tasks && tasks.length > 0) {
      const numbered = computeHierarchicalNumbers(tasks);

      const rows = numbered.map((t, idx) => {
        const description = encodeTaskDescription(t.description, {
          level: t.level,
          h_number: t.h_number,
          video_url: t.video_url,
          image_url: t.image_url
        });

        return {
          intervention_id: validInterId,
          prestation_ligne_id: toValidUUID(t.prestation_ligne_id),
          produit_ligne_id: toValidUUID(t.produit_ligne_id),
          abonnement_vente_ligne_id: toValidUUID(t.abonnement_vente_ligne_id),
          catalogue_item_id: toValidUUID(t.catalogue_item_id),
          catalogue_type: t.catalogue_type || "custom",
          source_line_id: t.source_line_id || null,
          nom: t.nom.trim(),
          description,
          lien: t.lien?.trim() || null,
          ordre: idx,
          is_completed: Boolean(t.is_completed),
          completed_at: t.is_completed ? (t.completed_at || new Date().toISOString()) : null,
          technicien_id: toValidUUID(t.technicien_id)
        };
      }).filter(r => r.nom.length > 0);

      if (rows.length > 0) {
        const { data, error } = await (supabase
          .from("intervention_taches" as any)
          .insert(rows)
          .select(`
            *,
            techniciens:technicien_id ( id, nom, prenom, email )
          `) as any);

        if (error) {
          console.error("Error inserting intervention_taches:", error);
        } else if (data) {
          const rawInserted = data.map((d: any, idx: number) => {
            const tech = d.techniciens;
            const techNom = tech ? (`${tech.prenom || ""} ${tech.nom || ""}`.trim() || tech.email || null) : null;
            const { cleanDescription, imageUrl, videoUrl, level, hNumber } = decodeTaskDescription(
              d.description,
              d.image_url,
              d.lien
            );

            return {
              id: d.id,
              intervention_id: d.intervention_id,
              prestation_ligne_id: d.prestation_ligne_id || null,
              produit_ligne_id: d.produit_ligne_id || null,
              abonnement_vente_ligne_id: d.abonnement_vente_ligne_id || null,
              catalogue_item_id: d.catalogue_item_id,
              catalogue_type: d.catalogue_type,
              source_line_id: d.source_line_id,
              nom: d.nom,
              description: cleanDescription,
              lien: d.lien || null,
              image_url: imageUrl,
              video_url: videoUrl,
              ordre: d.ordre ?? idx,
              is_completed: !!d.is_completed,
              completed_at: d.completed_at,
              technicien_id: d.technicien_id || null,
              technicien_nom: techNom,
              level,
              h_number: hNumber
            };
          });

          insertedTasks = computeHierarchicalNumbers(rawInserted);
        }
      }
    }

    // 2. Si propagation demandée pour un élément du catalogue
    if (propagateToCatalogueItem && propagateToCatalogueItem.itemId) {
      const validCatItemId = toValidUUID(propagateToCatalogueItem.itemId);
      if (validCatItemId) {
        const relevantTasks: CatalogueTaskInput[] = tasks
          .filter(t => t.catalogue_item_id === validCatItemId || !t.catalogue_item_id)
          .map(t => ({
            nom: t.nom.trim(),
            description: t.description?.trim() || null,
            lien: t.lien?.trim() || null,
            image_url: t.image_url || null,
            video_url: t.video_url || null,
            level: t.level ?? 0,
            h_number: t.h_number
          }))
          .filter(t => t.nom.length > 0);

        if (relevantTasks.length > 0) {
          await saveCatalogueTasks(
            validCatItemId,
            propagateToCatalogueItem.type,
            relevantTasks
          );
        }
      }
    }

    return insertedTasks.length > 0 ? insertedTasks : tasks;
  } catch (err) {
    console.error("saveInterventionTasks error:", err);
    return tasks;
  }
}

/**
 * Enregistre la date de retrait client d'une intervention
 */
export async function recordInterventionRetrait(
  interventionId: string,
  dateRetrait: string = new Date().toISOString()
): Promise<void> {
  try {
    const validId = toValidUUID(interventionId);
    if (!validId) return;

    const { error } = await (supabase
      .from("interventions_sur_site" as any)
      .update({ date_retrait: dateRetrait, is_termine: true })
      .eq("id", validId) as any);

    if (error) {
      await (supabase
        .from("interventions_sur_site" as any)
        .update({ date_retrait: dateRetrait })
        .eq("id", validId) as any);
    }
  } catch (err) {
    console.error("recordInterventionRetrait error:", err);
    throw err;
  }
}

/**
 * Calcule l'état d'avancement des tâches (pourcentage et total)
 */
export function calculateTaskProgress(tasks: InterventionTaskItem[]): {
  total: number;
  completed: number;
  percent: number;
  isAllCompleted: boolean;
} {
  if (!tasks || tasks.length === 0) {
    return { total: 0, completed: 0, percent: 0, isAllCompleted: false };
  }

  const total = tasks.length;
  const completed = tasks.filter(t => t.is_completed).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const isAllCompleted = total > 0 && completed === total;

  return { total, completed, percent, isAllCompleted };
}

/**
 * Récupère le nombre total de tâches validées par un technicien donné.
 */
export async function fetchTechnicianCompletedTasksCount(techId?: string | null, techName?: string | null): Promise<number> {
  try {
    let validId = toValidUUID(techId);

    // If no valid UUID was passed but a name is present, look up the technician UUID
    if (!validId && techName && techName.trim()) {
      const cleanName = techName.trim();
      const { data: tech } = await (supabase
        .from("techniciens" as any)
        .select("id")
        .or(`nom.ilike.%${cleanName}%,prenom.ilike.%${cleanName}%,email.ilike.%${cleanName}%`)
        .limit(1)
        .maybeSingle() as any);

      if (tech?.id) {
        validId = toValidUUID(tech.id);
      }
    }

    if (validId) {
      const { count, error } = await (supabase
        .from("intervention_taches" as any)
        .select("id", { count: "exact", head: true })
        .eq("technicien_id", validId)
        .eq("is_completed", true) as any);

      if (!error && typeof count === "number") return count;
    }

    return 0;
  } catch (err) {
    console.warn("fetchTechnicianCompletedTasksCount warning:", err);
    return 0;
  }
}

/**
 * Déclenche l'événement global de validation de tâche pour la notification gamifiée.
 */
export function notifyTaskCompleted(techId?: string | null, techName?: string | null, count: number = 1) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("gip:task-completed", {
        detail: {
          techId: techId || null,
          techName: techName || null,
          count: Math.max(1, count),
          timestamp: Date.now()
        }
      })
    );
  }
}
