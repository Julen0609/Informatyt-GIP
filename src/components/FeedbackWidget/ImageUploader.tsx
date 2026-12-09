'use client'

import React, { useState, useRef, useEffect } from 'react'
import { trackerSupabase } from './trackerSupabase'
import { Upload, X, Loader2, Image as ImageIcon, Plus, Video } from 'lucide-react'
import styles from './ImageUploader.module.css'

interface ImageUploaderProps {
  images: string[]
  onChange: (urls: string[]) => void
  supabaseClient?: any
  bucketName?: string
  compact?: boolean
}

export default function ImageUploader({
  images,
  onChange,
  supabaseClient,
  bucketName = 'request-images',
  compact = false
}: ImageUploaderProps) {
  const [uploadingFilesCount, setUploadingFilesCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isDragActive, setIsDragActive] = useState(false)

  // Listen to paste events globally and route them to this uploader if the paste occurs
  // within the active container or form dialog.
  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement
      if (!activeEl) return

      const uploaderContainer = containerRef.current
      if (!uploaderContainer) return

      const activeRow = (activeEl as HTMLElement).closest('[data-request-row], [class*="requestRow"]')
      const uploaderRow = uploaderContainer.closest('[data-request-row], [class*="requestRow"]')

      // If either the focused element or this uploader is inside a specific row,
      // they MUST belong to the exact same row.
      if (activeRow || uploaderRow) {
        if (activeRow !== uploaderRow) {
          return
        }
      }

      const getModalOrRowContainer = (el: HTMLElement) => {
        return el.closest('[data-request-row], [class*="requestRow"]') ||
          el.closest('form') ||
          el.closest('[role="dialog"]') ||
          el.closest('[class*="formGroup"]') ||
          el
      }

      const uploaderParent = getModalOrRowContainer(uploaderContainer)
      const activeParent = getModalOrRowContainer(activeEl as HTMLElement)

      if (
        uploaderParent.contains(activeEl) ||
        uploaderContainer.contains(activeEl) ||
        uploaderParent === activeParent
      ) {
        const items = e.clipboardData?.items
        if (!items) return

        const files: File[] = []
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.indexOf('image') !== -1) {
            const file = items[i].getAsFile()
            if (file) files.push(file)
          }
        }

        if (files.length > 0) {
          e.preventDefault()
          const dt = new DataTransfer()
          files.forEach((f) => dt.items.add(f))
          handleFiles(dt.files)
        }
      }
    }

    window.addEventListener('paste', handleGlobalPaste)
    return () => window.removeEventListener('paste', handleGlobalPaste)
  }, [images, onChange])

  const supabase = supabaseClient || trackerSupabase

  async function uploadFile(file: File): Promise<string> {
    const fileExt = file.name.split('.').pop()
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`
    const filePath = `${fileName}`

    const { error: uploadError } = await supabase.storage
      .from(bucketName)
      .upload(filePath, file)

    if (uploadError) {
      throw uploadError
    }

    const { data } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath)

    if (!data?.publicUrl) {
      throw new Error("Impossible de générer l'URL publique")
    }

    return data.publicUrl
  }

  async function handleFiles(files: FileList) {
    setError(null)
    const validFiles: File[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const isImage = file.type.startsWith('image/')
      const isVideo = file.type.startsWith('video/')

      if (!isImage && !isVideo) {
        setError("Seuls les fichiers d'image ou de vidéo sont acceptés.")
        continue
      }

      const maxSize = isVideo ? 20 * 1024 * 1024 : 5 * 1024 * 1024 // 20MB for video, 5MB for image
      if (file.size > maxSize) {
        setError(isVideo ? "La taille maximale par vidéo est de 20 Mo." : "La taille maximale par image est de 5 Mo.")
        continue
      }
      validFiles.push(file)
    }

    if (validFiles.length === 0) return

    setUploadingFilesCount((prev) => prev + validFiles.length)

    try {
      const uploadPromises = validFiles.map((file) => uploadFile(file))
      const uploadedUrls = await Promise.all(uploadPromises)
      onChange([...images, ...uploadedUrls])
    } catch (err: any) {
      console.error('Error uploading file(s):', err)
      setError(err.message || "Erreur lors du téléversement du fichier.")
    } finally {
      setUploadingFilesCount((prev) => Math.max(0, prev - validFiles.length))
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      handleFiles(e.target.files)
    }
  }

  function handleDrag(e: React.DragEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true)
    } else if (e.type === 'dragleave') {
      setIsDragActive(false)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    e.stopPropagation()
    setIsDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files)
    }
  }

  function handleRemoveImage(urlToRemove: string) {
    const updated = images.filter((url) => url !== urlToRemove)
    onChange(updated)

    // Optional: Attempt to delete the file from storage
    try {
      const urlParts = urlToRemove.split(`/${bucketName}/`)
      if (urlParts.length > 1) {
        const filePath = urlParts[1]
        supabase.storage.from(bucketName).remove([filePath]).then((res: any) => {
          if (res?.error) {
            console.error('Error removing file from storage bucket:', res.error)
          }
        })
      }
    } catch (err) {
      console.error('Error parsing storage URL for deletion:', err)
    }
  }

  function triggerFileInput() {
    fileInputRef.current?.click()
  }

  return (
    <div ref={containerRef} className={styles.container}>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        multiple
        accept="image/*,video/*"
        style={{ display: 'none' }}
      />

      {!compact && (
        <div
          className={`${styles.dropzone} ${isDragActive ? styles.dropzoneActive : ''}`}
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={triggerFileInput}
        >
          <Upload size={18} style={{ color: isDragActive ? 'var(--primary)' : 'var(--text-muted)' }} />
          <span className={styles.dropzoneText}>
            Glissez-déposez vos images ou vidéos ici, ou <strong>parcourez</strong>
          </span>
          <span className={styles.dropzoneText} style={{ fontSize: '0.7rem', opacity: 0.7 }}>
            Images jusqu'à 5 Mo, Vidéos jusqu'à 20 Mo
          </span>
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      {(compact || images.length > 0 || uploadingFilesCount > 0) && (
        <div className={styles.previewGrid}>
          {images.map((url, index) => {
            const isVideo = url.split(/[#?]/)[0].split('.').pop()?.toLowerCase() === 'webm' || 
                            url.split(/[#?]/)[0].split('.').pop()?.toLowerCase() === 'mp4' || 
                            url.includes('video_');
            return (
              <div key={index} className={styles.thumbnailContainer} style={{ position: 'relative' }}>
                {isVideo ? (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
                    <video src={url} className={styles.thumbnail} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
                    <div style={{ position: 'absolute', pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Video size={18} style={{ color: '#fff', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }} />
                    </div>
                  </div>
                ) : (
                  <img src={url} alt={`Aperçu ${index + 1}`} className={styles.thumbnail} />
                )}
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRemoveImage(url)
                  }}
                  title={isVideo ? "Supprimer la vidéo" : "Supprimer l'image"}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}

          {Array.from({ length: uploadingFilesCount }).map((_, idx) => (
            <div key={`uploading-${idx}`} className={styles.thumbnailContainer}>
              <div className={styles.loaderContainer}>
                <Loader2 size={16} className={styles.spinner} />
              </div>
            </div>
          ))}

          {compact && (
            <div
              className={styles.plusTile}
              onClick={(e) => {
                e.stopPropagation()
                triggerFileInput()
              }}
              title="Ajouter des images ou vidéos"
            >
              <Plus size={16} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
