// Pure default-layout placement data for the 3D Office (data/engine
// split, 2026-12-30): the fixed built-in pieces of the 辦公室 preset
// only — no engine, Three.js or DOM imports, so nothing here can
// create an import cycle. scene.ts (the engine) imports this file;
// its bmDefaults() copies these rows fresh on every call, then
// appends the outdoor trees and the auto-registered props (both
// derived from the built scene, so they stay engine-side). To move
// a default room/desk/table or rename its label, edit here only —
// but keep the matching bmRegister/bmWrap centre + footprint in
// scene.ts in step, or build mode's base transform drifts.
//
// Contract kept by scripts/check-catalog-consistency.mjs: the 10
// rows (ids, order, kind, x/z/w/d, exist) are a frozen snapshot —
// changing one is a deliberate edit there too. Saved scenes and the
// server layout are untouched by this file.

export interface DefaultLayoutItem {
  id: string;
  kind: string;
  label: string;
  /** Centre on the floor plate, metres (x east / z south). */
  x: number;
  z: number;
  /** Footprint in metres. */
  w: number;
  d: number;
  rot: number;
  /** Built-in registry id this row drives in scene.ts. */
  exist: string;
  hidden: boolean;
}

export const DEFAULT_LAYOUT_ITEMS: readonly DefaultLayoutItem[] = [
  {id:'exist:ceoRoom',kind:'room',label:'CEO 海景房',x:6.65,z:-5.35,w:12.7,d:6.27,rot:0,exist:'ceoRoom',hidden:false},
  {id:'exist:meetRoom',kind:'room',label:'會議室',x:10.15,z:1.8,w:5.2,d:5.2,rot:0,exist:'meetRoom',hidden:false},
  {id:'exist:coffeeRoom',kind:'room',label:'咖啡房',x:-9.95,z:3.25,w:5.5,d:4.1,rot:0,exist:'coffeeRoom',hidden:false},
  {id:'exist:pantryRoom',kind:'room',label:'茶水間',x:-4.35,z:7.05,w:5.5,d:2.75,rot:0,exist:'pantryRoom',hidden:false},
  {id:'exist:ceoDesk',kind:'desk',label:'CEO 書枱',x:7.6,z:-6.2,w:3.1,d:1.35,rot:0,exist:'ceoDesk',hidden:false},
  {id:'exist:leoDesk',kind:'desk',label:'COO 書枱',x:-7.5,z:-6.4,w:2.7,d:1.25,rot:0,exist:'leoDesk',hidden:false},
  {id:'exist:collabTable',kind:'table',label:'休閒枱',x:3.4,z:-5.4,w:2.9,d:2.9,rot:0,exist:'collabTable',hidden:false},
  {id:'exist:sofa',kind:'sofa',label:'梳化',x:-9.85,z:4.35,w:3.6,d:1.3,rot:0,exist:'sofa',hidden:false},
  {id:'exist:coffeeTable',kind:'table',label:'咖啡枱',x:-9.85,z:2.95,w:1.25,d:1.25,rot:0,exist:'coffeeTable',hidden:false},
  {id:'exist:coffeeCounter',kind:'table',label:'咖啡櫃',x:-12.5,z:3.2,w:1.05,d:2.75,rot:0,exist:'coffeeCounter',hidden:false},
];
