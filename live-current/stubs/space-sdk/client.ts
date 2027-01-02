// Local-development stub, see ../index.ts. createActionClient POSTs
// {action, args} to the local server root /actions; without a host serving
// that endpoint, calls will fail locally.
import { QueryClient } from "@tanstack/react-query";
export const spaceQueryClient = new QueryClient();
export function useSpaceViewer() { return null; }
export type ApiRequest<T, K extends keyof T> = T[K] extends { request: infer R } ? R : any;
export type ApiResponse<T, K extends keyof T> = T[K] extends { response: infer R } ? R : any;
export function createActionClient<T>(): T {
  return new Proxy({}, { get: (_t, action: string) => async (args: unknown) => {
    const res = await fetch("/actions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, args }) });
    if (!res.ok) {
      const detail = await res.json().then((body: any) => typeof body?.error === "string" ? body.error.slice(0, 160) : "").catch(() => "");
      throw new Error(`action ${action} failed: ${res.status}${detail ? " — " + detail : ""}`);
    }
    return res.json();
  } }) as T;
}
