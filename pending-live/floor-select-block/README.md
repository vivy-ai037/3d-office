# 建造模式地板禁點選（待入 Live，未入 Live、真機未驗）

Leo 2026-12-31：建造模式如果地板上有物品，就禁點選地板，避免誤揀地板。
基準：Live v68（`~/workspace/space-versions/3d-office-live-leo/v68/tree/`），
patch 對 v68 檔案產生，唔係舊 live-sync snapshot。未入 Live、未 build、真機未驗。

## Root Cause & Fix

Root cause：`bmPick`（scene.ts）攞 raycast 第一個 hit 就 return。所有物品嘅
hit plane 都喺地板高度（`bmSyncHitPlanes` y=0.045+itemY），地板磚同上面件
家具嘅 plane 同高，click 落家具 footprint 入面但冇中家具 mesh 嗰陣
（枱底、櫈腳之間、instanced GLB 靠 hit plane 揀嗰啲），ray tie 可以由
地板磚贏，誤揀地板。Hover outline 同樣攞 `hits[0]`，有一樣問題。

Fix（floor-select-block.patch，改 camera.js + scene.ts）：

- `camera.js` 新增純函數 `resolveFloorPick(candidates, alt)` /
  `isFloorPickItem(item)`：候選按 ray 順序，第一個 hit 係地板/地面層
  （floor*、room 板、rug、built-in 底板 exist prop1）而後面有非地板物品
  footprint 覆蓋嗰個 hit point，就改揀嗰件物品（ray 順序第一件覆蓋者）。
- `scene.ts`：`bmPickCandidates` 收集去重候選（hidden、近牆半透明 faded
  wall 照舊排除，唔會擋地板），`bmResolveCandidates` 用 `bmPointInRect`
  計覆蓋，`bmPick` 同 hover 共用同一解析，hover 唔會 outline 一件 click
  唔會揀嘅地板。
- 冇物品覆蓋嘅地板照舊可揀；非地板第一 hit（中家具 mesh）照舊；
  resize handle 照舊最優先；pointerRoute 冇改，拖鏡旋轉、拖已選家具
  移動照舊。
- Alt 保留做刻意揀地面層：Alt+click 揀得返被覆蓋嘅地板，Alt+drag
  移動地面層行為不變（唔保留嘅話，地板被家具覆蓋嗰陣 Alt+drag 會揀錯
  家具、拖唔到地板）。普通 click 先係禁揀。
- 覆蓋定義係 footprint 覆蓋 click 點，任何非地板物品都算（包括牆飾、
  吊燈、枱面小擺設 footprint 覆蓋嗰點時）；唔覆蓋嗰點嘅後面物品唔擋地板。
- 連帶更新 `scripts/check-pointer-routing.mjs` 一行 import assertion
  （scene.ts import 多咗 resolveFloorPick，舊字串會 fail）。

## Deterministic Guardrail

`check-floor-select-block.mjs`（patch 會入埋 `scripts/`，pending 目錄有
同一份）：import camera.js 真函數跑矩陣——covered floor/floor_oak/
floor_grass/room/rug/prop1 底板改揀上面物品、ray 順序、唔覆蓋唔擋、
冇覆蓋地板照揀、地板疊地板、空候選、家具第一 hit 不變、Alt 揀返地板；
再接 pointerRoute 驗拖鏡/拖家具/Alt+drag 地面層 routing；加 scene.ts
接線 assertions（import、覆蓋計算、bmPick/hover Alt passthrough、faded
wall 排除、handle 優先、routing call 不變）。

## Verification Proof

喺 /tmp scratch copy（v68 camera.js/scene.ts/check-pointer-routing.mjs）
驗證，冇掂 Live tree、冇 build：

- 未 patch：`node scripts/check-floor-select-block.mjs` → 6 FAIL、exit 1。
- Patch 後：25 PASS、`floor select block checks: all pass`、exit 0。
- 現有回歸：`node scripts/check-pointer-routing.mjs` → 83 pass、exit 0。
- 全新 scratch copy `patch -p1 --dry-run` + apply clean，apply 後兩條
  check 再 pass，結果同手工改嘅 work copy 逐檔一致（diff -r 無差異）。

## 下次 batch 入 Live 時

1. Apply patch 到 Live source（對 v68 基準；其後若改過 bmPick/hover/
   camera.js 附近，apply 前先核對）。
2. 跑 `node scripts/check-floor-select-block.mjs` 連
   `node scripts/check-pointer-routing.mjs`。
3. Leo 真機 refresh 建造模式驗：click 家具下面/旁邊地板格揀中家具唔揀
   地板、空地板照揀、Alt+drag 地板照移、拖鏡照轉——真機先係決定測試，
   而家未驗，唔好當已入 Live。
