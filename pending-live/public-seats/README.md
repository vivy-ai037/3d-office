# 所有坐位公共（待入 Live，未入 Live、真機未驗）

Leo 2026-12-31：修改所有坐位為公共，取消 CEO/COO/Vivy 主工位專屬，
所有櫈/沙發位任何角色可坐，一位一角色鎖保留。
基準：Live v68（`~/workspace/space-versions/3d-office-live-leo/v68/tree/`），
patch 對 v68 產生。未入 Live、未 build、真機未驗。

## Root Cause & Fix

專屬唔係一處，係四處一齊生效，改漏一處都會繼續擋人：

1. `seats.ts canSitOn`：主工位 owner / 私人休息區 / 玩家 seatOwner 設定
   任何一樣唔啱就禁坐。→ 永遠 true；`seatZoneOwner` 回 null。
2. `scene.ts usableSpots`：自主行為選位時直接濾走其他人嘅專屬位。
   → 刪 owner/zone/setting 過濾，只保留 seat lock 過濾。
3. `furniture-interaction.ts interactionEligibility`：撳家具叫人時
   「X 專屬 / X 專區」灰掣。→ 只剩有人坐緊（lock）同廁所性別灰掣。
4. 家具卡 badge + 工位歸屬列：顯示「CEO 專屬」兼俾玩家再設定專屬。
   → badge 永遠「公共」；`isOwnershipKind` 全 false 唔出歸屬列；
   `assignSeatOwner` 無論傳咩都寫 `public`，舊 UI/API 復活唔到專屬。
   舊場景已存嘅 `seatOwner:'ceo'` 等值保留做相容，但唔再擋人。

保留唔改：

- **一位一角色鎖**：`reserveSeat`/`seatLocks`、usableSpots 嘅
  `held&&held!==who`、沙發/長椅逐 slot 鎖、家具卡「有人坐緊」全部照舊。
- **主工位偏好**（唔係權限）：owner identity 保留，`deskSpot` 先揀
  自己慣常張櫈；俾人坐咗就去最近自由公共工位，唔企、唔同坐緊嗰個
  重疊（連「枱位俾隔籬已鎖櫈遮住」都跳過）。人物耐坐節奏唔受影響。
- 廁所性別路由、坐櫈錨位、櫈轉向、行為節奏冇掂。

連帶更新舊 check 嘅專屬斷言（check-seat-system、check-furniture-interaction），
唔係刪 check 扮 pass，係斷言改做公共行為。

## Deterministic Guardrail

`check-public-seats.mjs`（patch 入埋 `scripts/`，pending 目錄有同一份）：
11 件真 label 坐位（CEO/COO/CCO 主椅、CEO/Vivy 休息梳化、訪客長椅、
未來 AI 隊位、CEO 枱、舊 seatOwner 設定）× 三角色逐件 assert
`canSitOn` + 家具卡 eligibility 全 ok；zone owner 全 null；assign
強制 public；歸屬列永不出現；單櫈有人坐灰其他人、沙發一 slot 自由
可叫兩 slot 鎖晒唔可叫；scene 接線 assert 無 owner 過濾、lock 保留、
deskSpot 公共 fallback、badge 公共。

## Verification Proof

喺 /tmp scratch copy（v68 相關檔）驗證，冇掂 Live tree、冇 build：

- 未 patch：`bun scripts/check-public-seats.mjs` → 19 FAIL、exit 1。
- Patch 後：check-public-seats **20 PASS**、check-seat-system **34 PASS**、
  check-furniture-interaction **40 PASS**，全 exit 0。
- 全新 scratch copy `patch -p1 --dry-run` + apply clean，apply 後三條
  check 再 pass，同手工改嘅 work copy 逐檔一致（diff -r 無差異）。

## 下次 batch 入 Live 時

1. Apply patch 到 Live source（對 v68 基準；其後若改過 seats.ts /
   usableSpots / deskSpot / 家具卡附近，apply 前先核對；同
   floor-select-block patch 無重疊檔案段，兩者可同批）。
2. 跑三條 check（public-seats / seat-system / furniture-interaction）。
3. Leo 真機 refresh 驗：叫 COO 坐 CEO 椅、Vivy 坐 COO 主椅得唔得；
   有人坐緊嗰張叫第二個應該灰掣「有人坐緊」；沙發坐滿先灰。
   真機先係決定測試，而家未驗，唔好當已入 Live。
