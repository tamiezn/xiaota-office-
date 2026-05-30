# 小它办公 🍵 跨平台办公套件

## 快速启动

```bash
# 开发模式
npm run dev

# 桌面端开发模式
npm run electron:dev

# 构建打包
npm run electron:build

# 打包特定平台
npm run electron:build:mac      # macOS
npm run electron:build:win      # Windows
npm run electron:build:linux    # Linux
```

## 技术栈

- **框架**: Electron + React 18 + TypeScript
- **构建**: Vite 5 + vite-plugin-electron
- **打包**: electron-builder (支持 macOS/Windows/Linux)
- **文档引擎**: Mammoth.js / SheetJS (xlsx) / pdf.js / JSZip

## 支持的文件格式

| 类型 | 格式 | 支持 |
|------|------|------|
| 文档 | .docx | ✅ 查看 + 基础编辑 |
| 文档 | .txt | ✅ 编辑 |
| 文档 | .md | ✅ 编辑 |
| 表格 | .xlsx | ✅ 完整编辑 |
| 表格 | .csv | ✅ 编辑 |
| 演示 | .pptx | ✅ 只读查看 |
| PDF | .pdf | ✅ 只读查看 |

## 项目结构

```
xiaota-office/
├── electron/
│   ├── main.ts          # Electron 主进程 (IPC/文件操作)
│   └── preload.ts       # 预加载脚本
├── src/
│   ├── main.tsx         # React 入口
│   ├── App.tsx          # 主应用
│   ├── App.css          # 全局样式
│   ├── components/
│   │   ├── Sidebar.tsx           # 侧边导航
│   │   ├── DocumentEditor.tsx    # 文档编辑器
│   │   ├── SpreadsheetEditor.tsx # 表格编辑器
│   │   ├── PresentationViewer.tsx# 演示查看器
│   │   └── PDFViewer.tsx         # PDF查看器
│   ├── pages/
│   │   ├── HomePage.tsx          # 文件管理首页
│   │   ├── EditorPage.tsx        # 编辑器容器
│   │   └── SettingsPage.tsx      # 设置页面
│   └── types/
│       └── global.d.ts           # 类型定义
├── vite.config.ts
├── tsconfig.json
└── electron-builder.yml
```

## 快捷键

- `Ctrl/Cmd + S` 保存
- `Ctrl/Cmd + N` 新建（首页）

## 构建产物

构建后产出的安装包在 `release/` 目录：
- macOS: `.dmg` (支持 Intel + Apple Silicon)
- Windows: `.exe` (NSIS 安装包)
- Linux: `.AppImage`
