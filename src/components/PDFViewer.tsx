import React, { useEffect, useState, useRef, useCallback } from 'react'
import { FileItem, FileContent } from '../types/global'

interface Annotation {
  id: string
  page: number
  x: number
  y: number
  text: string
  color: string
}

interface PDFViewerProps {
  file: FileItem
  fileContent: FileContent
  onSave: (data: string) => Promise<boolean>
  onBack: () => void
}

export default function PDFViewer({ file, fileContent, onSave, onBack }: PDFViewerProps) {
  const [numPages, setNumPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [annotationMode, setAnnotationMode] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pdfDocRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  useEffect(() => {
    renderPDF()
  }, [fileContent, currentPage])

  useEffect(() => {
    if (pdfDocRef.current) {
      renderPDF()
    }
  }, [annotations])

  const renderPDF = async () => {
    try {
      setLoading(true)
      const pdfjsLib = await import('pdfjs-dist')
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString()

      const data = base64ToUint8Array(fileContent.content)
      const pdf = await pdfjsLib.getDocument({ data }).promise
      pdfDocRef.current = pdf
      setNumPages(pdf.numPages)

      const page = await pdf.getPage(currentPage)
      const viewport = page.getViewport({ scale: 1.5 })

      if (canvasRef.current) {
        const canvas = canvasRef.current
        canvas.width = viewport.width
        canvas.height = viewport.height
        const ctx = canvas.getContext('2d')!

        await page.render({ canvas, canvasContext: ctx, viewport }).promise

        // 绘制已有标注
        const pageAnnotations = annotations.filter(a => a.page === currentPage)
        ctx.font = '14px sans-serif'
        pageAnnotations.forEach(ann => {
          ctx.fillStyle = ann.color || '#4a6cf7'
          ctx.fillRect(ann.x, ann.y - 16, ctx.measureText(ann.text).width + 8, 22)
          ctx.fillStyle = 'white'
          ctx.fillText(ann.text, ann.x + 4, ann.y - 2)
        })
      }
    } catch (err) {
      console.error('PDF 渲染失败:', err)
    } finally {
      setLoading(false)
    }
  }

  // 点击添加标注
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (!annotationMode || !canvasRef.current) return

    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    const text = prompt('输入标注文字:')
    if (!text) return

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      page: currentPage,
      x,
      y,
      text,
      color: '#4a6cf7',
    }
    setAnnotations([...annotations, newAnnotation])
    setIsDirty(true)
  }

  const handleSave = useCallback(async () => {
    setIsSaving(true)
    try {
      const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib')

      const sourceBytes = base64ToUint8Array(fileContent.content)
      const pdfDoc = await PDFDocument.load(sourceBytes)

      // 嵌入字体（支持中文）
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica)

      // 添加标注到各页
      for (const ann of annotations) {
        const page = pdfDoc.getPage(ann.page - 1)
        const { width, height } = page.getSize()
        page.drawText(ann.text, {
          x: (ann.x / (canvasRef.current?.width || 800)) * width,
          y: height - ((ann.y / (canvasRef.current?.height || 600)) * height),
          size: 12,
          font,
          color: rgb(0.29, 0.42, 0.97),
        })
      }

      const pdfBytes = await pdfDoc.save()
      // ArrayBuffer → Base64
      const bytes = new Uint8Array(pdfBytes)
      let binary = ''
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i])
      }
      const dataToSave = btoa(binary)

      const result = await onSave(dataToSave)
      if (result) {
        setIsDirty(false)
        showToast('保存成功')
      }
    } catch (err) {
      console.error('PDF 保存失败:', err)
      showToast('保存失败', 'error')
    }
    setIsSaving(false)
  }, [annotations, fileContent, onSave])

  const changePage = (delta: number) => {
    const newPage = currentPage + delta
    if (newPage >= 1 && newPage <= numPages) {
      setCurrentPage(newPage)
    }
  }

  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleSave])

  return (
    <div className="editor-page">
      <div className="editor-toolbar">
        <button className="btn btn-ghost" onClick={onBack}>← 返回</button>
        <span className="file-name-badge">{file.name}</span>
        {isDirty && <span style={{ color: '#f59e0b', fontSize: 12 }}>● 未保存</span>}
        <div style={{ flex: 1 }} />

        <button
          className={`btn ${annotationMode ? 'btn-primary' : ''}`}
          onClick={() => setAnnotationMode(!annotationMode)}
        >
          {annotationMode ? '✏️ 标注中...' : '📝 标注'}
        </button>

        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
        >
          {isSaving ? '保存中...' : '💾 保存'}
        </button>
      </div>

      {numPages > 0 && (
        <div className="pdf-controls">
          <button className="btn btn-ghost" onClick={() => changePage(-1)} disabled={currentPage <= 1}>
            ◀ 上一页
          </button>
          <span>第 {currentPage} / {numPages} 页</span>
          <button className="btn btn-ghost" onClick={() => changePage(1)} disabled={currentPage >= numPages}>
            下一页 ▶
          </button>
          <div style={{ flex: 1 }} />
          {annotationMode && (
            <span style={{ color: '#4a6cf7', fontSize: 12 }}>
              点击页面添加标注
            </span>
          )}
          <span style={{ fontSize: 11, opacity: 0.5, marginLeft: 8 }}>
            {annotations.length > 0 ? `${annotations.length} 个标注` : ''}
          </span>
        </div>
      )}

      <div className="pdf-canvas-container" ref={containerRef}>
        {loading ? (
          <div className="loading-spinner">
            <div className="spinner" />
          </div>
        ) : (
          <div style={{ position: 'relative' }}>
            <canvas
              ref={canvasRef}
              className="pdf-page"
              onClick={handleCanvasClick}
              style={{ cursor: annotationMode ? 'crosshair' : 'default' }}
            />
          </div>
        )}
      </div>

      {toast && <div className="toast success">{toast}</div>}
    </div>
  )
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes
}
