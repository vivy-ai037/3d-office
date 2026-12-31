# A.intersectsFrustum is not a function（Leo 本地，待入 Live）

## Root Cause & Fix

- 我哋 code 冇任何一處叫 `intersectsFrustum`（全 repo grep 零命中）。
  叫佢嘅係 three.js renderer 本身：新版 three 喺 render 時逐個
  object 叫 `object.intersectsFrustum(frustum)` 做 frustum culling；
  呢個 method 係新版先有，舊版 Object3D 冇。
- 所以 error = 本地混咗兩個 three 版本：renderer 係新版，但
  scene 入面至少有 object 係舊版 three 整出嚟（例如 addons /
  預build chunk / CDN 0.160 同 npm 新版並存）。全部同一版本
  唔會出呢個 error。
- 項目釘死嘅版本係 **three 0.160.0**（Live 依賴 tgz 同 repo
  index.html CDN 都係 0.160.0）。本地 `package.json` 嘅 three
  指向 Muse 機嘅 `file:/home/hatch/...tgz`，Leo 本地冇呢個檔，
  好可能裝咗最新版 three，於是版本漂移。
- 真正修法（本地）：釘返單一版本，唔好混。
  ```sh
  npm install three@0.160.0 --save-exact
  npm dedupe
  rm -rf node_modules/.vite   # 清 bundler cache，唔好留舊 chunk
  ```
  之後重跑本地 office。`npm ls three` 應該只見一個 0.160.0。
- 防禦 patch（本目錄）：`ensureFrustumCompat(scene)` 喺每幀
  `renderer.render` 前掃 scene，邊個 object 冇
  `intersectsFrustum` 就補返：有 geometry 嘅交返
  `frustum.intersectsObject(this)`（即舊版 renderer 嘅判定），
  group/無 geometry 永遠 pass。咁就算再混版本都唔會成幀 crash。
  呢個係安全網，唔代替釘版本。

## 本地點套用 patch

喺本地 office 項目根目錄（有 `client/src/office/scene.ts` 嗰層）：

```sh
git apply intersects-frustum-fix.patch
# 無 git 就: patch -p1 < intersects-frustum-fix.patch
node check-intersects-frustum-fix.mjs   # 應見 9 PASS
```

套用後重啟 dev server 再 refresh。未入 Live、未 PR。

## Deterministic Guardrail

- `check-intersects-frustum-fix.mjs`：由 patch 抽 guard 真跑——
  先重現 Leo error（舊 object 叫 method 即 crash），再驗補完後
  geometry object 正確 delegate、group pass、現代 object 唔被
  覆寫、guard 冪等、guard 喺 render 之前行。

## Verification Proof

- `node check-intersects-frustum-fix.mjs`：9 PASS。
- Patch 對基準 fresh copy dry-run + apply clean、逐檔一致。
- 未喺 Leo 本地真跑：佢 refresh 唔再出 error 先算確認。
  若釘完 0.160.0 仍然出，代表本地仲有第二份 three
  （`npm ls three` 睇邊度嚟），唔係 scene code 問題。
