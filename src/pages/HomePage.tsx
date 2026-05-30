import React, { useState } from 'react'
import { FileItem } from '../types/global'

interface HomePageProps {
  files: FileItem[]
  currentDir: string
  onOpenFile: (file: FileItem) => void
  onRefresh: () => void
  onNavigateDir: (dir: string) => void
  isLoading: boolean
}

export default function HomePage({ files, currentDir, onOpenFile, onRefresh, onNavigateDir, isLoading }: HomePageProps) {
  const [showNewModal, setShowNewModal] = useState(false)
  const [newFileName, setNewFileName] = useState('')
  const [newFileType, setNewFileType] = useState('docx')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  // 新建文件
  const handleCreateFile = async () => {
    if (!newFileName.trim()) return

    let fileName = newFileName.trim()
    const extMap: Record<string, string> = {
      docx: '.docx', xlsx: '.xlsx', pptx: '.pptx', txt: '.txt', md: '.md', csv: '.csv'
    }
    if (!fileName.includes('.')) {
      fileName += (extMap[newFileType] || '.txt')
    }

    // 生成空模板 (最小的有效文件)
    const templates: Record<string, string> = {
      docx: 'UEsDBBQAAAAIAAAAAAD//0o2SgYAAABLCAAAAAAtAAAAX3JlbHMvLnJlbHO1kMEKwjAMhu+C7xD6BdZ7EeJlezG8uw9Ip9OBrQ1tBw7f3ogX0YP/5Zc8fD9J8iF5Y1x/zdYk9AYbWM7cC+ge1lNBHl+NqqE1cIdJzGm8WjuQ5ON78csc7v2l+Jz/2We6xfIUhNR1qxtLLFAZdFlBbQN9J7AUaJW8RS9mFzY4Q3JRjMU5mJD+FQAA//8=', // 空 docx
      xlsx: 'UEsDBBQAAAAIAAAAAAD//0o2SgYAAABLCAAAAAAtAAAAX3JlbHMvLnJlbHO1kMEKwjAMhu+C7xD6BdZ7EeJlezG8uw9Ip9OBrQ1tBw7f3ogX0YP/5Zc8fD9J8iF5Y1x/zdYk9AYbWM7cC+ge1lNBHl+NqqE1cIdJzGm8WjuQ5ON78csc7v2l+Jz/2We6xfIUhNR1qxtLLFAZdFlBbQN9J7AUaJW8RS9mFzY4Q3JRjMU5mJD+FQAA//8=',
      pptx: 'UEsDBBQAAAAIAAAAAAD//0o2SgYAAABLCAAAAAAtAAAAX3JlbHMvLnJlbHO1kMEKwjAMhu+C7xD6BdZ7EeJlezG8uw9Ip9OBrQ1tBw7f3ogX0YP/5Zc8fD9J8iF5Y1x/zdYk9AYbWM7cC+ge1lNBHl+NqqE1cIdJzGm8WjuQ5ON78csc7v2l+Jz/2We6xfIUhNR1qxtLLFAZdFlBbQN9J7AUaJW8RS9mFzY4Q3JRjMU5mJD+FQAA//8=',
      txt: '',
      md: '',
      csv: '',
    }

    const template = templates[newFileType] || ''
    const result = await window.electronAPI.createFile(currentDir, fileName, template)
    if (result.success) {
      showToast(`创建成功: ${fileName}`)
      setShowNewModal(false)
      setNewFileName('')
      onRefresh()
    } else {
      showToast(`创建失败: ${result.error}`)
    }
  }

  // 导入文件
  const handleImport = async () => {
    const result = await window.electronAPI.openFileDialog()
    if (!result.canceled && result.filePaths.length > 0) {
      for (const srcPath of result.filePaths) {
        const fileName = srcPath.split('/').pop() || ''
        const destPath = currentDir + '/' + fileName
        await window.electronAPI.copyFile(srcPath, destPath)
      }
      showToast(`导入了 ${result.filePaths.length} 个文件`)
      onRefresh()
    }
  }

  const handleFileClick = (file: FileItem) => {
    onOpenFile(file)
  }

  const handleDirClick = (dir: string) => {
    onNavigateDir(dir)
  }

  // 获取文件名显示
  const getDirParts = (dir: string) => dir.split('/').filter(Boolean)

  return (
    <div className="home-page">
      {/* 头部 */}
      <div className="page-header">
        <h2>文件管理</h2>
        <div className="btn-group">
          <button className="btn" onClick={handleImport}>📂 导入</button>
          <button className="btn btn-primary" onClick={() => setShowNewModal(true)}>➕ 新建</button>
        </div>
      </div>

      {/* 面包屑 */}
      <div className="breadcrumb">
        {getDirParts(currentDir).map((part, i) => {
          const dirPath = '/' + getDirParts(currentDir).slice(0, i + 1).join('/')
          return (
            <React.Fragment key={dirPath}>
              {i > 0 && <span className="separator">/</span>}
              <span onClick={() => handleDirClick(dirPath)}>{part}</span>
            </React.Fragment>
          )
        })}
      </div>

      {/* 文件列表 */}
      {isLoading ? (
        <div className="loading-spinner">
          <div className="spinner" />
        </div>
      ) : files.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📂</div>
          <h3>这里还没有文件</h3>
          <p>点击「新建」创建文档、表格或演示文稿，或「导入」已有文件</p>
        </div>
      ) : (
        <div className="file-grid">
          {files.map((file) => (
            <div
              key={file.path}
              className="file-card"
              onClick={() => file.isDirectory ? handleDirClick(file.path) : handleFileClick(file)}
            >
              <div className={`file-icon ${file.type}`}>
                {getFileEmoji(file.type)}
              </div>
              <div className="file-name">{file.name}</div>
              <div className="file-meta">
                {file.isDirectory ? '文件夹' : formatSize(file.size)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 新建文件对话框 */}
      {showNewModal && (
        <div className="modal-overlay" onClick={() => setShowNewModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>新建文件</h3>
            <input
              type="text"
              placeholder="文件名（可选扩展名）"
              value={newFileName}
              onChange={e => setNewFileName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreateFile()}
              autoFocus
            />
            <select value={newFileType} onChange={e => setNewFileType(e.target.value)}>
              <option value="docx">Word 文档 (.docx)</option>
              <option value="xlsx">Excel 表格 (.xlsx)</option>
              <option value="pptx">PPT 演示 (.pptx)</option>
              <option value="txt">文本文件 (.txt)</option>
              <option value="md">Markdown (.md)</option>
              <option value="csv">CSV 文件 (.csv)</option>
            </select>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowNewModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleCreateFile}>创建</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <div className="toast success">{toast}</div>}
    </div>
  )
}

function getFileEmoji(type: string): string {
  switch (type) {
    case 'word': return '📄'
    case 'excel': return '📊'
    case 'powerpoint': return '📽️'
    case 'pdf': return '📕'
    case 'text': return '📝'
    case 'markdown': return '📝'
    case 'csv': return '📊'
    case 'folder': return '📁'
    default: return '📄'
  }
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '空'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}
