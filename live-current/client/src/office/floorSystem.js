// Floor system prototype (not in Live).
// One base model (2x2m floor tile, same footprint as the existing
// floor_* kinds), style = texture variant only. Mirrors wall-system:
// adding a style = one registry line, no new kind/geometry/code.
// Pure functions, no rendering dependency.

// Texture variants for the existing 11 floor kinds. `repeat` = texture
// tiles per 2m tile; `worldUV` keeps the pattern continuous across
// adjacent tiles (planks/carpet seams line up instead of restarting
// per tile). New style: registerFloorStyle('id', {texture}) — one line.
export const FLOOR_STYLES = {
  oak:      { texture: 'floor_oak',      tint: '#ffffff', roughness: 0.6,  repeat: 1, worldUV: true },
  dark:     { texture: 'floor_dark',     tint: '#ffffff', roughness: 0.6,  repeat: 1, worldUV: true },
  white:    { texture: 'floor_white',    tint: '#ffffff', roughness: 0.5,  repeat: 1, worldUV: true },
  marble:   { texture: 'floor_marble',   tint: '#ffffff', roughness: 0.25, repeat: 1, worldUV: true },
  tatami:   { texture: 'floor_tatami',   tint: '#ffffff', roughness: 0.85, repeat: 1, worldUV: false },
  stone:    { texture: 'floor_stone',    tint: '#ffffff', roughness: 0.8,  repeat: 1, worldUV: true },
  grass:    { texture: 'floor_grass',    tint: '#ffffff', roughness: 0.95, repeat: 2, worldUV: true },
  sand:     { texture: 'floor_sand',     tint: '#ffffff', roughness: 0.95, repeat: 2, worldUV: true },
  concrete: { texture: 'floor_concrete', tint: '#ffffff', roughness: 0.85, repeat: 1, worldUV: true },
  carpet:   { texture: 'floor_carpet',   tint: '#ffffff', roughness: 0.95, repeat: 1, worldUV: true },
  plain:    { texture: 'floor_plain',    tint: '#ffffff', roughness: 0.7,  repeat: 1, worldUV: true },
};
export function registerFloorStyle(id, def) {
  if (!def?.texture) throw new Error(`floor style ${id}: texture required`);
  FLOOR_STYLES[id] = { tint: '#ffffff', roughness: 0.7, repeat: 1, worldUV: true, ...def };
  return FLOOR_STYLES[id];
}

// Old kind -> style, for migrating existing scenes without moving tiles.
export const LEGACY_FLOOR_KIND_STYLE = {
  floor: 'plain', floor_oak: 'oak', floor_dark: 'dark', floor_white: 'white',
  floor_marble: 'marble', floor_tatami: 'tatami', floor_stone: 'stone',
  floor_grass: 'grass', floor_sand: 'sand', floor_concrete: 'concrete',
  floor_carpet: 'carpet',
};

// One tile description the renderer/build-mode consume. Geometry is
// identical for every style; only material + UV offset change.
export function buildFloor({ style = 'oak', x = 0, z = 0, rot = 0, size = 2, thickness = 0.05 } = {}) {
  if (!FLOOR_STYLES[style]) throw new Error(`unknown floor style ${style}`);
  if (!(size > 0 && thickness > 0)) throw new Error('floor size must be positive');
  if (rot % 90 !== 0) throw new Error('build rule: floors are 0/90 degrees only');
  const mat = FLOOR_STYLES[style];
  // World-space UV: pattern anchored to the world grid, so neighbouring
  // tiles continue planks/seams; per-tile UV for tatami-style borders.
  const uv = mat.worldUV
    ? { u0: x / size * mat.repeat, v0: z / size * mat.repeat,
        u1: (x + size) / size * mat.repeat, v1: (z + size) / size * mat.repeat }
    : { u0: 0, v0: 0, u1: mat.repeat, v1: mat.repeat };
  return {
    geometryKey: `floor:${size}x${size}x${thickness}`, // no style: shared geometry
    style, material: mat, x, z, rot, uv,
    sizeLock: { w: size, d: size },
    nonsolid: true,      // BM_NONSOLID: props/characters stand on it
    walkable: true,      // A* treats floor as ground, never an obstacle
    fadeGroup: null,     // floors never near-wall fade (existing rule)
  };
}

// Batch a scene's floor tiles for rendering: one InstancedMesh group
// per style actually used, however many tiles/styles the scene has.
// Accepts new {style} items and legacy {kind:'floor_*'} items mixed.
export function groupFloorTiles(items) {
  const groups = new Map();
  for (const it of items) {
    const style = it.style ?? LEGACY_FLOOR_KIND_STYLE[it.kind];
    if (!style) continue; // not a floor tile
    if (!groups.has(style)) groups.set(style, []);
    groups.get(style).push(buildFloor({ style, x: it.x ?? 0, z: it.z ?? 0, rot: it.rot ?? 0 }));
  }
  return [...groups.entries()].map(([style, tiles]) => ({
    style, material: FLOOR_STYLES[style],
    geometryKey: tiles[0].geometryKey, count: tiles.length, tiles,
  }));
}
