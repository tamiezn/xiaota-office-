import { app, BrowserWindow, ipcMain, dialog, Menu } from 'electron'
import path from 'path'
import fs from 'fs'
import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import { v4 as uuidv4 } from 'uuid'

// Handle Windows install events
if (require('electron-squirrel-startup')) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let pendingOpenFile: string | null = null

// ========== 配置 ==========
const DOCUMENTS_DIR = path.join(app.getPath('documents'), '小它办公')
const FILES_SERVER_PORT = 31200
const ONLYOFFICE_PORT = 8080
const ONLYOFFICE_URL = `http://localhost:${ONLYOFFICE_PORT}`

// ========== 本地文件服务 ==========
const fileServer = express()
fileServer.use(cors())

let fileServerInstance: ReturnType<typeof createServer> | null = null

// 提供文件下载（给 OnlyOffice 编辑器读取）
fileServer.get('/file/:fileId', (req, res) => {
  const fileMap = getFileMap()
  const fileInfo = fileMap[req.params.fileId]
  if (!fileInfo || !fs.existsSync(fileInfo.path)) {
    return res.status(404).send('File not found')
  }
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileInfo.name)}"`)
  res.sendFile(fileInfo.path)
})

// 接收 OnlyOffice 回调（保存文件）
fileServer.post('/callback/:fileId', express.urlencoded({ extended: true }), (req, res) => {
  const fileMap = getFileMap()
  const fileInfo = fileMap[req.params.fileId]
  if (!fileInfo) {
    return res.status(404).send({ error: 1, message: 'File not found' })
  }

  try {
    // OnlyOffice 回调：保存后的文件在 req.body.url
    if (req.body.url && req.body.status === '2') {
      const https = require('follow-redirects').https
      const http = require('follow-redirects').http

      const downloadUrl = req.body.url
      const protocol = downloadUrl.startsWith('https') ? https : http

      protocol.get(downloadUrl, (response: any) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => {
          const buffer = Buffer.concat(chunks)
          fs.writeFileSync(fileInfo.path, buffer)

          // 通知渲染进程文件已更新
          if (mainWindow) {
            mainWindow.webContents.send('file-saved', fileInfo.path)
          }
          res.send({ error: 0 })
        })
      }).on('error', (err: Error) => {
        console.error('下载保存文件失败:', err)
        res.send({ error: 1, message: err.message })
      })
    } else {
      res.send({ error: 0 })
    }
  } catch (err: any) {
    console.error('OnlyOffice 回调处理失败:', err)
    res.send({ error: 1, message: err.message })
  }
})

// 提供编辑器页面
fileServer.get('/editor', (_req, res) => {
  res.sendFile(path.join(__dirname, '../server/editor.html'))
})

// 健康检查
fileServer.get('/ping', (_req, res) => {
  res.send('pong')
})

// 列出文件
fileServer.get('/list', (_req, res) => {
  const fileMap = getFileMap()
  res.json(Object.values(fileMap))
})

// 文件映射（内存中管理当前编辑的文件）
interface FileInfo {
  id: string
  name: string
  path: string
}
const fileMap: Record<string, FileInfo> = {}

function getFileMap() {
  return fileMap
}

function startFileServer(): Promise<number> {
  return new Promise((resolve) => {
    fileServerInstance = createServer(fileServer)
    fileServerInstance.listen(FILES_SERVER_PORT, () => {
      console.log(`文件服务器已启动: http://localhost:${FILES_SERVER_PORT}`)
      resolve(FILES_SERVER_PORT)
    })
  })
}

// ========== Electron 窗口 ==========
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: '小它办公',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  if (pendingOpenFile) {
    mainWindow.webContents.on('did-finish-load', () => {
      mainWindow?.webContents.send('open-file', pendingOpenFile)
      pendingOpenFile = null
    })
  }
}

// ========== 文档目录 ==========
function ensureDocumentsDir() {
  if (!fs.existsSync(DOCUMENTS_DIR)) {
    fs.mkdirSync(DOCUMENTS_DIR, { recursive: true })
  }
}

// ========== OnlyOffice Docker 管理 ==========
let containerName = 'xiaota-office-docs'

function onlyofficeRunning(): boolean {
  try {
    const result = require('child_process').execSync(
      `docker ps --filter name=${containerName} --format "{{.Names}}"`,
      { encoding: 'utf-8', timeout: 5000 }
    ).trim()
    return result === containerName
  } catch {
    return false
  }
}

function startOnlyOffice() {
  if (onlyofficeRunning()) {
    console.log('OnlyOffice Document Server 已运行')
    return true
  }

  try {
    const { execSync } = require('child_process')
    // 先检查镜像是否存在
    const imageCheck = execSync(
      'docker images onlyoffice/documentserver --format "{{.Repository}}"',
      { encoding: 'utf-8', timeout: 5000 }
    ).trim()

    if (!imageCheck) {
      console.log('OnlyOffice 镜像未下载，正在后台下载...')
      execSync('docker pull onlyoffice/documentserver:latest', {
        timeout: 600000,
        stdio: 'pipe',
      })
    }

    execSync(
      `docker run -d --name ${containerName} \
        -p ${ONLYOFFICE_PORT}:80 \
        --restart=always \
        onlyoffice/documentserver:latest`,
      { timeout: 30000, stdio: 'pipe' }
    )

    console.log('OnlyOffice Document Server 已启动')
    return true
  } catch (err: any) {
    console.error('OnlyOffice 启动失败:', err.message)
    return false
  }
}

function stopOnlyOffice() {
  try {
    require('child_process').execSync(
      `docker stop ${containerName} && docker rm ${containerName}`,
      { timeout: 10000, stdio: 'pipe' }
    )
  } catch {}
}

// OnlyOffice 是否可用
function getOnlyOfficeStatus(): { running: boolean; url: string } {
  return {
    running: onlyofficeRunning(),
    url: ONLYOFFICE_URL,
  }
}

// ========== IPC 处理 ==========
ipcMain.handle('get-documents-dir', () => {
  ensureDocumentsDir()
  return DOCUMENTS_DIR
})

ipcMain.handle('read-directory', async (_event, dirPath: string) => {
  try {
    const items = fs.readdirSync(dirPath, { withFileTypes: true })
    return items
      .filter(item => !item.name.startsWith('.'))
      .map(item => {
        const fullPath = path.join(dirPath, item.name)
        const stat = fs.statSync(fullPath)
        return {
          name: item.name,
          path: fullPath,
          isDirectory: item.isDirectory(),
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          extension: path.extname(item.name).toLowerCase(),
          type: getFileType(path.extname(item.name).toLowerCase(), item.isDirectory()),
        }
      })
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
        return a.name.localeCompare(b.name, 'zh-CN')
      })
  } catch {
    return []
  }
})

ipcMain.handle('read-file', async (_event, filePath: string) => {
  try {
    const buffer = fs.readFileSync(filePath)
    const ext = path.extname(filePath).toLowerCase()
    return {
      content: buffer.toString('base64'),
      encoding: 'base64',
      mimeType: getMimeType(ext),
      ext,
    }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('write-file', async (_event, filePath: string, data: string) => {
  try {
    const dir = path.dirname(filePath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    const buffer = Buffer.from(data, 'base64')
    fs.writeFileSync(filePath, buffer)
    return { success: true }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('delete-file', async (_event, filePath: string) => {
  try {
    fs.unlinkSync(filePath)
    return { success: true }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('rename-file', async (_event, oldPath: string, newPath: string) => {
  try {
    fs.renameSync(oldPath, newPath)
    return { success: true }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('create-file', async (_event, dirPath: string, fileName: string, template: string) => {
  try {
    const fullPath = path.join(dirPath, fileName)
    const buffer = Buffer.from(template, 'base64')
    fs.writeFileSync(fullPath, buffer)
    return { success: true, path: fullPath }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('copy-file', async (_event, sourcePath: string, destPath: string) => {
  try {
    fs.copyFileSync(sourcePath, destPath)
    return { success: true }
  } catch (err: any) {
    return { error: err.message }
  }
})

ipcMain.handle('open-file-dialog', async () => {
  if (!mainWindow) return { canceled: true }
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '所有支持的格式', extensions: ['docx', 'xlsx', 'pptx', 'pdf', 'txt', 'md', 'csv'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  })
  return result
})

ipcMain.handle('save-file-dialog', async (_event, defaultName: string) => {
  if (!mainWindow) return { canceled: true }
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.join(DOCUMENTS_DIR, defaultName),
    filters: [
      { name: '文档', extensions: ['docx', 'xlsx', 'pptx', 'txt', 'md', 'csv'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  })
  return result
})

ipcMain.handle('get-pending-file', () => {
  const file = pendingOpenFile
  pendingOpenFile = null
  return file
})

ipcMain.handle('get-onlyoffice-status', () => {
  return getOnlyOfficeStatus()
})

// OnlyOffice 窗口
let editorWindow: BrowserWindow | null = null

// OnlyOffice 编辑器：注册文件并打开编辑器窗口
ipcMain.handle('onlyoffice-open-file', async (_event, filePath: string) => {
  const ext = path.extname(filePath).toLowerCase()
  const fileName = path.basename(filePath)

  const fileId = uuidv4()
  fileMap[fileId] = { id: fileId, name: fileName, path: filePath }

  const docType = getOnlyOfficeDocType(ext)
  const fileUrl = `http://localhost:${FILES_SERVER_PORT}/file/${fileId}`
  const callbackUrl = `http://localhost:${FILES_SERVER_PORT}/callback/${fileId}`

  // 编辑器页面的完整 URL
  const editorPageUrl = `http://localhost:${FILES_SERVER_PORT}/editor?` + new URLSearchParams({
    docUrl: fileUrl,
    docTitle: fileName,
    docType,
    fileType: ext.replace('.', ''),
    docKey: fileId,
    callbackUrl,
    editorUrl: ONLYOFFICE_URL,
  }).toString()

  // 打开编辑器窗口
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close()
  }
  
  editorWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: `编辑: ${fileName} - 小它办公`,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  })
  
  editorWindow.loadURL(editorPageUrl)
  
  editorWindow.on('closed', () => {
    editorWindow = null
    delete fileMap[fileId]
  })

  return {
    success: true,
    editorUrl: ONLYOFFICE_URL,
    editorPageUrl,
    fileId,
  }
})

// OnlyOffice 编辑器：关闭时清理
ipcMain.handle('onlyoffice-close-file', async (_event, fileId: string) => {
  delete fileMap[fileId]
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close()
  }
  return { success: true }
})

// ========== 操作系统事件 ==========
app.on('open-file', (event, filePath) => {
  event.preventDefault()
  if (mainWindow) {
    mainWindow.webContents.send('open-file', filePath)
    mainWindow.show()
    mainWindow.focus()
  } else {
    pendingOpenFile = filePath
  }
})

app.on('second-instance', (_event, argv) => {
  const filePath = argv.find(a => /\.[a-z0-9]+$/i.test(a))
  if (filePath && mainWindow) {
    mainWindow.webContents.send('open-file', filePath)
    mainWindow.show()
    mainWindow.focus()
  }
})

// ========== 应用生命周期 ==========
app.whenReady().then(async () => {
  ensureDocumentsDir()
  await startFileServer()
  startOnlyOffice()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopOnlyOffice()
  if (fileServerInstance) {
    fileServerInstance.close()
  }
})

// ========== 工具函数 ==========
function getFileType(ext: string, isDir: boolean): string {
  if (isDir) return 'folder'
  switch (ext) {
    case '.docx': return 'word'
    case '.xlsx': return 'excel'
    case '.pptx': return 'powerpoint'
    case '.pdf': return 'pdf'
    case '.txt': return 'text'
    case '.md': return 'markdown'
    case '.csv': return 'csv'
    default: return 'unknown'
  }
}

function getMimeType(ext: string): string {
  switch (ext) {
    case '.docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    case '.xlsx': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    case '.pptx': return 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    case '.pdf': return 'application/pdf'
    case '.txt': return 'text/plain'
    case '.md': return 'text/markdown'
    case '.csv': return 'text/csv'
    default: return 'application/octet-stream'
  }
}

function getOnlyOfficeDocType(ext: string): string {
  switch (ext) {
    case '.docx': case '.doc': case '.odt': case '.txt': case '.rtf':
      return 'word'
    case '.xlsx': case '.xls': case '.ods': case '.csv':
      return 'cell'
    case '.pptx': case '.ppt': case '.odp':
      return 'slide'
    default:
      return 'word'
  }
}
