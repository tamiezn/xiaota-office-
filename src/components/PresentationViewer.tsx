import React, { useEffect, useState, useRef, useCallback } from 'react'
import { FileItem, FileContent } from '../types/global'

interface SlideData {
  index: number
  title: string
  body: string
  notes: string
}

interface PresentationViewerProps {
  file: FileItem
  fileContent: FileContent
  onSave: (data: string) => Promise<boolean>
  onBack: () => void
}

export default function PresentationViewer({ file, fileContent, onSave, onBack }: PresentationViewerProps) {
  const [slides, setSlides] = useState<SlideData[]>([])
  const [currentSlide, setCurrentSlide] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  useEffect(() => {
    loadPresentation()
  }, [file.path])

  const loadPresentation = async () => {
    setLoading(true)
    try {
      const arrayBuffer = base64ToArrayBuffer(fileContent.content)
      const JSZip = (await import('jszip')).default
      const zip = await JSZip.loadAsync(arrayBuffer)

      const slideFiles = Object.keys(zip.files)
        .filter(name => name.startsWith('ppt/slides/slide') && name.endsWith('.xml'))
        .sort()

      if (slideFiles.length === 0) {
        setSlides([{ index: 0, title: '空演示', body: '此演示文稿没有幻灯片', notes: '' }])
      } else {
        const slideData: SlideData[] = []
        for (const slideFile of slideFiles) {
          const content = await zip.files[slideFile].async('text')
          const texts = extractTextFromSlideXml(content)
          slideData.push({
            index: slideData.length + 1,
            title: texts.title || `幻灯片 ${slideData.length + 1}`,
            body: texts.body,
            notes: texts.notes,
          })
        }
        setSlides(slideData)
      }
    } catch (err) {
      console.error('PPT 加载失败:', err)
      setSlides([{ index: 0, title: '加载失败', body: '无法读取此演示文稿', notes: '' }])
    } finally {
      setLoading(false)
    }
  }

  const handleSlideEdit = (field: 'title' | 'body', value: string) => {
    setSlides(prev => {
      const updated = [...prev]
      updated[currentSlide] = { ...updated[currentSlide], [field]: value }
      return updated
    })
    setIsDirty(true)
  }

  const addSlide = () => {
    const newSlide: SlideData = {
      index: slides.length + 1,
      title: `幻灯片 ${slides.length + 1}`,
      body: '',
      notes: '',
    }
    setSlides([...slides, newSlide])
    setCurrentSlide(slides.length)
    setIsDirty(true)
  }

  const deleteSlide = (index: number) => {
    if (slides.length <= 1) return
    const updated = slides.filter((_, i) => i !== index).map((s, i) => ({ ...s, index: i + 1 }))
    setSlides(updated)
    if (currentSlide >= updated.length) {
      setCurrentSlide(updated.length - 1)
    }
    setIsDirty(true)
  }

  const handleSave = useCallback(async () => {
    setIsSaving(true)
    try {
      const pptxgen = (await import('pptxgenjs')).default
      const pres = new pptxgen()

      for (const slide of slides) {
        const s = pres.addSlide()
        if (slide.title) {
          s.addText(slide.title, {
            x: 0.5, y: 0.3, w: 9, h: 1,
            fontSize: 28,
            bold: true,
            color: '1a1a2e',
            fontFace: 'PingFang SC',
          })
        }
        if (slide.body) {
          const lines = slide.body.split('\n').filter(l => l.trim())
          s.addText(lines, {
            x: 0.5, y: 1.5, w: 9, h: 5,
            fontSize: 18,
            color: '374151',
            fontFace: 'PingFang SC',
            lineSpacing: 28,
          })
        }
      }

      const data = await pres.write({ outputType: 'base64' })
      const result = await onSave(data)
      if (result) {
        setIsDirty(false)
        showToast('保存成功')
      }
    } catch (err) {
      console.error('PPT 保存失败:', err)
      showToast('保存失败', 'error')
    }
    setIsSaving(false)
  }, [slides, onSave])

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
      {/* 工具栏 */}
      <div className="editor-toolbar" style={{ background: '#2a2a3e', color: 'white', borderBottom: '1px solid #3a3a5e' }}>
        <button className="btn btn-ghost" onClick={onBack} style={{ color: 'white' }}>← 返回</button>
        <span className="file-name-badge" style={{ color: 'white' }}>{file.name}</span>
        {isDirty && <span style={{ color: '#f59e0b', fontSize: 12 }}>● 未保存</span>}
        <div style={{ flex: 1 }} />

        {!loading && slides.length > 0 && (
          <>
            <button className="btn btn-ghost" onClick={() => setCurrentSlide(p => Math.max(0, p - 1))}
              disabled={currentSlide === 0} style={{ color: 'white' }}>◀</button>
            <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, minWidth: 60, textAlign: 'center' }}>
              {currentSlide + 1} / {slides.length}
            </span>
            <button className="btn btn-ghost" onClick={() => setCurrentSlide(p => Math.min(slides.length - 1, p + 1))}
              disabled={currentSlide >= slides.length - 1} style={{ color: 'white' }}>▶</button>
            <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.15)', margin: '0 8px' }} />
            <button className="btn btn-ghost" onClick={addSlide} style={{ color: 'white' }}>➕ 添加</button>
            <button className="btn btn-ghost" onClick={() => deleteSlide(currentSlide)}
              disabled={slides.length <= 1} style={{ color: '#ef4444' }}>🗑️</button>
          </>
        )}

        <button className="btn btn-primary" onClick={handleSave} disabled={!isDirty || isSaving}>
          {isSaving ? '保存中...' : '💾 保存'}
        </button>
      </div>

      {/* 编辑区域 */}
      <div className="presentation-viewer" style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#1a1a2e' }}>
        {loading ? (
          <div className="loading-spinner">
            <div className="spinner" style={{ borderTopColor: 'white' }} />
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', gap: 16, padding: 24, overflow: 'auto' }}>
            {/* 幻灯片预览 */}
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
              <div className="slide-content" style={{ background: 'white', width: 700, borderRadius: 8, padding: 32, boxShadow: '0 4px 40px rgba(0,0,0,0.4)' }}>
                <input
                  ref={titleRef}
                  style={{
                    width: '100%',
                    fontSize: 28,
                    fontWeight: 700,
                    border: 'none',
                    outline: 'none',
                    padding: '8px 0',
                    marginBottom: 16,
                    color: '#1a1a2e',
                    fontFamily: 'inherit',
                    background: 'transparent',
                    borderBottom: '1px solid transparent',
                  }}
                  value={slides[currentSlide]?.title || ''}
                  onChange={e => handleSlideEdit('title', e.target.value)}
                  placeholder="幻灯片标题"
                />
                <textarea
                  ref={bodyRef}
                  style={{
                    width: '100%',
                    minHeight: 300,
                    border: 'none',
                    outline: 'none',
                    fontSize: 18,
                    lineHeight: 1.8,
                    color: '#374151',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                    background: 'transparent',
                  }}
                  value={slides[currentSlide]?.body || ''}
                  onChange={e => handleSlideEdit('body', e.target.value)}
                  placeholder="输入幻灯片内容..."
                />
              </div>
            </div>

            {/* 缩略图侧栏 */}
            <div style={{ width: 140, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {slides.map((slide, i) => (
                <div
                  key={i}
                  onClick={() => setCurrentSlide(i)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    background: i === currentSlide ? 'rgba(255,255,255,0.15)' : 'transparent',
                    border: i === currentSlide ? '2px solid #4a6cf7' : '2px solid transparent',
                    color: 'white',
                    fontSize: 12,
                  }}
                >
                  <div style={{ opacity: 0.6, fontSize: 10, marginBottom: 4 }}>第 {slide.index} 页</div>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {slide.title || '(无标题)'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {toast && <div className="toast success">{toast}</div>}
    </div>
  )
}

function extractTextFromSlideXml(xml: string): { title: string; body: string; notes: string } {
  const textMatches = xml.match(/<a:t[^>]*>([^<]*)<\/a:t>/g) || []
  const texts = textMatches.map(m => {
    const match = m.match(/<a:t[^>]*>([^<]*)<\/a:t>/)
    return match ? match[1] : ''
  }).filter(t => t.trim())

  return {
    title: texts[0] || '',
    body: texts.slice(1).join('\n'),
    notes: '',
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}
