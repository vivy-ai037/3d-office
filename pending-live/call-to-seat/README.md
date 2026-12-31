# 叫人去會議室唔郁（待入 Live，未入 Live、真機未驗）

Leo 2026-12-31：叫 COO 去會議室坐，人物唔郁；問最佳路線點判定。
基準：Live v68。Patch 對 v68 產生，未 build、未入 Live。

## 診斷（真場景資料模擬）

用 scene 11 800 件真佈局跑碰撞/A* 模擬：會議櫈 approach 點
（如 (-20,4.12)、(-20,7.88)）由 COO 主位 exit (20,-14.88) 係通嘅
（約 53m 路）；但櫈 anchor 本身 (-20,5)、會議主位櫈 (-21.5,6) 同
佢 approach (-22.38,6，貼西牆) 係唔通嘅——anchor 喺櫈/枱碰撞
footprint 入面，A* 只解封目標 0.55m 半徑，出唔到去。

即係條路唔係全封，係**單點失敗就全單取消**：

1. 家具卡撳會議枱：`itemSpotFor` 只揀最近一張櫈；嗰張鎖咗/
   approach 唔通就成個指令取消，唔試隔籬櫈。
2. 「去會議室」指令：`meetingSpot` 只揀評分第一張櫈，唔通唔試第二張。
3. `setSeatQueue` 只試一個 approach 點，fallback 係 anchor 本身
   （喺碰撞入面，模擬證明唔通）。
4. 失敗靜默：`executeCharCommand` 取消後 `planNext` 繼續 routine，
   家具卡仲無條件 toast「叫咗 COO 去…」——Leo 見到嘅就係唔郁。

座位預留本身冇錯：reserve 先行、失敗 release、一位一角色鎖；
問題係 reserve 咗唯一候選先發現唔通，冇下一個候選。

## 最佳路線點判定（現有 A*，今批冇改判定準則）

- 地圖切 0.5m 格；家具/牆/玻璃/柱 footprint 加角色半徑 0.26m
  係障礙；doorwall 留 1.05m 門洞，門扇唔擋路，穿越時插入
  停步/伸手/開門/通過/閂門 waypoint。
- 每格成本：直行 1、斜行 1.414，另加 routeSeed jitter 每格
  最多 0.14（行為節奏要求路線唔好次次一模一樣，所以係
  「近最佳」唔係數學最短）；啟發式 = 直線距離去目標格。
- 斜行唔准切牆角（兩邊直行格有一格 blocked 就唔准斜穿）。
- 起點/目標 0.55m 半徑解封（坐喺櫈入面都出到去 exit 點）。
- 冇路回 null，唔會直線穿牆；今批改嘅係冇路時試下一個
  候選座位/approach，唔係放寬碰撞。

## Fix

- `meetingSpots` / `itemSpotsFor`：全部候選座位評分/距離排序
  交出，唔再只交第一張；枱卡企位做最後候選。
- `executeCharCommand` 逐個候選試：reserve → route，鎖咗或者
  唔通就 release 嗰張、試下一張；全部唔得先取消+wave+routine，
  並 return false。
- `seatApproachVariants`：approach 點試 9 個變體（原點、左右
  ±0.55/±1.1m、再出 0.5m、anchor 最後），邊個通就用邊個做
  坐低起點。
- 家具卡 toast 跟真結果：成功「叫咗…」，失敗講明位俾人坐緊/
  條路唔通。

## Verification

- 未 patch：check-call-to-seat FAIL（功能唔存在）。
- Patch 後：check-call-to-seat 20 PASS（approach 變體真跑；
  後加 6 條新櫈自動包 check，見下）、
  check-furniture-interaction 全 PASS（更新一條接線斷言）。
- 全新 v68 copy patch dry-run + apply clean，兩條 check 再 pass。
- 真機未驗：入 Live 後 Leo 叫 COO 去會議室坐、撳會議枱叫人，
  人物要真係行過去坐低先算；唔通要出失敗 toast，唔好再靜默。

## 新加櫈自動包（Leo 2026-12-31 追問核對）

冇寫死數量：`usableSpots` 每次呼叫即時 `bmItems.forEach`
掃全部物品，逐件逐 slot 出候選；`pickSpots`/`meetingSpots`/
`itemSpotsFor` 全部候選排序交出，冇 slice/上限；
`executeCharCommand` loop `spots.length` 逐張試到通為止。
Check 真跑呢四個函數（stub 依賴）：3 張會議櫈→加第 4 張
自動入候選→加到 50 張全部返晒；枱邊加新櫈一樣自動入。

邊界（唔係數量寫死，係分類規則）：新櫈要用現有 seat kind
（chair/cat_chair/armchair/bench/sofa 等已註冊
SEAT_KIND_SPECS + USABLE_KINDS）；全新 kind 要先註冊嗰兩處
先坐得。會議指令優先 label 有「會議」嘅櫈，有會議櫈時
唔試其他櫈；枱卡只包枱邊 1.9m 內 chair/cat_chair/
armchair/bench。

## 下次 batch 入 Live

同 public-seats / no-chair-pull / floor-select-block 同批時，
apply 次序唔重疊段；public-seats 改 eligibility，今批改
候選重試，兩者一齊入先完整（公共位+叫得到）。
