"use client";

import React, { useEffect, useMemo, useCallback } from "react";
import { useEntityLock } from "@/lib/useEntityLock";
import { EntityRef } from "@/lib/lockService";
import LockTimerBadge from "@/components/LockTimerBadge";
import { showSessionExpiredModal } from "@/components/SessionExpiredModal";

export interface ModalLockManagerProps {
  isOpen: boolean;
  entityType: string;
  entityId?: string | null;
  cascadeEntities?: EntityRef[];
  onClose: () => void;
  entityLabel?: string;
  children:
    | React.ReactNode
    | ((lockState: {
        isLockedByOther: boolean;
        lockedByEmail: string | null;
        formattedCountdown: string;
        remainingSeconds: number;
        resetCountdown: () => void;
        isLockHeld: boolean;
      }) => React.ReactNode);
}

/**
 * Composant dédié universel pour gérer le cycle de vie des verrous temps réel sur toutes les modales.
 * 
 * Gère automatiquement :
 * 1. La fermeture en cascade.
 * 2. L'arrêt de heartbeat (45s) et l'expiration cron.
 * 3. L'expiration par inactivité humaine (30 min) : fermeture automatique sans sauvegarder.
 * 4. Le réveil après sommeil profond : vérification de l'état du lock avant toute action.
 * 5. La libération à la fermeture de la modale, du composant ou de la page.
 */
export default function ModalLockManager({
  isOpen,
  entityType,
  entityId,
  cascadeEntities = [],
  onClose,
  entityLabel = "l'élément",
  children
}: ModalLockManagerProps) {
  // Construit la liste complète des entités à verrouiller (principale + cascade)
  const allEntities: EntityRef[] = useMemo(() => {
    if (!entityId) return [];
    const list: EntityRef[] = [{ entityType, entityId: String(entityId) }];
    (cascadeEntities || []).forEach(sub => {
      if (sub.entityId && sub.entityType) {
        list.push({ entityType: sub.entityType, entityId: String(sub.entityId) });
      }
    });
    return list;
  }, [entityType, entityId, cascadeEntities]);

  // Callback en cas d'expiration de session (30m d'inactivité humaine ou réveil après sommeil)
  const handleSessionExpired = useCallback(() => {
    showSessionExpiredModal(entityLabel);
    onClose();
  }, [entityLabel, onClose]);

  const {
    isLockedByOther,
    lockedByEmail,
    isLockHeld,
    remainingSeconds,
    formattedCountdown,
    resetCountdown
  } = useEntityLock({
    entities: allEntities,
    enabled: isOpen && Boolean(entityId),
    onSessionExpired: handleSessionExpired
  });

  return (
    <>
      {typeof children === "function"
        ? children({
            isLockedByOther,
            lockedByEmail,
            formattedCountdown,
            remainingSeconds,
            resetCountdown,
            isLockHeld
          })
        : children}
    </>
  );
}
