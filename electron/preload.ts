import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // 目录操作
  getDocumentsDir: () => ipcRenderer.invoke('get-documents-dir'),
  readDirectory: (dirPath: string) => ipcRenderer.invoke('read-directory', dirPath),

  // 文件操作
  readFile: (filePath: string) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath: string, data: string) => ipcRenderer.invoke('write-file', filePath, data),
  deleteFile: (filePath: string) => ipcRenderer.invoke('delete-file', filePath),
  renameFile: (oldPath: string, newPath: string) => ipcRenderer.invoke('rename-file', oldPath, newPath),
  createFile: (dirPath: string, fileName: string, template: string) =>
    ipcRenderer.invoke('create-file', dirPath, fileName, template),
  copyFile: (sourcePath: string, destPath: string) => ipcRenderer.invoke('copy-file', sourcePath, destPath),

  // 对话框
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  saveFileDialog: (defaultName: string) => ipcRenderer.invoke('save-file-dialog', defaultName),

  // 系统文件关联
  getPendingFile: () => ipcRenderer.invoke('get-pending-file'),
  onOpenFile: (callback: (filePath: string) => void) => {
    ipcRenderer.on('open-file', (_event, filePath) => callback(filePath))
  },
  removeOpenFileListener: () => {
    ipcRenderer.removeAllListeners('open-file')
  },

  // OnlyOffice 集成
  getOnlyOfficeStatus: () => ipcRenderer.invoke('get-onlyoffice-status'),
  onlyOfficeOpenFile: (filePath: string) => ipcRenderer.invoke('onlyoffice-open-file', filePath),
  onlyOfficeCloseFile: (fileId: string) => ipcRenderer.invoke('onlyoffice-close-file', fileId),

  // 文件保存完成事件
  onFileSaved: (callback: (filePath: string) => void) => {
    ipcRenderer.on('file-saved', (_event, filePath) => callback(filePath))
  },
  removeFileSavedListener: () => {
    ipcRenderer.removeAllListeners('file-saved')
  },
})
