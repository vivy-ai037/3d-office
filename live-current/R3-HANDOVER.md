# 3D Office R3 ｜ 模型資源庫及渲染優化

基線係 GitHub codex/office-leo-r2 commit 4915c50674de2f338c833f85a45a25b93fcf09d2。main 仍然係 6115748。請先讀 HANDOVER.md 嘅原有 R2 交接，呢份係 R3 增量。保持 Muse Space、角色、所有座位、門、任務、場景資料。R3 本身無新增 migration。由舊版升級仍然要處理 R2 嘅 0011，請勿重播 seed 或寫 app.db。

## 資源庫

「選單 → 設定 → 模型及效能」可選三款原創、低面數 GLB 家具。原有模型預設保留；開啟後符合原有 kind / footprint 嘅家具先會更換。設定係本機，唔影響其他玩家。會議椅、尺寸不符、exist 類舊組件、模型讀取失敗時保留原有模型。縮放、座位、碰撞、路徑均繼續由原有資料處理。GLB 靜態家具用 PBR 材質色，無外部圖檔依賴。

| GLB | 原 kind | 尺寸（m） | 座位頂面 |
|---|---|---|---|
| chair-teal | chair（普通辦公椅） | 1 × 1 | 0.57m |
| sofa-sage | sofa | 2.5 × 1 | 0.82m |
| table-oak | table | 1.5 × 1 | 不適用 |

- client/src/assets/furniture/ 保存 GLB，scripts/make-furniture.py 係可重現生成器，輸出壓縮 payload 同 catalogue。
- server/src/assets/furniture.ts 係型號 manifest，server/src/assets/furniture/ 保存 gzip/base64。Actions listOfficeAssets、getOfficeAsset 供 Muse 內嵌頁面按需載入。限制為白名單，唔需外部 server。
- client/src/office/assetLibrary.js 處理尺寸驗證、快取、clone、額外模型失敗回退。只在使用已符合尺寸嘅 GLB 時下載；共用幾何及材質。加同類外觀要更新 manifest 同 payload，保持固定 kind、座位資料同向 -Z。暫未支援玩家上傳家具到共享伺服器、全新 kind 資料模型或每件家具獨立選造型。可日後擴充。
- 原有角色模型及 R2 貼圖修復不變。目錄縮圖、建造 ghost 使用原有程序模型，避免縮圖釋放共用 GLB 資源。

## 效能

floorBatches.js 喺遊覽模式將符合條件嘅靜態、不透明、純色程序地板 box 用 InstancedMesh 合併。每 12m 區塊按材質分組，保留視錐剔除。原 mesh 保留作建造、碰撞和回退，進入建造模式即恢復逐件渲染。離開建造或場景更新後重建批次。可關閉地板合併即時比較。

目前保存嘅 800 件物件場景，離線模擬計得 3119 個合資格原 mesh 變成 88 個批次，主渲染 pass 少約 3031 次提交（全場景 draw calls、GPU 真實 FPS 同記憶體仍需量度）。保留上一版自適應像素率、陰影更新和 frame interval。設定有統計按鈕，亦可用 window.__officeAssetDebug()。唔包含 KTX2、Meshopt、LOD；待 profiler 確認家具和角色瓶頸，再逐項加入。

## 驗收與合併

- 28 項 Node 離線檢查，以及 Python 記憶體 migration 檢查。
- 用原生 Three GLTFLoader + 模擬 DOM 對現有 800 件場景、所有角色造型、實例化和家具替換復原做整合測試。未在 Muse 環境 build、GPU 或多裝置真機驗收。
- Muse builder 先同步最新 Live 版本，按差異合併。請勿覆寫有後續修改嘅原檔。建造模式試地板選取、拖、拆、復原和尺寸；恢復遊覽驗證地板範圍、陰影及畫面。切換 GLB 家具再實測坐姿、朝向及原模型回退。
- 量測建造模式同遊覽模式手機、平板、電腦 FPS、draw calls 和記憶體。測試 R2 三個角色 GLB 白模修復及滑動視角，確認無退步。通過後先喺 Muse 發佈。

三個 bot 可獨立工作：模型組維護 furniture GLB/manifest，渲染組維護 floorBatches.js、assetLibrary.js，UI/平台組維護 dashboard.js、extensions.ts。scene.ts 由整合者統一合併。
