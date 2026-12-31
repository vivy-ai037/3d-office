# 3D Office

Animal Crossing 風格 3D 辦公室（Three.js）。現行版本係 Leo-hosted Muse Space「3D Office Live Leo」；GitHub `main` 入面嘅 `live-current/` 係同 Live 同一份 code 加本地開發包，係本地 AI 嘅唯一入口。Repo 根目錄舊 `index.html`／`server/` 係舊靜態版，唔好當現行 Live、唔好喺嗰度改。

> 狀態要分清楚：**branch ≠ PR ≠ merge 入 main ≠ 入 Live ≠ Leo 真機見到**。Merge 入 main 之後，仲要 COO（Leo 嘅 Muse）同步 build 入 Muse Space，Leo refresh 先算數。

## 本地安裝（Omarchy / Arch Linux）

Leo 本地改、改好先推返 Muse Space，因為 Space build 慢、冇 hot reload；本地先有 hot reload。

```sh
sudo pacman -Syu --needed git bun   # Omarchy 已有 git/bun 就跳過
git clone https://github.com/vivy-ai037/3d-office.git
cd 3d-office/live-current
bun install
bun run check:local
bun run dev
```

開 http://127.0.0.1:8788 （只綁 localhost；改 port：`PORT=9000 bun run dev`）。唔使 Node、唔使 Docker、唔使任何 token。three 鎖死 `0.160.0` exact，唔好升級、唔好混第二份 three（`A.intersectsFrustum is not a function` 就係咁嚟）。

本地 AI 開工前先讀 [`live-current/README-LOCAL.md`](live-current/README-LOCAL.md) 同 [`live-current/AGENTS-LOCAL.md`](live-current/AGENTS-LOCAL.md)。

## 場景 seed（Leo 擺好嗰個場景）

- `live-current/seed/scene-export.json`：由 Live 唯讀匯出，active scene 11「公司辦公室v9香港凹凸」**805 件逐件 exact**，連 theme。GitHub 本身冇 Live DB，呢份 seed 就係場景 data。
- 第一次 `bun run dev` 自動建本地 SQLite（`live-current/local/office.db`，gitignore）並入 seed；之後唔會覆蓋本地改好嘅場景。

```sh
bun run db:import          # 只喺未有場景時入 seed，唔覆蓋
bun run db:import:force    # 還原到 Live 匯出嗰 805 件（會冚本地場景）
bun run db:export          # 本地場景寫返 seed/scene-export.json（改咗場景先做）
```

- Seed 排除咗 people/quota、tasks、presence、visitors/keys、speech、door events、commands。唔好加返入 seed，唔好 commit `.env`、DB 檔、token。
- 已知限制：其他舊 scene（v3 等）只有 metadata 入 seed，冇 items——Live 冇唯讀 action 攞其他 scene items 而唔切換場景，唔好作假數據。Active scene 先係 Leo 擺好嗰個。

## Wall 要求（Leo 定，2026-12-31）

- **所有牆用同一個木條牆模型**（2.0m 闊 × 2.5m 高 × 0.1m 厚），唔同款式**只換貼圖**：木條／奶白／薄荷玻璃。唔好一款一個模型、唔好疊件砌厚。
- **門窗貼附牆、自動挖洞**（明日之後式）：門唔係 wall+門一個 combined model；門貼上牆之後牆開孔，門葉係獨立附件有開關動畫，刪門就補返牆、刪牆連門葉一齊走，唔留浮空門。窗同理挖洞，留窗台同玻璃，地板嗰邊照 blocked。
- **地板同理**：一個 2×2m tile 模型，款式只換貼圖（橡木／大理石／榻榻米／草地／地氈等）。
- **款式入目錄逐卡揀**：牆 3 卡、地板 11 卡喺建造目錄，撳卡 ghost 直接帶該款貼圖；唔好喺選取面板揀款。舊牆／舊地板 kind 已刪，舊場景讀取時自動遷移（保留 id／位置／尺寸）。
- 建造規則：牆／玻璃／地板只 0/90°、grid 對齊、物品 size 鎖 catalog 原尺寸、所有嘢可刪（包括 CEO/COO 枱、任務板、機房）。API 只係 transport，唔准繞規則。

## 沙發設計（Leo 定）

- 風格跟 workstation：奶白圓潤、mint/teal 邊、淺木扶手面同底板、圓腳；雙座，teal 抱枕＋蘑菇圖案抱枕＋扶手搭毯，旁邊蘑菇燈邊几。設計圖已 send CEO，風格啱，等 Leo 定做唔做新 GLB——**未批唔好建模、未批唔好入 Live**。
- 家具 GLB 流程：一件一件嚟，先 2D 設計圖俾 Leo 批，再用 `glb_furniture_vertex_color` 方法建模（量比例、採設計圖顏色、continuous profile loft、gradient baked vertex colour，唔好疊盒、唔好一 part 一平色），standard+light 兩版、四視圖 preview 同 2D 並排俾 Leo 批，先好入 Live。批咗嘅件 2–3 件一批入 Live，急 fix 唔等批。
- 現有沙發 GLB v2 已入 Live（catalog footprint 2.5×1m size-lock）；新設計圖係下一版參考，唔好當已取代。

## 改完入 Live 流程

1. 本地 AI：`git pull` main，開 branch 改，**唔好直接改 main**。本地 AI 只用到 main，所以成品一定要 merge 入 main 先算交到。
2. 改完：`bun run check:local && bun run build:local`，開本地頁真係試（拖地板轉鏡、撳家具、建造目錄逐卡放牆／地板、門穿唔穿到、存場景 reload）。
3. 改咗場景先 `bun run db:export` 連 code 一齊 commit；冇改場景唔好郁 seed。
4. Push branch 開 PR 入 `main`，寫明改咗咩、check 結果、seed 有冇變。
5. Merge 入 main 後通知 COO（Leo 嘅 Muse）同步入 Muse Space Live。入 Live 時保留 Live DB、唔 seed、唔 reset、唔覆蓋 Leo 擺好嘅場景，只入 code（場景有改要另外講明）。
6. Space 冇 hot reload，一定要 build；build audit timeout 唔等、唔重跑。入咗 Live 唔等於 Leo 部機見到——Leo refresh 真機確認先係決定測試，唔好用內部 screenshot 當證明。

## 目錄

- `live-current/` — 現行 Live code + 本地開發包（`client/`、`server/src/actions.ts`、`local/` 本地 runtime、`seed/` 場景、`stubs/` 本地 SDK stub，唔入 Space）。
- `pending-live/` — 未入 Live 嘅 patch／prototype，入 Live 前要對返現行基準。
- `index.html`、`server/` — 舊靜態版，保留參考，唔好改。
