import React from 'react'
import { FileItem } from '../types/global'

interface SidebarProps {
  currentPage: string
  onNavigate: (page: 'home' | 'editor' | 'settings') => void
  currentDir: string
  onNavigateDir: (dir: string) => void
  currentFile: FileItem | null
}

export default function Sidebar({ currentPage, onNavigate, currentDir, onNavigateDir, currentFile }: SidebarProps) {
  // 获取目录名列表，用于面包屑
  const dirParts = currentDir.split('/').filter(Boolean)

  // 提取几个常用目录
  const quickDirs = [
    { name: '我的文档', path: currentDir },
  ]

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h1>小它办公</h1>
        <div className="subtitle">XiaoTa Office</div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-title">导航</div>

        <button
          className={`nav-item ${currentPage === 'home' ? 'active' : ''}`}
          onClick={() => onNavigate('home')}
        >
          <span className="nav-icon">🏠</span>
          首页
        </button>

        <button
          className={`nav-item ${currentPage === 'settings' ? 'active' : ''}`}
          onClick={() => onNavigate('settings')}
        >
          <span className="nav-icon">⚙️</span>
          设置
        </button>

        {/* 路径导航 */}
        {dirParts.length > 0 && (
          <>
            <div className="nav-section-title">目录</div>
            {dirParts.map((part, i) => {
              const dirPath = '/' + dirParts.slice(0, i + 1).join('/')
              return (
                <button
                  key={dirPath}
                  className={`dir-tree-item ${dirPath === currentDir ? 'active' : ''}`}
                  onClick={() => onNavigateDir(dirPath)}
                >
                  <span>📁</span>
                  {part}
                </button>
              )
            })}
          </>
        )}

        {/* 当前文件 */}
        {currentFile && (
          <>
            <div className="nav-section-title">当前文件</div>
            <div className="dir-tree-item active" style={{ opacity: 0.8 }}>
              <span>{getFileEmoji(currentFile.type)}</span>
              {currentFile.name}
            </div>
          </>
        )}
      </nav>

      <div style={{ padding: '12px 16px', fontSize: 11, opacity: 0.3, textAlign: 'center' }}>
        v1.0.0
      </div>
    </aside>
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
