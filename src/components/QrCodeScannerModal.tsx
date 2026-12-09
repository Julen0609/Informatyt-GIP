"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  Camera,
  X,
  QrCode,
  Upload,
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Laptop,
  RefreshCw,
  Flashlight
} from "lucide-react";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

interface QrCodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanResult?: (text: string) => void;
}

export default function QrCodeScannerModal({
  isOpen,
  onClose,
  onScanResult
}: QrCodeScannerModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }, []);

  const handleScanSuccess = useCallback((content: string) => {
    if (isProcessing) return;
    setIsProcessing(true);
    setScannedResult(content);
    stopCamera();

    // Custom callback if provided
    if (onScanResult) {
      onScanResult(content);
    }

    // Try detecting a material link or id
    setTimeout(() => {
      onClose();
      if (onScanResult) return;
      // If full URL with /materiel/
      if (content.includes("/materiel/")) {
        try {
          const url = new URL(content);
          router.push(url.pathname);
        } catch {
          const match = content.match(/\/materiel\/[a-zA-Z0-9_-]+/);
          if (match) {
            router.push(match[0]);
          } else {
            router.push(content);
          }
        }
      } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(content.trim())) {
        // Raw UUID material ID
        router.push(`/materiel/${content.trim()}`);
      }
    }, 800);
  }, [isProcessing, onClose, onScanResult, router, stopCamera]);

  const tick = useCallback(() => {
    if (!videoRef.current || videoRef.current.readyState !== videoRef.current.HAVE_ENOUGH_DATA) {
      animationFrameRef.current = requestAnimationFrame(tick);
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "dontInvert"
    });

    if (code && code.data) {
      handleScanSuccess(code.data);
      return;
    }

    animationFrameRef.current = requestAnimationFrame(tick);
  }, [handleScanSuccess]);

  const startCamera = useCallback(async () => {
    setErrorMessage(null);
    setScannedResult(null);
    setIsProcessing(false);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Votre navigateur ne supporte pas l'accès direct à la caméra.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", "true");
        await videoRef.current.play();
        setHasCameraPermission(true);
        setScanning(true);
        animationFrameRef.current = requestAnimationFrame(tick);
      }
    } catch (err: any) {
      console.warn("Camera access error:", err);
      setHasCameraPermission(false);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setErrorMessage("L'accès à l'appareil photo a été refusé. Vous pouvez autoriser la caméra ou importer une photo.");
      } else {
        setErrorMessage(`Impossible d'accéder à l'appareil photo : ${err.message || "Erreur de flux"}`);
      }
    }
  }, [tick]);

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          handleScanSuccess(code.data);
        } else {
          setErrorMessage("Aucun QR code valide détecté sur cette image.");
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-50 p-3 sm:p-4 animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div className="bg-[#161b22] border border-[#30363d] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="bg-[#0d1117] border-b border-[#30363d] px-5 py-3.5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
                <span>Scanner un QR Code</span>
              </h3>
              <p className="text-[11px] text-[#8b949e]">
                Pointez la caméra sur l'étiquette de l'appareil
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

        {/* Modal Body: Camera View */}
        <div className="p-4 sm:p-6 flex flex-col items-center justify-center relative overflow-hidden bg-black/40 min-h-[300px]">
          
          {/* Hidden Canvas used for processing */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Live Video Stream */}
          <div className="relative w-full aspect-square max-w-[280px] rounded-2xl overflow-hidden bg-black border-2 border-[#30363d] shadow-inner flex items-center justify-center">
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              muted
              playsInline
            />

            {/* Target Reticle Overlay */}
            {scanning && !scannedResult && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 border-2 border-blue-500/80 rounded-2xl relative shadow-[0_0_20px_rgba(59,130,246,0.3)] animate-pulse">
                  {/* Target Corners */}
                  <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-blue-400 rounded-tl" />
                  <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-blue-400 rounded-tr" />
                  <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-blue-400 rounded-bl" />
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-blue-400 rounded-br" />
                </div>
              </div>
            )}

            {/* Success Overlay */}
            {scannedResult && (
              <div className="absolute inset-0 bg-emerald-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2 animate-in zoom-in-95 duration-200">
                <CheckCircle className="w-12 h-12 text-emerald-400 animate-bounce" />
                <span className="font-bold text-white text-sm">QR Code détecté !</span>
                <span className="text-xs text-emerald-200 truncate max-w-full font-mono">
                  Ouverture de la fiche en cours...
                </span>
              </div>
            )}

            {/* Camera Loading State */}
            {!scanning && !errorMessage && !scannedResult && (
              <div className="flex flex-col items-center justify-center space-y-2 text-[#8b949e]">
                <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">Démarrage de la caméra...</span>
              </div>
            )}

            {/* Camera Error / Fallback State */}
            {errorMessage && (
              <div className="p-4 text-center space-y-2">
                <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
                <p className="text-xs text-amber-200 leading-relaxed">{errorMessage}</p>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#8b949e] mt-4 text-center max-w-xs">
            Alignez le QR code au centre du cadre pour une détection instantanée.
          </p>

          {/* Hidden File Input for fallback */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>

        {/* Modal Footer: Actions */}
        <div className="bg-[#0d1117] border-t border-[#30363d] px-5 py-3.5 flex items-center justify-between gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border border-[#30363d] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-blue-400" />
            <span>Importer photo</span>
          </button>

          <button
            type="button"
            onClick={startCamera}
            className="px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border border-[#30363d] cursor-pointer"
            title="Relancer la caméra"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Relancer</span>
          </button>
        </div>

      </div>
    </div>
  );
}
