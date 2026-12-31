# 家具互動 + 櫈工位自訂（待入 Live，Leo 2026-12-31 批「做，唔入 Live 住」）

設計：同目錄 `DESIGN.md`。Leo 未拍板三問用預設：**三個角色掣全出**、
**梳化/長凳歸屬成張**、**燈/門手動開關做埋**（見下 deferral 例外）。

## Root cause
- 工位 owner 硬編碼喺 `seats.ts`（exist id + label regex + 鄰近繼承），玩家冇介面改，
  改 label 都會俾鄰近繼承蓋過。
- 非建造模式撳家具冇反應；可互動 kind 同自主行為路徑一早有，缺玩家觸發入口。
- Server `layoutItemSchema` 係 zod object：唔加欄嘅話 `seatOwner` 會俾 zod strip 走，
  存完 refresh 就唔見——所以 client/server 必須同批入，唔可以只入一邊。

## Fix（furniture-interaction.patch，5 files，+992/−23）
- `client/src/office/seats.ts`：item 加 `seatOwner: 'ceo'|'coo'|'vivy'|'public'`
  （冇欄 = 未設定，舊場景零 migration）。優先序 玩家設定 > label/exist 推斷 > 鄰近繼承；
  `public` 明確公共，連私人專區 label 都覆寫。`assignSeatOwner` 一人一主櫈：
  揀新櫈，舊主櫈（推斷或已設定）自動變 `public`，枱唔郁（deskSpot 優先坐櫈）；
  梳化/長凳成張計。坐緊嘅人唔使即刻起身，下次規劃跟新規則，卡上有提示。
- `client/src/office/furniture-interaction.ts`（新，純邏輯）：kind→互動組別
  （坐/做嘢/用/睇/廁所/燈/門）、叫人資格同灰掣原因（專屬/專區/有人坐緊/女廁男廁）、
  燈手動 override 狀態機、門手動 toggle。冇 Three/DOM import，可 deterministic 驗。
- `client/src/office/scene.ts`：
  - 非建造短撳（重用現有 11px/600ms drag gate，拖鏡唔誤觸兼關卡）→ `bmPick` raycast
    家具 → footprint 高亮 + 底部卡（名 + owner 徽章，掣 ≥44px，貼底唔遮中心）。
    撳多次同一件/撳空白/撳角色/入建造模式 → 關卡；空白照舊 placeGuest。
  - 叫人：CEO/COO/Vivy 三掣全出、最近優先排序、唔得嘅灰咗寫原因；經現有
    `executeCharCommand(who,'use-item',…,targetItemId)` 同一條 reserve→行→坐/用→arrive
    路徑，唔寫第二套。枱/工作枱坐鄰近櫈打字，冇櫈企枱邊；到達 emoji 只跟真事件。
    角色會留喺嗰件家具（command hold 語意，同 desk/meeting 指令一致），
    撳 routine/其他指令先走。**只喺撳嗰頁生效**（同 seat lock 一樣 per-page；
    server command 表冇 targetItem 欄，snapshot 冇 schema 可加 column，唔喺今批）。
  - 櫈卡「工位歸屬」行 [CEO][COO][Vivy][公共]，建造模式選中面板同一行。
    非建造改歸屬即時 `bmSave` 存 server（refresh 保留）；建造模式照舊 mark dirty，
    套用場景先存。有未儲存變更時唔會偷偷全存，卡/toast 講明。複製櫈唔繼承歸屬。
  - 燈：`lamp`/`pendant_light` fixture 綁 `itemId`，手動開/關覆寫日夜自動，
    下一個日夜切換（auto level 過 0.5）自動回復；撳返去 auto 狀態即清 override。
    PointLight pool 改用每盞 effective level，著嘅燈優先攞 pool。
  - 門：手動開 hold 5 秒自動閂（揀冇家具擋嘅 swing 邊），手動閂清 hold；
    `updateDoors` 嘅 doorway 有人唔閂、arc 有人 pause/step-aside 安全邏輯不變，
    角色穿越唔受影響。搬門會清 stale manual hold。
- `server/src/actions.ts`：`layoutItemSchema` 加 `seatOwner` enum optional；
  build rules 加：一人最多一張主櫈（櫈類計）、非櫈/梳化/枱 kind 唔准 set seatOwner。
  `sameItem` 故意唔比 seatOwner——grandfathered 件（設計重疊等）淨改歸屬都要存得。
- `scripts/check-furniture-interaction.mjs`（新）：44 項，見下。

## Deferral（講明，唔係漏做）
- `nook_lamp` 蘑菇枱燈冇得撳開關：佢係 InstancedMesh GLB、冇 register lamp fixture，
  toggle 會冇反應，所以唔出卡。要做要先俾佢 per-item fixture anchor，另批。
- 內置（exist）燈具未綁 itemId：撳到嗰件 exist 家具開卡都 toggle 唔到嗰盞燈。
  建造目錄放嘅 `lamp`/`pendant_light` 先係今批範圍。
- 叫人去用只喺本頁（見上）；要全頁同步要 server command 加 targetItem 欄 + migration。

## 入 Live 前 rebase check（重要）
Patch 對 `live-sync-20261231/live-current` snapshot 驗證 clean apply；**Live 其後有
chair-facing / wall build v67，入之前必須核對**以下位置有冇俾 v67 改過，改過就 rebase
嗰幾 hunk，唔好 force：
- `scene.ts`：imports、`lampFixtures` 段、`bmRenderSel` 選中面板、`bmSelAction` 複製、
  `bmSetOpen` 開頭、`usableSpots`/`deskSpot`、`executeCharCommand`、`commandArrive`、
  非建造 pointerup handler、door `updateDoors` 兩處 auto-close、`lamp`/`pendant_light` builder。
- `seats.ts`：`SeatItemLike`、`seatOwnerOf`、`canSitOn`。
- `server/src/actions.ts`：`layoutItemSchema`、`sameItem`、`buildRuleViolations` 開頭。
已驗證同 `build-camera-preserve.patch`、`character-behaviour.patch` 兩個次序都 clean apply
（對 snapshot）；v67 之後要再驗一次三批一齊。

## Verification（2026-12-31，/tmp copy，snapshot 原檔冇郁）
- Fresh copy snapshot → `git apply --check` + apply clean；apply 後同工作 copy 逐檔 identical。
- `bun scripts/check-furniture-interaction.mjs`：**44 PASS / 0 FAIL**——玩家設定優先、
  public 覆寫推斷/鄰近/專區、舊場景相容、invalid 值忽略、一人一主櫈 demote（推斷+已設定）、
  專屬/有人坐/梳化剩位/男女廁灰掣原因、燈 override 過日夜切換、門 hold 5 秒、
  server 真跑 `buildRuleViolations`（一張主櫈存得、兩張 reject、牆 set seatOwner reject）、
  `bmSavePayload` 帶 seatOwner、scene wiring contracts。
- 既有 check：`check-pointer-routing` **83 pass**（不變）；
  `check-seat-system` 純邏輯 19 PASS 後因 snapshot 缺 `markup.ts`/`office.css` 中斷——
  **patch 前 baseline 同樣**，唔係今批整爛；`check-catalog-consistency`、
  `check-save-merged-defaults`、`check-save-dirty-state`、`check-glb-chair-workstation`
  同樣因 snapshot 係 partial（缺 palette/markup/css/glb）跑唔到，baseline 已記，
  入 Live tree 後要連同新 check 一齊跑一次。
- 四個改動 TS 檔 bun transpiler parse ok。冇 deploy、冇 build Live、冇入 Live。

## 未驗（Leo refresh 先係決定測試）
真機（desktop/tablet/mobile）全部未驗：撳櫈出卡準唔準、改歸屬→refresh 保留、
叫人坐公共櫈、專屬櫈別人灰掣、拖鏡唔誤觸、手機卡貼底掣夠大、
日頭手動開燈/夜晚手動關燈、門手動開 5 秒自動閂兼唔阻角色穿越。
入 Live 後 Leo 逐項 refresh 驗；邊項唔啱講返邊項，唔好當已驗。
