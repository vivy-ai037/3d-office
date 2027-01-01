// 3D Office Live — same Animal Crossing office as the static build, now
// server-backed: quota bars, working/idle, the shared task board and
// presence live in the database. Changes push to open pages immediately
// over the host's realtime (WebSocket) channel — commands no longer wait
// for a 5s poll — and local edits go straight back through actions, so
// every device (and Leo) sees the same office.

import { memo, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSpaceViewer } from "@hatch/space-sdk/client";
import { api } from "./api";
import { OFFICE_MARKUP } from "./office/markup";
import { initOffice } from "./office/scene";
import "./office/office.css";
import "./office/responsive.css";
import {useOfficeExtras} from "./useOfficeExtras";

// Vivy's GLB (1,822,340 bytes; 1024 JPEG textures like CEO/COO,
// owner decision 2026-12-30 — the 4096 original, 28,783,868 bytes,
// is kept unbundled in backups/) ships as gzip+base64 in the
// server bundle and arrives in 6MB slices over the actions
// channel — the blob iframe cannot fetch ./assets.
// Measured 2026-12-30: 1,844,060 base64 chars = 1 slice
// (was 36,040,684 chars = 7 slices). The scene starts this fetch
// at init,
// in parallel with the CEO/COO bundle decode (network-bound,
// sliced decode yields), instead of only after CEO/COO finished
// plus an idle wait — that serial wait was pure added latency.
// Concurrency is capped at 3 so at most three 6MB JSON payloads
// parse on the main thread in one burst; slices assemble by
// index regardless of arrival order, one retry each, and the
// scene SHA-256-verifies the decoded GLB before use.
const VIVY_GLB_CHUNK_COUNT = 1;
const VIVY_GLB_FETCH_CONCURRENCY = 3;
let vivyGlbPromise: Promise<string[]> | null = null;
function fetchVivyGlbB64(): Promise<string[]> {
  if (!vivyGlbPromise) {
    const fetchChunk = async (index: number) => {
      try {
        return await api.getVivyGlbChunk({ index });
      } catch {
        return api.getVivyGlbChunk({ index });
      }
    };
    vivyGlbPromise = (async () => {
      const chunks: string[] = [];
      let total = VIVY_GLB_CHUNK_COUNT;
      let next = 0;
      const worker = async () => {
        while (next < total) {
          const index = next++;
          const r = await fetchChunk(index);
          // Trust the server's slice count over the constant: if
          // the GLB ever changes size, fetch the extra slices too
          // (scripts/check-vivy-glb-load.mjs locks the constant).
          if (r.total > total) total = r.total;
          chunks[r.index] = r.chunk;
        }
      };
      await Promise.all(
        Array.from(
          { length: VIVY_GLB_FETCH_CONCURRENCY },
          () => worker(),
        ),
      );
      if (chunks.length !== total || chunks.some((c) => !c))
        throw new Error("Vivy GLB slices incomplete");
      return chunks;
    })();
    // A failed fetch must not poison the cache: the scene's
    // retry button calls again and gets a fresh fetch.
    vivyGlbPromise.catch(() => { vivyGlbPromise = null; });
  }
  return vivyGlbPromise;
}

type PushPayload = {
  reason: string;
  ceoQuota: number;
  cooQuota: number;
  vivyQuota: number | null;
  ceoWorking: boolean | null;
  cooWorking: boolean | null;
  vivyWorking: boolean | null;
  tasks: { id: number | null; text: string; status: "todo" | "doing" | "done" }[];
};

type LayoutItem = {
  id: string;
  kind:
    | "room" | "wall" | "doorwall" | "floor" | "floor_oak" | "floor_dark"
    | "floor_white" | "floor_marble" | "floor_tatami" | "floor_stone"
    | "floor_grass" | "floor_sand" | "floor_concrete" | "floor_carpet"
    | "fountain" | "bench" | "cherry_tree" | "flowerbed" | "telescope"
    | "reception_counter" | "task_board" | "coffee_machine" | "microwave"
    | "water_dispenser" | "snack_rack" | "pendant_light" | "sign"
    | "workstation" | "pc_desk"
    | "desk" | "chair" | "sofa" | "table"
    | "plant" | "bookshelf" | "rug" | "lamp" | "tv" | "whiteboard"
    | "fridge" | "counter" | "tree" | "decor"
    | "glasswall" | "door" | "pillar" | "stairs" | "railing" | "curtain" | "bed" | "wardrobe" | "armchair" | "piano" | "sink" | "toilet" | "bathtub" | "aquarium" | "fireplace" | "vending" | "screen" | "painting" | "mirror" | "clock"
    | "pooltable" | "smallbed" | "printer" | "cat_chair"
    | "nook_lamp" | "nook_coffee" | "nook_planter" | "nook_journal"
    | "toilet_men_sign" | "toilet_women_sign"
    | "wall_cream_panel" | "wall_glass_mint" | "wall_wood_slat";
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
  exist: string | null;
  hidden: boolean;
  // Player-set main-chair owner; absent/null = unset (old scenes).
  seatOwner?: "ceo" | "coo" | "vivy" | "public" | null;
  style?: string;
  attachments?: { id: string; type: "door" | "window"; style: string;
    along: number; w: number; h: number; sill: number }[];
  wallId?: string;
  attachId?: string;
  doorStyle?: string;
};

type SceneSummary = {
  id: number;
  name: string;
  preset: boolean;
  itemCount: number | null;
  updatedAt: string;
};

type LayoutPayload = {
  items: LayoutItem[];
  hasLayout: boolean;
  updatedAt: string | null;
  activeSceneId: number | null;
  scenes: SceneSummary[];
};

declare global {
  interface Window {
    __officeApply?: (data: unknown, source: string, isLive: boolean) => void;
    __officePush?: (payload: PushPayload) => void;
    __officePresence?: (role: string) => void;
    __officeRefresh?: () => void;
    __officeApplyLayout?: (payload: LayoutPayload) => void;
    __officeLayoutSave?: (items: LayoutItem[]) => Promise<LayoutPayload>;
    __officeSceneSave?: (name: string, items: LayoutItem[]) => Promise<LayoutPayload>;
    __officeSceneApply?: (id: number) => Promise<LayoutPayload>;
    __officeSceneDelete?: (id: number) => Promise<LayoutPayload>;
    __officeSendCooCommand?: (command: string) => Promise<void>;
    __officeSendCommand?: (who: string, command: string) => Promise<void>;
    __officeSendGoto?: (who: string, x: number, z: number) => Promise<void>;
    __officeSay?: (who: string, text: string) => Promise<void>;
    __officeRecordDoorEvents?: (events: {
      actor: "ceo" | "coo" | "vivy";
      event: "stand" | "reach_peak" | "door_peak" | "pass" | "closed";
      x: number; z: number; doorReach: number;
      doorId: string; angleDeg: number; clientAt: string;
    }[]) => Promise<{ ok: boolean; recorded: number }>;
    __officeVivyGlbB64?: () => Promise<string[]>;
    __officeLoader?: {
      mark: (key: string) => void;
      hide: () => void;
      msg: (text: string) => void;
    };
  }
}

function tabClientId(): string {
  const key = "3d-office-live-client-id";
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const id = `tab-${Math.random().toString(36).slice(2, 12)}`;
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return `tab-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function App() {
  // Subscribe to the host realtime channel: this is what lets server
  // pushes (goto commands, speech, quota) reach this page immediately
  // instead of waiting for a poll.
  useSpaceViewer();
  const queryClient = useQueryClient();
  const clientIdRef = useRef(tabClientId());
  const roleRef = useRef("訪客");
  const latestStateRef = useRef<unknown>(null);
  const latestLayoutRef = useRef<LayoutPayload | null>(null);
  const pushTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const state = useQuery({
    queryKey: ["office-state", clientIdRef.current],
    queryFn: () => api.getState({ clientId: clientIdRef.current }),
    // Realtime push is the command path; this slow interval is only a
    // safety resync (presence expiry, a missed push while backgrounded).
    refetchInterval: 60_000,
  });

  const layout = useQuery({
    queryKey: ["office-layout"],
    queryFn: () => api.getLayout({}),
    staleTime: Infinity,
  });

  useEffect(() => {
    if (layout.data) {
      latestLayoutRef.current = layout.data;
      if (window.__officeApplyLayout) {
        window.__officeApplyLayout(layout.data);
      }
      // Loading screen (synced from the local package) hides once the
      // scene has drawn and the saved layout is in.
      window.__officeLoader?.mark("layout");
    } else if (layout.isError) {
      window.__officeLoader?.mark("layout");
    }
  }, [layout.data, layout.isError]);

  const heartbeat = useMutation({
    mutationFn: (role: string) =>
      api.heartbeat({ clientId: clientIdRef.current, role }),
    onError: () => {},
  });
  const heartbeatRef = useRef(heartbeat.mutate);
  heartbeatRef.current = heartbeat.mutate;

  // Local WebSocket push (/ws): invalidate queries so the UI refetches on server changes.
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const connect = () => {
      try {
        const proto = location.protocol === "https:" ? "wss:" : "ws:";
        ws = new WebSocket(`${proto}//${location.host}/ws`);
        ws.onopen = () => { retry = 0; };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.event === "state" || msg.event === "init" || msg.event === "sync") {
              void queryClient.invalidateQueries({ queryKey: ["office-state"] });
            }
            if (msg.event === "layout") {
              void queryClient.invalidateQueries({ queryKey: ["office-layout"] });
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!closed) {
            const delay = Math.min(30000, 2000 * Math.pow(1.5, retry++));
            timer = setTimeout(connect, delay);
          }
        };
        ws.onerror = () => { try { ws?.close(); } catch {} };
      } catch {}
    };
    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      try { ws?.close(); } catch {}
    };
  }, [queryClient]);

  // Apply every server snapshot to the scene (quota bars, dots, board,
  // presence). Runs when a push lands; the scene animates quota changes.
  useEffect(() => {
    if (state.data) {
      latestStateRef.current = state.data;
      if (window.__officeApply) {
        window.__officeApply(state.data, "server", true);
      }
    }
  }, [state.data]);

  useEffect(() => {
    // Guard on the canvas itself so a remount with fresh markup re-inits
    // the scene instead of leaving a blank HUD.
    if (document.querySelector("#scene canvas")) return;

    // Loading screen controller, ported from the local package's inline
    // script (innerHTML scripts do not run): hides when the first frame
    // has drawn and the saved layout is in (characters stream in
    // sequentially behind it). Safety timeout is stage-aware: if the
    // scene drew but the layout never arrived, open anyway; if nothing
    // drew, say which stage stalled and offer a reload button instead
    // of spinning forever (2026-12-30 "space broken" report).
    if (!window.__officeLoader) {
      const state = { scene: false, layout: false, hidden: false };
      const loader = {
        hide() {
          if (state.hidden) return;
          state.hidden = true;
          const el = document.getElementById("loader");
          if (el) {
            el.classList.add("out");
            setTimeout(() => el.parentNode?.removeChild(el), 650);
          }
        },
        mark(key: string) {
          if (key === "scene") state.scene = true;
          if (key === "layout") state.layout = true;
          if (state.scene && state.layout) loader.hide();
        },
        msg(text: string) {
          const m = document.getElementById("loaderMsg");
          if (m) m.textContent = text;
        },
      };
      window.__officeLoader = loader;
      const reloadBtn = document.getElementById("loaderReload");
      reloadBtn?.addEventListener("click", () => window.location.reload());
      setTimeout(() => {
        if (state.hidden) return;
        if (state.scene) {
          // Scene is drawn and interactive; only the layout fetch
          // stalled. Open with what's on screen.
          loader.hide();
          return;
        }
        loader.msg(
          state.layout
            ? "場景建立唔到（佈局已載入，但第一幀未畫出）。㩒下面重新載入再試。"
            : "載入逾時：佈局同場景都未準備好。㩒下面重新載入再試。",
        );
        if (reloadBtn) reloadBtn.hidden = false;
      }, 20_000);
    }
    window.__officeRefresh = () => {
      void queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    window.__officeLayoutSave = async (items: LayoutItem[]) => {
      const res = await api.saveLayout({ items });
      latestLayoutRef.current = res;
      return res;
    };
    window.__officeSceneSave = async (name: string, items: LayoutItem[]) => {
      const res = await api.saveScene({ name, items });
      latestLayoutRef.current = res;
      return res;
    };
    window.__officeSceneApply = async (id: number) => {
      const res = await api.applyScene({ id });
      latestLayoutRef.current = res;
      return res;
    };
    window.__officeSceneDelete = async (id: number) => {
      const res = await api.deleteScene({ id });
      latestLayoutRef.current = res;
      return res;
    };
    type CharCommand =
      | "desk" | "meeting" | "coffee" | "goto" | "ceo" | "coo" | "vivy"
      | "use" | "wave" | "idle" | "routine";
    const whoOf = (who: string) =>
      who === "ceo" ? ("ceo" as const) : who === "vivy" ? ("vivy" as const) : ("coo" as const);
    window.__officeSendCommand = async (who: string, command: string) => {
      await api.setCommand({
        who: whoOf(who),
        command: command as CharCommand,
      });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    window.__officeSendGoto = async (who: string, x: number, z: number) => {
      await api.moveTo({ who: whoOf(who), x, z });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    window.__officeSendCooCommand = async (command: string) => {
      await window.__officeSendCommand?.("coo", command);
    };
    window.__officeSay = async (who: string, text: string) => {
      await api.say({ who: whoOf(who), text });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    // Door-crossing evidence: the scene writes each real door phase
    // immediately as it happens. Errors and ok:false (stale presence)
    // propagate back so the scene requeues and retries the phase
    // instead of silently dropping it (the old fire-and-forget batch
    // is why only 'stand' ever reached the live log).
    window.__officeRecordDoorEvents = async (events) =>
      api.recordDoorEvents({ clientId: clientIdRef.current, events });
    window.__officeVivyGlbB64 = fetchVivyGlbB64;
    window.__officePresence = (role: string) => {
      roleRef.current = role;
      heartbeatRef.current(role);
    };
    window.__officePush = (payload: PushPayload) => {
      const reason = payload.reason;
      const existing = pushTimers.current[reason];
      if (existing) clearTimeout(existing);
      // Debounce slider drags; board/status edits land almost immediately.
      pushTimers.current[reason] = setTimeout(
        () => {
          void (async () => {
            try {
              if (reason === "quota") {
                await api.updateQuota({ who: "ceo", quota: payload.ceoQuota });
                await api.updateQuota({ who: "coo", quota: payload.cooQuota });
                // Vivy quota unknown until a real figure is reported:
                // never write an invented number for her.
                if (payload.vivyQuota !== null && payload.vivyQuota !== undefined)
                  await api.updateQuota({ who: "vivy", quota: payload.vivyQuota });
              } else if (reason === "status") {
                await api.setStatus({ who: "ceo", working: payload.ceoWorking });
                await api.setStatus({ who: "coo", working: payload.cooWorking });
                await api.setStatus({ who: "vivy", working: payload.vivyWorking });
              } else {
                await api.replaceTasks({ tasks: payload.tasks });
              }
              await queryClient.invalidateQueries({ queryKey: ["office-state"] });
            } catch {
              // The safety resync re-syncs from the server either way.
            }
          })();
        },
        reason === "quota" ? 500 : 150,
      );
    };

    try {
      window.__officeLoader?.msg("建立緊場景…");
      initOffice(api);
    } catch (err) {
      window.__officeLoader?.hide();
      const box = document.getElementById("err");
      if (box) {
        box.style.display = "block";
        box.textContent = `出咗少少問題：${err instanceof Error ? err.message : String(err)}`;
      }
    }
    if (latestStateRef.current && window.__officeApply) {
      window.__officeApply(latestStateRef.current, "server", true);
    }
    if (latestLayoutRef.current && window.__officeApplyLayout) {
      window.__officeApplyLayout(latestLayoutRef.current);
      window.__officeLoader?.mark("layout");
    }
    heartbeatRef.current(roleRef.current);
    const beat = setInterval(() => heartbeatRef.current(roleRef.current), 8000);
    return () => clearInterval(beat);
  }, [queryClient]);

  useOfficeExtras();
  return <OfficeHud />;
}

// Memoized so React re-renders (pushes, heartbeat) never reset the HUD
// markup — scene.ts owns this DOM subtree, canvas included.
const OfficeHud = memo(function OfficeHud() {
  return (
    <div
      // Static HUD markup ported from the original office; scene.ts binds
      // every control by id and owns all interaction inside it.
      dangerouslySetInnerHTML={{ __html: OFFICE_MARKUP }}
    />
  );
});
