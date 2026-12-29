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
import { COO_GLB_B64 } from "./office/coo-vroid-data";
import "./office/office.css";

type PushPayload = {
  reason: string;
  ceoQuota: number;
  cooQuota: number;
  ceoWorking: boolean | null;
  cooWorking: boolean | null;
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
    | "workstation"
    | "desk" | "chair" | "sofa" | "table"
    | "plant" | "bookshelf" | "rug" | "lamp" | "tv" | "whiteboard"
    | "fridge" | "counter" | "tree" | "decor"
    | "glasswall" | "door" | "pillar" | "stairs" | "railing" | "curtain" | "bed" | "wardrobe" | "armchair" | "piano" | "sink" | "toilet" | "bathtub" | "aquarium" | "fireplace" | "vending" | "screen" | "painting" | "mirror" | "clock"
    | "pooltable" | "smallbed" | "printer" | "cat_chair";
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
  exist: string | null;
  hidden: boolean;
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
    __officeLoader?: {
      mark: (key: string) => void;
      hide: () => void;
      msg: (text: string) => void;
    };
    __COO_GLB_B64?: string;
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
    // script (innerHTML scripts do not run): hides when the scene marks
    // itself drawn and the layout has loaded; 12s safety timeout.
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
      setTimeout(() => loader.hide(), 12_000);
    }
    window.__COO_GLB_B64 = COO_GLB_B64;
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
      | "desk" | "meeting" | "coffee" | "goto" | "ceo" | "coo"
      | "use" | "wave" | "idle" | "routine";
    window.__officeSendCommand = async (who: string, command: string) => {
      await api.setCommand({
        who: who === "ceo" ? "ceo" : "coo",
        command: command as CharCommand,
      });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    window.__officeSendGoto = async (who: string, x: number, z: number) => {
      await api.moveTo({ who: who === "ceo" ? "ceo" : "coo", x, z });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
    window.__officeSendCooCommand = async (command: string) => {
      await window.__officeSendCommand?.("coo", command);
    };
    window.__officeSay = async (who: string, text: string) => {
      await api.say({ who: who === "ceo" ? "ceo" : "coo", text });
      await queryClient.invalidateQueries({ queryKey: ["office-state"] });
    };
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
              } else if (reason === "status") {
                await api.setStatus({ who: "ceo", working: payload.ceoWorking });
                await api.setStatus({ who: "coo", working: payload.cooWorking });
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
      initOffice();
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
