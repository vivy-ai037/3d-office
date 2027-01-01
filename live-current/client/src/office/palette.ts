// Pure appearance data for the 3D Office (data/engine split,
// 2026-12-30): colours only, no engine, Three.js or DOM imports.
// To recolour furniture/walls/floors, edit the hex values here —
// scene.ts (the rendering engine) imports this file and needs no
// change. Values are 0xRRGGBB numbers, exactly as the engine's
// material helpers expect.

// Cream style (Leo 2027-01-01, approved preview): every value sits
// in the cream family — cream #FFF9E8, oat #F2E6D3, light wood
// #D9B98F, sage #C9D2B8 (accent only), apricot #EAD9C2. Key names
// keep their legacy meanings (teal/blue/red are now the sage /
// sage-oat / muted-rose accents that replaced them) so call sites
// need no change; scene.ts mat() additionally routes every colour
// through creamStyle.js, so even a future saturated literal at a
// call site renders cream. Sky stops below are environment, not
// models, and keep their dawn/day/dusk ramp.
export const OFFICE_PALETTE = {
  wall: 0xfff9e8, wallTeal: 0xc9d2b8, floor: 0xe8d3ae, walnut: 0xc9a87c,
  oak: 0xd9b98f, teal: 0xb7c4a4, red: 0xd98a72, gold: 0xd9b98f,
  ink: 0x5b4636, white: 0xfff9e8, blue: 0xc4cdb2, slate: 0xcbbfa8,
  green: 0xaeba78, leaf: 0xa9ba7d, leaf2: 0xc9d2b8, sofa: 0xf2e6d3,
} as const;

export type PaletteKey = keyof typeof OFFICE_PALETTE;

// Sky colour ramp by sun elevation (degrees -> 0xRRGGBB), blended by
// the engine's skyColorAt. Edit stops here to retune dawn/day/dusk.
export const SKY_STOPS: readonly (readonly [number, number])[] = [
  [-14, 0x060f24], [-7, 0x16294f], [-2, 0x6d5578], [1.5, 0xf0a56e],
  [6, 0xcfe4e8], [14, 0xaedff2], [30, 0xa8dff2],
];
