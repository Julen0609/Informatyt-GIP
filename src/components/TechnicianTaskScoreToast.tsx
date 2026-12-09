"use client";

import React, { useState, useEffect, useRef } from "react";
import { Trophy, Sparkles, X } from "lucide-react";
import { fetchTechnicianCompletedTasksCount } from "@/lib/taskService";
import { getCurrentTechnicianInfo } from "@/lib/lockService";

type ToastState = "hidden" | "waiting_before_roll" | "rolling" | "waiting_before_exit" | "animating_out";

export default function TechnicianTaskScoreToast() {
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [techName, setTechName] = useState<string>("Technicien");
  const [currentTechId, setCurrentTechId] = useState<string | null>(null);

  // Animated Numbers
  const [displayCount, setDisplayCount] = useState<number>(0);
  const [targetCount, setTargetCount] = useState<number>(0);
  const [addedBatch, setAddedBatch] = useState<number>(1);
  const [isRollingVisual, setIsRollingVisual] = useState<boolean>(false);

  // Swipe to dismiss state
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [swipeOffsetY, setSwipeOffsetY] = useState<number>(0);

  // Internal state tracking refs
  const stateRef = useRef<ToastState>("hidden");
  const targetCountRef = useRef<number>(0);
  const displayCountRef = useRef<number>(0);
  const addedBatchRef = useRef<number>(1);
  const pendingQueueRef = useRef<{ techId?: string | null; techName?: string | null }[]>([]);

  // Timers & Animation Frame refs
  const rollDelayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const exitDelayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const animOutTimerRef = useRef<NodeJS.Timeout | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Load current technician info on mount
  useEffect(() => {
    getCurrentTechnicianInfo()
      .then(info => {
        if (info?.id) {
          setCurrentTechId(info.id);
          if (info.name) setTechName(info.name);
        }
      })
      .catch(err => {
        console.warn("TechnicianTaskScoreToast load info error:", err);
      });
  }, []);

  const clearAllTimers = () => {
    if (rollDelayTimerRef.current) clearTimeout(rollDelayTimerRef.current);
    if (exitDelayTimerRef.current) clearTimeout(exitDelayTimerRef.current);
    if (animOutTimerRef.current) clearTimeout(animOutTimerRef.current);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
  };

  const startRollAnimation = () => {
    stateRef.current = "rolling";
    setIsRollingVisual(true);

    const from = displayCountRef.current;
    const to = targetCountRef.current;

    if (from === to) {
      setIsRollingVisual(false);
      scheduleExit();
      return;
    }

    let startTimestamp: number | null = null;
    const duration = 600; // ms duration of roll

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * easeOut);

      setDisplayCount(current);
      displayCountRef.current = current;

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        setDisplayCount(to);
        displayCountRef.current = to;
        setIsRollingVisual(false);
        scheduleExit();
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const scheduleExit = () => {
    stateRef.current = "waiting_before_exit";
    if (exitDelayTimerRef.current) clearTimeout(exitDelayTimerRef.current);

    // Wait exactly 1 second after roll finishes before exiting
    exitDelayTimerRef.current = setTimeout(() => {
      triggerExitAnimation();
    }, 1000);
  };

  const triggerExitAnimation = () => {
    stateRef.current = "animating_out";
    setIsOpen(false); // Triggers smooth CSS slide up off-screen

    // Wait for CSS slide up animation to complete (400ms)
    animOutTimerRef.current = setTimeout(() => {
      setIsMounted(false);
      stateRef.current = "hidden";
      setSwipeOffsetY(0);

      // Check if tasks were queued while animating out
      if (pendingQueueRef.current.length > 0) {
        const queuedItems = [...pendingQueueRef.current];
        pendingQueueRef.current = [];
        const lastItem = queuedItems[queuedItems.length - 1];
        launchToastCycle(lastItem.techId, lastItem.techName, queuedItems.length);
      }
    }, 400);
  };

  const launchToastCycle = async (techId?: string | null, name?: string | null, initialBatch: number = 1) => {
    clearAllTimers();

    const effectiveId = techId || currentTechId;
    const effectiveName = name || techName;
    if (effectiveName) setTechName(effectiveName);

    // Give a short delay (80ms) for the DB write to commit, then query the exact database count
    await new Promise(res => setTimeout(res, 80));
    const totalInDB = await fetchTechnicianCompletedTasksCount(effectiveId, effectiveName);

    // The counter arrives showing the previous count (totalInDB - initialBatch)
    const prevCount = Math.max(0, totalInDB - initialBatch);
    const newTarget = totalInDB;

    displayCountRef.current = prevCount;
    targetCountRef.current = newTarget;
    addedBatchRef.current = initialBatch;

    setDisplayCount(prevCount);
    setTargetCount(newTarget);
    setAddedBatch(initialBatch);

    stateRef.current = "waiting_before_roll";
    setIsMounted(true);
    setSwipeOffsetY(0);

    // Trigger smooth slide down from above the screen
    requestAnimationFrame(() => {
      setIsOpen(true);
    });

    // 1 second pause showing the initial count before rolling up
    rollDelayTimerRef.current = setTimeout(() => {
      startRollAnimation();
    }, 1000);
  };

  // Main Event Listener
  useEffect(() => {
    const handleTaskCompleted = async (e: Event) => {
      const customEvent = e as CustomEvent<{ techId?: string | null; techName?: string | null; count?: number }>;
      const eventTechId = customEvent.detail?.techId || currentTechId;
      const eventTechName = customEvent.detail?.techName || techName;
      const batchCount = Math.max(1, customEvent.detail?.count || 1);

      if (eventTechName) setTechName(eventTechName);

      const currentState = stateRef.current;

      if (currentState === "animating_out") {
        // If already animating out, queue this event to launch cleanly right after exit
        for (let i = 0; i < batchCount; i++) {
          pendingQueueRef.current.push({ techId: eventTechId, techName: eventTechName });
        }
        return;
      }

      if (currentState === "hidden") {
        // Launch a brand new cycle with full batch count
        launchToastCycle(eventTechId, eventTechName, batchCount);
        return;
      }

      // If already open (waiting_before_roll, rolling, or waiting_before_exit): Group / Increment!
      await new Promise(res => setTimeout(res, 80));
      const latestInDB = await fetchTechnicianCompletedTasksCount(eventTechId, eventTechName);

      targetCountRef.current = Math.max(targetCountRef.current + batchCount, latestInDB);
      addedBatchRef.current += batchCount;
      setTargetCount(targetCountRef.current);
      setAddedBatch(addedBatchRef.current);

      if (currentState === "waiting_before_exit") {
        // Cancel exit, roll immediately to new target and restart 1s exit timer
        if (exitDelayTimerRef.current) clearTimeout(exitDelayTimerRef.current);
        startRollAnimation();
      }
    };

    window.addEventListener("gip:task-completed", handleTaskCompleted);
    return () => {
      window.removeEventListener("gip:task-completed", handleTaskCompleted);
      clearAllTimers();
    };
  }, [currentTechId, techName]);

  // Touch Swipe-Up Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartY(e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY === null) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartY;
    if (diff < 0) {
      // User is dragging upward
      setSwipeOffsetY(diff);
    }
  };

  const handleTouchEnd = () => {
    if (swipeOffsetY < -40) {
      clearAllTimers();
      triggerExitAnimation();
    } else {
      setSwipeOffsetY(0);
    }
    setTouchStartY(null);
  };

  if (!isMounted) return null;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: swipeOffsetY !== 0 ? `translateY(${swipeOffsetY}px)` : undefined
      }}
      className={`fixed z-50 pointer-events-auto select-none transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)]
        /* Mobile Layout: Fixed top banner entering from above screen */
        top-3 inset-x-3 max-w-sm mx-auto
        /* Desktop Layout: Bottom-Right Toast */
        sm:top-auto sm:bottom-6 sm:right-6 sm:left-auto sm:inset-x-auto sm:w-84
        ${
          isOpen
            ? "translate-y-0 opacity-100 scale-100 pointer-events-auto"
            : "-translate-y-48 sm:translate-y-16 opacity-0 scale-95 pointer-events-none"
        }
      `}
    >
      <div className="relative overflow-hidden rounded-2xl bg-[#161b22]/95 backdrop-blur-xl border border-emerald-500/50 shadow-[0_12px_36px_rgba(16,185,129,0.3)] p-3 sm:p-3.5 flex items-center justify-between gap-3 group">
        
        {/* Subtle swipe handle for mobile */}
        <div className="sm:hidden absolute top-1.5 inset-x-0 flex justify-center pointer-events-none">
          <div className="w-8 h-1 rounded-full bg-gray-500/40" />
        </div>

        {/* Left: Trophy Icon with Badge */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0 mt-1 sm:mt-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-md shadow-emerald-950/80 text-white">
              <Trophy className="w-5 h-5 text-amber-200" />
            </div>
            {addedBatch > 1 && (
              <span className="absolute -top-1.5 -right-1.5 bg-amber-500 text-black font-black text-[10px] px-1.5 py-0.2 rounded-full shadow border border-amber-300 animate-bounce">
                +{addedBatch}
              </span>
            )}
          </div>

          {/* Center: Title & Technician info */}
          <div className="min-w-0 flex-1 pt-1 sm:pt-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white tracking-tight">
                Tâche validée !
              </span>
              <span className="text-[9px] font-extrabold bg-emerald-950 text-emerald-300 border border-emerald-700/60 px-1.5 py-0.2 rounded font-mono">
                +{addedBatch}
              </span>
            </div>
            <p className="text-[11px] text-[#8b949e] truncate font-medium">
              {techName}
            </p>
          </div>
        </div>

        {/* Right: Rolling Counter Box & Close button */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Animated score pill */}
          <div className={`px-3 py-1.5 rounded-xl bg-[#0d1117] border flex items-center gap-1.5 shadow-inner transition-all duration-200 ${
            isRollingVisual ? "border-emerald-400 ring-2 ring-emerald-500/40 scale-105" : "border-emerald-700/50"
          }`}>
            <Sparkles className={`w-3.5 h-3.5 text-emerald-400 ${isRollingVisual ? "animate-spin" : "animate-pulse"}`} />
            <div className="font-mono font-black text-sm text-emerald-300 tracking-tight transition-all duration-150">
              {displayCount}
            </div>
            <span className="text-[9px] text-[#8b949e] font-sans">total</span>
          </div>

          <button
            type="button"
            onClick={() => {
              clearAllTimers();
              triggerExitAnimation();
            }}
            className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-[#21262d] transition-all cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
