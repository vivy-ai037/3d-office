# 建造模式視角保留（待入 Live，Leo 2026-12-31 19:36「唔好入 live 住」）

## Root cause
`bmSetOpen(true)` 強制 `camAnim` 飛去固定高空角（desktop 0,34,26 / portrait 0,42,28，target 0,0,0.3）；
`bmSetOpen(false)` 強制 `flyTo('all')` 返全景。入/出建造必重置視角。
另外退出時 `controls.maxDistance=80` 會 clamp 建造模式 zoom-out（上限 190）嘅鏡頭，拉近。

## Fix（build-camera-preserve.patch，改 client/src/office/scene.ts）
- 入建造：唔郁 camera position/target，保留入嚟之前嘅視角。
- 出建造：唔郁；俯視平面開住就照舊還原入俯視前嘅建造視角。
- 出建造 maxDistance = max(80, 現距離)，唔 clamp。
- 明確操作保留：重置掣/0 鍵、房間掣、俯視平面切換、F focus。

## 下次 batch 入 Live 時
1. Apply patch 到 Live source（patch 對 live-sync-20261231 snapshot 驗證可 clean apply；
   Live 其後 chair/wall build 若改過 bmSetOpen 附近，apply 前先核對）。
2. Copy check-build-camera-preserve.mjs 去 scripts/，跑 node scripts/check-build-camera-preserve.mjs，
   連同 check-desktop-camera.mjs 一齊跑。
3. 唔等 audit；Leo refresh 入/出建造視角唔變先係決定測試。
