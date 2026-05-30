export interface FileItem {
  name: string
  path: string
  isDirectory: boolean
  size: number
  modifiedAt: string
  extension: string
  type: 'folder' | 'word' | 'excel' | 'powerpoint' | 'pdf' | 'text' | 'markdown' | 'csv' | 'unknown'
}

export interface FileContent {
  content: string
  encoding: string
  mimeType: string
  ext: string
  error?: string
}

export interface FileOperationResult {
  success: boolean
  path?: string
  error?: string
}

export interface OnlyOfficeResult {
  success: boolean
  editorUrl: string
  editorPageUrl: string
  config: any
  fileId: string
}

export interface OnlyOfficeStatus {
  running: boolean
  url: string
}

export interface ElectronAPI {
  getDocumentsDir: () => Promise<string>
  readDirectory: (dirPath: string) => Promise<FileItem[]>
  readFile: (filePath: string) => Promise<FileContent>
  writeFile: (filePath: string, data: string) => Promise<FileOperationResult>
  deleteFile: (filePath: string) => Promise<FileOperationResult>
  renameFile: (oldPath: string, newPath: string) => Promise<FileOperationResult>
  createFile: (dirPath: string, fileName: string, template: string) => Promise<FileOperationResult>
  copyFile: (sourcePath: string, destPath: string) => Promise<FileOperationResult>
  openFileDialog: () => Promise<{ canceled: boolean; filePaths: string[] }>
  saveFileDialog: (defaultName: string) => Promise<{ canceled: boolean; filePath?: string }>

  // 系统文件关联
  getPendingFile: () => Promise<string | null>
  onOpenFile: (callback: (filePath: string) => void) => void
  removeOpenFileListener: () => void

  // OnlyOffice 集成
  getOnlyOfficeStatus: () => Promise<OnlyOfficeStatus>
  onlyOfficeOpenFile: (filePath: string) => Promise<OnlyOfficeResult>
  onlyOfficeCloseFile: (fileId: string) => Promise<FileOperationResult>
  onFileSaved: (callback: (filePath: string) => void) => void
  removeFileSavedListener: () => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
