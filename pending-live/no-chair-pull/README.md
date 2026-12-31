# 移除拉櫈動畫（待入 Live，未入 Live、真機未驗）

Leo 2026-12-31：移除坐櫈時嘅拉櫈動畫。
基準：Live v68（`~/workspace/space-versions/3d-office-live-leo/v68/tree/`），
patch 對 v68 產生。未入 Live、未 build、真機未驗。

## Root Cause & Fix

拉櫈唔係獨立動畫，係坐/起身動畫入面嘅 chair visual offset：
`spotForItem` 俾每張櫈 `pullOut` 距離（一般 0.17m、服務枱嘅櫈 0.5m），
`updateSeatAnim` 坐低同起身時用 sin 曲線將櫈向 approach 方向拉出再推返，
`setSeatVisual` 將 offset 寫入櫈 group 位置。

Fix（`client/src/office/scene.ts`）：

- 刪 `pullOut` 欄位同 0.17/0.5m 賦值。
- 坐/起身動畫刪 sin pull 計算，櫈全程唔郁。
- `setSeatVisual(a,spot)` 唔再收 pull/rot 參數，offset 永遠 dx=0,dz=0；
  `applySeatVisuals` 只保留永久 facing yaw（seatYawOf，空櫈=有人坐，
  唔 double-flip），位置永遠等於 saved item 位置。

保留唔改：坐/起身身體動畫（sitBlend、轉身、步去 anchor/exit）、
approach/exit 點（枱外）、櫈轉向、坐櫈錨位、座位鎖、行為節奏。

連帶更新舊 check 嘅拉櫈斷言（check-chair-facing、check-seat-system），
唔係刪 check 扮 pass，係斷言改做「冇 pullOut」。

## Deterministic Guardrail

`check-no-chair-pull.mjs`（patch 入埋 `scripts/`，pending 目錄有同一份）：
assert 全 scene 無 `pullOut`、坐/起身動畫無 pull 變數、seat visual
offset 永遠零、setSeatVisual 無 pull 參數；同時 assert sitBlend 身體
動畫、起身步去 exit、永久 facing yaw、approach 點全部保留。

## Verification Proof

喺 /tmp scratch copy（v68 相關檔）驗證，冇掂 Live tree、冇 build：

- 未 patch：`bun scripts/check-no-chair-pull.mjs` → 5 FAIL、exit 1。
- Patch 後：check-no-chair-pull **8 PASS**、check-seat-system **34 PASS**，
  全 exit 0（check-chair-facing 要 layout.json 入參，冇喺 scratch 跑；
  佢嘅拉櫈斷言已同步更新）。
- 全新 scratch copy `patch -p1 --dry-run` + apply clean，apply 後 check
  再 pass，同手工改嘅 work copy 逐檔一致（diff -r 無差異）。

## 下次 batch 入 Live 時

1. Apply patch 到 Live source（對 v68 基準；同 public-seats /
   floor-select-block patch 無重疊段，可同批）。
2. 跑 check-no-chair-pull / check-seat-system / check-chair-facing。
3. Leo 真機 refresh 驗：角色坐低起身時張櫈完全唔郁，身體動畫照舊。
   真機先係決定測試，而家未驗，唔好當已入 Live。
