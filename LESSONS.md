# LESSONS.md - OneStack 團隊經驗複利知識庫

## 1. 雲端硬碟路徑與 Node.js `node_modules` 寫入衝突 (`EBADF`)
- **情境**：專案位於 `H:\我的雲端硬碟\...` (Google Drive File Stream) 時，直接執行 `npm install` 解壓大量細碎檔案會觸發 `TAR_ENTRY_ERROR` / `EBADF: bad file descriptor`。
- **解方**：將 `node_modules` 安裝於本機高速 NTFS 快取路徑 `%LOCALAPPDATA%\MakerVisionPro`，並將前端最小必要 ESM/WASM 依賴抽離至 `src/vendor/` 搭配 `<script type="importmap">` 解析，同時在 `一鍵環境檢測與安裝.bat` 中自動指向本機快取啟動 Electron。此作法讓專案可安全存放在任何雲端硬碟或隨身碟上直接執行。

## 2. 無打包器環境下的 Three.js 模組解析
- **情境**：Electron Renderer 直接載入 `three/examples/jsm/loaders/*` 時，內部使用裸模組名稱 `'three'`。
- **解方**：於 `src/index.html` 加入 `<script type="importmap">` 映射 `'three'` 與 `'three/addons/'`，免除 Webpack/Vite 建置等待時間，保持即改即用。
