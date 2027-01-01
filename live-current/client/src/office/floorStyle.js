// Office-style shell appearance (Leo approved 2026-12-31; recoloured
// to the cream style 2027-01-01: oat carpet tile / light wood floor,
// cream panel + glass partition with warm-oat frame, double glass
// meeting door — see creamStyle.js for the central mapping).
// Same technique as the GLB furniture skill — procedural assembled
// pieces with vertex colours — applied to the parts that must stay
// build-editable, so no texture dependency and no GLB swap.
//
// Floors: one merged vertex-colour geometry per floor piece (tile /
// plank seams are darker base boxes showing through the gaps, tones
// alternate per tile/plank, grain strips are thin merged boxes).
// Geometries are cached per kind+size+variant and shared, and each
// mesh is tagged userData.officeFloorBatch so floorBatches.js can
// instance identical pieces instead of drawing every tile — draw
// calls stay bounded by spatial bins x variants, never per tile.

import { creamRemapHex } from './creamStyle.js';

export const OFFICE_STYLE = {
  warmWhite: 0xfff9e8,      // wall / lower partition panel (cream)
  panelLine: 0xe3d3b8,      // vertical + horizontal panel seams
  alu: 0xd8c9ae,            // warm-oat metal frame (was aluminium)
  aluDark: 0xa98f6f,        // handles, hinges, threshold
  skirting: 0xcbbfa8,       // oat skirting board
  carpetSeam: 0xbfae94,
  carpetTones: [0xf2e6d3, 0xead9c2, 0xf6ecd9, 0xe7d7bd],
  carpetAccent: 0xc9d2b8,   // restrained sage accent tile
  plateCarpet: 0xe9dcc4,    // base plate under the floor pieces
};

const WOOD = {
  floor: { seam: 0xc9a87c, grain: 0xd9b98f,
    tones: [0xeed9b8, 0xe8d3ae, 0xf2e2c4, 0xe3cb9f] },
  floor_oak: { seam: 0xbf9c70, grain: 0xd0af82,
    tones: [0xe8d0a8, 0xe0c49c, 0xeed9b8, 0xdcbf94] },
  // 'dark' stays the darkest floor (style distinction preserved)
  // but inside the cream family: warm walnut-cream, not brown-black.
  floor_dark: { seam: 0x8a6f55, grain: 0x9a7b5f,
    tones: [0xb08d64, 0xa5835e, 0xba986e, 0x9c7c58] },
};

export const MERGED_FLOOR_KINDS = {
  floor: 1, floor_oak: 1, floor_dark: 1, floor_carpet: 1,
};

// Deterministic per-piece variant from its saved position, so the
// teal accent tiles scatter across the room instead of repeating in
// a polka-dot grid, and a reload renders the identical floor.
export function carpetVariant(item) {
  const gx = Math.round((item?.x || 0) * 2), gz = Math.round((item?.z || 0) * 2);
  // Integer mix (not a plain xor of multiples): floor centres land
  // on even grid coordinates, whose low bits would otherwise make
  // half the variants — and their accent tiles — unreachable.
  let h = Math.imul(gx, 0x27d4eb2d) ^ Math.imul(gz, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

// Double glass door leaf layout: two leaves hinged at both posts,
// handles meeting at the centre seam. Used by every door builder
// (build-mode door pieces and the built-in room doors) so the
// animation mapping (dirSign per leaf) is defined in one place.
export function doubleDoorLeafSpecs(w, inset = 0.09) {
  const leafW = Math.max(0.1, (w - inset * 2) / 2);
  return [
    { hingeX: -w / 2 + inset, dir: 1, leafW },
    { hingeX: w / 2 - inset, dir: -1, leafW },
  ];
}

// Merged axis-aligned boxes with per-box vertex colours.
// boxes: [{w,h,d,x,y,z,color}] -> one BufferGeometry.
export function mergedBoxGeometry(T, boxes) {
  const FACES = [
    // [normal, four corner offsets (signs) wound CCW from outside]
    [[1, 0, 0], [[1, -1, 1], [1, 1, 1], [1, 1, -1], [1, -1, -1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  ];
  const pos = [], nor = [], col = [], idx = [];
  const c = new T.Color();
  for (const b of boxes) {
    c.setHex(creamRemapHex(b.color, { context: 'floor' }));
    for (const [n, corners] of FACES) {
      const base = pos.length / 3;
      for (const s of corners) {
        pos.push(b.x + s[0] * b.w / 2, b.y + s[1] * b.h / 2,
          b.z + s[2] * b.d / 2);
        nor.push(n[0], n[1], n[2]);
        col.push(c.r, c.g, c.b);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.userData.officeShared = true; // cached + instanced: never dispose
  return geo;
}

function carpetBoxes(w, d, variant) {
  const boxes = [{ w, h: 0.045, d, x: 0, y: 0.025, z: 0,
    color: OFFICE_STYLE.carpetSeam }];
  const nx = Math.max(1, Math.round(w / 0.5));
  const nz = Math.max(1, Math.round(d / 0.5));
  // 4 of 6 variants carry exactly one sage tile (~4% of tiles).
  const accentAt = [[1, 1], [2, 2], [0, 3], [3, 0], null, null][variant % 6];
  for (let fx = 0; fx < nx; fx++) for (let fz = 0; fz < nz; fz++) {
    // Pseudo-random tone per tile (a modular formula reads as a
    // checkerboard; real carpet tile variation is irregular).
    let th = Math.imul(fx + variant * 17, 0x27d4eb2d)
      ^ Math.imul(fz - variant * 7, 0x165667b1);
    th = Math.imul(th ^ (th >>> 15), 0x85ebca6b);
    const tone = OFFICE_STYLE.carpetTones[((th ^ (th >>> 13)) >>> 0) % 4];
    const accent = accentAt && fx === accentAt[0] % nx
      && fz === accentAt[1] % nz;
    boxes.push({
      w: w / nx - 0.02, h: 0.052, d: d / nz - 0.02,
      x: -w / 2 + w * (fx + 0.5) / nx, y: 0.028,
      z: -d / 2 + d * (fz + 0.5) / nz,
      color: accent ? OFFICE_STYLE.carpetAccent : tone,
    });
  }
  return boxes;
}

function woodBoxes(w, d, spec) {
  const boxes = [{ w, h: 0.045, d, x: 0, y: 0.025, z: 0,
    color: spec.seam }];
  const rows = Math.max(1, Math.round(d / 0.25));
  const rowD = d / rows;
  // Staggered plank joints, deterministic per row.
  const joints = [0.62, 1.24, 0.34, 0.96, 0.5, 1.38, 0.78, 1.1];
  for (let r = 0; r < rows; r++) {
    const z = -d / 2 + rowD * (r + 0.5);
    const joint = Math.min(w - 0.3,
      Math.max(0.3, joints[r % joints.length] * (w / 2)));
    const segs = [[-w / 2, -w / 2 + joint], [-w / 2 + joint, w / 2]];
    segs.forEach(([x0, x1], si) => {
      const len = x1 - x0;
      boxes.push({
        w: len - 0.018, h: 0.052, d: rowD - 0.018,
        x: (x0 + x1) / 2, y: 0.028, z,
        color: spec.tones[(r * 3 + si * 2) % spec.tones.length],
      });
      // two grain strips per plank, merged into the same geometry
      for (const go of [-0.055, 0.05]) {
        boxes.push({
          w: len * 0.68, h: 0.004, d: 0.016,
          x: (x0 + x1) / 2 + (si ? -0.06 : 0.06), y: 0.055,
          z: z + go * (rowD / 0.25), color: spec.grain,
        });
      }
    });
  }
  return boxes;
}

const geoCache = new Map();
const matCache = new Map();

// One merged, batchable floor mesh for carpet / wood kinds, or null
// for kinds that keep their existing builders.
export function floorMeshFor(T, item) {
  if (!MERGED_FLOOR_KINDS[item.kind]) return null;
  const w = item.w, d = item.d;
  const variant = item.kind === "floor_carpet"
    ? carpetVariant(item) % 6 : 0;
  const key = `${item.kind}|${w}|${d}|${variant}`;
  if (!geoCache.has(key)) {
    geoCache.set(key, mergedBoxGeometry(T,
      item.kind === "floor_carpet"
        ? carpetBoxes(w, d, variant)
        : woodBoxes(w, d, WOOD[item.kind])));
  }
  if (!matCache.has(item.kind)) {
    matCache.set(item.kind, new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: item.kind === "floor_carpet" ? 0.98 : 0.62,
      metalness: 0,
    }));
  }
  const mesh = new T.Mesh(geoCache.get(key), matCache.get(item.kind));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.officeFloorBatch = key;
  return mesh;
}
