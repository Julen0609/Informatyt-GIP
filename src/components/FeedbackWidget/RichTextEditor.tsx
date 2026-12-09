'use client'

import React, { useRef, useState, useEffect, useCallback } from 'react'
import { trackerSupabase } from './trackerSupabase'
import styles from './RichTextEditor.module.css'
import {
  Bold,
  Italic,
  Underline,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Image as ImageIcon,
  Loader2,
  Link as LinkIcon,
  Code
} from 'lucide-react'

interface RichTextEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  minHeight?: string | number
  readOnly?: boolean
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Rédigez la description du produit attendu, les spécifications, ajoutez des images...',
  minHeight = '240px',
  readOnly = false
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  // Keep editor content synchronized with value if updated externally
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      if (document.activeElement !== editorRef.current) {
        editorRef.current.innerHTML = value || ''
      }
    }
  }, [value])

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML
      // Treat empty editor states as empty string
      if (html === '<p><br></p>' || html === '<br>' || html.trim() === '') {
        onChange('')
      } else {
        onChange(html)
      }
    }
  }, [onChange])

  const exec = (command: string, arg: string | undefined = undefined) => {
    if (readOnly) return
    editorRef.current?.focus()
    document.execCommand(command, false, arg)
    handleInput()
  }

  const uploadAndInsertImage = async (file: File) => {
    try {
      setIsUploadingImage(true)
      setUploadError(null)

      const fileExt = file.name.split('.').pop() || 'png'
      const fileName = `product_desc_${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`

      const { error: uploadErr } = await trackerSupabase.storage
        .from('request-images')
        .upload(fileName, file, {
          contentType: file.type,
          upsert: true
        })

      if (uploadErr) throw uploadErr

      const { data: urlData } = trackerSupabase.storage
        .from('request-images')
        .getPublicUrl(fileName)

      if (urlData?.publicUrl) {
        editorRef.current?.focus()
        // Insert image HTML at cursor
        document.execCommand('insertImage', false, urlData.publicUrl)
        handleInput()
      }
    } catch (err: any) {
      console.error('Error uploading image to description:', err)
      setUploadError(err.message || "Erreur lors de l'envoi de l'image.")
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      uploadAndInsertImage(file)
    }
    e.target.value = ''
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    if (readOnly) return
    const items = e.clipboardData?.items
    if (!items) return

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault()
        const file = items[i].getAsFile()
        if (file) {
          uploadAndInsertImage(file)
        }
        return
      }
    }
  }

  const handlePromptLink = () => {
    if (readOnly) return
    const url = window.prompt("Entrez l'URL du lien (ex: https://...) :")
    if (url) {
      exec('createLink', url)
    }
  }

  if (readOnly) {
    return <RichTextRenderer content={value} />
  }

  return (
    <div className={styles.editorContainer}>
      {/* Formatting Toolbar */}
      <div className={styles.toolbar}>
        <button
          type="button"
          onClick={() => exec('bold')}
          className={styles.toolbarBtn}
          title="Gras (Ctrl+B)"
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          className={styles.toolbarBtn}
          title="Italique (Ctrl+I)"
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('underline')}
          className={styles.toolbarBtn}
          title="Souligné (Ctrl+U)"
        >
          <Underline size={14} />
        </button>

        <div className={styles.divider} />

        <button
          type="button"
          onClick={() => exec('formatBlock', '<h1>')}
          className={styles.toolbarBtn}
          title="Titre 1"
        >
          <Heading1 size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h2>')}
          className={styles.toolbarBtn}
          title="Titre 2"
        >
          <Heading2 size={14} />
        </button>

        <div className={styles.divider} />

        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          className={styles.toolbarBtn}
          title="Liste à puces"
        >
          <List size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          className={styles.toolbarBtn}
          title="Liste numérotée"
        >
          <ListOrdered size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<blockquote>')}
          className={styles.toolbarBtn}
          title="Citation"
        >
          <Quote size={14} />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<pre>')}
          className={styles.toolbarBtn}
          title="Bloc de code"
        >
          <Code size={14} />
        </button>

        <div className={styles.divider} />

        <button
          type="button"
          onClick={handlePromptLink}
          className={styles.toolbarBtn}
          title="Insérer un lien"
        >
          <LinkIcon size={14} />
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={styles.toolbarBtn}
          disabled={isUploadingImage}
          title="Insérer une image (upload ou copier-coller)"
        >
          {isUploadingImage ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />}
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInputChange}
          accept="image/*"
          style={{ display: 'none' }}
        />
      </div>

      {isUploadingImage && (
        <div className={styles.uploadingBanner}>
          <Loader2 size={13} className="animate-spin" />
          <span>Téléversement de l'image en cours...</span>
        </div>
      )}

      {uploadError && (
        <div style={{ padding: '6px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.8rem' }}>
          {uploadError}
        </div>
      )}

      {/* Editable Area */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        className={styles.editorContent}
        style={{ minHeight }}
      />
    </div>
  )
}

export function RichTextRenderer({ content, className = '' }: { content: string; className?: string }) {
  if (!content) return null

  return (
    <div
      className={`${styles.richViewContent} ${className}`}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  )
}
