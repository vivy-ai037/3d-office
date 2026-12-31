# 家具互動 + 櫈工位自訂 — 設計（未入 Live）

Leo 2026-12-31 19:39：「好，仲有我想D家具係非建造模式點選時有互動」
前置：撳櫈彈介面揀 CEO/COO/Vivy/公共（已批方向）；
建造視角 patch 已備（pending-live/build-camera-preserve），同批入 Live。

## 現況（live-sync-20261231 snapshot 核實）
- 工位 owner 硬編碼：seats.ts MAIN_WORKSTATIONS 以 exist id（ceoDesk/leoDesk/vivyDesk）
  + label regex 認人；seatOwnerOf 再以「櫈鄰近已認領枱 ≤1.7m」繼承。
  玩家無介面改，改 label 都唔可靠（鄰近繼承會蓋過）。
- 非建造點選：只有角色 click（打招呼/跟隨）同 dock；家具撳落去冇反應。
  短撳判定已有（downPos/downTime + 6px drag threshold，拖鏡唔觸發），可重用。
- USABLE_KINDS 已列可互動家具（chair/sofa/desk/tv/fridge/piano…約 30 款），
  自主行為已識行去用；缺嘅係玩家觸發入口。

## 設計

### 1. 非建造模式撳家具 → 互動彈窗
- 短撳（唔拖鏡）命中家具 → 家具高亮描邊 + 底部小卡（唔遮畫面中心）：
  名稱（label 或 catalog 名）+ owner 徽章（如有）+ 動作掣。
- 動作按 kind 分組，全部重用現有自主行為路徑（行過去→坐/用），唔寫第二套：
  - 櫈/梳化/長凳/床：[叫 CEO 坐][COO][Vivy]（邊個得閒/最近優先排序，唔得坐嘅灰咗並寫原因：專屬/有人坐）
  - 枱/工作枱：[叫邊個去做嘢]（坐鄰近櫈打字；冇櫈就企喺枱邊）
  - 雪櫃/咖啡機/飲水機/販賣機：[叫邊個去用]（行去企、用嘅動作、真事件 emoji）
  - TV/白板/書櫃/鋼琴/魚缸/壁爐：[叫邊個去睇/彈]
  - 廁所相關：跟 gender routing（Vivy 女、其他男），唔啱嘅角色掣灰咗。
  - 燈：[開/關]（覆寫日夜自動，記住手動狀態至下一個日夜切換）
  - 門：[開/關]（手動開 5 秒自動閂，唔阻角色穿越邏輯）
- 撳空白/撳多次同一件/拖鏡 → 關卡。手機：卡貼底、掣 ≥44px。
- 唔做：拖移家具（建造模式先有）、隨機對白（真事件原則不變）。

### 2. 撳櫈自訂工位（同一張卡入面）
- 櫈卡多一行「工位歸屬」：[CEO][COO][Vivy][公共]，現值高亮。
- 規則：
  - 一人一張主櫈：揀咗新櫈，嗰人舊主櫈自動變公共，卡上即時顯示。
  - 公共 = 任何人可坐（先到先得 lock 不變）。
  - 專屬 = 其他人永遠唔坐（canSitOn 現有語意不變），就算空住。
  - 有人坐緊嘅櫈改歸屬：坐緊嗰個唔使即刻起身，下次規劃先跟新規則；
    改成別人專屬時提示「XX 坐緊，起身後生效」。
- 儲存：item 加 `seatOwner: 'ceo'|'coo'|'vivy'|null`，跟場景 save 一齊存
  （scene items JSON 加欄位，舊場景冇欄位 = 跟舊推斷，唔使 migration）。
- 優先序：玩家設定 > label/exist 推斷 > 鄰近繼承。
  即係 seatOwnerOf 第一行先睇 item.seatOwner（'public' 明確公共都算設定，
  用 `seatOwner:'public'` 區分「未設定」同「設定咗公共」）。
- 建造模式撳櫈選中時，同一行歸屬掣出現喺建造選中面板，一致體驗。

### 3. 實作切片（批咗先做，唔入 Live 住）
1. seats.ts：seatOwnerOf 加玩家設定優先 + check-seat-owner-custom.mjs
   （一人一主櫈、public 覆寫推斷、舊場景相容）。
2. scene.ts：短撳 raycast 家具（重用 clickables/downPos 判定）+ 互動卡 DOM。
3. 動作接駁：叫角色去用 = 現有 command/plan 路徑加 targetItem 參數。
4. 燈/門手動開關（細，獨立）。
5. 同建造視角 patch 一批入 Live，唔等 audit，Leo refresh 驗：
   撳櫈改歸屬→refresh 保留；叫人坐公共櫈；專屬櫈別人唔坐；拖鏡唔誤觸。

## 待 Leo 拍板
- 互動卡動作：三個角色掣全出，定只出「最近嗰個去」一個掣？
- 燈/門手動開關做唔做埋？
- 梳化/長凳多座位：歸屬係成張定逐個位？（建議成張，簡單）
