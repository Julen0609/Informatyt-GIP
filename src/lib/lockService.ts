import { supabase } from "./supabase";

export interface LockInfo {
  id?: string;
  entity_type: string;
  entity_id: string;
  technicien_id?: string | null;
  technicien_nom?: string | null; // Contains the display name or email of technician who holds the lock
  heartbeat_at?: string;
  last_activity_at: string;
  created_at?: string;
}

export interface EntityRef {
  entityType: string;
  entityId: string;
}

export interface LockResult {
  acquired: boolean;
  blockedBy?: string | null;
  blockedEntity?: EntityRef | null;
  lockId?: string;
}

// Timeout after which a lock without heartbeat is considered expired (in ms)
export const LOCK_EXPIRATION_MS = 45 * 1000; // 45 seconds

// Cache technician info to prevent redundant queries
let cachedTechInfo: { id?: string; email: string; name: string } | null = null;

/**
 * Get current technician info (email and id)
 */
export async function getCurrentTechnicianInfo(): Promise<{ id?: string; email: string; name: string }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const email = user?.email || "technicien@informatyt.com";

    if (cachedTechInfo && cachedTechInfo.email.toLowerCase() === email.toLowerCase() && cachedTechInfo.id) {
      return cachedTechInfo;
    }

    // 1. Try matching by email in techniciens table (case-insensitive)
    const { data: techByEmail } = await supabase
      .from("techniciens" as any)
      .select("id, nom, prenom, email")
      .ilike("email", email.trim())
      .maybeSingle();

    if (techByEmail) {
      const name = `${(techByEmail as any).prenom || ""} ${(techByEmail as any).nom || ""}`.trim() || (techByEmail as any).email || email;
      cachedTechInfo = { id: (techByEmail as any).id, email: (techByEmail as any).email || email, name };
      return cachedTechInfo;
    }

    // 2. If user has an ID, try matching by id
    if (user?.id) {
      const { data: techById } = await supabase
        .from("techniciens" as any)
        .select("id, nom, prenom, email")
        .eq("id", user.id)
        .maybeSingle();

      if (techById) {
        const name = `${(techById as any).prenom || ""} ${(techById as any).nom || ""}`.trim() || (techById as any).email || email;
        cachedTechInfo = { id: (techById as any).id, email: (techById as any).email || email, name };
        return cachedTechInfo;
      }
    }

    // 3. Fallback: query the first technician record to obtain a valid foreign key UUID
    const { data: firstTech } = await supabase
      .from("techniciens" as any)
      .select("id, nom, prenom, email")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstTech) {
      const name = `${(firstTech as any).prenom || ""} ${(firstTech as any).nom || ""}`.trim() || (firstTech as any).email || email;
      cachedTechInfo = { id: (firstTech as any).id, email, name };
      return cachedTechInfo;
    }

    return { email, name: email };
  } catch (e) {
    return { email: "technicien@informatyt.com", name: "Technicien" };
  }
}

const isValidUuid = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(str).trim());
};

/**
 * Acquire a single lock on an entity.
 */
export async function acquireEntityLock(
  entityType: string,
  entityId: string,
  techInfo: { id?: string; email: string; name?: string }
): Promise<LockResult> {
  if (!entityId || !entityType) return { acquired: true };

  try {
    // Ensure techInfo has id
    if (!techInfo?.id) {
      const resolved = await getCurrentTechnicianInfo();
      if (resolved.id) {
        techInfo = { ...techInfo, id: resolved.id, email: techInfo.email || resolved.email };
      }
    }

    const safeTechId = isValidUuid(techInfo.id) ? techInfo.id!.trim() : null;
    const nowIso = new Date().toISOString();
    const thresholdMs = Date.now() - LOCK_EXPIRATION_MS;

    // 1. Check if any lock exists for this entity (with join on techniciens)
    const { data: existingLocks, error: fetchErr } = await supabase
      .from("entity_locks" as any)
      .select("*, techniciens (id, nom, prenom, email)")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId);

    if (fetchErr) {
      console.warn("Could not check existing entity_locks:", fetchErr);
    }

    const currentLock = (existingLocks as any[])?.[0];
    if (currentLock) {
      const lockActivityTime = new Date(currentLock.last_activity_at || currentLock.created_at).getTime();
      const isExpired = lockActivityTime <= thresholdMs;
      
      const techRel = currentLock.techniciens;
      const techRelName = techRel ? (`${techRel.prenom || ""} ${techRel.nom || ""}`.trim() || techRel.email) : "un autre technicien";
      const techRelEmail = techRel?.email;

      const isOwnedBySelf =
        (safeTechId && currentLock.technicien_id === safeTechId) ||
        (techInfo.id && currentLock.technicien_id === techInfo.id) ||
        (techRelEmail && techRelEmail.toLowerCase() === techInfo.email.toLowerCase());

      if (!isExpired && !isOwnedBySelf) {
        return {
          acquired: false,
          blockedBy: techRelName,
          blockedEntity: { entityType, entityId }
        };
      }

      // Update existing lock (owned by self or taking over expired lock)
      const { error: updateErr } = await supabase
        .from("entity_locks" as any)
        .update({
          last_activity_at: nowIso,
          heartbeat_at: nowIso,
          technicien_id: safeTechId || currentLock.technicien_id || null
        })
        .eq("id", currentLock.id);

      if (updateErr && (updateErr as any).code === "23503") {
        // If foreign key failed, update without technicien_id
        await supabase
          .from("entity_locks" as any)
          .update({
            last_activity_at: nowIso,
            heartbeat_at: nowIso,
            technicien_id: null
          })
          .eq("id", currentLock.id);
      }

      return { acquired: true, lockId: currentLock.id };
    }

    // 2. Insert new lock
    const { data: newLock, error: insertErr } = await supabase
      .from("entity_locks" as any)
      .insert({
        entity_type: entityType,
        entity_id: entityId,
        technicien_id: safeTechId,
        last_activity_at: nowIso,
        heartbeat_at: nowIso,
        created_at: nowIso
      })
      .select("id")
      .single();

    if (insertErr) {
      // In case of race condition (23505 unique constraint)
      if ((insertErr as any).code === "23505") {
        await supabase
          .from("entity_locks" as any)
          .update({
            last_activity_at: nowIso,
            heartbeat_at: nowIso,
            technicien_id: safeTechId
          })
          .eq("entity_type", entityType)
          .eq("entity_id", entityId);
        return { acquired: true };
      }

      // If foreign key constraint failed on technicien_id, retry with null technicien_id
      if ((insertErr as any).code === "23503") {
        console.warn("Foreign key on technicien_id failed, retrying insert with NULL technicien_id");
        await supabase
          .from("entity_locks" as any)
          .insert({
            entity_type: entityType,
            entity_id: entityId,
            technicien_id: null,
            last_activity_at: nowIso,
            heartbeat_at: nowIso,
            created_at: nowIso
          });
        return { acquired: true };
      }

      console.warn("Error inserting entity_lock:", insertErr);
    }

    return { acquired: true, lockId: (newLock as any)?.id };
  } catch (err) {
    console.error("acquireEntityLock error:", err);
    return { acquired: true }; // Fail-open to avoid locking out on network glitches
  }
}

/**
 * Log lock actions into the dedicated entity_locks_logs table.
 */
export async function logEntityLockAction(
  action: string,
  entityType: string,
  entityId: string,
  reason: string,
  appName: string = "GIP"
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    await (supabase.from("entity_locks_logs" as any) as any).insert({
      app_name: appName,
      action: action,
      entity_type: entityType,
      entity_id: entityId,
      reason: reason,
      technicien_email: user?.email || "technicien@informatyt.com",
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn("Could not insert log into entity_locks_logs:", err);
  }
}

/**
 * Release a single entity lock.
 */
export async function releaseEntityLock(
  entityType: string,
  entityId: string,
  reason: string = "FERMETURE_MODALE"
): Promise<void> {
  if (!entityId || !entityType) return;
  try {
    console.log(
      `%c[GIP EntityLock] 🗑️ DELETE entity_lock | App: GIP | Entité: ${entityType}:${entityId} | Raison: ${reason}`,
      "color: #ef4444; font-weight: bold; background: #fee2e2; padding: 2px 6px; border-radius: 4px;"
    );

    // 1. Insert record in dedicated entity_locks_logs table
    await logEntityLockAction("DELETE", entityType, entityId, reason, "GIP");

    // 2. Execute DELETE on entity_locks
    const query: any = (supabase.from("entity_locks" as any) as any)
      .delete()
      .eq("entity_type", entityType)
      .eq("entity_id", entityId);

    await query;
  } catch (err) {
    console.error("releaseEntityLock error:", err);
  }
}

/**
 * Release multiple entity locks at once.
 */
export async function releaseMultiEntityLocks(
  entities: EntityRef[],
  reason: string = "Fermeture normale de la modale"
): Promise<void> {
  const validEntities = entities.filter(e => e.entityId);
  if (!validEntities.length) return;

  await Promise.all(
    validEntities.map(ent => releaseEntityLock(ent.entityType, ent.entityId, reason))
  );
}

/**
 * Heartbeat all entities currently locked by a technician (machine/network presence only).
 */
export async function heartbeatEntityLocks(
  entities: EntityRef[],
  _techEmail?: string
): Promise<void> {
  if (!entities.length) return;
  try {
    const nowIso = new Date().toISOString();
    for (const ent of entities) {
      if (!ent.entityId) continue;
      await supabase
        .from("entity_locks" as any)
        .update({ heartbeat_at: nowIso })
        .eq("entity_type", ent.entityType)
        .eq("entity_id", ent.entityId);
    }
  } catch (err) {
    console.warn("heartbeatEntityLocks error:", err);
  }
}

/**
 * Touch human user activity on locked entities (resets the 30m countdown and heartbeat).
 */
export async function touchEntityActivity(
  entities: EntityRef[],
  _techEmail?: string
): Promise<void> {
  if (!entities.length) return;
  try {
    const nowIso = new Date().toISOString();
    for (const ent of entities) {
      if (!ent.entityId) continue;
      await supabase
        .from("entity_locks" as any)
        .update({ last_activity_at: nowIso, heartbeat_at: nowIso })
        .eq("entity_type", ent.entityType)
        .eq("entity_id", ent.entityId);
    }
  } catch (err) {
    console.warn("touchEntityActivity error:", err);
  }
}

/**
 * Acquire locks for multiple entities at once (e.g. Intervention + Tickets + Abonnements).
 */
export async function acquireMultiEntityLocks(
  entities: EntityRef[],
  techInfo: { id?: string; email: string; name?: string }
): Promise<LockResult> {
  const validEntities = entities.filter(e => e.entityId);
  if (!validEntities.length) return { acquired: true };

  for (const ent of validEntities) {
    const res = await acquireEntityLock(ent.entityType, ent.entityId, techInfo);
    if (!res.acquired) {
      return {
        acquired: false,
        blockedBy: res.blockedBy,
        blockedEntity: ent
      };
    }
  }

  return { acquired: true };
}



let lastCleanupTriggerTime = 0;

/**
 * Fetch all currently active locks for given entity types or specific IDs.
 * Returns a dictionary keyed by `${entityType}:${entityId}` -> LockInfo.
 */
export async function fetchActiveLocks(
  entityTypes?: string[]
): Promise<Record<string, LockInfo>> {
  try {
    // Opportunistic cleanup trigger (at most once every 60s) to guarantee purge even if pg_cron is not enabled
    const nowTime = Date.now();
    if (nowTime - lastCleanupTriggerTime > 60000) {
      lastCleanupTriggerTime = nowTime;
      supabase.rpc("cleanup_expired_entity_locks" as any).then(() => {}, () => {});
    }

    let query = supabase
      .from("entity_locks" as any)
      .select("*, techniciens (id, nom, prenom, email)");

    if (entityTypes && entityTypes.length > 0) {
      query = query.in("entity_type", entityTypes);
    }

    const { data, error } = await query;
    if (error) {
      if ((error as any).code === "PGRST301") {
        // Stale or invalid JWT in browser session: purge locally to stop error loop
        if (typeof window !== "undefined") {
          supabase.auth.signOut({ scope: "local" }).catch(() => {});
        }
      } else {
        // Fallback if join error
        console.warn("fetchActiveLocks join error, falling back:", error);
      }
      const fallback = await supabase.from("entity_locks" as any).select("*");
      if (fallback.data) {
        const { data: allTechs } = await supabase.from("techniciens" as any).select("id, nom, prenom, email");
        const techMap: Record<string, string> = {};
        ((allTechs as any[]) || []).forEach((t: any) => {
          techMap[t.id] = `${t.prenom || ""} ${t.nom || ""}`.trim() || t.email;
        });

        const now = Date.now();
        const lockMap: Record<string, LockInfo> = {};
        ((fallback.data as any[]) || []).forEach(row => {
          if (row.entity_type && row.entity_id) {
            const heartbeatTime = new Date(row.heartbeat_at || row.last_activity_at || row.created_at).getTime();
            const activityTime = new Date(row.last_activity_at || row.created_at).getTime();

            // Active if heartbeat within 45s (or clock skew) AND user active within 30 min (1800s)
            const isHeartbeatAlive = !isNaN(heartbeatTime) && (now - heartbeatTime < 45000 || heartbeatTime > now - 60000);
            const isUserActive = !isNaN(activityTime) && (now - activityTime < 30 * 60 * 1000);

            if (isHeartbeatAlive && isUserActive) {
              const nameFromId = row.technicien_id ? techMap[row.technicien_id] : null;
              row.technicien_nom = nameFromId || (row.technicien_nom ? row.technicien_nom.split("#")[0].split("(")[0].trim() : "Technicien");
              lockMap[`${row.entity_type}:${row.entity_id}`] = row;
              if (row.entity_type === "intervention sur site") {
                lockMap[`intervention:${row.entity_id}`] = row;
              } else if (row.entity_type === "intervention") {
                lockMap[`intervention sur site:${row.entity_id}`] = row;
              }
              if (row.entity_type === "ticket") {
                lockMap[`magic_ticket:${row.entity_id}`] = row;
              } else if (row.entity_type === "magic_ticket") {
                lockMap[`ticket:${row.entity_id}`] = row;
              }
            }
          }
        });
        return lockMap;
      }
      return {};
    }

    const now = Date.now();
    const lockMap: Record<string, LockInfo> = {};
    ((data as any[]) || []).forEach(row => {
      if (row.entity_type && row.entity_id) {
        const heartbeatTime = new Date(row.heartbeat_at || row.last_activity_at || row.created_at).getTime();
        const activityTime = new Date(row.last_activity_at || row.created_at).getTime();

        // Active if heartbeat within 45s AND user active within 30 min (1800s)
        const isHeartbeatAlive = !isNaN(heartbeatTime) && (now - heartbeatTime < 45000 || heartbeatTime > now - 60000);
        const isUserActive = !isNaN(activityTime) && (now - activityTime < 30 * 60 * 1000);

        if (isHeartbeatAlive && isUserActive) {
          const tech = row.techniciens;
          let displayName = "Technicien";
          if (tech) {
            displayName = `${tech.prenom || ""} ${tech.nom || ""}`.trim() || tech.email || "Technicien";
          }

          row.technicien_nom = displayName;

          lockMap[`${row.entity_type}:${row.entity_id}`] = row;
          // Alias "intervention" and "intervention sur site"
          if (row.entity_type === "intervention sur site") {
            lockMap[`intervention:${row.entity_id}`] = row;
          } else if (row.entity_type === "intervention") {
            lockMap[`intervention sur site:${row.entity_id}`] = row;
          }
          // Alias "ticket" and "magic_ticket"
          if (row.entity_type === "ticket") {
            lockMap[`magic_ticket:${row.entity_id}`] = row;
          } else if (row.entity_type === "magic_ticket") {
            lockMap[`ticket:${row.entity_id}`] = row;
          }
        }
      }
    });

    return lockMap;
  } catch (err) {
    console.error("fetchActiveLocks exception:", err);
    return {};
  }
}
