// Pure character-definition data for the 3D Office (data/engine
// split, 2026-12-30): ids, start placement and routine tuning only —
// no engine, Three.js or DOM imports, so nothing here can create an
// import cycle. scene.ts (the engine) imports this file and attaches
// the live 3D groups (g/body/armR/armL) plus runtime state (queue,
// seatExit, seatLift) itself. To retune a character's walk speed,
// sit height, start spot or starting pose, edit here only; GLB
// loading, animation and interaction logic stay in scene.ts.
//
// Contract kept by scripts/check-catalog-consistency.mjs: the actor
// ids (ceo/coo/vivy, in this order) and every value below are a
// frozen snapshot — changing one is a deliberate edit there too.

export type ActorId = "ceo" | "coo" | "vivy";

export interface ActorDef {
  /** Walk speed in metres per second. */
  speed: number;
  /** Starts moving (false = settled at the start spot). */
  moving: boolean;
  /** Idle-animation phase offset, so the three never sway in sync. */
  phase: number;
  /** Starts seated. */
  sitting: boolean;
  /** Starts at own desk (drives the working status dot). */
  atDesk: boolean;
  /** Starting facing, radians around Y (also the root rotation). */
  faceYaw: number;
  /** Seat sink height while sitting. */
  sitY: number;
  /** Which wave-arm rig this character waves with. */
  waveArm: ActorId;
  /** Start position on the floor plate, metres (x east / z south). */
  startX: number;
  startZ: number;
}

export const ACTOR_DEFS: Record<ActorId, ActorDef> = {
  ceo:{speed:2.7,moving:false,phase:0,sitting:true,atDesk:true,faceYaw:Math.PI,sitY:0.52,waveArm:'ceo',startX:7.6,startZ:-5.05},
  coo:{speed:2.5,moving:false,phase:2.1,sitting:true,atDesk:true,faceYaw:Math.PI,sitY:0.42,waveArm:'coo',startX:-7.5,startZ:-5.25},
  /* Vivy (CCO) starts standing in the open aisle south of the CCO
     workstations, a short walk from her CCO隊長 chair. The old start
     (0.8, 3.4, the former courtyard) is inside the men's toilet in
     the current scene — walled in, and its 1m door gap is sealed on
     the 0.5m A* grid, so she could never path out (Leo 2027-01-01
     「起始位置卡住」). scene.ts charSpawnRescue additionally
     validates every standing start against the live layout, so a
     future scene edit cannot strand her again. */
  vivy:{speed:2.6,moving:false,phase:4.2,sitting:false,atDesk:false,faceYaw:0.15,sitY:0.42,waveArm:'vivy',startX:0,startZ:-10},
};
