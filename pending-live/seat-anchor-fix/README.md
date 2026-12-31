# 坐櫈重疊修正（待入 Live，等 Leo 批）

Leo 2026-12-31 真機見角色坐櫈仍重疊。之前「錨點套用緊」只證明
code 有行，唔證明數啱 — 數係錯嘅。

## Root Cause

- 舊 lift 公式 `seatLift = clamp(seatTop - 0.66, -0.1, 0.25)`
  假設角色 hips 啱 0.66m 座面，冇一個角色係咁。辦公椅
  seatTop 0.54 → lift **-0.10（向下推）**。
- 概念圖校準用未縮放 COO（高 1.14m，hips 0.63m 掂座面），
  但 Live 將角色高度正規化到 1.75m（wrapper scale ~1.53），
  校準冇跟住縮放轉移。
- 真模型量度（Live 縮放、完整 sit pose、lift 0 時臀部接觸點）：
  CEO **0.23m**（sit clip hips 0.48m）、COO **0.31m**
  （hips 0.45m）、Vivy **0.04m**（裙腳 0.438m + pose rootY
  基礎沉降 -0.40m）。加舊 lift -0.10 後臀部低過 0.54m 座面：
  CEO 0.41m、COO 0.33m、Vivy 0.60m — 沉入座墊兼穿靠背。
- 水平一樣錯：背/頭髮喺 hips 後 0.32–0.37m，anchorZ -0.02
  令背穿入靠背內面（+0.185m）約 0.12m。
- seatLift 冇被覆寫、冇雙重套用：CEO/COO clip + holder lift
  一次，Vivy rootY -0.40+seatLift 一次；只係數錯方向。
  CEO 另有 truthiness bug：`a.seatLift ?` 令 lift 0 時唔套用。
- 手機 root scale 1.22：holder 喺縮放 root 入面，舊公式連
  縮放都冇計。

## Fix（seat-anchor-fix.patch）

- `seats.ts` 新增 `CHAR_SEAT_CALIBRATION`（逐角色 buttY +
  forward）同純函數 `seatLiftFor(who, seatTop, rootScale)` =
  `seatTop/rootScale - buttY`，**冇 clamp**；辦公椅 lift：
  CEO +0.31、COO +0.23、Vivy +0.50（向上）。
- `seatForwardFor`：chair/cat_chair/armchair/sofa 錨點向前移
  CEO/COO 0.12m、Vivy 0.16m，背啱啱貼靠背唔穿；bench/bed/
  desk 錨點不變。
- `scene.ts` spotForItem 用校準 lift（rootScale 讀
  `ceoRoot.scale.x`，手機 1.22 自動啱）；CEO lift 改 null
  檢查。
- 腳吊住係預期：Q 版腿短，0.54m 座面掂唔到地，唔拉低個人。

## Guardrail

`scripts/check-seat-anchor-fix.mjs`（patch 內新增）：逐角色 ×
逐櫈款（9 款）× rootScale 1/1.22 assert 世界臀部高 ==
seatTop；辦公椅 lift 必須向上；背清靠背；舊公式/clamp
唔准返嚟。舊 check-seat-system 只 assert seatTop 常數同
source 字串，冇 assert 臀部 vs 座面，先會 PASS 住出事。

## Verification

- `bun scripts/check-seat-anchor-fix.mjs`：64 checks ALL PASS
  （對未 patch snapshot 會 fail：校準表唔存在）。
- Patch 對 live-sync-20261231 snapshot clean apply
  （dry-run + apply + check 全 PASS）。入 Live 前要同 v67
  （櫈轉向 + wall）rebase 核對 — v67 冇改 seatLift 公式，
  但 anchorZ/朝向邏輯要對返。
- 真模型 render 對比：`seat-anchor-fix-compare.png`
  （CEO/COO 真 GLB sit clip，Live 1.75m 縮放 + 青綠辦公椅
  GLB 側面；Vivy 程序骨架只列數，冇 render 扮證據）。
- 舊 check-seat-system 喺 snapshot 跑唔到（snapshot 缺
  markup.ts/office.css，ENOENT），唔係今次 patch 造成。
- 真機未驗、未入 Live：等 Leo 批，入 Live 後 Leo refresh
  睇三人坐櫈臀部掂座面、背唔穿靠背先算確認。
