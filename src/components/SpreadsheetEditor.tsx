import React, { useEffect, useState, useRef, useCallback } from 'react'
import { FileItem, FileContent } from '../types/global'

interface SpreadsheetEditorProps {
  file: FileItem
  fileContent: FileContent
  onSave: (data: string) => Promise<boolean>
  onBack: () => void
}

export default function SpreadsheetEditor({ file, fileContent, onSave, onBack }: SpreadsheetEditorProps) {
  const [data, setData] = useState<string[][]>([])
  const [columns, setColumns] = useState(5)
  const [rows, setRows] = useState(20)
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    loadSpreadsheet()
  }, [file.path])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  const loadSpreadsheet = async () => {
    try {
      const XLSX = await import('xlsx')

      if (file.type === 'csv') {
        // CSV：按行解析
        const text = atob(fileContent.content)
        const lines = text.split('\n').filter(line => line.trim())
        const parsed: string[][] = lines.map(line => {
          // 简单 CSV 解析（支持引号包裹）
          const result: string[] = []
          let current = ''
          let inQuote = false
          for (let i = 0; i < line.length; i++) {
            const char = line[i]
            if (char === '"') {
              inQuote = !inQuote
            } else if (char === ',' && !inQuote) {
              result.push(current.trim())
              current = ''
            } else {
              current += char
            }
          }
          result.push(current.trim())
          return result
        })

        setData(parsed)
        setColumns(Math.max(...parsed.map(r => r.length), 5))
        setRows(Math.max(parsed.length + 5, 20))
      } else {
        // XLSX
        const workbook = XLSX.read(fileContent.content, { type: 'base64' })
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
        const jsonData: string[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 })
        setData(jsonData.length > 0 ? jsonData : [['']])
        setColumns(Math.max(jsonData[0]?.length || 5, 5))
        setRows(Math.max(jsonData.length + 5, 20))
      }
    } catch (err) {
      console.error('加载表格失败:', err)
      setData([['无法加载此文件']])
    }
  }

  const handleCellChange = (row: number, col: number, value: string) => {
    const newData = [...data]
    if (!newData[row]) newData[row] = []
    newData[row][col] = value
    setData(newData)
    setIsDirty(true)
  }

  const handleSave = useCallback(async () => {
    setIsSaving(true)
    try {
      const XLSX = await import('xlsx')

      if (file.type === 'csv') {
        // 保存为 CSV
        const csvContent = data
          .filter(row => row.some(cell => cell?.trim()))
          .map(row => row.map(cell => {
            if (cell && (cell.includes(',') || cell.includes('"') || cell.includes('\n'))) {
              return '"' + cell.replace(/"/g, '""') + '"'
            }
            return cell || ''
          }).join(','))
          .join('\n')
        
        const base64 = btoa(unescape(encodeURIComponent(csvContent)))
        await onSave(base64)
      } else {
        // 保存为 XLSX
        const ws = XLSX.utils.aoa_to_sheet(data)
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
        const wbData = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' })
        await onSave(wbData)
      }
      setIsDirty(false)
      showToast('保存成功')
    } catch (err) {
      console.error('保存失败:', err)
      showToast('保存失败')
    }
    setIsSaving(false)
  }, [data, file.type, onSave])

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
        <button className="btn" onClick={() => {
          setData([...data, new Array(columns).fill('')])
          setRows(rows + 1)
          setIsDirty(true)
        }}>➕ 添加行</button>
        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
        >
          {isSaving ? '保存中...' : '💾 保存'}
        </button>
      </div>

      <div className="spreadsheet-editor">
        <div className="spreadsheet-table">
          <table>
            <thead>
              <tr>
                <th style={{ minWidth: 40 }}>#</th>
                {Array.from({ length: columns }).map((_, col) => (
                  <th key={col}>{String.fromCharCode(65 + col)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, row) => (
                <tr key={row}>
                  <th>{row + 1}</th>
                  {Array.from({ length: columns }).map((_, col) => (
                    <td
                      key={col}
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => handleCellChange(row, col, e.target.textContent || '')}
                    >
                      {data[row]?.[col] || ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {toast && <div className="toast success">{toast}</div>}
    </div>
  )
}
