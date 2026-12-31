# 地板/牆款式入目錄逐卡揀 + 刪舊 kind（待入 Live）

Leo 2026-12-31：唔係揀咗地板/牆先喺選取面板換款；所有款式放入
建造目錄逐張卡揀。舊地板同牆 Del 換新款：目錄刪舊 kind/card，
只留新統一 model 各款卡，舊場景遷移唔爛。
基準：PR14+15 入 Live 後版本。Patch 對該基準產生，未 build、
未入 Live、真機未驗。

## Root Cause & Fix

- 舊做法：目錄有通用「牆/地板」卡加舊 per-style kind 卡
  （wall_cream_panel、floor_oak 等 15 個），揀咗件先喺選取面板
  有款式掣換貼圖——入口錯位，Leo 明確唔要。
- 新做法：`bmCatalogEntries()` 由 WALL_STYLES/FLOOR_STYLES
  registry 逐款出卡（木條牆/奶白牆/薄荷玻璃牆 3 張入結構，
  橡木…素面 11 張入地板），撳卡 ghost 直接帶該款貼圖，
  確認放置 item = 統一 kind（wall/floor）+ style。縮圖逐款
  render（cache key `wall:wood_slat` 等），最近/常用/搜尋/
  鍵盤瀏覽全部跟卡 key。新款註冊一行即自動有卡，唔改目錄 code。
- 選取面板款式掣（bmStyleRow）成段刪除；已放嘅件唔再面板換款，
  要換款就刪咗喺目錄揀新款卡再放（Leo 定案）。
- 舊 kind 全刪：doorwall/glasswall/wall_cream_panel/
  wall_glass_mint/wall_wood_slat + floor_oak…floor_carpet 共 15 個，
  由 client BM_KINDS（74→59）、BM_NONSOLID/BM_FLOOR_KIND/BM_FINE/
  BM_FLOOR_REQ、server kind enum、BM_CATALOG、BM_CATALOG_SIZE
  同步刪除。統一 wall/floor kind 保留做唯一 model。
- 舊場景遷移唔爛，兩層：
  - Server `migrateLegacyKinds` 喺 `parseLayoutData` 每次讀取
    先遷移後驗證：floor_*→floor+style、wall_*/glasswall→
    wall+style、doorwall→wall+cream_panel+門附件（中心門洞），
    對應門葉補 wallId/attachId/doorStyle。id/位置/尺寸/rot
    全部保留，下次儲存只寫新 kind。
  - Client `bmMigrateLegacyItems` 喺場景套用時再遷移一次
    （payload 已遷移就 no-op），label 同步做款式名。
- 門規則跟新模型：server 門 host 判定改為 wallId 指向嘅牆
  有對應 door 附件（唔再門框牆同中心）；routeWalkable 碰撞
  改為牆身減門洞段（多門附件都得）；overlap 例外只認 wallId。

## 取捨/未做

- 歷史一次性 server action（courtyard 修復等）入面仲有
  doorwall/glasswall 字面量：嗰啲係已執行、guarded 嘅一次性
  修復，現行場景 no-op；若喺舊場景重跑會俾 build rules 拒絕，
  唔會寫返舊 kind 入去——安全方向，唔喺今批重寫歷史 action。
- doorAttach.js/floorSystem.js 嘅 legacy 對照表保留，嗰個係
  遷移層，唔係目錄 kind。
- 已放件換款要刪+重放，冇面板捷徑（跟 Leo 定案）。

## Deterministic Guardrail

- 新 `scripts/check-catalog-style-cards.mjs`（patch 內）：真跑
  `bmCatalogEntries`/`bmMigrateLegacyItems`——逐款一卡、無通用
  卡、舊 kind client/server 全刪、無面板換款、放置帶 style、
  新款自動出卡、舊場景遷移 id/位置保留、doorwall 變牆+附件+
  門葉綁定。未 patch 基準跑會 fail（函數唔存在）。
- `check-catalog-consistency.mjs` EXPECTED_KINDS 同步 59 kind。

## Verification Proof

- `node scripts/check-catalog-style-cards.mjs`：25 PASS。
- `node scripts/check-catalog-consistency.mjs`：全 ok
  （59 kinds、sizes/enum/catalog/builders 一致）。
- Patch 對基準 fresh copy dry-run + apply clean、逐檔一致；
  scene.ts/actions.ts bun build（external）語法 OK。
- 真機未驗：入 Live 後 Leo 開建造目錄睇牆 3 卡/地板 11 卡、
  逐卡放、舊場景開唔開得返、門照穿，先算確認。

檔案：catalog-style-cards.patch（catalog.ts + scene.ts +
server/src/actions.ts + scripts/check-catalog-consistency.mjs +
新 scripts/check-catalog-style-cards.mjs）、
check-catalog-style-cards.mjs（同 patch 內一致）。
