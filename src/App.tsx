import React, { useState, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import HomePage from './pages/HomePage'
import EditorPage from './pages/EditorPage'
import SettingsPage from './pages/SettingsPage'
import { FileItem } from './types/global'

type Page = 'home' | 'editor' | 'settings'

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>('home')
  const [currentFile, setCurrentFile] = useState<FileItem | null>(null)
  const [currentDir, setCurrentDir] = useState<string>('')
  const [files, setFiles] = useState<FileItem[]>([])
  const [isLoading, setIsLoading] = useState(false)

  // 初始化
  useEffect(() => {
    initApp()

    // 监听系统文件关联打开的请求（双击文件）
    window.electronAPI?.onOpenFile?.((filePath: string) => {
      openFileByPath(filePath)
    })

    // 检查是否有等待打开的文件（启动时传入的参数）
    window.electronAPI?.getPendingFile?.().then(pendingPath => {
      if (pendingPath) {
        openFileByPath(pendingPath)
      }
    })

    return () => {
      window.electronAPI?.removeOpenFileListener?.()
    }
  }, [])

  // 通过路径打开文件（用于系统文件关联）
  const openFileByPath = async (filePath: string) => {
    try {
      const dir = filePath.split('/').slice(0, -1).join('/') || '/'
      const items = await window.electronAPI.readDirectory(dir)
      const file = items.find(i => i.path === filePath)
      if (file && !file.isDirectory) {
        // 尝试用 OnlyOffice 打开
        const onlyOfficeTypes = ['docx', 'xlsx', 'pptx']
        if (onlyOfficeTypes.includes(file.extension.replace('.', ''))) {
          try {
            const status = await window.electronAPI.getOnlyOfficeStatus()
            if (status.running) {
              await window.electronAPI.onlyOfficeOpenFile(file.path)
              return
            }
          } catch {}
        }
        setCurrentFile(file)
        setCurrentPage('editor')
      }
    } catch (err) {
      console.error('打开文件失败:', err)
    }
  }

  const initApp = async () => {
    try {
      setIsLoading(true)
      const dir = await window.electronAPI.getDocumentsDir()
      setCurrentDir(dir)
      await loadFiles(dir)
    } catch (err) {
      console.error('初始化失败:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // 加载文件列表
  const loadFiles = useCallback(async (dirPath: string) => {
    try {
      const items = await window.electronAPI.readDirectory(dirPath)
      setFiles(items)
    } catch (err) {
      console.error('加载文件失败:', err)
    }
  }, [])

  // 刷新文件列表
  const refreshFiles = useCallback(async () => {
    if (currentDir) {
      await loadFiles(currentDir)
    }
  }, [currentDir, loadFiles])

  // 打开文件（支持 OnlyOffice 专业编辑）
  const handleOpenFile = useCallback(async (file: FileItem) => {
    if (file.isDirectory) {
      setCurrentDir(file.path)
      await loadFiles(file.path)
      return
    }

    // OnlyOffice 支持的类型（docx/xlsx/pptx）使用 OnlyOffice 编辑器
    const onlyOfficeTypes = ['docx', 'xlsx', 'pptx']
    if (onlyOfficeTypes.includes(file.extension.replace('.', ''))) {
      try {
        const status = await window.electronAPI.getOnlyOfficeStatus()
        if (status.running) {
          await window.electronAPI.onlyOfficeOpenFile(file.path)
          return
        }
      } catch {
        // OnlyOffice 不可用时回退到内置编辑器
      }
    }
    
    // 内置编辑器（txt/md/csv/pdf/回退）
    setCurrentFile(file)
    setCurrentPage('editor')
  }, [loadFiles])

  // 返回首页
  const handleGoHome = useCallback(() => {
    setCurrentFile(null)
    setCurrentPage('home')
    refreshFiles()
  }, [refreshFiles])

  // 文件保存后刷新
  const handleFileSaved = useCallback(() => {
    refreshFiles()
  }, [refreshFiles])

  // 切换目录
  const handleNavigateDir = useCallback(async (dirPath: string) => {
    setCurrentDir(dirPath)
    await loadFiles(dirPath)
  }, [loadFiles])

  // 拖拽打开文件
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    // 只取第一个文件
    const file = files[0]
    const filePath = (file as any).path
    if (!filePath) return

    // 复制到文档目录并打开
    const ext = filePath.split('.').pop()?.toLowerCase() || ''
    const supported = ['docx', 'xlsx', 'pptx', 'pdf', 'txt', 'md', 'csv']
    if (!supported.includes(ext)) return

    try {
      const fileName = filePath.split('/').pop() || 'untitled'
      const destPath = currentDir + '/' + fileName
      
      // 先复制到文档目录
      await window.electronAPI.copyFile(filePath, destPath)
      
      // 打开文件
      const items = await window.electronAPI.readDirectory(currentDir)
      const newFile = items.find(i => i.path === destPath)
      if (newFile && !newFile.isDirectory) {
        // 仅 Office 格式用 OnlyOffice，其他用内置编辑器
        const onlyOfficeTypes = ['docx', 'xlsx', 'pptx']
        if (onlyOfficeTypes.includes(newFile.extension.replace('.', ''))) {
          try {
            const status = await window.electronAPI.getOnlyOfficeStatus()
            if (status.running) {
              await window.electronAPI.onlyOfficeOpenFile(newFile.path)
              await loadFiles(currentDir)
              return
            }
          } catch {}
        }
        setCurrentFile(newFile)
        setCurrentPage('editor')
        await loadFiles(currentDir)
      }
    } catch (err) {
      console.error('拖拽导入失败:', err)
    }
  }, [currentDir, loadFiles])

  // 拖拽悬停状态
  const [isDragOver, setIsDragOver] = useState(false)

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  return (
    <div
      className={`app ${isDragOver ? 'drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        currentDir={currentDir}
        onNavigateDir={handleNavigateDir}
        currentFile={currentFile}
      />
      <main className="main-content">
        {currentPage === 'home' && (
          <HomePage
            files={files}
            currentDir={currentDir}
            onOpenFile={handleOpenFile}
            onRefresh={refreshFiles}
            onNavigateDir={setCurrentDir}
            isLoading={isLoading}
          />
        )}
        {currentPage === 'editor' && currentFile && (
          <EditorPage
            file={currentFile}
            onBack={handleGoHome}
            onSaved={handleFileSaved}
          />
        )}
        {currentPage === 'settings' && (
          <SettingsPage />
        )}
      </main>
    </div>
  )
}
