# Sofa GLB — v2 蓬鬆重做（preview gate，唔入 Live）

Leo 批 preview 先，批咗先 batch 入 Live。舊版留 `.bak`。

## v1 點解似疊件
全部件用 desk-5 superellipsoid `boxy(e≈0.5)`：平面 plateau + 近垂直牆，
件與件只係掂住（坐墊 slab 疊 base slab、throw 三塊板、抱枕平片、
piping 浮線、深色 seam 方塊凸出、木面薄板懸出）。冇跟 skill 嘅
continuous-profile cushion loft。

## v2 方法（蘑菇燈 skill）
- 真 cushion loft：superellipse ring 由中心去邊 13 層 profile
  （roll 區加密），厚度 profile 冠面隆起 → 邊捲落 → seam pinch →
  belly rim → 平底，全部 welded、smooth normals，表面連續隆起。
- 件與件重疊嵌合：坐墊沉入 base、攝入扶手底、靠墊壓住坐墊後緣、
  抱枕嵌坐，冇疊件凹口。
- 抱枕四角 pinch 出小尖角（ear）；throw 一塊連續布 loft 搭過扶手
  （摺紋、波浪邊、cream 邊逐 vertex 畫、實心厚度），唔再係板。
- Gradient baked vertex colour：布紋、木紋（淺色）、蘑菇圖案、
  seam/邊 AO、光面提亮、底面壓暗，逐 vertex 畫，唔係一 part 一平色。
- COLOR_0 uint8 VEC4 normalized；single mesh / single material
  （roughness 0.85、metalness 0）；只 POSITION/NORMAL/COLOR_0；
  無 texture/bone/animation。Bottom pivot、metres、x/z 置中。
- Standard + light 同尺寸同色，light 減 segment/ring。
- 尺寸有 bounded scale guardrail（factor 0.96–1.04 assert）鎖死
  設計尺寸 1.60×0.82×0.72m；每件 cushion 有 signed-volume winding 檢查。

設計圖：`workspace/imagine_media/media-generation-2d-design-sheet-cute-stylized-0-71c0972c-e450-434a-983b-3abb8a7f5008.webp`
採色：cream #F2E5CC／wood #EBBF8B／mint #9FCAB7／teal #83BAAE（建模色略調深補 baked 光）。

## 成品
- sofa.glb：1,037,288 bytes，39,812 tris，2,952 色，1.600×0.720×0.820m
- sofa-lite.glb：333,260 bytes，12,734 tris，1,860 色，同尺寸
- build_sofa.py / sofa-stats.json / sofa-views.png（front/side/back/iso）
  / sofa-preview.png / sofa-vs-design.png

## 誠實差距（同 2D 比）
- 蓬鬆咗、唔再疊件，但靠墊面仍比設計圖平，頂邊弧線較明顯。
- 蘑菇圖案逐 vertex 畫，邊緣糊、比設計圖細，唔係 crisp 印刷。
- 抱枕尖角有但細過設計圖；throw 摺紋偏規律條紋，冇布嘅隨機垂感。
- 木面已淺色收窄沉入扶手，遠側扶手前端仍少少似層板。
- Cream 比設計圖 render 淡/平，冇 2D 嘅柔光漸變。
唔好講到一模一樣；preview 唔係 Leo 部機實睇證明。
