# 新牆系統 prototype（未入 Live）

Leo 2026-12-31：所有牆用木條牆模型做基底，不同款式只換貼圖；
加窗好似裝門咁自己挖洞。

## 設計

- **同一幾何**：牆 = 一塊參數化 panel（預設 2.0×2.5×0.1m，沿用
  現有 wall GLB 尺寸/0.1m 厚/bottom pivot）。款式唔再係獨立
  mesh，係 `WALL_STYLES` 一行：texture + tint + roughness。
  木條/奶白/mint 玻璃三款共用同一 panels，換款只換 material，
  UV 連續唔移位。新款式 `registerWallStyle` 加一行，唔改其他 code。
- **挖洞**：窗/門係參數 `openings:[{type,x,y,w,h}]`。牆面按
  每個洞邊切格，洞入面嘅格丟棄、相鄰格合併——即係裝門挖洞
  嘅程序化版，唔使 CSG library，結果係少量矩形 panel，
  每塊照木條牆做法貼圖（front/back 同圖、邊用 edge colour）。
  幾多個窗、幾大都得，冇寫死數量（check 試咗 20 個窗）。
- **窗 vs 門**：門洞地面可通行（floorBlocked 留缺口俾 A*，
  沿用 doorwall 1.05m 門洞+開門 waypoint 邏輯）；窗洞加玻璃
  pane、窗台/窗楣 panel 保留、地面碰撞照舊擋路。新洞類型
  `registerOpeningType` 註冊 passable/pane 即可（如拱門）。
- **保留規則**：0/90° 建造規則（45° 直接 reject）、size-lock
  （w=牆寬、d=0.1 厚）、近牆半透明 fadeGroup='wall' 連 pane
  一齊 fade、碰撞由 panels 推導唔另存一份。
- **幾何快取**：`geometryKey` = 尺寸+洞參數，唔含款式——同洞
  唔同款共用同一 geometry，InstancedMesh/快取照舊。

## 取捨

- 分段 panel vs CSG 真挖洞：揀分段。矩形洞完全夠用（門窗都係
  矩形），panel 數少、UV 簡單、碰撞即係 panel 本身；CSG 要加
  library、慢、易出破面。代價：圓拱窗要近似（多段小矩形）或
  之後加 arch profile，唔係今批。
- 貼圖款式 vs vertex colour：跟 Leo 定案用貼圖（同現有三款
  wall GLB 一致）；木條凹凸係貼圖畫出嚟，唔係真幾何——近睇
  平面感係已知取捨，換嚟一款一圖、效能平。
- 現有場景牆唔自動全換：入 Live 時先入 catalog 做新 kind/
  款式切換，舊 wall/glasswall 保留，Leo 批先批量替換（同
  wall GLB 入 Live 時唔 batch-replace 嘅做法一致）。

## 入 Live 整合（下一步，未做）

1. catalog：wall kind 加 `style` + `openings` 參數，建造模式
   揀款式、加窗/門模式喺牆上點選位置挖洞（跟裝門互動）。
2. renderer：panels→merged geometry（快取 geometryKey），
   material 按 style，pane 用玻璃 material。
3. 碰撞/A*：floorBlocked 接現有障礙格；門洞接開門 waypoint。
4. 舊三款 wall GLB 退役做貼圖來源，唔再係三個 kind。

## Verification

`node check-wall-system.mjs`：16 PASS——素牆一塊、換款同幾何、
門洞面積/地面缺口/門楣、窗洞窗台/pane/地面擋、門+窗、UV
連續、20 窗、新款式/新洞類型註冊、重疊/出界/浮門/45° reject、
size-lock/fade。Prototype 純函數未接 renderer，真機未驗，
未入 Live。
