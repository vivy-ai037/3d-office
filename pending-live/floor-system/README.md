# 地板統一模型 prototype（未入 Live）

Leo 2026-12-31：地板同牆一樣，一個 model 換唔同貼圖。

## 設計

- **同一幾何**：地板 = 一塊 2×2m tile（沿用現有 `floor_*`
  kind 嘅 footprint/size-lock）。現有 11 款（橡木/深色/白/
  大理石/榻榻米/石/草/沙/水泥/地毯/素面）唔再係 11 個 kind
  各自建模，係 `FLOOR_STYLES` 一行：texture + tint + roughness
  + repeat。換款只換 material，geometry 共用一份。
- **新款一行註冊**：`registerFloorStyle('checker', {texture})`
  即用，預設值自動補；冇寫死款數（check 試咗加 30 款）。
- **UV 連續**：預設 world-space UV，圖案錨定世界格，相鄰 tile
  木板/地毯縫接得上，唔會每塊重新起圖案；榻榻米呢類要邊框
  嘅款用 per-tile UV（`worldUV:false`）。
- **渲染分組**：`groupFloorTiles` 將場景全部地板按款分組，
  每款一個 InstancedMesh group，幾多塊都得（check 試 200 塊）；
  新舊 item 格式（`{style}` / `{kind:'floor_oak'}`）混合都食，
  舊場景用 `LEGACY_FLOOR_KIND_STYLE` 對照遷移，tile 唔使移位。
- **保留規則**：0/90° 建造（45° reject）、size-lock 2×2、
  nonsolid（家具/角色企上去）、walkable（A* 當地面）、
  地板唔做近牆半透明 fade。地板禁選 patch（floor-select-block）
  嘅 footprint 判定唔受影響，照用 tile 位置/尺寸。

## 取捨

- 貼圖 vs 現有程序化 vertex colour：跟 Leo 定案用貼圖，同牆
  系統一致，一款一圖；地毯毛感/木紋凹凸係圖畫出嚟，近睇平面
  感係已知取捨，換嚟加款零 code、效能平（共用 geometry +
  每款一個 draw group）。
- 現有場景唔自動全換：入 Live 時 catalog 先加統一 floor kind
  + 款式揀選，舊 `floor_*` kind 保留讀取（遷移對照表已備），
  Leo 批先批量轉換，唔郁佈局。

## 入 Live 整合（下一步，未做）

1. catalog：`floor` kind 加 `style` 參數，建造模式揀款式；
   舊 11 kind 退役做 style，server size-lock/BM_FLOOR_KIND
   同步改認 style。
2. renderer：groupFloorTiles → InstancedMesh，material 按 style，
   world UV 寫入 instance。
3. 貼圖來源：現有程序化地板外觀烘做 texture，或用設計圖。

## Verification

`node check-floor-system.mjs`：15 PASS——11 款同一幾何只換
貼圖、舊 kind 遷移對照齊、world UV 跨 tile 連續、榻榻米
per-tile UV、新款一行註冊+預設值、加 30 款冇 cap、45°/
未知款/冇貼圖 reject、size-lock/nonsolid/walkable/唔 fade、
混合新舊 item 分組 200 塊。Prototype 純函數未接 renderer，
真機未驗，未入 Live。
