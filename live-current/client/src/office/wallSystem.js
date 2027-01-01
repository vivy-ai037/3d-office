// Wall system prototype (not in Live).
// One base geometry (wood-slat wall panel), style = texture variant only.
// Window/door openings are parameters: the wall face is subdivided on the
// opening edges and panels inside an opening are dropped ("digging a hole"
// like fitting a door), so any number/size of openings works without
// new meshes per style. Pure functions, no rendering dependency.

// Texture variants: adding a style = adding one entry (texture + tint),
// geometry/panels/collision are shared. No hardcoded count.
// texture values are keys into WALL_TEXTURE_DATA
// (client/src/assets/wall-textures-data.ts) and must match exactly —
// hyphenated ('wall-wood-slat'), NOT the underscore legacy kind names
// ('wall_wood_slat'). The underscore form silently missed every lookup
// and all walls rendered textureless (Leo 2027-01-01);
// scripts/check-wall-textures.mjs guards the match.
// Leo 2027-01-01: 7 wall texture styles on the one unified wall
// model — his picks 1,2,3,4,6,7,9 from the 10-design sheet
// (5/8/10 dropped, earlier generated set removed). 1/2/3 keep the
// original style ids (cream_panel/mint_glass/wood_slat) with new
// textures, so existing scene walls keep style/position/rot/
// attachments and just render the new texture; 4/6/7/9 are new ids.
// Order here = catalogue card order in the 結構 tab.
export const WALL_STYLES = {
  cream_panel:      { texture: 'wall-cream-panel',      tint: '#ffffff', roughness: 0.8 },
  mint_glass:       { texture: 'wall-glass-mint',       tint: '#ffffff', roughness: 0.25, transparent: true },
  wood_slat:        { texture: 'wall-wood-slat',        tint: '#ffffff', roughness: 0.65 },
  cream_padded:     { texture: 'wall-cream-padded',     tint: '#ffffff', roughness: 0.9 },
  cream_brick:      { texture: 'wall-cream-brick',      tint: '#ffffff', roughness: 0.85 },
  oak_plank:        { texture: 'wall-oak-plank',        tint: '#ffffff', roughness: 0.65 },
  grey_microcement: { texture: 'wall-grey-microcement', tint: '#ffffff', roughness: 0.9 },
};
export function registerWallStyle(id, def) {
  if (!def?.texture) throw new Error(`wall style ${id}: texture required`);
  WALL_STYLES[id] = def; return def;
}

// Opening types: door = passable (no collision in opening), window =
// see-through but sill/header keep collision; glass pane optional.
export const OPENING_TYPES = {
  door:   { passable: true,  pane: false },
  window: { passable: false, pane: true },
};
export function registerOpeningType(id, def) { OPENING_TYPES[id] = def; return def; }

const EPS = 1e-6;
export function validateWall({ width, height, thickness, openings = [] }) {
  const errs = [];
  if (!(width > 0 && height > 0 && thickness > 0)) errs.push('wall size must be positive');
  for (const [i, o] of openings.entries()) {
    if (!OPENING_TYPES[o.type]) errs.push(`opening ${i}: unknown type ${o.type}`);
    if (!(o.w > 0 && o.h > 0)) errs.push(`opening ${i}: size must be positive`);
    if (o.x < -EPS || o.y < -EPS || o.x + o.w > width + EPS || o.y + o.h > height + EPS)
      errs.push(`opening ${i}: outside wall`);
    if (o.type === 'door' && Math.abs(o.y) > EPS) errs.push(`opening ${i}: door must start at floor`);
  }
  for (let i = 0; i < openings.length; i++)
    for (let j = i + 1; j < openings.length; j++) {
      const a = openings[i], b = openings[j];
      if (a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS &&
          a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS)
        errs.push(`openings ${i}/${j} overlap`);
    }
  return errs;
}

// Subdivide wall face on every opening edge; keep cells not inside an
// opening. UVs are continuous across the whole wall, so swapping the
// texture variant never shifts the pattern, and holes reveal the same
// texture continuing around them. Adjacent cells in a row are merged.
export function buildWallPanels({ width, height, openings = [] }) {
  const xs = [...new Set([0, width, ...openings.flatMap(o => [o.x, o.x + o.w])])].sort((a, b) => a - b);
  const ys = [...new Set([0, height, ...openings.flatMap(o => [o.y, o.y + o.h])])].sort((a, b) => a - b);
  const inside = (cx, cy) => openings.some(o =>
    cx > o.x + EPS && cx < o.x + o.w - EPS && cy > o.y + EPS && cy < o.y + o.h - EPS);
  const panels = [];
  for (let r = 0; r < ys.length - 1; r++) {
    let run = null;
    for (let c = 0; c < xs.length - 1; c++) {
      const cx = (xs[c] + xs[c + 1]) / 2, cy = (ys[r] + ys[r + 1]) / 2;
      if (inside(cx, cy)) { if (run) { panels.push(run); run = null; } continue; }
      if (run && Math.abs(run.x + run.w - xs[c]) < EPS) run.w = xs[c + 1] - run.x;
      else { if (run) panels.push(run); run = { x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] }; }
    }
    if (run) panels.push(run);
  }
  for (const p of panels) p.uv = { u0: p.x / width, v0: p.y / height, u1: (p.x + p.w) / width, v1: (p.y + p.h) / height };
  return panels;
}

// Full wall description the renderer/collision/build-mode consume.
// Same panels for every style; only material changes.
export function buildWall({ width = 2, height = 2.5, thickness = 0.1, style = 'wood_slat', openings = [], rot = 0 }) {
  const errs = validateWall({ width, height, thickness, openings });
  if (rot % 90 !== 0) errs.push('build rule: walls are 0/90 degrees only');
  if (!WALL_STYLES[style]) errs.push(`unknown style ${style}`);
  if (errs.length) throw new Error(errs.join('; '));
  const panels = buildWallPanels({ width, height, openings });
  const panes = openings.filter(o => OPENING_TYPES[o.type].pane)
    .map(o => ({ ...o, material: 'glass' }));
  // Collision: solid panels always collide. A window opening keeps
  // collision (sill/header are panels; the pane blocks walking);
  // a door opening is passable. Represented as blocked x-intervals
  // at floor level for the A* grid plus full panel rects.
  const floorBlocked = panels.filter(p => p.y < EPS).map(p => ({ x0: p.x, x1: p.x + p.w }));
  return {
    geometryKey: `wall:${width}x${height}x${thickness}:` +
      openings.map(o => `${o.type}@${o.x},${o.y},${o.w}x${o.h}`).sort().join('|'),
    style, material: WALL_STYLES[style], thickness, rot,
    panels, panes, floorBlocked,
    // Near-wall fade applies to the whole wall incl. panes (existing rule).
    fadeGroup: 'wall',
    sizeLock: { w: width, d: thickness },
  };
}
