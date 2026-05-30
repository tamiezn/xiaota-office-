import React, { useEffect, useState } from 'react'
import { FileItem, FileContent } from '../types/global'
import DocumentEditor from '../components/DocumentEditor'
import SpreadsheetEditor from '../components/SpreadsheetEditor'
import PresentationViewer from '../components/PresentationViewer'
import PDFViewer from '../components/PDFViewer'

interface EditorPageProps {
  file: FileItem
  onBack: () => void
  onSaved: () => void
}

export default function EditorPage({ file, onBack, onSaved }: EditorPageProps) {
  const [fileContent, setFileContent] = useState<FileContent | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadFile()
  }, [file.path])

  const loadFile = async () => {
    try {
      setLoading(true)
      setError(null)
      const content = await window.electronAPI.readFile(file.path)
      if (content.error) {
        setError(content.error)
      } else {
        setFileContent(content)
      }
    } catch (err: any) {
      setError(err.message || '读取文件失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (data: string) => {
    try {
      const result = await window.electronAPI.writeFile(file.path, data)
      if (result.success) {
        onSaved()
        return true
      } else {
        alert('保存失败: ' + result.error)
        return false
      }
    } catch (err: any) {
      alert('保存失败: ' + err.message)
      return false
    }
  }

  if (loading) {
    return (
      <div className="editor-page">
        <div className="loading-spinner">
          <div className="spinner" />
          <p style={{ marginTop: 16, color: '#6b7280' }}>正在加载文件...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="editor-page">
        <div className="editor-toolbar">
          <button className="btn btn-ghost" onClick={onBack}>← 返回</button>
          <span className="file-name-badge">{file.name}</span>
        </div>
        <div className="empty-state">
          <div className="empty-icon">⚠️</div>
          <h3>无法打开文件</h3>
          <p>{error}</p>
          <button className="btn" style={{ marginTop: 16 }} onClick={loadFile}>重试</button>
        </div>
      </div>
    )
  }

  if (!fileContent) return null

  // 根据文件类型渲染不同的编辑器
  const renderEditor = () => {
    switch (file.type) {
      case 'word':
        return (
          <DocumentEditor
            file={file}
            fileContent={fileContent}
            onSave={handleSave}
            onBack={onBack}
          />
        )
      case 'excel':
      case 'csv':
        return (
          <SpreadsheetEditor
            file={file}
            fileContent={fileContent}
            onSave={handleSave}
            onBack={onBack}
          />
        )
      case 'powerpoint':
        return (
          <PresentationViewer
            file={file}
            fileContent={fileContent}
            onSave={handleSave}
            onBack={onBack}
          />
        )
      case 'pdf':
        return (
          <PDFViewer
            file={file}
            fileContent={fileContent}
            onSave={handleSave}
            onBack={onBack}
          />
        )
      case 'text':
      case 'markdown':
        return (
          <DocumentEditor
            file={file}
            fileContent={fileContent}
            onSave={handleSave}
            onBack={onBack}
          />
        )
      default:
        return (
          <div className="empty-state">
            <div className="empty-icon">❓</div>
            <h3>暂不支持此文件格式</h3>
            <p>文件类型: {file.type} (.{file.extension})</p>
            <div className="btn" style={{ marginTop: 16 }} onClick={onBack}>返回</div>
          </div>
        )
    }
  }

  return <>{renderEditor()}</>
}
