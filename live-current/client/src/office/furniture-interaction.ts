// Pure furniture-interaction rules for the 3D Office (Leo
// 2026-12-31: non-build-mode furniture click interaction + chair
// ownership popup). No engine, Three.js or DOM imports — scene.ts
// owns raycast, the bottom card, lamps/doors and the command path;
// this file decides what a clicked piece offers, who may use it
// (and the grey-out reason when not), and the lamp manual-override
// state machine. Deterministically checked by
// scripts/check-furniture-interaction.mjs.
import {
  isSeatKind, seatSlotCount, type SeatItemLike,
} from "./seats";

export type FiWho = "ceo" | "coo" | "vivy";
export const FI_PEOPLE: { who: FiWho; label: string }[] = [
  { who: "ceo", label: "CEO" },
  { who: "coo", label: "COO" },
  { who: "vivy", label: "Vivy" },
];

export type FiGroup =
  | "seat" | "work" | "use" | "view" | "toilet" | "lamp" | "door";

export interface FiAction {
  group: FiGroup;
  /** Verb for the call buttons: 叫 CEO 坐 / 去用 / 去睇 … */
  verb: string;
}

/* Kind -> interaction group. Seat/work/use/view reuse the existing
   autonomous spot machinery (spotForItem + reserve + command
   arrive); lamp/door are manual toggles. Kinds not listed (walls,
   floors, decor, nook props…) open no card. nook_lamp is absent on
   purpose: it renders as an InstancedMesh GLB with no registered
   lamp fixture, so a toggle would do nothing — deferred, see the
   pending-live README. */
const FI_KINDS: Record<string, FiAction> = {
  chair: { group: "seat", verb: "坐" },
  cat_chair: { group: "seat", verb: "坐" },
  armchair: { group: "seat", verb: "坐" },
  sofa: { group: "seat", verb: "坐" },
  bench: { group: "seat", verb: "坐" },
  bed: { group: "seat", verb: "坐" },
  smallbed: { group: "seat", verb: "坐" },
  desk: { group: "work", verb: "去做嘢" },
  workstation: { group: "work", verb: "去做嘢" },
  pc_desk: { group: "work", verb: "去做嘢" },
  table: { group: "work", verb: "去坐" },
  fridge: { group: "use", verb: "去用" },
  coffee_machine: { group: "use", verb: "去用" },
  water_dispenser: { group: "use", verb: "去用" },
  vending: { group: "use", verb: "去用" },
  microwave: { group: "use", verb: "去用" },
  counter: { group: "use", verb: "去用" },
  reception_counter: { group: "use", verb: "去用" },
  printer: { group: "use", verb: "去用" },
  snack_rack: { group: "use", verb: "去用" },
  pooltable: { group: "use", verb: "去玩" },
  fountain: { group: "view", verb: "去睇" },
  telescope: { group: "view", verb: "去睇" },
  tv: { group: "view", verb: "去睇" },
  whiteboard: { group: "view", verb: "去睇" },
  bookshelf: { group: "view", verb: "去睇" },
  piano: { group: "view", verb: "去彈" },
  aquarium: { group: "view", verb: "去睇" },
  fireplace: { group: "view", verb: "去睇" },
  task_board: { group: "view", verb: "去睇" },
  toilet: { group: "toilet", verb: "去用" },
  sink: { group: "toilet", verb: "去用" },
  bathtub: { group: "toilet", verb: "去用" },
  lamp: { group: "lamp", verb: "" },
  pendant_light: { group: "lamp", verb: "" },
  door: { group: "door", verb: "" },
};

export function classifyInteraction(
  item: { kind: string },
): FiAction | null {
  return FI_KINDS[item.kind] ?? null;
}

/** Gender routing for toilet pieces: only a gendered label
 *  restricts (女廁/男廁…); an unlabelled toilet/sink/bath is open
 *  to everyone. Vivy is female, CEO/COO male. */
export function toiletGender(
  item: { kind: string; label?: string | null },
): "female" | "male" | null {
  if (item.kind !== "toilet" && item.kind !== "sink"
    && item.kind !== "bathtub") return null;
  const label = item.label || "";
  if (/女|female|women/i.test(label)) return "female";
  if (/男|male|men/i.test(label)) return "male";
  return null;
}

export interface FiEligibility {
  ok: boolean;
  /** Grey-out reason in words; empty when ok. */
  reason: string;
}

/** May `who` be called to this piece right now? All seats are
 *  public (Leo 2026-12-31): only a fully locked seat (one
 *  character per slot) and gendered toilets grey out. `locks` is
 *  the page seat-lock map; a seat locked by `who` stays ok. */
export function interactionEligibility(
  who: FiWho,
  item: SeatItemLike,
  _items: readonly SeatItemLike[],
  locks: Record<string, string>,
): FiEligibility {
  const gender = toiletGender(item);
  if (gender === "female" && who !== "vivy")
    return { ok: false, reason: "女廁，Vivy 先入得" };
  if (gender === "male" && who === "vivy")
    return { ok: false, reason: "男廁，CEO/COO 先入得" };
  if (isSeatKind(item.kind) && item.kind !== "desk"
    && item.kind !== "workstation") {
    const slots = seatSlotCount(item);
    let free = false;
    for (let s = 0; s < slots; s++) {
      const held = locks[`${item.id}:${s}`];
      if (!held || held === who) { free = true; break; }
    }
    if (!free) return { ok: false, reason: "有人坐緊" };
  }
  return { ok: true, reason: "" };
}

/* ---- lamp manual override ----
   Day/night auto level stays the default (Leo: 夜晚開燈，日抖關).
   A manual toggle overrides until the next day/night phase switch,
   then auto resumes. Toggling back to what auto would do clears
   the override immediately. Phase is the auto level's side of
   0.5, so dusk/dawn ramps count as the switch. */
export interface LampOverride {
  on: boolean;
  phase: "day" | "night";
}

export function lampPhase(autoLevel: number): "day" | "night" {
  return autoLevel > 0.5 ? "night" : "day";
}

export function lampOverrideExpired(
  override: LampOverride,
  autoLevel: number,
): boolean {
  return override.phase !== lampPhase(autoLevel);
}

/** Effective 0..1 level for one fixture. */
export function lampEffectiveLevel(
  autoLevel: number,
  override: LampOverride | null | undefined,
): number {
  if (!override || lampOverrideExpired(override, autoLevel))
    return autoLevel;
  return override.on ? 1 : 0;
}

/** Toggle from the currently effective on/off state. Returns the
 *  new override, or null when the toggle lands back on auto. */
export function nextLampOverride(
  effectiveOn: boolean,
  autoLevel: number,
): LampOverride | null {
  const want = !effectiveOn;
  const autoOn = lampPhase(autoLevel) === "night";
  if (want === autoOn) return null;
  return { on: want, phase: lampPhase(autoLevel) };
}

/* ---- door manual toggle ----
   Manual open holds 5s then the existing closing logic takes over
   (zone-occupied / arc-blocker safety unchanged); manual close
   just clears the hold and asks to close — updateDoors still
   refuses to close on someone in the doorway. */
export const DOOR_MANUAL_HOLD_MS = 5000;

export function doorManualToggle(
  state: string,
  now: number,
): { action: "open" | "close"; manualUntil: number } {
  if (state === "open" || state === "opening")
    return { action: "close", manualUntil: 0 };
  return { action: "open", manualUntil: now + DOOR_MANUAL_HOLD_MS };
}
