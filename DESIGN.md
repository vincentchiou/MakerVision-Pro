# DESIGN.md — MakerVision Pro Design System

## 1. 規格表 (Tokens)
- **風格定位**：`04` 暗黑工作室（Obsidian Dark Studio）× `L4` 側邊欄工作台（App Shell）
- **核心色票**：
  - 主畫布底色：`#090c12`（深曜石黑）
  - 面板／側邊欄底色：`#111622`（炭墨面板）
  - 懸浮／卡片底色：`#161d2b`（微高光層）
  - 細邊框：`rgba(255, 255, 255, 0.08)`
  - 主文字 / 次要文字：`#f1f5f9` / `#94a3b8`
  - 單一強調色：`#3b82f6`（電光藍，Active/Primary CTA）與 `#10b981`（狀態綠）
- **字體與數字**：`"Segoe UI", "Microsoft JhengHei", sans-serif`；所有尺寸、FPS、檔案數使用 `font-variant-numeric: tabular-nums`
- **圓角與陰影**：面板微圓角 `8px`、膠囊 `999px`；卡片採用接觸陰影 + 頂部 `1px` 內高光 `inset 0 1px 0 rgba(255, 255, 255, 0.06)`
- **動效節奏**：`150ms cubic-bezier(0.16, 1, 0.3, 1)`

## 2. 設計原則與 Do's & Don'ts
- **Do**：透過 `1px` 微邊框與對比度建立層次；縮圖卡片維持嚴格 4:3 比例（`flex-shrink: 0` + `grid-auto-rows: max-content`）絕不壓扁。
- **Don't**：禁止廉價紫藍霓虹漸層、禁止無意義英文小眉標、禁止卡片套卡片、禁止無間距擁擠堆疊。
