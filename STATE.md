# STATE.md - 創客全能 GPU 圖影模型檢視器 (MakerVision Pro)

## 專案目標
打造支援 **Windows 10 / Windows 11**、結合 **GPU 硬體加速** 與 **一鍵環境診斷安裝** 的全能檢視器，涵蓋：
- **一般圖片與遊戲貼圖**：PNG, JPG, JPEG, WEBP, GIF, BMP, ICO, AVIF, TGA
- **影片媒體**：MP4, WEBM, MOV, MKV, M4V, AVI (硬體加速解碼)
- **音效與遊戲音訊**：WAV, MP3, OGG, FLAC, M4A, AAC (即時波形與頻譜視覺化)
- **2D 創客向量與工業圖紙**：SVG, DXF, GCODE (2D/3D 刀路預覽)
- **3D 模型、遊戲資產與工業 CAD**：STL, OBJ, 3MF, GLB, GLTF, FBX, PLY, DAE, STEP, STP, IGES, IGS, BREP

## 架構決策
- **桌面核心**：Electron (Windows 10/11 原生視窗 + Chromium GPU 光柵化與硬體視訊解碼)
- **GPU 3D/CAD 引擎**：Three.js (WebGL2) + `occt-import-js` (WASM 工業級 STEP/IGES) + `dxf-parser` (工業 DXF) + `fflate` (3MF/FBX 解壓)
- **一鍵體檢與安裝**：`一鍵環境檢測與安裝.bat` + `scripts/system-check.ps1`（自動檢測 Win10/11、CPU、RAM、GPU/VRAM、WebGL、Node.js，缺件自動透過 winget/npm 補齊至 `%LOCALAPPDATA%\MakerVisionPro`）

## OneStack 團隊分工狀態
| 軌道 | 角色 | 狀態 | 產出檔案 |
| :--- | :--- | :--- | :--- |
| Track 1 | 架構與計畫總監 | `done_verified` | `STATE.md`, `package.json` |
| Track 2 | 系統與一鍵安裝工程師 | `done_verified` | `一鍵環境檢測與安裝.bat`, `scripts/system-check.ps1` |
| Track 3 | Electron GPU 核心工程師 | `done_verified` | `electron/main.js`, `electron/preload.js` |
| Track 4 | 全能渲染引擎工程師 | `done_verified` | `src/viewers/*.js`, `src/vendor/*` |
| Track 5 | 工作台 UI/UX 工程師 | `done_verified` | `src/index.html`, `src/styles.css`, `src/app.js` |
| Track 6 | QA 驗證總監 | `done_verified` | `tests/verify_app.mjs`, `LESSONS.md` |
