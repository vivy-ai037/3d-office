# 門貼附牆開孔（明日之後式，待入 Live）

Leo 2026-12-31：而家門係 wall+門一個 model（貼門會將 wall 轉做
doorwall 種類）；要改做門貼附現有牆、牆自動開孔、門葉獨立動畫。
基準：Live v68。Patch 對 v68 產生，未 build、未入 Live、真機未驗。

## 設計（結合 wall-system prototype）

- **數據**：牆 item 加 `attachments:[{id,type:'door'|'window',style,
  along,w,h,sill}]`，`along` 係沿牆中心偏移。牆 kind/款式唔變，
  唔再有 wall→doorwall 轉換；木條/奶白/玻璃牆全部貼得門窗。
- **開孔**：牆面 panels 由 wall-system `buildWallPanels` 按附件
  挖洞推導（門楣/窗台保留、UV 連續），render 同碰撞共用同一
  panels。Sig 含 attachments，貼/拆即觸發重建。
- **門葉獨立**：葉仍係 `door` item（現有開門狀態機/手動開關/
  選取照用），加 `wallId+attachId+doorStyle`，位置由牆推導；
  鉸位 spec 由門款 registry 出（double_glass 雙葉、single_* 單葉，
  新門款加一行註冊，洞唔使重挖）。
- **Attach/detach**：建造模式撳牆貼門 = `attachOpening`（重疊/
  出界/未知款/45° reject，toast 講明）；刪門葉 = detach 自動補牆；
  刪/藏牆 = 葉一齊走（syncDoorItems 清孤兒，冇浮門）。
- **窗同理**：window 附件挖洞+玻璃 pane，窗台保留、地面照擋。
- **A*/碰撞**：`worldColliders` 由 panels 地面段推導，門洞即
  缺口、窗照擋；doorway stand 點跟牆移動/旋轉。重疊例外由
  door-doorwall 擴到 door-自己幅牆（client+server 同步）。
- **半透明**：牆 group 同門葉 group 本來都喺 near-wall fade set，
  貼附後照舊一齊 fade；附件 panels 喺牆 group 入面。
- **舊場景**：`migrateLegacy` 將 doorwall+門遷移做 wall+attachment
  （id/位置保留）；未遷移嘅 doorwall 用 implicit 中心門附件
  render/collide，唔會穿牆。舊 doorwall 卡改做放牆+貼門一步。
- **Server**：schema 加 attachments/wallId/attachId/doorStyle
  （optional，舊場景照 load）；附件數量上限 64、尺寸有界。

## 取捨/未做

- 附件 render 用 panel box + 款式色，唔係 GLB 貼圖逐 panel UV
  貼圖（wall-system 貼圖款式入 Live 時一齊接）；外觀要 Leo
  refresh 先算，唔聲稱同現有門框牆一樣靚。
- 貼門位置暫定牆中心（along=0，同舊行為一致）；沿牆拖位置
  揀 along 係下一步 UI，數據/邏輯已支援任意 along。
- 窗未有 catalog 卡（邏輯+render+碰撞齊，差建造 UI 入口）。
- 門葉款式 render 仍係現有雙扇玻璃；single_wood/sliding 款
  註冊咗 spec，葉 mesh 未做。

## Verification

- `node check-door-attach.mjs`：**27 PASS**（素牆、貼門挖洞/
  門楣/地面 gap、拆門補牆、窗台+pane、10 門同牆、重疊/出界/
  未知款/非牆/45° reject、新門款註冊、雙葉鉸位、門洞跟牆
  旋轉、collider 缺口、葉位置推導、刪牆清葉、刪葉補牆、舊
  doorwall 遷移、patch wiring 斷言）。
- wall-system check 16 PASS 照舊。
- Patch 對 v68 fresh copy dry-run + apply clean、逐檔一致；
  doorAttach/wallSystem `node --check` OK；scene.ts/actions.ts
  bun build（external）語法 OK。
- 現有 check-door-system 喺未 patch 嘅 v68 已 fail
  （getCharacterGender 喺抽取 block 入面未定義），唔係今次造成，
  入 Live 前要另外修嗰條 check。
- 真機未驗：入 Live 後 Leo 貼門去木條牆、刪門睇補牆、叫角色
  穿門先算確認。

檔案：door-attach.patch（scene.ts + actions.ts + 新
client/src/office/doorAttach.js + wallSystem.js）、
door-attach.mjs（純邏輯，同 patch 內 doorAttach.js 一致）、
check-door-attach.mjs。
