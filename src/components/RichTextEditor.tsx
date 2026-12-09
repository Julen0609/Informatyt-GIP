'use client'

import React, { useRef, useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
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

      const { error: uploadErr } = await supabase.storage
        .from('request-images')
        .upload(fileName, file, {
          contentType: file.type,
          upsert: true
        })

      if (uploadErr) throw uploadErr

      const { data: urlData } = supabase.storage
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
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      uploadAndInsertImage(file)
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items
    if (!items) return

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.type.indexOf('image') !== -1) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          uploadAndInsertImage(file)
          return
        }
      }
    }
  }

  const handlePromptLink = () => {
    const url = window.prompt('URL du lien :')
    if (url) {
      exec('createLink', url)
    }
  }

  if (readOnly) {
    return (
      <div
        className={styles.richViewContent}
        dangerouslySetInnerHTML={{ __html: value || '<em>Aucune description de produit renseignée.</em>' }}
      />
    )
  }

  return (
    <div className={styles.editorContainer}>
      <div className={styles.toolbar}>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h1>')}
          className={styles.toolbarBtn}
          title="Titre 1"
        >
          <Heading1 size={15} />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h2>')}
          className={styles.toolbarBtn}
          title="Titre 2"
        >
          <Heading2 size={15} />
        </button>

        <div className={styles.divider} />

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
          onClick={() => exec('insertUnorderedList')}
          className={styles.toolbarBtn}
          title="Liste à puces"
        >
          <List size={15} />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          className={styles.toolbarBtn}
          title="Liste numérotée"
        >
          <ListOrdered size={15} />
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
          disabled={isUploadingImage}
          className={styles.toolbarBtn}
          title="Insérer une image (ou collez directement une capture)"
          style={{ color: '#38bdf8' }}
        >
          {isUploadingImage ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={15} />}
          <span style={{ marginLeft: '4px', fontSize: '0.75rem' }}>Image</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFileChange}
          style={{ display: 'none' }}
        />
      </div>

      {isUploadingImage && (
        <div className={styles.uploadingBanner}>
          <Loader2 size={14} className="animate-spin" />
          <span>Téléversement de l'image en cours...</span>
        </div>
      )}

      {uploadError && (
        <div style={{ padding: '6px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.78rem' }}>
          {uploadError}
        </div>
      )}

      <div
        ref={editorRef}
        className={styles.editorContent}
        contentEditable={!readOnly}
        onInput={handleInput}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        style={{ minHeight }}
      />
    </div>
  )
}

export function RichTextRenderer({ content }: { content: string }) {
  if (!content) {
    return <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '12px 0' }}>Aucune description renseignée.</div>
  }
  return (
    <div
      className={styles.richViewContent}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  )
}
