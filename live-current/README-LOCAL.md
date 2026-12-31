# 3D Office 本地開發包（Omarchy / Arch Linux）

Leo 本地改、改好先推返 Muse Space。呢份係俾本地 AI 跟住做嘅唯一入口。

## 架構

- `client/` + `server/src/actions.ts`：同 Live 同一份 code（牆/地板逐款目錄卡、frustum guard 已包）。
- `local/`：本地 runtime，唔入 Muse Space。Bun server + SQLite 檔，`POST /actions` 同 Live action 名一致。
- `seed/scene-export.json`：Live 唯讀匯出。Active scene 11「公司辦公室v9香港凹凸」805 件逐件 exact，連 theme。
- `local/office.db`：本地 DB（gitignore，唔好 commit）。第一次啟動自動建表 + 入 seed，之後唔會覆蓋你改好嘅場景。
- `@hatch/space-sdk` 本地用 `stubs/space-sdk`；Muse host 用真 SDK。唔好將 stub 當 host 功能。
- three 鎖死 `0.160.0` exact。唔好升級、唔好混第二份 three（`intersectsFrustum` error 來源）。

## 安裝（Arch / Omarchy）

```sh
sudo pacman -Syu --needed git bun
git clone https://github.com/vivy-ai037/3d-office.git
cd 3d-office/live-current
bun install
bun run check:local
bun run dev
```

開 http://127.0.0.1:8788 （只綁 localhost；要改 port：`PORT=9000 bun run dev`）。

Omarchy 已有 git/bun 就跳過 pacman。唔使 Node、唔使 Docker、唔使任何 token。

## 資料庫 / 場景

```sh
bun run db:import          # 只喺未有場景時入 seed，唔覆蓋
bun run db:import:force    # 還原到 Live 匯出嗰 805 件（會冚本地場景）
bun run db:export          # 本地場景寫返 seed/scene-export.json
```

Seed 排除咗：people/quota、tasks、presence、visitors/keys、speech、door events、commands。唔好將呢啲加返入 seed，唔好 commit `.env`、DB 檔、token。

已知限制：其他舊 scene（v3 等）只有 metadata 入 seed，冇 items——Live 冇唯讀 action 攞其他 scene items 而唔切換場景，唔好作假數據。Active scene 先係 Leo 擺好嗰個。

## 本地 AI 工作流程

1. `git pull`，喺 branch 改，唔好直接改 `main`。
2. 改 code 後：`bun run check:local && bun run build:local`，開本地頁真係試（拖地板轉鏡、撳家具、建造目錄逐卡、存場景 reload）。
3. 改咗場景先 `bun run db:export`，連 code 一齊 commit；冇改場景唔好郁 seed。
4. Push branch 開 PR 入 `main`，寫明改咗咩、check 結果、seed 有冇變。
5. Merge 入 main 之後通知 COO（Leo 嘅 Muse）同步入 Muse Space Live；本地 AI 唔好自己當已入 Live。入 Live 前 COO 會保留 Live DB、唔 seed、唔 reset。
6. 建造規則唔准繞：牆/玻璃/地板只 0/90°、grid 對齊、物品 size 鎖 catalog 原尺寸、所有嘢可刪。

## 疑難

- `A.intersectsFrustum is not a function`：混咗 two three 版本。刪 `node_modules` 重裝，確認 `bun pm ls | grep three` 只得 0.160.0。
- Port 俾人用咗：`PORT=9000 bun run dev`。
- 場景唔見咗：睇 `local/office.db` 仲喺唔喺度；`bun run db:import` 只會喺空 DB 入 seed。
- `bun run typecheck` 本地 stub 下有已知 implicit-any error（server/extensions），唔係你改爛；以 `check:local` + build + 真頁試為準，Muse host typecheck 先係正式。
