// Local-development stub for the Muse platform-provided @hatch/space-sdk.
// On the Muse host the real SDK is supplied by the platform; this stub only
// exists so `bun install` and local typecheck/build work outside Muse.
// It does NOT provide the host DB, auth, or action routing.
export { z } from "zod";
export type Ctx = any;
export type ActionsModule = Record<string, any>;
export function defineAction(def: any) { return def; }
