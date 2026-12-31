# 人物動畫共識版（待入 Live，Leo 2026-12-31 19:44「你做，唔入 live」）

共識：Leo「行頻率太高、固定路線、坐一坐又走」；CEO 贊成唔好巡邏、
路線有目的避門口窄位唔穿牆卡、三人錯開、動作連貫唔瞬移、揮手後返工；
Vivy 任務狀態主導＋加權節奏＋路線隨機，70–80% 主工位、思考伸展、
5–10% 茶水、會議真開會先去，打字分層 burst/思考/滑鼠/伸展。

## Root cause
舊 `planNext`：每段只停 5–17 秒，desk 只係 36% 首選，另有 13% 純
wander、16% meeting pool — 所以成日起身、巡邏式轉目的地、坐一陣又走。

## Fix（character-behaviour.patch）
- 新純政策模組 `client/src/office/behaviour.js`（無 Three/DOM，
  可 deterministic check）：權重 desk 66% + think 12%（唔離座）、
  pantry 9%、rest 8%、stand 5%；desk block 90–180 秒，茶水 35–70 秒。
- 自主 meeting pool 刪除：會議座位只喺明確 command（真開會）先去。
- 三人錯開：開頁先各自坐主工位 120/165/210 秒；之後全場每 30 秒
  最多一人自主離座，其餘延長工位 block（唔起身唔坐低）。
- 打字分層：burst/mouse/think/stretch 每 6–16 秒輪換；Vivy 骨架
  pose 跟層變（打字幅度、思考托頭姿勢、伸展挺胸舉臂），CEO/COO
  desk clip 速度跟層變（1.15/0.55/0.18/0.35）。
- 路線隨機但安全：A* 每格加 deterministic seed jitter（≤0.14），
  每次出發 seed 遞增，路線唔再完全固定；blocked grid/門口判定不變，
  唔穿牆、唔卡門。座位 reserve、approach/exit、揮手後返工不變。
- 空場景：主要 idle，25% 短行，唔再巡邏。

## Verification
`node scripts/check-character-behaviour.mjs` 20/20 PASS，含 seeded
模擬 20,000 blocks：主工位時間佔 88.4%（≥70%）、離座係少數。
Patch 對 live-sync-20261231 snapshot clean apply（dry-run + apply +
check 全 PASS）。

## 下次 batch 入 Live 時
1. Apply patch 到 Live source（Live 其後 build 若改過 planNext/
   vivyPoseAngles/setQueue 附近，apply 前先核對）。
2. 跑 `node scripts/check-character-behaviour.mjs` + seat-system check。
3. 唔等 audit；Leo refresh 睇 5 分鐘：大部分時間三人坐工位打字、
   偶爾一人起身去茶水，先係決定測試。真機未驗。
