import React from 'react'

export default function SettingsPage() {
  return (
    <div className="settings-page">
      <h2>设置</h2>

      <div className="settings-section">
        <h3>关于小它办公</h3>
        <div className="settings-row">
          <span>版本</span>
          <label>1.0.0</label>
        </div>
        <div className="settings-row">
          <span>技术栈</span>
          <label>Electron + React + TypeScript</label>
        </div>
        <div className="settings-row">
          <span>文档引擎</span>
          <label>Mammoth.js / SheetJS / pdf.js</label>
        </div>
      </div>

      <div className="settings-section">
        <h3>支持的文件格式</h3>
        <div className="settings-row">
          <span>📄 文档</span>
          <label>.docx .txt .md</label>
        </div>
        <div className="settings-row">
          <span>📊 表格</span>
          <label>.xlsx .csv</label>
        </div>
        <div className="settings-row">
          <span>📽️ 演示</span>
          <label>.pptx (只读)</label>
        </div>
        <div className="settings-row">
          <span>📕 PDF</span>
          <label>.pdf (只读)</label>
        </div>
      </div>

      <div className="settings-section">
        <h3>快捷键</h3>
        <div className="settings-row">
          <span>保存文档</span>
          <label>Ctrl/Cmd + S</label>
        </div>
        <div className="settings-row">
          <span>新建文件</span>
          <label>Ctrl/Cmd + N</label>
        </div>
        <div className="settings-row">
          <span>返回首页</span>
          <label>Ctrl/Cmd + B</label>
        </div>
      </div>
    </div>
  )
}
