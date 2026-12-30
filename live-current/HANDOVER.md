# 3D Office Leo ｜ 給 Muse 嘅交接

基線係 [main 6115748 嘅 live-current](https://github.com/vivy-ai037/3d-office/tree/61157485ac1f205fed61d3465e77c4ecd581fb2e/live-current)，2026-12-30 Leo v47。ZIP 根目錄對應 live-current/。目標 Space 係 3d-office-live-leo。今次只交源碼，未發佈。

## 接手順序

1. 請先讀 AGENTS.md，用 Muse 嘅 artifact 工具確認 Space、目前版本同備份。上游快照係場景 11「公司辦公室v9香港凹凸」，800 件物件。Live 如果再有改動，請保留新內容，跟 CHANGES.md 核對原檔雜湊，逐項合併差異。唔好用 GitHub 根目錄嘅舊 app 覆蓋。
2. 保留現有資料、跨 bot Actions、座位、門事件同 quota 空值。只喺完成 0010 後經平台 migration 加 0011 同 journal 記錄。如已有其他 0011，先順延編號同 journal。新表 office_theme 同 office_visitors 獨立。唔好直接讀寫 app.db、重播舊 migration 或匯入 seed。seed.sql 只供空白離線測試，時間用匯入時刻，其他九個場景只有摘要。
3. 用 Muse builder 預覽同驗收。唔好手改 .space-build。若有問題，先轉返上個 app 版本，新增表可以留低，毋須刪資料。確認後先按擁有人指示發佈。

## 點樣快改同分工

- 改血條低、中、高色同介面重點色，直接入「選單 → 設定」預覽，再按「套用至全辦公室」。亦可用 readTheme、saveTheme，傳齊 low、mid、high、accent 四個 #RRGGBB 值。分界係 20 同 50。唔使改源碼、重載場景或重新發佈。其他頁面每 60 秒重查。最後寫入生效，未限制管理員，適合可信成員使用。
- Bot A 負責 client/src/office/dashboard.js、responsive.css、markup.ts。Bot B 負責 camera.js、wardrobe.js、autoRig.js、guests.js 同模型。Bot C 負責 server/src/extensions.ts、schema.ts、drizzle 同 client/src/useOfficeExtras.ts。
- 三方先記低基線、負責檔案、輸入輸出同驗收條件，分開出 patch。scene.ts、App.tsx、actions.ts 只由一位整合者合併，發佈前重新讀取最新版本。平台同一 Space 寫入限制仍然適用。原有場景主檔仍然大，新增功能盡量放獨立模組。
- 保留 Muse SDK 作傳輸。其他 bot 如 Grok 或 Hermes 要由獲授權嘅 Muse 端接駁，映射到現有 Actions。訪客可以用 visitOffice 傳 id、key（兩個獨立 UUID）、name、color、x、z、leave。listVisitors 唔會回傳 key。唔好將訪客名當作 bot 權限。未提供外部帳號登入或直接連線服務。

## 玩家同模型

「設定 → 臨時訪客」輸入名同顏色，加入後收起選單，輕點地面移動。任何可以進入呢個 Space 同使用 Actions 嘅玩家都可以加入。簡化角色每 15 秒同步，45 秒無更新就過期，顯示最近 32 位。未有自動尋路、永久帳戶或訪客 GLB 同步。

「模型」先揀角色，再揀造型、改角色名或造型名。ceo、coo、vivy（CCO）嘅身份同指令保持不變。選擇只存目前瀏覽器 localStorage 嘅 office.leo.wardrobe.v2。造型名由同機三個角色共用。

| 造型 | 骨架同材質處理 |
|---|---|
| CEO / COO | 保留上游內嵌模型，各 21 關節、4 段動畫 |
| Vivy | 下載目錄 vivy.glb 同上游原件吻合，沿用 tex-v15 嘅 1024 JPEG 版、原有快取同 getVivyGlbChunk |
| Vivy 1 | 獨立 vivy1.glb，保留幾何、UV，三張 4096 PNG 轉 1024 JPEG。兩款 Vivy 都用 v47 嘅 19 骨運行時動作 |
| 舊版 COO / VRoid | 額外保留嘅舊造型，前者無原生蒙皮，後者 107 關節、4 段動畫。兩者都唔係 Vivy |

額外造型由 getOfficeLook 按需傳送 server/src/assets/*-look.ts 入面嘅 gzip/base64。要加永久選項，先用模型頁試檔，再加同格式資產、extensions.ts 嘅白名單同 wardrobe.js 名稱，按需要喺 scene.ts 指定動作。保留清晰原檔喺發佈包外。

本機 GLB/VRM 預覽上限 80 MB，請用自帶貼圖嘅可信檔。自動綁骨只適用於部分無骨 T 字人形，按比例估算 17 骨同權重。已有骨架、動畫或 morph 會保留，唔合適就維持靜態。唔會寫回原檔或自動上傳。請檢查腋下、裙擺、頭髮、坐低同揮手，必要時手調蒙皮。

## 驗收

- 離線跑過 27 個 scripts/check-*.mjs。部分上游字串斷言已配合 v47 動作迴圈、座姿分支同新模組更新，見 CHANGES.md。重跑 check-vivy-glb-load.mjs 需將原版 4096 vivy.glb 放喺 backups/vivy-original-4096.glb，原件唔入 ZIP。check-input-rig.mjs 可傳 Three.js 模組路徑。python3 scripts/check-migration.py 只用記憶體 SQLite，核對 0011 重跑兩次後原有四張表資料。
- 離線模擬 DOM 同渲染器，用 Three.js GLTFLoader 切換三個角色各六款造型。未做真機畫面、真實貼圖解碼、Muse build 或多人連線驗收。
- 預覽請試手機直橫、平板同桌面。單指轉、雙指平移或縮放，抬指唔應跳動。俯視拖移、建造拖物件、桌面滑鼠同點地要分開試。檢查長名、天氣、下方角色列同選單。
- 開兩個 session 試加入、移動、離開、過期、同步配色。再試三角色換裝、改名重開、入座、開門、quota 無資料。尤其檢查 Actions 大檔回應限制、模型切換後貼圖同手機記憶體。確認原場景同任務無變。

## 室內控制同白模修訂 R2

用呢份取代上一份 Leo 包。建造模式輕點選取，拖未選中嘅家具或者地板轉視角，已選家具可以拖動。已選地板仍然可以轉鏡頭，電腦 Alt 拖動先搬地板。雙指優先控制鏡頭。驗收時請特別試室內地板、傢俬密集位置、雙指縮放同放手後有冇誤選。

baseMaps.js 會喺安裝模型之前檢查四款主要 GLB 嘅主色圖，白色或遺失時從 bufferView 重新解碼，保留 RGBA 資料作 WebGL 上傳。仍然空白就報錯，換裝失敗時保留前一個模型。舊版 COO 原檔只有材質色。新增 check-base-maps.mjs 同 check-input-rig.mjs 一樣可傳 Three.js 模組路徑。已離線驗證四款內嵌圖顏色同模擬補載，仍需在 Muse 實測 GPU 渲染及切換分頁後嘅畫面。

如用 Git patch，喺 6115748 repo 根目錄執行 git apply --check 3D-Office-Leo-R2.patch，通過後 git apply 3D-Office-Leo-R2.patch。只更新 live-current/。如改用 ZIP，直接以 ZIP 根目錄當成 live-current/，毋須再套 patch。
