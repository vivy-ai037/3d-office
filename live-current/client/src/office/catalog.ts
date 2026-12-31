// Pure build-catalogue data for the 3D Office (data/engine split,
// 2026-12-30): kind ids, labels, categories and original footprints
// only — no engine, Three.js or DOM imports, so nothing here can
// create an import cycle. scene.ts (the rendering/build engine)
// imports this file; to rename a kind or move it to another
// category, edit here only. Footprint (w/d) is a size-lock contract:
// changing it here requires the matching server BM_CATALOG_SIZE edit
// plus a consistency-check run, or the two sides drift.
//
// Contract kept by scripts/check-catalog-consistency.mjs: the 74
// kind ids (in order), categories and w/d footprints must match the
// server enum / BM_CATALOG / BM_CATALOG_SIZE size lock in
// server/src/actions.ts and the bmBuildAdded builders in scene.ts.
// Adding/removing a kind is therefore a deliberate multi-file change
// (this file + server + a builder), never a data-only edit.

export type BuildCategory =
  | "結構" | "地板" | "辦公" | "生活" | "戶外" | "佈置";

export interface BuildKindSpec {
  /** Display name in the build catalogue. */
  label: string;
  /** Original footprint width in metres (size-locked server-side). */
  w: number;
  /** Original footprint depth in metres (size-locked server-side). */
  d: number;
  cat: BuildCategory;
}

// Catalogue tabs in display order: 全部/最近/常用 are views, the rest
// are the BuildCategory values above.
export const BM_TABS: readonly string[] = [
  '全部', '最近', '常用', '結構', '地板', '辦公', '生活', '戶外', '佈置',
];

export const BM_KINDS: Record<string, BuildKindSpec> = {
  wall:{label:'牆',w:2,d:0.5,cat:'結構'},
  doorwall:{label:'門框牆',w:2,d:0.5,cat:'結構'},
  door:{label:'門',w:1,d:0.5,cat:'結構'},
  glasswall:{label:'玻璃牆',w:2,d:0.5,cat:'結構'},
  wall_cream_panel:{label:'奶白牆',w:2,d:0.5,cat:'結構'},
  wall_glass_mint:{label:'薄荷玻璃牆',w:2,d:0.5,cat:'結構'},
  wall_wood_slat:{label:'木條牆',w:2,d:0.5,cat:'結構'},
  pillar:{label:'柱',w:0.5,d:0.5,cat:'結構'},
  stairs:{label:'樓梯',w:1.5,d:3,cat:'結構'},
  railing:{label:'欄杆',w:2,d:0.5,cat:'結構'},
  curtain:{label:'窗簾',w:2,d:0.5,cat:'結構'},
  floor:{label:'地板',w:2,d:2,cat:'地板'},
  floor_oak:{label:'橡木地板',w:2,d:2,cat:'地板'},
  floor_dark:{label:'深色木地板',w:2,d:2,cat:'地板'},
  floor_white:{label:'白瓷磚',w:2,d:2,cat:'地板'},
  floor_marble:{label:'大理石',w:2,d:2,cat:'地板'},
  floor_tatami:{label:'榻榻米',w:2,d:2,cat:'地板'},
  floor_stone:{label:'石磚',w:2,d:2,cat:'地板'},
  floor_grass:{label:'草地磚',w:2,d:2,cat:'地板'},
  floor_sand:{label:'沙地磚',w:2,d:2,cat:'地板'},
  floor_concrete:{label:'水泥地',w:2,d:2,cat:'地板'},
  floor_carpet:{label:'地毯磚',w:2,d:2,cat:'地板'},
  desk:{label:'書枱',w:2,d:1,cat:'辦公'},
  chair:{label:'椅',w:1,d:1,cat:'辦公'},
  workstation:{label:'工作站',w:2,d:1,cat:'辦公'},
  pc_desk:{label:'電腦辦公枱',w:2,d:1,cat:'辦公'},
  reception_counter:{label:'接待櫃枱',w:2.5,d:1,cat:'辦公'},
  task_board:{label:'任務板',w:2,d:0.5,cat:'辦公'},
  whiteboard:{label:'白板',w:2,d:0.5,cat:'辦公'},
  bookshelf:{label:'書架',w:1.5,d:0.5,cat:'辦公'},
  counter:{label:'櫃枱',w:2,d:1,cat:'辦公'},
  printer:{label:'打印機',w:1,d:1,cat:'辦公'},
  tv:{label:'電視',w:2,d:0.5,cat:'辦公'},
  sofa:{label:'梳化',w:2.5,d:1,cat:'生活'},
  armchair:{label:'單人梳化',w:1,d:1,cat:'生活'},
  cat_chair:{label:'貓耳木椅',w:1,d:1,cat:'生活'},
  table:{label:'枱',w:1.5,d:1,cat:'生活'},
  bed:{label:'床',w:1.5,d:2.5,cat:'生活'},
  smallbed:{label:'細床',w:1,d:2,cat:'生活'},
  wardrobe:{label:'衣櫃',w:1.5,d:0.5,cat:'生活'},
  fridge:{label:'雪櫃',w:1,d:1,cat:'生活'},
  sink:{label:'洗手盆',w:1,d:0.5,cat:'生活'},
  toilet:{label:'馬桶',w:0.5,d:1,cat:'生活'},
  bathtub:{label:'浴缸',w:1.5,d:1,cat:'生活'},
  aquarium:{label:'魚缸',w:1.5,d:0.5,cat:'生活'},
  fireplace:{label:'壁爐',w:1.5,d:0.5,cat:'生活'},
  vending:{label:'售賣機',w:1,d:1,cat:'生活'},
  pooltable:{label:'撞球枱',w:3,d:1.5,cat:'生活'},
  piano:{label:'鋼琴',w:1.5,d:1.5,cat:'生活'},
  coffee_machine:{label:'咖啡機',w:1,d:0.5,cat:'生活'},
  microwave:{label:'微波爐',w:1,d:0.5,cat:'生活'},
  water_dispenser:{label:'飲水機',w:0.5,d:0.5,cat:'生活'},
  snack_rack:{label:'零食架',w:1.5,d:0.5,cat:'生活'},
  fountain:{label:'噴泉',w:3,d:3,cat:'戶外'},
  bench:{label:'長椅',w:2,d:0.5,cat:'戶外'},
  cherry_tree:{label:'櫻花樹',w:2.5,d:2.5,cat:'戶外'},
  flowerbed:{label:'花圃',w:2,d:1,cat:'戶外'},
  tree:{label:'樹',w:2.5,d:2.5,cat:'戶外'},
  plant:{label:'落地盆景',w:1,d:1,cat:'戶外'},
  rug:{label:'地氈',w:2.5,d:2,cat:'佈置'},
  lamp:{label:'燈',w:1,d:1,cat:'佈置'},
  pendant_light:{label:'吊燈',w:1,d:1,cat:'佈置'},
  sign:{label:'招牌',w:1.5,d:0.5,cat:'佈置'},
  screen:{label:'屏風',w:2,d:0.5,cat:'佈置'},
  painting:{label:'畫',w:1.5,d:0.5,cat:'佈置'},
  mirror:{label:'鏡',w:1,d:0.5,cat:'佈置'},
  clock:{label:'掛鐘',w:1,d:0.5,cat:'佈置'},
  telescope:{label:'望遠鏡',w:1,d:1,cat:'佈置'},
  nook_lamp:{label:'蘑菇枱燈',w:0.5,d:0.5,cat:'佈置'},
  nook_coffee:{label:'咖啡杯',w:0.5,d:0.5,cat:'佈置'},
  nook_planter:{label:'盆栽',w:0.5,d:0.5,cat:'佈置'},
  nook_journal:{label:'記事簿',w:0.5,d:0.5,cat:'佈置'},
  toilet_men_sign:{label:'男廁牌',w:0.5,d:0.5,cat:'佈置'},
  toilet_women_sign:{label:'女廁牌',w:0.5,d:0.5,cat:'佈置'}
};

/* kinds with no floor collision: underlays and wall decor can sit
   under / against other pieces; everything else is solid and build
   mode will not let it overlap another solid piece or a wall */
export const BM_NONSOLID: Record<string, 1> ={floor:1,floor_oak:1,floor_dark:1,floor_white:1,floor_marble:1,floor_tatami:1,floor_stone:1,floor_grass:1,floor_sand:1,floor_concrete:1,floor_carpet:1,rug:1,curtain:1,painting:1,mirror:1,clock:1,pendant_light:1,sign:1,decor:1,
  nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1,
  toilet_men_sign:1,toilet_women_sign:1};
export const BM_FLOOR_KIND: Record<string, 1> ={floor:1,floor_oak:1,floor_dark:1,floor_white:1,floor_marble:1,floor_tatami:1,floor_stone:1,floor_grass:1,floor_sand:1,floor_concrete:1,floor_carpet:1};

/* Desk-nook props (2026-12-31): small GLB ornaments that sit ON a
   desk / table / counter surface (height derived from the host
   piece under them, never stored) or on the floor. Nonsolid so
   they may overlap their host; fine 0.25m snap so several can
   share one desktop. Footprint is one build cell (0.5x0.5,
   size-locked); the GLB itself renders at its authored size. */
export const BM_DESK_PROP: Record<string, 1> ={nook_lamp:1,nook_coffee:1,nook_planter:1,nook_journal:1};

/* Kinds that snap on the fine half-cell lattice (thin pieces whose
   centre lands on a .25 offset at wall corners). */
export const BM_FINE: Record<string, 1> ={wall:1,doorwall:1,glasswall:1,wall_cream_panel:1,wall_glass_mint:1,wall_wood_slat:1,door:1,pillar:1,railing:1,curtain:1};

/* Placement rule (2026-12-29): indoor pieces — walls and indoor
   furniture — can only be placed/moved onto floor; outdoor pieces
   and ground layers may go on grass. Saved pieces on grass are
   grandfathered; the rule only bites on new placement / moves. */
export const BM_FLOOR_REQ: Record<string, 1> ={wall:1,doorwall:1,glasswall:1,wall_cream_panel:1,wall_glass_mint:1,wall_wood_slat:1,door:1,pillar:1,railing:1,
  stairs:1,desk:1,chair:1,sofa:1,table:1,bookshelf:1,counter:1,fridge:1,
  tv:1,whiteboard:1,bed:1,smallbed:1,wardrobe:1,armchair:1,piano:1,
  sink:1,toilet:1,bathtub:1,aquarium:1,fireplace:1,vending:1,
  pooltable:1,printer:1,screen:1,telescope:1,reception_counter:1,cat_chair:1,
  task_board:1,coffee_machine:1,microwave:1,water_dispenser:1,
  snack_rack:1,pendant_light:1,workstation:1,pc_desk:1};
