import React, { useEffect, useState, useRef, useCallback } from 'react'
import { FileItem, FileContent } from '../types/global'

interface DocumentEditorProps {
  file: FileItem
  fileContent: FileContent
  onSave: (data: string) => Promise<boolean>
  onBack: () => void
}

export default function DocumentEditor({ file, fileContent, onSave, onBack }: DocumentEditorProps) {
  const [content, setContent] = useState('')
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [toast, setToast] = useState<string | null>(null)
  const editorRef = useRef<HTMLDivElement>(null)

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  useEffect(() => {
    loadContent()
  }, [file.path])

  const loadContent = async () => {
    try {
      if (file.type === 'text' || file.type === 'markdown') {
        const text = decodeURIComponent(escape(atob(fileContent.content)))
        setContent(text)
      } else {
        // docx → HTML
        const mammoth = await import('mammoth')
        const arrayBuffer = base64ToArrayBuffer(fileContent.content)
        const result = await mammoth.convertToHtml({
          arrayBuffer,
          styleMap: [
            "p[style-name='Title'] => h1:fresh",
            "p[style-name='Heading 1'] => h1:fresh",
            "p[style-name='Heading 2'] => h2:fresh",
            "p[style-name='Heading 3'] => h3:fresh",
            "p[style-name='Subtitle'] => h2:fresh",
            "r[style-name='Strong'] => strong",
            "r[style-name='Emphasis'] => em",
          ]
        })
        setContent(result.value)
      }
    } catch (err) {
      console.error('加载文档失败:', err)
      setContent('<p>文档加载失败</p>')
    }
  }

  const getInnerHtml = useCallback((): string => {
    if (editorRef.current) {
      return editorRef.current.innerHTML
    }
    return content
  }, [content])

  const handleSave = useCallback(async () => {
    setIsSaving(true)
    try {
      let dataToSave: string

      if (file.type === 'text' || file.type === 'markdown') {
        // 纯文本
        dataToSave = btoa(unescape(encodeURIComponent(editorRef.current?.innerText || content)))
        const result = await onSave(dataToSave)
        if (result) {
          setIsDirty(false)
          showToast('保存成功')
        }
      } else {
        // HTML → docx（使用 docx 包生成正规 docx 文件）
        const html = getInnerHtml()
        const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
          Table, TableRow, TableCell, BorderStyle, WidthType } = await import('docx')

        // 简单解析 HTML 为 docx 段落
        const parser = new DOMParser()
        const doc = parser.parseFromString(html, 'text/html')
        const bodyEl = doc.body

        const docxParagraphs: any[] = []

        const parseNode = (node: ChildNode) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent || ''
            if (text.trim()) {
              return new TextRun({ text, size: 22 })
            }
            return null
          }
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as HTMLElement
            const tag = el.tagName.toLowerCase()
            const children = Array.from(el.childNodes).map(parseNode).filter(Boolean)

            if (children.length === 0) {
              const text = el.textContent || ''
              if (!text.trim()) return null
              return new TextRun({ text, size: 22 })
            }

            switch (tag) {
              case 'b':
              case 'strong':
                return new TextRun({ children, bold: true, size: 22 })
              case 'i':
              case 'em':
                return new TextRun({ children, italics: true, size: 22 })
              case 'u':
                return new TextRun({ children, underline: { type: 'single' }, size: 22 })
              case 'span':
                return new TextRun({ children, size: 22 })
              default:
                return children
            }
          }
          return null
        }

        Array.from(bodyEl.childNodes).forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as HTMLElement
            const tag = el.tagName.toLowerCase()
            const textRuns = Array.from(el.childNodes).map(parseNode).filter(Boolean).flat()

            if (textRuns.length === 0) {
              const text = el.textContent || ''
              if (text.trim()) {
                docxParagraphs.push(
                  new Paragraph({ children: [new TextRun({ text, size: 22 })] })
                )
              }
              return
            }

            switch (tag) {
              case 'h1':
                docxParagraphs.push(new Paragraph({
                  children: [new TextRun({ text: el.textContent || '', size: 44, bold: true })],
                  heading: HeadingLevel.HEADING_1,
                }))
                break
              case 'h2':
                docxParagraphs.push(new Paragraph({
                  children: [new TextRun({ text: el.textContent || '', size: 32, bold: true })],
                  heading: HeadingLevel.HEADING_2,
                }))
                break
              case 'h3':
                docxParagraphs.push(new Paragraph({
                  children: [new TextRun({ text: el.textContent || '', size: 26, bold: true })],
                  heading: HeadingLevel.HEADING_3,
                }))
                break
              case 'p':
                docxParagraphs.push(new Paragraph({ children: textRuns }))
                break
              case 'li':
                docxParagraphs.push(new Paragraph({
                  children: textRuns,
                  bullet: { level: 0 },
                }))
                break
              case 'ul':
              case 'ol':
                // ul/ol 里的 li 已经在子节点处理了，这里跳过
                break
              case 'br':
                docxParagraphs.push(new Paragraph({}))
                break
              default:
                if (textRuns.length > 0) {
                  docxParagraphs.push(new Paragraph({ children: textRuns }))
                }
            }
          } else if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent || ''
            if (text.trim()) {
              docxParagraphs.push(
                new Paragraph({ children: [new TextRun({ text: text.trim(), size: 22 })] })
              )
            }
          }
        })

        if (docxParagraphs.length === 0) {
          docxParagraphs.push(new Paragraph({ children: [new TextRun({ text: '', size: 22 })] }))
        }

        const docxDoc = new Document({
          title: file.name.replace(/\.[^.]+$/, ''),
          sections: [{ children: docxParagraphs }],
        })

        const buffer = await Packer.toBuffer(docxDoc)
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        dataToSave = btoa(binary)

        const result = await onSave(dataToSave)
        if (result) {
          setIsDirty(false)
          showToast('保存成功')
        }
      }
    } catch (err) {
      console.error('保存失败:', err)
      showToast('保存失败，请重试', 'error')
    }
    setIsSaving(false)
  }, [content, fileContent, file.type, onSave, getInnerHtml])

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

  const handleEdit = () => {
    setIsDirty(true)
  }

  return (
    <div className="editor-page">
      {/* 工具栏 */}
      <div className="editor-toolbar">
        <button className="btn btn-ghost" onClick={onBack}>← 返回</button>
        <span className="file-name-badge">{file.name}</span>
        {isDirty && <span style={{ color: '#f59e0b', fontSize: 12 }}>● 未保存</span>}
        <div style={{ flex: 1 }} />

        {/* 编辑/预览切换 */}
        <div className="btn-group" style={{ marginRight: 8 }}>
          <button
            className={`btn btn-ghost ${mode === 'edit' ? 'active' : ''}`}
            onClick={() => setMode('edit')}
            style={mode === 'edit' ? { background: 'var(--color-hover)', fontWeight: 600 } : {}}
          >
            ✏️ 编辑
          </button>
          <button
            className={`btn btn-ghost ${mode === 'preview' ? 'active' : ''}`}
            onClick={() => setMode('preview')}
            style={mode === 'preview' ? { background: 'var(--color-hover)', fontWeight: 600 } : {}}
          >
            👁️ 预览
          </button>
        </div>

        {/* 格式工具栏（编辑模式） */}
        {mode === 'edit' && (
          <div className="btn-group" style={{ gap: 2 }}>
            <button className="btn btn-icon btn-ghost" title="加粗"
              onClick={() => document.execCommand('bold')}><b>B</b></button>
            <button className="btn btn-icon btn-ghost" title="斜体"
              onClick={() => document.execCommand('italic')}><i>I</i></button>
            <button className="btn btn-icon btn-ghost" title="下划线"
              onClick={() => document.execCommand('underline')}><u>U</u></button>
            <span style={{ width: 1, height: 20, background: 'var(--color-border)', margin: '0 4px' }} />
            <button className="btn btn-icon btn-ghost" title="标题"
              onClick={() => document.execCommand('formatBlock', false, '<h2>')}>H</button>
            <button className="btn btn-icon btn-ghost" title="段落"
              onClick={() => document.execCommand('formatBlock', false, '<p>')}>P</button>
            <span style={{ width: 1, height: 20, background: 'var(--color-border)', margin: '0 4px' }} />
            <button className="btn btn-icon btn-ghost" title="项目列表"
              onClick={() => document.execCommand('insertUnorderedList')}>•</button>
            <button className="btn btn-icon btn-ghost" title="编号列表"
              onClick={() => document.execCommand('insertOrderedList')}>1.</button>
          </div>
        )}

        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
        >
          {isSaving ? '保存中...' : '💾 保存'}
        </button>
      </div>

      {/* 编辑区域 */}
      <div className="editor-container">
        {mode === 'edit' ? (
          <div
            ref={editorRef}
            className="document-editor"
            contentEditable
            suppressContentEditableWarning
            dangerouslySetInnerHTML={{ __html: content }}
            onInput={handleEdit}
            style={{ cursor: 'text' }}
          />
        ) : (
          <div
            className="document-editor"
            dangerouslySetInnerHTML={{ __html: content }}
            style={{ background: '#f9fafb', cursor: 'default' }}
          />
        )}
      </div>

      {toast && <div className="toast success">{toast}</div>}
    </div>
  )
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}
