"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Upload,
  Image as ImageIcon,
  Video,
  Link as LinkIcon,
  ExternalLink,
  Globe,
  Trash2,
  Check,
  Film
} from "lucide-react";
import { fileToOptimizedDataUrl } from "@/lib/imageUtils";
import { useBackdropDismiss } from "@/hooks/useBackdropDismiss";

export interface TaskResourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskTitle: string;
  initialValues?: {
    image_url?: string | null;
    video_url?: string | null;
    lien?: string | null;
  };
  onSave: (resources: {
    image_url: string | null;
    video_url: string | null;
    lien: string | null;
  }) => void;
}

export function extractHostname(urlStr: string): string {
  if (!urlStr) return "";
  try {
    const formatted = urlStr.startsWith("http://") || urlStr.startsWith("https://")
      ? urlStr
      : `https://${urlStr}`;
    const parsed = new URL(formatted);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return urlStr;
  }
}

export function getFaviconUrl(urlStr: string): string | null {
  if (!urlStr) return null;
  try {
    const formatted = urlStr.startsWith("http://") || urlStr.startsWith("https://")
      ? urlStr
      : `https://${urlStr}`;
    const parsed = new URL(formatted);
    if (!parsed.hostname || !parsed.hostname.includes(".")) return null;
    return `https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=64`;
  } catch {
    return null;
  }
}

export default function TaskResourceModal({
  isOpen,
  onClose,
  taskTitle,
  initialValues,
  onSave
}: TaskResourceModalProps) {
  const backdropHandlers = useBackdropDismiss(onClose);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"image" | "video" | "link">("image");

  const [imageUrl, setImageUrl] = useState<string | null>(initialValues?.image_url || null);
  const [videoUrl, setVideoUrl] = useState<string | null>(initialValues?.video_url || null);
  const [linkUrl, setLinkUrl] = useState<string>(initialValues?.lien || "");

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setImageUrl(initialValues?.image_url || null);
    setVideoUrl(initialValues?.video_url || null);
    setLinkUrl(initialValues?.lien || "");

    // Pick initial tab intelligently
    if (initialValues?.image_url) {
      setActiveTab("image");
    } else if (initialValues?.video_url) {
      setActiveTab("video");
    } else if (initialValues?.lien) {
      setActiveTab("link");
    } else {
      setActiveTab("image");
    }
  }, [isOpen, initialValues]);

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    setUploadLoading(true);
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      setImageUrl(dataUrl);
    } catch (err) {
      console.error("Error processing image file:", err);
    } finally {
      setUploadLoading(false);
    }
  };

  const handleVideoFile = async (file: File) => {
    if (!file.type.startsWith("video/")) return;
    setUploadLoading(true);
    try {
      const reader = new FileReader();
      reader.onload = e => {
        setVideoUrl(e.target?.result as string);
        setUploadLoading(false);
      };
      reader.onerror = () => setUploadLoading(false);
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("Error processing video file:", err);
      setUploadLoading(false);
    }
  };

  const handleDropImage = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleImageFile(file);
  };

  const handleApply = () => {
    onSave({
      image_url: imageUrl || null,
      video_url: videoUrl ? videoUrl.trim() : null,
      lien: linkUrl ? linkUrl.trim() : null
    });
    onClose();
  };

  const currentFavicon = getFaviconUrl(linkUrl);
  const currentHostname = extractHostname(linkUrl);

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      {...backdropHandlers}
    >
      <div
        className="w-full max-w-xl bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#30363d] bg-[#0d1117]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">
                Ajouter une ressource à l'étape
              </h3>
              <p className="text-xs text-[#8b949e] truncate max-w-sm">
                {taskTitle || "Étape sans titre"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab selection */}
        <div className="grid grid-cols-3 p-2 bg-[#0d1117] border-b border-[#30363d] gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("image")}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === "image"
                ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 shadow-sm"
                : "text-[#8b949e] hover:text-white hover:bg-[#21262d] border border-transparent"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image {imageUrl && "•"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("video")}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === "video"
                ? "bg-purple-600/20 text-purple-400 border border-purple-500/40 shadow-sm"
                : "text-[#8b949e] hover:text-white hover:bg-[#21262d] border border-transparent"
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Vidéo {videoUrl && "•"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("link")}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === "link"
                ? "bg-blue-600/20 text-blue-400 border border-blue-500/40 shadow-sm"
                : "text-[#8b949e] hover:text-white hover:bg-[#21262d] border border-transparent"
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>Lien externe {linkUrl && "•"}</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* TAB 1: IMAGE */}
          {activeTab === "image" && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleImageFile(file);
                }}
              />

              {imageUrl ? (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden border border-[#30363d] bg-black/60 max-h-60 flex items-center justify-center group">
                    <img
                      src={imageUrl}
                      alt="Aperçu ressource"
                      className="w-full max-h-60 object-contain"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Remplacer
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageUrl(null)}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Supprimer
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8b949e] text-center">
                    Image chargée avec succès. Elle sera affichée sous la description.
                  </p>
                </div>
              ) : (
                <div
                  onDragOver={e => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDropImage}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all text-center ${
                    isDraggingFile
                      ? "border-emerald-500 bg-emerald-950/20 scale-[1.01]"
                      : "border-[#30363d] hover:border-emerald-500/50 hover:bg-[#1c2128]"
                  }`}
                >
                  <div className="p-3 rounded-full bg-emerald-500/10 text-emerald-400">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white">
                      {uploadLoading ? "Optimisation de l'image..." : "Déposer une image ici"}
                    </p>
                    <p className="text-xs text-[#8b949e]">
                      PNG, JPG, WebP jusqu'à 15 Mo (optimisée automatiquement)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="mt-1 px-4 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl border border-[#30363d] pointer-events-none"
                  >
                    Parcourir les fichiers
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VIDEO */}
          {activeTab === "video" && (
            <div className="space-y-4">
              <input
                ref={videoFileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleVideoFile(file);
                }}
              />

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5 flex items-center justify-between">
                  <span>Lien vidéo (YouTube, Loom, MP4 en ligne...)</span>
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    className="text-[11px] text-purple-400 hover:text-purple-300 font-normal underline cursor-pointer"
                  >
                    ou uploader un fichier vidéo court
                  </button>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={videoUrl || ""}
                    onChange={e => setVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... ou https://loom.com/share/..."
                    className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-purple-500"
                  />
                  {videoUrl && (
                    <button
                      type="button"
                      onClick={() => setVideoUrl(null)}
                      className="p-2 text-red-400 hover:text-red-300 hover:bg-red-950/30 rounded-lg cursor-pointer transition-colors"
                      title="Supprimer la vidéo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {videoUrl && (
                <div className="rounded-xl overflow-hidden border border-[#30363d] bg-black aspect-video flex items-center justify-center">
                  {videoUrl.includes("youtube.com") || videoUrl.includes("youtu.be") ? (
                    <iframe
                      src={
                        videoUrl.includes("watch?v=")
                          ? videoUrl.replace("watch?v=", "embed/")
                          : videoUrl.replace("youtu.be/", "www.youtube.com/embed/")
                      }
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : videoUrl.includes("loom.com") ? (
                    <iframe
                      src={videoUrl.replace("/share/", "/embed/")}
                      className="w-full h-full border-0"
                      allowFullScreen
                    />
                  ) : (
                    <video src={videoUrl} controls className="w-full h-full" />
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: EXTERNAL LINK */}
          {activeTab === "link" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1.5">
                  URL du site ou de la documentation externe
                </label>
                <div className="relative flex items-center">
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={e => setLinkUrl(e.target.value)}
                    placeholder="https://support.apple.com/... ou https://notion.so/..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 pr-10 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                  />
                  {linkUrl && (
                    <button
                      type="button"
                      onClick={() => setLinkUrl("")}
                      className="absolute right-2.5 p-1 text-[#8b949e] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Live Preview with Favicon */}
              {linkUrl.trim().length > 0 && (
                <div className="p-3 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-2">
                  <span className="text-[11px] font-semibold text-[#8b949e] block">
                    Aperçu du bouton qui sera affiché :
                  </span>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#161b22] border border-blue-500/40 rounded-xl text-xs text-blue-300 shadow-sm">
                    {currentFavicon ? (
                      <img
                        src={currentFavicon}
                        alt="favicon"
                        className="w-4 h-4 rounded-sm object-contain"
                        onError={e => {
                          // Hide broken favicon image
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <Globe className="w-4 h-4 text-blue-400" />
                    )}
                    <span className="font-semibold text-white truncate max-w-[240px]">
                      {currentHostname || linkUrl}
                    </span>
                    <ExternalLink className="w-3 h-3 text-[#8b949e]" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#30363d] bg-[#0d1117] flex items-center justify-between gap-3">
          <div className="text-[11px] text-[#8b949e]">
            {imageUrl && "🖼️ Image attachée "}
            {videoUrl && "🎬 Vidéo attachée "}
            {linkUrl && "🔗 Lien configuré"}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-xl border border-[#30363d] cursor-pointer"
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Valider les ressources</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
