import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { supabase } from "./supabase";
import {
  EntityRef,
  LockInfo,
  LockResult,
  LOCK_EXPIRATION_MS,
  getCurrentTechnicianInfo,
  acquireMultiEntityLocks,
  releaseMultiEntityLocks,
  heartbeatEntityLocks,
  touchEntityActivity,
  fetchActiveLocks
} from "./lockService";

export interface UseEntityLockOptions {
  entities: EntityRef[];
  enabled?: boolean; // Set to true to automatically acquire and hold locks
  onBlocked?: (blockedBy: string, blockedEntity: EntityRef) => void;
  onSessionExpired?: () => void; // Triggered when 30m human inactivity is reached
  enablePerSecondRerender?: boolean; // If false (default), avoids re-rendering parent component every second
}

// Global Shared In-Memory Lock Cache (Eliminates all delay & visual jumps across navigation)
let globalLocksCache: Record<string, LockInfo> = {};
const globalLocksListeners = new Set<(locks: Record<string, LockInfo>) => void>();

export function setGlobalLocksCache(locks: Record<string, LockInfo>) {
  globalLocksCache = locks;
  globalLocksListeners.forEach(listener => listener(locks));
}

export function getGlobalLocksCache(): Record<string, LockInfo> {
  return globalLocksCache;
}

// Prefetch locks immediately in background upon module load
if (typeof window !== "undefined") {
  fetchActiveLocks()
    .then(setGlobalLocksCache)
    .catch(() => {});
}

export function useEntityLock({
  entities,
  enabled = true,
  onBlocked,
  onSessionExpired,
  enablePerSecondRerender = false
}: UseEntityLockOptions) {
  const [techInfo, setTechInfo] = useState<{ id?: string; email: string; name: string }>({
    email: "technicien@informatyt.com",
    name: "Technicien"
  });
  const [isLockedByOther, setIsLockedByOther] = useState(false);
  const [lockedByEmail, setLockedByEmail] = useState<string | null>(null);
  const [blockedEntity, setBlockedEntity] = useState<EntityRef | null>(null);
  const [isLockHeld, setIsLockHeld] = useState(false);
  // Initial state comes synchronously from the global cache (0ms delay!)
  const [allActiveLocks, setAllActiveLocks] = useState<Record<string, LockInfo>>(globalLocksCache);

  const heldEntitiesRef = useRef<EntityRef[]>([]);
  const techInfoRef = useRef(techInfo);
  techInfoRef.current = techInfo;

  const onBlockedRef = useRef(onBlocked);
  onBlockedRef.current = onBlocked;

  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  // Guard to ensure onSessionExpired is called only once per expiration cycle
  const hasExpiredRef = useRef<boolean>(false);

  // 30-minute Lock Timer (1800 seconds of human inactivity)
  const LOCK_DURATION_SECONDS = 30 * 60;
  const [remainingSeconds, setRemainingSeconds] = useState<number>(LOCK_DURATION_SECONDS);
  const remainingSecondsRef = useRef<number>(LOCK_DURATION_SECONDS);
  const countdownSubscribersRef = useRef<Set<(sec: number) => void>>(new Set());
  const lastActivityTimestampRef = useRef<number>(Date.now());
  const lastRemoteTouchRef = useRef<number>(Date.now());

  const subscribeCountdown = useCallback((cb: (sec: number) => void) => {
    countdownSubscribersRef.current.add(cb);
    cb(remainingSecondsRef.current);
    return () => {
      countdownSubscribersRef.current.delete(cb);
    };
  }, []);

  // Normalized serializable key for entities
  const entitiesKey = useMemo(() => {
    const valid = entities.filter(e => Boolean(e.entityId && e.entityType));
    return JSON.stringify(valid.map(e => ({ entityType: e.entityType, entityId: String(e.entityId) })));
  }, [entities]);

  // 1. Resolve technician identity
  useEffect(() => {
    getCurrentTechnicianInfo().then(info => {
      setTechInfo(info);
      techInfoRef.current = info;
    });
  }, []);

  // 2. Subscribe to global lock cache & realtime updates
  useEffect(() => {
    const listener = (newLocks: Record<string, LockInfo>) => {
      setAllActiveLocks(newLocks);
    };
    globalLocksListeners.add(listener);

    // Initial sync with latest cache
    if (Object.keys(globalLocksCache).length > 0) {
      setAllActiveLocks(globalLocksCache);
    }

    const loadLocks = async () => {
      const locks = await fetchActiveLocks();
      setGlobalLocksCache(locks);
    };

    // Load fresh locks immediately
    loadLocks();

    const channelId = `entity_locks_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
    const channel = supabase
      .channel(channelId)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "entity_locks" },
        () => {
          loadLocks();
        }
      )
      .subscribe();

    // Periodic polling every 4 seconds to ensure locks sync across all browsers
    const pollInterval = setInterval(loadLocks, 4000);

    return () => {
      globalLocksListeners.delete(listener);
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, []);

  // 3. Acquire locks
  const acquire = useCallback(
    async (targetEntities?: EntityRef[]): Promise<boolean> => {
      let toLock = targetEntities;
      if (!toLock) {
        try {
          toLock = JSON.parse(entitiesKey);
        } catch {
          toLock = [];
        }
      }
      const valid = (toLock || []).filter(e => Boolean(e.entityId));
      if (!valid.length) {
        setIsLockedByOther(false);
        setLockedByEmail(null);
        setBlockedEntity(null);
        return true;
      }

      // Ensure techInfo has valid id and current email
      let currentTech = techInfoRef.current;
      if (!currentTech?.id) {
        currentTech = await getCurrentTechnicianInfo();
        setTechInfo(currentTech);
        techInfoRef.current = currentTech;
      }

      const res: LockResult = await acquireMultiEntityLocks(valid, currentTech);
      if (!res.acquired) {
        setIsLockedByOther(true);
        setLockedByEmail(res.blockedBy || "Un autre technicien");
        setBlockedEntity(res.blockedEntity || null);
        setIsLockHeld(false);
        if (onBlockedRef.current && res.blockedBy && res.blockedEntity) {
          onBlockedRef.current(res.blockedBy, res.blockedEntity);
        }
        return false;
      }

      heldEntitiesRef.current = valid;
      hasExpiredRef.current = false;
      lastActivityTimestampRef.current = Date.now();
      lastRemoteTouchRef.current = Date.now();
      setRemainingSeconds(LOCK_DURATION_SECONDS);
      setIsLockedByOther(false);
      setLockedByEmail(null);
      setBlockedEntity(null);
      setIsLockHeld(true);
      return true;
    },
    [entitiesKey, LOCK_DURATION_SECONDS]
  );

  // 4. Release locks held by this instance
  const release = useCallback(async (reason: string = "Fermeture normale de la modale") => {
    if (heldEntitiesRef.current.length > 0) {
      const toRelease = [...heldEntitiesRef.current];
      heldEntitiesRef.current = [];
      setIsLockHeld(false);
      await releaseMultiEntityLocks(toRelease, reason);
    }
  }, []);

  // 5. Automatic lifecycle & Activity Tracking
  useEffect(() => {
    if (!enabled) {
      if (heldEntitiesRef.current.length > 0) {
        release("enabled = false (Modale fermée)");
      }
      return;
    }

    const currentList: EntityRef[] = JSON.parse(entitiesKey);
    if (!currentList.length) {
      return;
    }

    acquire(currentList);

    // Heartbeat every 15s (Network/Machine presence: updates heartbeat_at only)
    const heartbeatInterval = setInterval(() => {
      if (heldEntitiesRef.current.length > 0) {
        heartbeatEntityLocks(heldEntitiesRef.current);
      }
    }, 15000);

    // User activity listener (Keyboard, Mouse, Click, Scroll: touches last_activity_at)
    const handleUserActivity = () => {
      hasExpiredRef.current = false;
      lastActivityTimestampRef.current = Date.now();
      const now = Date.now();
      // Throttle remote DB touch to at most once every 5 seconds
      if (now - lastRemoteTouchRef.current >= 5000 && heldEntitiesRef.current.length > 0) {
        lastRemoteTouchRef.current = now;
        touchEntityActivity(heldEntitiesRef.current);
      }
    };

    window.addEventListener("pointerdown", handleUserActivity, { passive: true });
    window.addEventListener("keydown", handleUserActivity, { passive: true });
    window.addEventListener("click", handleUserActivity, { passive: true });
    window.addEventListener("scroll", handleUserActivity, { passive: true });
    window.addEventListener("input", handleUserActivity, { passive: true });

    // Handle beforeunload to release locks on page close / reload
    const handleBeforeUnload = () => {
      if (heldEntitiesRef.current.length > 0) {
        releaseMultiEntityLocks(heldEntitiesRef.current, "beforeunload (Fermeture onglet ou rafraîchissement)");
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    // Handle tab wake-up / focus (revalidation after background freeze)
    const handleVisibilityChange = async () => {
      if (document.visibilityState === "visible") {
        const inactiveDurationMs = Date.now() - lastActivityTimestampRef.current;
        if (inactiveDurationMs >= LOCK_DURATION_SECONDS * 1000) {
          // Inactivity expired while tab was in background!
          if (!hasExpiredRef.current) {
            hasExpiredRef.current = true;
            setIsLockHeld(false);
            release("inactivity_timeout_30m (30 min d'inactivité au réveil de l'onglet)");
            if (onSessionExpiredRef.current) {
              onSessionExpiredRef.current();
            }
          }
        } else if (heldEntitiesRef.current.length > 0) {
          // Still within 30 min: immediately refresh heartbeat & locks
          touchEntityActivity(heldEntitiesRef.current);
          const locks = await fetchActiveLocks();
          setAllActiveLocks(locks);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleVisibilityChange);

    return () => {
      clearInterval(heartbeatInterval);
      window.removeEventListener("pointerdown", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
      window.removeEventListener("click", handleUserActivity);
      window.removeEventListener("scroll", handleUserActivity);
      window.removeEventListener("input", handleUserActivity);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleVisibilityChange);
      
      if (heldEntitiesRef.current.length > 0) {
        release("Démontage du composant / Navigation vers autre page");
      }
    };
  }, [enabled, entitiesKey, acquire, release, LOCK_DURATION_SECONDS]);

  // 6. Countdown effect based on human inactivity
  const formatCountdown = useCallback((sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, []);

  const resetCountdown = useCallback(() => {
    hasExpiredRef.current = false;
    lastActivityTimestampRef.current = Date.now();
    lastRemoteTouchRef.current = Date.now();
    remainingSecondsRef.current = LOCK_DURATION_SECONDS;
    countdownSubscribersRef.current.forEach(cb => cb(LOCK_DURATION_SECONDS));
    if (enablePerSecondRerender) {
      setRemainingSeconds(LOCK_DURATION_SECONDS);
    }
    if (heldEntitiesRef.current.length > 0) {
      touchEntityActivity(heldEntitiesRef.current);
    }
  }, [LOCK_DURATION_SECONDS, enablePerSecondRerender]);

  useEffect(() => {
    if (!enabled || !isLockHeld) {
      remainingSecondsRef.current = LOCK_DURATION_SECONDS;
      countdownSubscribersRef.current.forEach(cb => cb(LOCK_DURATION_SECONDS));
      if (enablePerSecondRerender) {
        setRemainingSeconds(LOCK_DURATION_SECONDS);
      }
      return;
    }

    const timer = setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - lastActivityTimestampRef.current) / 1000);
      const remaining = Math.max(0, LOCK_DURATION_SECONDS - elapsedSeconds);
      remainingSecondsRef.current = remaining;

      countdownSubscribersRef.current.forEach(cb => cb(remaining));

      if (enablePerSecondRerender) {
        setRemainingSeconds(remaining);
      }

      if (remaining <= 0) {
        if (!hasExpiredRef.current) {
          hasExpiredRef.current = true;
          setIsLockHeld(false);
          release("inactivity_timeout_30m (30 minutes d'inactivité atteintes)");
          if (onSessionExpiredRef.current) {
            onSessionExpiredRef.current();
          }
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [enabled, isLockHeld, release, LOCK_DURATION_SECONDS, enablePerSecondRerender]);

  const currentSeconds = enablePerSecondRerender ? remainingSeconds : remainingSecondsRef.current;

  return {
    isLockedByOther,
    lockedByEmail,
    blockedEntity,
    isLockHeld,
    activeLocks: allActiveLocks,
    currentTechEmail: techInfo.email,
    remainingSeconds: currentSeconds,
    formattedCountdown: formatCountdown(currentSeconds),
    isCountdownExpired: currentSeconds === 0,
    subscribeCountdown,
    resetCountdown,
    acquire,
    release
  };
}
