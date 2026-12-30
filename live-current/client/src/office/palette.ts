// Pure appearance data for the 3D Office (data/engine split,
// 2026-12-30): colours only, no engine, Three.js or DOM imports.
// To recolour furniture/walls/floors, edit the hex values here —
// scene.ts (the rendering engine) imports this file and needs no
// change. Values are 0xRRGGBB numbers, exactly as the engine's
// material helpers expect.

export const OFFICE_PALETTE = {
  wall: 0xfff3d6, wallTeal: 0x8fd0b2, floor: 0xe3b87e, walnut: 0xa9744f,
  oak: 0xe0b57e, teal: 0x5fb8a6, red: 0xef6f6c, gold: 0xf6c453,
  ink: 0x5b4636, white: 0xffffff, blue: 0x8ec9e8, slate: 0x93a8b8,
  green: 0x6fbf73, leaf: 0x5dbb63, leaf2: 0x8fd07a, sofa: 0x7fc8a9,
} as const;

export type PaletteKey = keyof typeof OFFICE_PALETTE;

// Sky colour ramp by sun elevation (degrees -> 0xRRGGBB), blended by
// the engine's skyColorAt. Edit stops here to retune dawn/day/dusk.
export const SKY_STOPS: readonly (readonly [number, number])[] = [
  [-14, 0x060f24], [-7, 0x16294f], [-2, 0x6d5578], [1.5, 0xf0a56e],
  [6, 0xcfe4e8], [14, 0xaedff2], [30, 0xa8dff2],
];
