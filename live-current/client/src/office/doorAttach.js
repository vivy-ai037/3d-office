// Door/window attachment system (not in Live).
// Leo 2026-12-31, 明日之後式: a door is NOT a wall+door combined model.
// The door attaches to an existing wall; the wall geometry is derived
// with a hole dug where the attachment sits, and the leaf is an
// independent piece with its own hinge animation. Detaching the door
// restores the solid wall. Windows work the same way (sill stays,
// pane blocks walking). Builds on the wall-system prototype panels.
//
// Data model: wall item gains
//   attachments: [{id, type:'door'|'window', style, along, w, h, sill}]
// `along` = centre offset from the wall centre along its local x axis.
// The door leaf stays a separate `door` item carrying wallId+attachId
// so the existing door state machine / manual toggle / selection keep
// working; its position/rotation are derived from the wall, never
// stored independently. Legacy doorwall+door pairs migrate to
// wall+attachment with ids and positions preserved.

import { buildWallPanels, validateWall } from './wallSystem.js';

export const WALL_KINDS = new Set([
  'wall', 'glasswall', 'wall_cream_panel', 'wall_glass_mint', 'wall_wood_slat',
  'doorwall', // legacy, migrated to wall+attachment
]);

// Door styles: adding a style = one registry entry. `leaves` drives
// hinge specs; the wall hole only depends on w/h, never on style, so
// swapping style never re-digs the wall.
export const DOOR_STYLES = {
  // Legacy styles (existing scene doors, e.g. double_glass): kept
  // forever so saved attachments/leaves never break.
  double_glass: { leaves: 2, material: 'frosted_glass', label: '雙扇玻璃門' },
  single_glass: { leaves: 1, material: 'frosted_glass', label: '單扇玻璃門' },
  single_wood:  { leaves: 1, material: 'wood',          label: '單扇木門' },
  // Leo 2027-01-01: one door style per wall style, style key = wall
  // style key. Same opening/leaves/handle/animation as double_glass;
  // only the leaf texture follows the wall style (wallStyle).
  cream_panel:      { leaves: 2, material: 'wall_texture', wallStyle: 'cream_panel',      label: '奶白直紋門' },
  mint_glass:       { leaves: 2, material: 'wall_texture', wallStyle: 'mint_glass',       label: '薄荷玻璃門' },
  wood_slat:        { leaves: 2, material: 'wall_texture', wallStyle: 'wood_slat',        label: '淺木直條門' },
  cream_padded:     { leaves: 2, material: 'wall_texture', wallStyle: 'cream_padded',     label: '奶白軟包門' },
  cream_brick:      { leaves: 2, material: 'wall_texture', wallStyle: 'cream_brick',      label: '奶白磚門' },
  oak_plank:        { leaves: 2, material: 'wall_texture', wallStyle: 'oak_plank',        label: '淺橡木橫板門' },
  grey_microcement: { leaves: 2, material: 'wall_texture', wallStyle: 'grey_microcement', label: '暖灰微水泥門' },
};
export function registerDoorStyle(id, def) {
  if (!def || !(def.leaves >= 1)) throw new Error(`door style ${id}: leaves required`);
  DOOR_STYLES[id] = def; return def;
}
export const WINDOW_STYLES = {
  // Legacy styles kept for saved window attachments.
  fixed_glass: { pane: true, label: '固定玻璃窗' },
  open_frame:  { pane: false, label: '開口窗框' },
  // Leo 2027-01-01: one window style per wall style, key = wall
  // style key. Glass pane + sill + blocked walking unchanged; only
  // the frame colour follows the style (scene.ts frame table).
  cream_panel:      { pane: true, wallStyle: 'cream_panel',      label: '奶白直紋窗' },
  mint_glass:       { pane: true, wallStyle: 'mint_glass',       label: '薄荷玻璃窗' },
  wood_slat:        { pane: true, wallStyle: 'wood_slat',        label: '淺木直條窗' },
  cream_padded:     { pane: true, wallStyle: 'cream_padded',     label: '奶白軟包窗' },
  cream_brick:      { pane: true, wallStyle: 'cream_brick',      label: '奶白磚窗' },
  oak_plank:        { pane: true, wallStyle: 'oak_plank',        label: '淺橡木橫板窗' },
  grey_microcement: { pane: true, wallStyle: 'grey_microcement', label: '暖灰微水泥窗' },
};
export function registerWindowStyle(id, def) { WINDOW_STYLES[id] = def; return def; }

export const DOOR_DEFAULT = { w: 1.0, h: 2.15, sill: 0, style: 'double_glass' };
export const WINDOW_DEFAULT = { w: 1.0, h: 1.2, sill: 0.9, style: 'fixed_glass' };
export const WALL_HEIGHT = 2.5;

const EPS = 1e-6;
export function isWallKind(kind) { return WALL_KINDS.has(kind); }

// Attachments of a wall, including the implicit centre door of a
// legacy doorwall that has not been migrated yet.
export function attachmentsOf(wall) {
  if (Array.isArray(wall.attachments) && wall.attachments.length) return wall.attachments;
  if (wall.kind === 'doorwall')
    return [{ id: wall.id + ':legacy-door', type: 'door', ...DOOR_DEFAULT, along: 0, legacy: true }];
  return wall.attachments || [];
}

export function openingOf(wall, att) {
  return {
    type: att.type,
    x: wall.w / 2 + att.along - att.w / 2, // wall-system coords: origin at left edge
    y: att.sill || 0, w: att.w, h: att.h,
  };
}

export function validateAttachments(wall) {
  const errs = [];
  if (!isWallKind(wall.kind)) errs.push(`${wall.kind} is not a wall kind`);
  if ((wall.rot || 0) % 90 !== 0) errs.push('build rule: walls are 0/90 degrees only');
  for (const att of attachmentsOf(wall)) {
    if (att.type === 'door' && !DOOR_STYLES[att.style]) errs.push(`unknown door style ${att.style}`);
    if (att.type === 'window' && !WINDOW_STYLES[att.style]) errs.push(`unknown window style ${att.style}`);
    if (att.type !== 'door' && att.type !== 'window') errs.push(`unknown attachment type ${att.type}`);
  }
  errs.push(...validateWall({
    width: wall.w, height: WALL_HEIGHT, thickness: 0.1,
    openings: attachmentsOf(wall).map(a => openingOf(wall, a)),
  }));
  return errs;
}

// Attach a door/window to an existing wall. Returns a NEW wall item;
// the wall kind never changes (no more wall -> doorwall conversion).
export function attach(wall, att) {
  const full = {
    ...(att.type === 'window' ? WINDOW_DEFAULT : DOOR_DEFAULT),
    along: 0, ...att,
  };
  if (!full.id) throw new Error('attachment id required');
  const next = { ...wall, attachments: [...attachmentsOf(wall).filter(a => !a.legacy), full] };
  const errs = validateAttachments(next);
  if (errs.length) throw new Error(errs.join('; '));
  return next;
}

// Detach: the hole closes, the wall is solid again. Deleting a door
// leaf item must call this on its wall (see detachDoorItem).
export function detach(wall, attachId) {
  const atts = attachmentsOf(wall).filter(a => a.id !== attachId && !a.legacy);
  const next = { ...wall, attachments: atts };
  if (next.kind === 'doorwall') next.kind = 'wall';
  return next;
}

// Wall face panels with holes dug for every attachment. Local coords:
// x from -w/2, y from floor. Same panels for every wall style/door
// style — style is texture/material only (wall-system rule).
export function wallPanels(wall) {
  const openings = attachmentsOf(wall).map(a => openingOf(wall, a));
  return buildWallPanels({ width: wall.w, height: WALL_HEIGHT, openings })
    .map(p => ({ ...p, x: p.x - wall.w / 2 }));
}

export function wallPanes(wall) {
  return attachmentsOf(wall)
    .filter(a => a.type === 'window' && WINDOW_STYLES[a.style]?.pane)
    .map(a => ({ id: a.id, x: a.along - a.w / 2, y: a.sill, w: a.w, h: a.h, material: 'glass' }));
}

// Floor-level blocked intervals in local x: door openings are gaps,
// window sills keep blocking. This is what collision/A* consume.
export function floorSegments(wall) {
  return wallPanels(wall).filter(p => p.y < EPS)
    .map(p => ({ x0: p.x, x1: p.x + p.w }));
}

function wallAxes(wall) {
  const th = (wall.rot || 0) * Math.PI / 180;
  const u = { x: Math.cos(th), z: -Math.sin(th) };
  return { u, n: { x: -u.z, z: u.x } };
}

// World-space colliders: one segment per solid floor interval.
// A door attachment therefore opens exactly its own gap in A*.
export function worldColliders(wall) {
  const { u } = wallAxes(wall);
  return floorSegments(wall).map((s, i) => {
    const mid = (s.x0 + s.x1) / 2;
    return {
      id: `${wall.id}:seg${i}`,
      x: wall.x + u.x * mid, z: wall.z + u.z * mid,
      w: s.x1 - s.x0, d: wall.d, rot: wall.rot || 0,
    };
  });
}

// Doorway descriptor for A* + door animation: centre, axes, span and
// the stand/reach points on both faces. Derived from wall+attachment,
// so moving/rotating the wall moves the doorway with it.
export function doorway(wall, att) {
  const { u, n } = wallAxes(wall);
  const centre = { x: wall.x + u.x * att.along, z: wall.z + u.z * att.along };
  return {
    id: att.id, wallId: wall.id, centre, u, n, span: att.w,
    stand: [1, -1].map(s => ({
      x: centre.x + n.x * 0.72 * s, z: centre.z + n.z * 0.72 * s, side: s,
    })),
    fadeGroup: 'wall', // leaf + wall fade together near camera
  };
}

// Independent leaf hinge specs in wall-local coords. The leaf swings
// on its own pivot; the wall panels never move.
export function leafSpecs(att) {
  const style = DOOR_STYLES[att.style];
  if (!style) throw new Error(`unknown door style ${att.style}`);
  if (style.leaves === 2) {
    const leafW = att.w / 2;
    return [-1, 1].map(dir => ({
      hingeX: att.along + dir * att.w / 2, dir: -dir, leafW, height: att.h,
    }));
  }
  return [{ hingeX: att.along - att.w / 2, dir: 1, leafW: att.w, height: att.h }];
}

// Door leaf item for an attachment: position derived from the wall.
export function doorItemFor(wall, att, id) {
  const { u } = wallAxes(wall);
  return {
    id, kind: 'door', label: DOOR_STYLES[att.style].label,
    x: wall.x + u.x * att.along, z: wall.z + u.z * att.along,
    w: att.w, d: 0.5, rot: wall.rot || 0, exist: null, hidden: false,
    wallId: wall.id, attachId: att.id, doorStyle: att.style,
  };
}

// Re-derive every attached door item from its wall; drop orphans
// (wall deleted/hidden -> leaf goes too, never a floating door).
export function syncDoorItems(items) {
  const walls = new Map(items.filter(i => isWallKind(i.kind) && !i.hidden).map(i => [i.id, i]));
  const out = [];
  for (const item of items) {
    if (item.kind === 'door' && item.wallId) {
      const wall = walls.get(item.wallId);
      const att = wall && attachmentsOf(wall).find(a => a.id === item.attachId);
      if (!att) continue; // orphan leaf removed
      out.push({ ...item, ...doorItemFor(wall, att, item.id) });
    } else out.push(item);
  }
  return out;
}

// Deleting a door leaf detaches it: wall hole closes (補牆).
export function detachDoorItem(items, doorId) {
  const door = items.find(i => i.id === doorId);
  return items
    .filter(i => i.id !== doorId)
    .map(i => (door && i.id === door.wallId ? detach(i, door.attachId) : i));
}

// Legacy migration: doorwall + centred door item -> wall + attachment.
// Ids/positions preserved; a doorwall with no door keeps its opening
// as an attachment with no leaf (open doorway, same as today).
export function migrateLegacy(items) {
  const doors = items.filter(i => i.kind === 'door');
  return items.map(item => {
    if (item.kind !== 'doorwall') {
      if (item.kind === 'door') {
        const host = items.find(o => o.kind === 'doorwall' &&
          Math.abs(o.x - item.x) < 0.05 && Math.abs(o.z - item.z) < 0.05);
        if (host) return { ...item, wallId: host.id, attachId: host.id + ':door', doorStyle: 'double_glass' };
      }
      return item;
    }
    const att = { id: item.id + ':door', type: 'door', ...DOOR_DEFAULT, along: 0 };
    return { ...item, kind: 'wall', label: '牆', attachments: [att] };
  });
}
