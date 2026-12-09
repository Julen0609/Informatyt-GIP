"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { PenTool, RotateCcw, Check, X, User } from "lucide-react";

interface SignaturePadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signatureDataUrl: string, signataireName: string) => void;
  title: string;
  type: "depot" | "retrait";
  initialSignataire?: string;
  initialSignature?: string | null;
}

export default function SignaturePadModal({
  isOpen,
  onClose,
  onSave,
  title,
  type,
  initialSignataire = "",
  initialSignature = null
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [signataire, setSignataire] = useState(initialSignataire);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Sync initial signataire
  useEffect(() => {
    if (isOpen) {
      setSignataire(initialSignataire || "");
      setHasDrawn(!!initialSignature);
    }
  }, [isOpen, initialSignataire, initialSignature]);

  // Setup and resize canvas
  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = type === "depot" ? "#4f46e5" : "#059669"; // Indigo / Emerald
    ctx.lineWidth = 2.5;

    // If initial signature exists, draw it
    if (initialSignature) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height);
        setHasDrawn(true);
      };
      img.src = initialSignature;
    } else {
      ctx.clearRect(0, 0, rect.width, rect.height);
      setHasDrawn(false);
    }
  }, [initialSignature, type]);

  useEffect(() => {
    if (isOpen) {
      // Delay slightly for modal mount transition
      const timer = setTimeout(() => {
        setupCanvas();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, setupCanvas]);

  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ("touches" in e) {
      if (e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      }
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if ("touches" in e) {
      e.preventDefault();
    }
    const coords = getCanvasCoordinates(e);
    lastPointRef.current = coords;
    setIsDrawing(true);
    setHasDrawn(true);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.beginPath();
    ctx.arc(coords.x, coords.y, 1.25, 0, Math.PI * 2);
    ctx.fillStyle = type === "depot" ? "#4f46e5" : "#059669";
    ctx.fill();
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !lastPointRef.current) return;
    if ("touches" in e) {
      e.preventDefault();
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const currentCoords = getCanvasCoordinates(e);

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(currentCoords.x, currentCoords.y);
    ctx.stroke();

    lastPointRef.current = currentCoords;
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    lastPointRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    setHasDrawn(false);
  };

  const handleConfirmSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;

    const dataUrl = canvas.toDataURL("image/png");
    onSave(dataUrl, signataire.trim());
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#161b22] border border-[#30363d] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]/80">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border ${
              type === "depot" 
                ? "bg-indigo-500/20 text-indigo-400 border-indigo-500/30"
                : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
            }`}>
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-wide">{title}</h3>
              <p className="text-[11px] text-[#8b949e]">
                {type === "depot" ? "Signature du client lors du dépôt de l'appareil" : "Signature du client lors du retrait de l'appareil"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          
          {/* Signatory Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#8b949e] uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-400" />
              <span>Nom du Signataire</span>
            </label>
            <input
              type="text"
              value={signataire}
              onChange={(e) => setSignataire(e.target.value)}
              placeholder="Ex: Jean Dupont"
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 font-medium transition-all"
            />
          </div>

          {/* Canvas Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8b949e] uppercase tracking-wider">
                Zone de Signature (Doigt ou Souris)
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="text-xs text-[#8b949e] hover:text-rose-400 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Effacer</span>
              </button>
            </div>

            <div className="relative rounded-2xl border-2 border-dashed border-[#30363d] bg-white overflow-hidden shadow-inner p-1">
              <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-48 cursor-crosshair touch-none block rounded-xl bg-white"
              />
              {!hasDrawn && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
                  <span className="text-xs text-gray-400 font-medium">
                    Signez ici avec votre doigt ou la souris...
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#30363d] flex items-center justify-end gap-3 bg-[#0d1117]/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-300 hover:bg-[#21262d] transition-all cursor-pointer border border-[#30363d]"
          >
            Annuler
          </button>

          <button
            type="button"
            disabled={!hasDrawn}
            onClick={handleConfirmSave}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg ${
              hasDrawn
                ? type === "depot"
                  ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-900/40"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/40"
                : "bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700"
            }`}
          >
            <Check className="w-4 h-4" />
            <span>Valider la signature</span>
          </button>
        </div>

      </div>
    </div>
  );
}
