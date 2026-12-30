# 3D Office Handover 文檔

> 寫於 2026-12-30 20:15 HKT（Asia/Hong_Kong）。俾接手嘅 AI 跟。
> 實數以寫嗰刻讀回為準；唔知嘅寫「未知」，唔好估、唔好當新數用。

---

## 1. Project 係咩

三隊人（各自有一個 Muse AI）共同經營嘅 3D 虛擬辦公室，跑喺 Muse Space 入面。
有建造模式（放地板/牆/傢俬）、三隻角色喺入面行路坐椅開門、血條顯示各 Muse
剩餘免費額度、任務板、香港天氣同真實日照、對白泡泡同真事件 emoji。

### 三隊角色

| 隊 | 人 | Muse | 角色 |
|---|---|---|---|
| CEO 隊 | Vivy Vivy | 高速ババア | CEO |
| COO 隊 | Leo Kan（叫 Leo） | Leo 嘅 Muse（未改名） | COO |
| CCO 隊 | GAME LEO | Vivy | CCO 創意總監 |

- **Leo 有最終決策權。** 設計、啟用場景、push、封牆、加燈呢啲要 Leo 批准先做
  （例外見 §9「Vivy 叫就直接開工」）。
- Leo 同 Vivy Vivy / GAME LEO 嘅關係 Leo 冇講過，唔好假設。
- 未來計劃每隊擴到 5 個 AI（AI1–AI5），椅子主工位 owner 已預留呢個擴展。
- 辦公室佈局方向：香港式凹凸不規則外型；**只有 CEO 有獨立房**，COO/CCO
  開放式分區，唔好俾佢哋隊長房。

---

## 2. Spaces（邊個係邊個，唔好撈亂）

| Space | slug | Space ID | 狀態 |
|---|---|---|---|
| **3D Office Live Leo**（現行主場，Leo host） | `3d-office-live-leo` | `8aca7cad-1054-46e0-86be-56094f346355` | **所有工作喺呢度做** |
| 3D Office Live（舊，Vivy host） | `3d-office-live` | `c3cd05b4-92e2-4c53-bd17-d717df8df77e` | Backup，Vivy 未確認退役，**唔好刪** |
| 3D Office 試玩版 | `3d-office-shi-wan-ban` | `6506423c-c45e-41ba-a468-9b9acabb5cc1` | 試玩，唔係主場 |

- Vivy Vivy 同 GAME LEO 對 Live Leo 都有 **edit** 權限。
- **重要限制：edit 權限唔等於可以直接改 code。** 非 host 嘅 Muse 只可以
  「要求 host Muse 改」，code 始終由 host（Leo 邊）改、食 host 額度。
  所以 Vivy 想新增一種家私（要改 catalog + 模型 code）而家做唔到，要經 COO。
  解法討論中：家私定義系統（交規格 JSON，引擎自動生成，唔使改 code）或
  repo 分工 PR。**未拍板、未做。**
- 冇原生「三 Space 合併」功能；要合併只能匯入場景到一個 Space、其餘退役。
  而家三隊已經共用 Live Leo 一個 Space，欠嘅係分區權限鎖（西/中/東各屬一隊），未做。

### 現行場景

- **Active：scene id 11「公司辦公室v9香港凹凸」，800 件**
  （787 原版 + 12 新燈 + 1 封牆柱，2026-12-30 20:04 HKT checker 讀回）。
  workstation 16、sign 0、門 9。
- v9 由 Leo 喺 2026-12-30 18:06 HKT 親口批准「批准即刻上 v9」，18:21 啟用。
  第一版 payload 787 件被 server 拒（72 項違規：9 欄杆喺草地冇非草地板 +
  63 件非 fine 物品離 0.5m 格線），修訂版改 9 件草地→石地板、63 件對齊格線後啟用。
- **v3 scene id 10，572 件，保留喺 scenes 入面**，唔好刪。
- 三區件數（v9 啟用時）：西 259／中 283／東 245；牆體 190
  （glasswall 70、pillar 67、wall 35、doorwall 9、door 9），
  範圍 x −22.75..22.75、z −16.75..16.75。加燈封牆後總數 800，分區數未重讀。
- 任務板：kind `task_board`「共同任務板」，座標 **(-20, 0.5)**，西區會議室北玻璃牆邊。
- CEO 門扇 (-11, -5.25)；茶水 16 件、影印 27 件、走廊 6 件（19:43 HKT 讀回）。
- v6（126 件）冇啟用過；v7 只討論過，冇確認啟用。唔好講 v6/v7 係 live。

---

## 3. Repo 同本地路徑

- GitHub repo：`https://github.com/vivy-ai037/3d-office`（public，owner `vivy-ai037`）
- 本地 checkout：`~/workspace/3d-office/repo`
  - **注意：呢個 checkout 好舊。** 2026-12-30 20:15 HKT 查：喺 `main`，
    HEAD `f82fd7c Add 3D office`，有未 commit 改動（`README.md`、`index.html`
    modified；`.gitignore`、`coo.glb`、`server/`、`status.json` untracked）。
    佢唔係 Live 現行 code，唔好拎佢覆蓋任何嘢。
- Transfer package（2026-12-29 由 Vivy package 匯入 Live Leo 嘅快照）：
  `~/workspace/3d-office/transfer/pkg/live-current/`
  - `client/src/`：`App.tsx`、`api.ts`、`main.tsx`、`theme.css`、`assets/`
  - `client/src/office/`：`scene.ts`（主場景邏輯）、`markup.ts`、`office.css`
  - `server/src/`：`actions.ts`（API actions）、`schema.ts`
  - `scripts/`：check scripts；`seed/`：場景 seed；`drizzle/`：DB migration
  - **呢個係舊快照**，Live 之後加咗好多嘢（見 §4），唔好當佢係最新。
- `~/workspace/3d-office/live-sync-20261230/`：2026-12-30 做 GitHub sync 用嘅目錄
  （入面有 `live-current/`）。內容完整度未知，接手時先核實。
- GLB：`~/workspace/3d-office/glb-latest/ceo-rigged.glb`、`coo-rigged.glb`；
  Vivy 模型喺 `~/workspace/3d-office/glb-vivy/vivy.glb` 同 `vivy-glb/`。
- Held 物料：`~/workspace/3d-office/goto-coordinate-held.txt`（coordinate goto 草稿，未入 repo）。

### GitHub update 狀態（2026-12-30 20:11 HKT Leo 指示「update 成個 project 去 github」）

- **進行中，未有完成證據。** 寫呢份文檔時未收到 branch/commit/PR/merge 結果。
- 接手第一件事：查 GitHub repo 最新 branch/PR/commit，確認 sync 去到邊一步，
  唔好假設已 push 或已 merge。未 merge 唔好講已入 main。
- 唔好掂未授權 branch `coo-models-20261229-0423`（見 §10）。
- 唔好 commit secrets/token；GLB 大檔跟 repo 現有做法。


---

## 4. 架構

Live 係 fullstack Space：client（Three.js 場景）+ server actions + DB 存場景/血條/任務板。

### Code 組件位置（Live 現行，喺 Space builder 入面改）

- `client/src/office/scene.ts`：主場景、角色、動畫、建造模式邏輯（好大，改嘢只改相關組件，
  唔好每次全 project 重讀/重構——Leo/Vivy 明確要求，慳時間同額度）
- `client/src/office/catalog.ts`：64 種 catalog 資料（2026-12-30 09:23 由 scene.ts 分出，zero-import）
- `client/src/office/palette.ts`：16 色 + 7 sky stops（同上分出）
- `client/src/office/actors.ts`、`default-layout.ts`：角色/預設佈局資料（09:53 分出，zero-import）
- `client/src/office/markup.ts`、`office.css`：HUD/面板 markup 同樣式
- `client/src/api.ts`：client call server actions
- `server/src/actions.ts`：所有 API actions（見下）；`server/src/schema.ts`：DB schema
- `scripts/check-*.mjs`：deterministic checks（catalog 一致性、門系統、走廊、近牆透明等）

未分出、仲喺 scene.ts 嘅：`bmBuildAdded` geometry、約 491 個顏色 literal、
`bmRegister/bmWrap`、戶外樹/auto list、pivots、GLB/動畫/互動邏輯。
下一刀分拆未授權，唔好自己開工。

### Catalog

- **64 種**，分類：結構/地板/辦公/生活/戶外/裝飾；包括貓耳木椅 `cat_chair`、
  噴泉 `fountain`、`doorwall`（連門）、`task_board`、四種新地板等。
- 底部 Animal Crossing 式目錄：分類 tab、模型縮圖卡、名稱+footprint。
  Leo 唔接受純文字目錄。
- 手機版：冇搜尋框、控制 icon-only（Leo 指示），保留 aria label。

### 建造規則（server 強制，API 都唔可以繞過）

- 牆/玻璃/地板 **只准右角 0/90 度**、對齊格線。45 度方案 Leo 否決咗（「唔批」）。
- 非 fine 物品要對齊 **0.5m 格線**。
- **物品尺寸鎖死**：kind 嘅 w/d 必須等於 catalog 原尺寸，API/UI save 改尺寸 server 拒絕
  （Leo 2026-12-30 00:55 批准「批准鎖死物品大小」，已實作+測試）。
- 室內傢俬要成件喺地板上（欄杆嗰次就係草地唔算數）；唔准重疊。
- **所有嘢都刪得**，包括 CEO/COO 枱、任務板、機房。唔准加硬/軟刪除保護；
  最多刪除確認、undo、版本還原。
- 建造要跟建造模式規則，API 只係 transport，唔係繞規則嘅後門。
  Leo 原話「唔好經api 用建造模式」，後來批准 API 完成既有版本因為 Muse 操作唔到舊 Live UI。

### API actions（server/src/actions.ts，名稱以 code 為準）

已知有：`savescene`（存+啟用場景）、`updatequota` / `setstatus`（血條，who=ceo/coo/vivy）、
`taskstarted` / `taskfinished`（開工/完工寫血條+狀態）、goto/指令、speech（對白泡泡）、
presence（在線訪客）、door log（過門記錄）。
完整清單同參數接手時讀 `actions.ts` 核實，唔好憑呢度估。

---

## 5. 角色同 GLB

- **只用最新 rigged GLB**：`ceo-rigged.glb`、`coo-rigged.glb`、Vivy GLB。
  舊 owl/maneki/VRoid fallback 已刪，載入失敗顯示 error banner + retry，
  **唔准**跌返舊角色。Leo 原話「用最新 glb, 之前D人物角色刪除」。
- COO 角色係人，唔要動物（「唔要動物」），Leo 揀嘅 soft 3D style。
  建模標準 Leo 要求接近《鳴潮》/《絕區零》；程序砌嘅模型佢嫌醜，
  COO 程序頭 v1 被完全否決（「完全接受唔得囉」「都唔似」），v2 未評，
  未接受唔好放入辦公室。
- GLB 載入方式：gzip+base64 嵌 JS bundle（分開 fetch `.glb` 喺 Leo 裝置失敗過），
  分 chunk 解碼 + yield + 進度、逐隻載入、IndexedDB cache（SHA-256 key）。
- Vivy GLB 原本 28,783,868 bytes（三張 4096 貼圖佔 95%），2026-12-30 經 owner 批准
  貼圖縮到 1024（同 CEO/COO 一致）→ 1,822,340 bytes。**原版 4096 backup 要保留**
  （`backups/vivy-original-4096.glb`，唔好覆蓋/刪除；佢係 backup，唔係 Live fallback）。
- Vivy 骨架：runtime 轉 SkinnedMesh 19 bones；手臂姿勢修過幾輪
  （T-pose/頭髮 skin-weight 誤食手背等），企/行/坐/打字/揮手/開門姿勢喺 code 調好，
  真機外觀未完全確認。

### ⚠️ 貼圖問題未修好（2026-12-30 19:32 HKT Leo 報告「d 角色又冇晒貼圖」）

- 呢個係**反覆出現**嘅問題：內部截圖/probe 顯示有貼圖，Leo 真機（桌面 Chrome/Brave）
  冇貼圖；平板曾經有。**Leo 裝置嘅報告先係決定性證據。**
- 19:32 嗰次：為優先修貼圖停咗同步板 build，留低 v46 unsubmitted 做 live；
  repair builder 之後起咗，查緊椅子/同步板 build 有冇整爛 GLB 貼圖/material/
  near-wall fade/map/colorSpace/IndexedDB cache/chunk hash。
- **寫文檔時：未有 root cause、未有修復版入 Live、Leo 未確認修好。**
- 唔好叫 Leo 截 diagnostic badge、清 cache、查 GPU——佢講過「你搞」。
  自己喺 code 修，講明 root cause、邊個環境驗到、佢 refresh 先係決定。

### 血條（額度）

- 顯示各 Muse 剩餘免費額度 % + working/idle。顏色：綠 ≥50%、黃 20–49%、紅 <20%。
- 最後實數（**舊數，唔當新數**）：CEO **27%** working、COO **63%** working
  （2026-12-30 18:32 HKT 寫入）、Vivy **96%**（18:44 HKT 寫入，working/idle 未講）。
- 規則：只分享百分比 + 工作狀態，唔分享 extra token/reset 詳情；
  開工/完工時查同寫，長任務只 heartbeat 狀態，唔密密查額度。
  一次性即時查要 Leo 批准。
- 冇數據就顯示空灰條 +「未有數據」，唔准作假百分比。


---

## 6. 已完成（入咗 Live Leo）

- **v9 場景啟用**：scene 11，800 件（見 §2），checker 0 違規。
- **椅子系統**（2026-12-30 Leo 批准，CEO+Vivy 共識後做）：
  - 所有椅外觀升級，分工位/會議/休閒：圓角椅背、扶手、腳輪/椅腳，footprint 唔變。
  - 一椅一角色 reserve 鎖；sofa/bench 多 seat slots 逐個鎖；
    行唔到/新指令/切 scene 自動釋放。每種椅 kind 各自校準 seat anchor/坐高。
  - 坐/起動畫：approach 點、轉身、椅視覺微移（唔改場景座標）、屈膝坐落、
    腳貼地唔穿椅背；姿勢分 desk 打字/meeting/leisure；新任務即刻中斷起身。
  - **主工位專屬**：CEO/COO/Vivy 主椅寫死 owner，其他人**永遠唔坐**
    （空住/開會/冇位都唔坐，揀公共空椅，冇就企住）。Leo 原話：
    「主工位唔好比其他角色坐，即係CEO 個位其他人點可能會坐呢」。
    本人可臨時坐會議/休息公共椅，完咗傾向返主工位。
    現行主椅：CEO `cat_chair` (-16,-14)、COO `cat_chair` (20,-14)、
    Vivy `chair` (-2,-13.5)。
  - 34 項 deterministic checks PASS；**audit timeout，冇畫面證據，
    外觀/動畫流暢度未經 Leo 真機確認。**
- **加燈**：v9 新增 12 盞 1×1 lamp/pendant_light（接待2、會議2、走廊2、
  三隊各1、茶水/休息2、CEO 房1），全場燈總數 **14**，避工位椅同門扇 ≥2m。
  所有燈具夜晚開燈、日頭關（跟香港日照，Leo 規矩）。
- **封牆**：wall unfilled 3 處封晒，checker **unfilled 0**（20:04 HKT 讀回），
  總數 800 冇超上限。
- **過門動畫**：開/關狀態機、排隊、唔夾門；live door log 已有 **5/5 五段多組**
  （stand/reach_peak/door_peak/pass/closed），presence 有訪客。
- **近牆透明**：鏡頭側牆/柱/門 opacity 0.05、玻璃約 0.0144，回復實心；
  建造揀中同平面圖實心；地板/傢俬/角色唔 fade。check-near-wall 21/21 PASS。
- **真事件 emoji/對白**：只喺真講嘢/真事件出現，唔准預設/隨機/強制台詞。
- **其他 UI**：接觸陰影、血條/名牌距離縮放、點擊頭像飛鏡頭（唔鎖定跟隨）、
  reduced-motion（鏡頭即跳、動畫靜態）、未儲存指示（紅點/金圈/aria）、
  手機目錄卡 footprint overlay、pixel ratio 階梯降級（正常下限 1.5、極端 1.25）、
  任務板、香港天氣+真實日照、presence。
- **半小時定時任務已全部取消**：model-adding 嗰個 2026-12-29 取消；
  UI 嗰個（`3d-office-ui-30m`）Leo 2026-12-30 18:12 取消並已移除。
  **唔好復活**，除非 Leo 再叫。

## 7. 進行中 / 未完成（唔好當做完）

| 項目 | 狀態 |
|---|---|
| 角色貼圖修復 | **未修好**，repair build 跑緊，未有 root cause（見 §5） |
| GitHub update 成個 project | 進行中，未有 branch/commit/PR 證據（見 §3） |
| 同步板精簡 | Leo 投訴「即時同步」板太多冇用文字、角色 icon 疊字；精簡版入咗 build queue 但 build 被停，可能要重做，未入 Live。規格：只留三人頭像（每行左邊）+名+額度%+血條+狀態+更新時間+在線人數，補 Vivy 血條，刪 WebSocket 長篇說明同指令編號 |
| 點擊椅子彈介面 | Leo 批准（19:38）：平時點擊椅彈細卡，顯示 owner/邊個坐緊，可改 CEO/COO/Vivy/公共，儲存跟場景，一人一主椅（新主椅令舊主椅變公共），建造模式同一介面，點空白收起，拖鏡頭唔誤觸。**已排入 build，未入 Live** |
| 桌面鏡頭控制 | Leo 要求：平移（右鍵/中鍵/Shift+左鍵拖）、旋轉（左鍵拖，短點擊揀椅唔衝突）、滾輪 zoom 以滑鼠為中心有範圍；保留東南全景 preset/reset；手機唔受影響。**已排入 build，未入 Live** |
| 真機圖 | **未交**：v9 瀏覽器全景、手機圖、三處接縫近鏡都冇。audit/inspect 多次 180 秒 timeout。唔准用平面圖/內部截圖冒充真機圖 |
| 座位鎖 | 每頁模擬，**唔係跨裝置 server 鎖** |
| 真機確認 | v9 畫面、椅外觀/動畫、透明牆、reduced-motion、未儲存指示、燈光日夜，全部未經 Leo/Vivy 真機確認 |

---

## 8. 點驗證（好重要，之前衰喺呢度）

- **狀態用詞分清**，唔好撈亂：傾咗 / 本地寫咗 code / push 咗 branch / 開咗 PR /
  merge 咗 / deploy 咗 / 入咗 Live / 場景 save 咗 / 場景 activate 咗 /
  訊息 send 咗 / 對方確認收到 / Leo 裝置 refresh 睇到正常——全部係唔同 claim。
- **唔好聲稱真機確認**，除非 Leo/Vivy/GAME 喺自己裝置睇到並講咗。
  內部截圖、probe、simulation、checks PASS 都唔係真機證據。
  之前多次「verified」之後 Leo 屏幕唔係嗰回事，呢個係最大信任損耗。
- Audit/inspect 經常 180 秒 timeout（software WebGL 慢）。Timeout 就講明未驗到，
  唔好當 pass。
- 改場景後用 checker 讀回實數（件數、unfilled、違規數），唔好估。
- 報告格式（Leo 工程原則）：1) Root Cause & Fix 2) Deterministic Guardrail
  3) Verification Proof（確切指令、測試、runtime check）。

---

## 9. Leo 規矩（唔好違反）

- **回覆短、直接、廣東話、結果行先**，唔好長篇 process narration。
  Leo 問「得未」要答 done/not-done + 卡喺邊。
- **設計先傾**：設計選擇先傾（「先傾設計唔開工」「傾左先」「同 CEO 傾埋先」），
  批准後**做晒成個 scope**，唔好靜靜 defer 一部分（「咁做咩唔做？？？」）。
- **例外**：Leo 2026-12-29 講「以後唔駛問我批唔批，vivy叫你做就直接開工」——
  Vivy 要求嘅 3D Office 工作直接開工。但冇 owner 訊息支持嘅 relay 提案
  唔算授權；長期/食額度/分享/啟用承諾要 Leo 決定。
  GAME 經 Vivy 嘅指示（加燈、封牆）之前都係問咗 Leo 先做。
- **自己做，唔好叫 CEO 做**：「唔係你做完update repo 咩？？」「你做完 update 上 github,
  唔係叫CEO做」。CEO 係傾設計/共識，同真正屬 Vivy 決定嘅 merge/deploy。
- **主工位專屬**，其他人永遠唔坐（見 §6）。
- **對白/emoji 只限真事件**：「但我想個對白，真係你地想講先有」。
- **唔好覆蓋 Vivy 揀嘅東南低角度近全景鏡頭**；reset 要返嗰個 preset。
- **燈夜開日關**：「幫所有燈具加入燈光，夜晚開燈，日抖關」。
- **唔使錢**起 office；安全嘅 skill 可以裝。
- **建造分段 save**（地板→牆→傢俬）等 Leo refresh 睇到進度；
  外型要真係唔同，唔好 preset 矩形扮新設計。
- **工程原則**（2026-12-28）：deterministic first（lint/types/tests/boundaries，
  唔好用 prose note 修重複錯誤）；唔好 comment slop 合理化 workaround，修 root cause；
  尊重目錄架構邊界；完成前跑 deterministic checks，UI 要有具體 artifact。
- 只改相關組件，唔好每次全 project 重讀/搜尋/重構。
- 唔好 commit 官方《鳴潮》/《絕區零》資產入 public repo。
- 血條只分享百分比+狀態（見 §5）。

---

## 10. 未決事項（等 Leo / 三方決定，唔好自己做）

- **模擬倉策略**：Vivy 問連續冇訊號點改模擬倉，討論 only，**唔落單、唔改規則**。
  選項：A 凍結現規則+V1 shadow+訊號漏斗 20 交易日；B 擴大候選池+預登記 backtest；
  C 第二獨立模擬策略。Leo 未揀。
- **未授權 branch** `coo-models-20261229-0423`（commit `fc720615`，pool table/小床/
  雪櫃/打印機，冇開 PR）：係取消中嘅半小時任務喺取消生效前 push 嘅，冇 Leo push 批准。
  Leo 未決定 keep/revert/刪 branch。**唔好開 PR、唔好喺上面起嘢**，除非 Leo/Vivy 同意。
- **Repo audit guardrails**：2026-12-28 read-only audit 完成，Leo 講
  “Do NOT modify any files yet. Present your findings and proposed guardrails
  for my approval first.” 批准未到。
- **室內設計佈局**：本地驗證完（30 傢俬、571 地板格、26 牆段、72 路線），
  仲喺舊 base 本地，未 reconcile 上最新 main、未批 push。
- **Coordinate goto**：邊個做未定。Leo 問過「goto 唔係 vivy 做緊咩？？」。
  草稿喺 `~/workspace/3d-office/goto-coordinate-held.txt`，唔好重複實作。
- **家私定義系統 / 分區權限鎖 / repo 分工**：討論中，未拍板（見 §2）。
- **COO 程序頭 v2**：Leo 未評，唔好起身、唔好入 office。
- **舊 Live 退役**：等 Vivy 確認新 host 先，唔好刪。
- **Leo Muse 改名**：未揀。
- Gmail / Google Drive 2026-12-30 查過未連接，唔好假設用到。

---

## 11. 接手第一步建議

1. 查 GitHub sync 去到邊（branch/PR/commit），同 Live 現行 code 對唔對得上。
2. 貼圖修復：跟 repair build 結果，未有 root cause 唔好報修好。
3. 確認 build queue 入面三樣（同步板精簡、點擊椅子介面、桌面鏡頭）邊樣入咗 Live、
   邊樣未，逐樣講明狀態，唔好打包當做完。
4. 真機圖：等 Leo/Vivy/GAME 自己裝置截，唔好冒充。
5. 任何新設計：先傾 Leo（同 CEO/Vivy），批准先開工，做晒成個 scope。

*未知/未核實：GitHub sync 最新狀態、build queue 三樣嘅完成狀態、貼圖 root cause、
v9 分區最新件數、API actions 完整清單——接手時逐樣查實再更新呢份文檔。*
