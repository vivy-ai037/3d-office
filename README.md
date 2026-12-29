# 3d-office

## 現行 Live 完整版（2026-12-29）

`live-current/` 係由現行 3D Office Live 原封不動 export 嘅完整程式、資產同場景種子，係目前 source of truth；`3d-office-live-current.zip` 係同一份 package 嘅壓縮檔。還原同限制見 `live-current/README.md` 同 `live-current/EXPORT-REPORT.md`。Repo 根目錄舊 `index.html`／`server/` 係舊靜態版，唔好當現行 Live。

Animal Crossing style 3D office — 一個以 Three.js 製作、可喺瀏覽器直接開啟嘅 3D 辦公室，附建置模式同可選嘅共享伺服器。

## 本機運行（local）

### 方法一：共享伺服器（建議）

需要 Node.js，毋須安裝任何套件（零依賴）：

```bash
git clone https://github.com/vivy-ai037/3d-office.git
cd 3d-office
node server/server.js
```

然後喺瀏覽器開啟 <http://localhost:8787>。

如要改用其他連接埠：

```bash
PORT=9000 node server/server.js
```

共享狀態（任務、即時狀態、在線狀態、辦公室佈局）會儲存喺 `server/data.json`；如要還原預設佈局，刪走該檔案再重新啟動伺服器即可。

### 方法二：只開靜態頁面

直接用瀏覽器開啟 `index.html`，或者用任何靜態伺服器提供成個資料夾。注意：Three.js 係由 CDN 載入，需要網絡連線；而且喺呢個模式下，共享任務、即時狀態同在線狀態等需要伺服器嘅功能將無法使用。

## 功能

- **3D 辦公室**：Animal Crossing 風格場景，可移動角色、切換視角。
- **建置模式（build mode）**：以 `280 × 280` 全地圖格網擺放傢俬、樹木同裝飾；撳目錄卡會喺鏡頭中心生成並高亮，佈局可儲存同還原。
- **即時狀態同在線狀態（presence）**：透過可選嘅共享伺服器（`server/`）同步邊個在線同各自嘅狀態。
- **共享任務**：任務清單經伺服器同步，多人同時使用時會即時更新。
- **Live 同步**：血條綠黃紅、載入全景、座標 goto、WebSocket 即時推、建造樹木、鏡頭中心生成、ECS 核心、CEO 招財貓造型，詳見 `SYNC_LIVE.md`。

## 專案結構

- `index.html` — 3D 辦公室主程式（單一檔案，毋須 build step）。
- `server/server.js` — 可選嘅共享伺服器（Node.js，零依賴）。
- `server/README.md` — 伺服器詳細說明。
- `status.json` — 狀態同步用嘅資料檔案。

## 最新資訊（供 Leo 共同編輯）

- 目前版本：`main` 分支最新版（2026-12-28 更新本說明；最新功能提交 `6ab1f4c`「fix: collision, server port, ...」）。
- 格線／網格擴展（grid expansion）已於 PR #7（`b7a4a3b`）完成，建置模式現時使用 `280 × 280` 全地圖格網。
- 歡迎 Leo 一起編輯與確認後續擴展範圍。
