# 半透明跟視角遠近（待入 Live，Leo 2026-12-31 19:53「好，做」）

Leo 問百分比點定，定案：近 20%、中 50%、遠 100%，做，唔入 Live 住，
等一次過 update。

## 現況
近牆半透明系統本身已在 Live（`updateNearWalls`，只 fade 鏡頭一邊嘅
牆/玻璃/門/柱，遠邊、地板、家具、角色不變），但 fade 深度固定
5%（近乎全透明），同視角遠近無關。

## Fix（near-wall-distance-opacity.patch，改 client/src/office/scene.ts）
- 新增純函數 `nearWallDistanceOpacity(dist)`，以鏡頭到 orbit target
  距離定錨：≤12m → 20%、20m（約全景距離）→ 50%、≥32m → 100%，
  錨點之間 smoothstep 平滑過渡，唔跳變。
- `updateNearWalls` 嘅 fade target 改用距離 opacity；玻璃跟同一曲線
  按比例縮放（近錨 → base×0.09，遠 → 原 opacity）。
- 保留：俯視平面全實、建造模式選中件全實、fade 時 depthWrite off、
  角色永不入 fade set、debug `__officeNearWallDebug()` 新增
  cameraDistance / distanceOpacity。

## Verification
`node scripts/check-near-wall-distance.mjs` 11/11 PASS（錨點、
16m=35%、26m=75%、單調、clamp 20–100%、接線、俯視/選中保留）；
patch 對 live-sync-20261231 snapshot clean apply（dry-run + apply +
check 全 PASS；未 patch 前 check FAIL）。

## 下次 batch 入 Live 時
1. Apply patch 到 Live source（Live 其後 build 若改過 updateNearWalls
   附近，apply 前先核對）。
2. Copy check-near-wall-distance.mjs 去 scripts/ 跑。
3. 唔等 audit；Leo refresh zoom 近/中/遠睇牆身 20/50/100 先係
   決定測試。真機未驗。
