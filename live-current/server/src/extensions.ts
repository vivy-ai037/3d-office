import {staffActions} from "./staff";
import { defineAction, z } from "@hatch/space-sdk";
import { and, eq, gt, lt, desc } from "drizzle-orm";
import * as schema from "./schema";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const palette = z.object({low:hex, mid:hex, high:hex, accent:hex});
const guest = z.object({
  id:z.string().uuid(), name:z.string().trim().min(1).max(16), color:hex,
  x:z.number().min(-60).max(60), z:z.number().min(-60).max(60),
});
const ttl = 45000;
const v = schema.visitors;
import {vivy1} from "./assets/vivy1-look";
import {legacy} from "./assets/legacy-look";
import {vroid} from "./assets/vroid-look";
// Default hero models use the existing Actions transport (works in Muse
// blob iframes). Keep original bytes in one authored source per model.
import {CEO_RIGGED_DATA_BYTES,CEO_RIGGED_DATA_GZIP_B64} from "../../client/src/assets/ceo-rigged-data";
import {COO_RIGGED_DATA_BYTES,COO_RIGGED_DATA_GZIP_B64} from "../../client/src/assets/coo-rigged-data";
const looks={vivy1,legacy,vroid};
const heroLooks={
  ceo:{bytes:CEO_RIGGED_DATA_BYTES,parts:CEO_RIGGED_DATA_GZIP_B64},
  coo:{bytes:COO_RIGGED_DATA_BYTES,parts:COO_RIGGED_DATA_GZIP_B64}
};
import {vivyNew} from "./assets/vivy-trial-standard";
import {vivyNewLite} from "./assets/vivy-trial-lite";
import {furnitureCatalog,furniturePayloads} from "./assets/furniture";
export const extensions = {
  ...staffActions,
  listOfficeAssets: defineAction({
    description:"List the static GLB furniture models that replace the old procedural items and footprint contracts.",
    request:z.object({}),
    response:z.object({assets:z.array(z.object({id:z.string(),kind:z.string(),label:z.string(),w:z.number(),d:z.number(),seatTop:z.number().nullable(),sha256:z.string(),bytes:z.number(),variant:z.enum(["standard","lite"]).nullable(),instanced:z.boolean(),color:z.enum(["teal","black"]).nullable(),always:z.boolean()}))}),
    async handler(){return {assets:[...furnitureCatalog]};},
  }),
  getOfficeAsset: defineAction({
    description:"Get a catalogued furniture GLB, compressed for Muse's embedded page.",
    request:z.object({id:z.string().max(64)}),
    response:z.object({bytes:z.number(),chunk:z.string()}),
    async handler(_ctx,args){
      if(!Object.hasOwn(furniturePayloads,args.id))throw new Error("Unknown furniture asset");
      return furniturePayloads[args.id as keyof typeof furniturePayloads];
    },
  }),
  getOfficeLook: defineAction({
    description:"Load one character GLB, including the default CEO or COO, via the Actions transport.",
    request:z.object({id:z.enum(["ceo","coo","vivy1","legacy","vroid","vivyNew","vivyNewLite"])}),
    response:z.object({bytes:z.number(),chunk:z.string()}),
    async handler(_ctx,args){
      if(args.id==="ceo"||args.id==="coo"){
        const look=heroLooks[args.id];
        return {bytes:look.bytes,chunk:look.parts.join("")};
      }
      if(args.id==="vivyNew"||args.id==="vivyNewLite"){
        const look=args.id==="vivyNew"?vivyNew:vivyNewLite;
        return {bytes:look.bytes,chunk:look.parts.join("")};
      }
      return looks[args.id];
    },
  }),
  readTheme: defineAction({
    description:"Read shared office palette.",
    request:z.object({}), response:z.object({theme:palette.nullable()}),
    async handler(ctx){
      const [row]=await ctx.db<typeof schema>().select().from(schema.theme).limit(1);
      return {theme:row ? palette.parse(row) : null};
    },
  }),
  saveTheme: defineAction({
    description:"Replace shared office palette. Use only in trusted collaborative spaces.",
    request:palette, response:z.object({ok:z.boolean()}),
    async handler(ctx,args){
      await ctx.db<typeof schema>().insert(schema.theme).values({id:1,...args})
        .onConflictDoUpdate({target:schema.theme.id,set:args});
      ctx.invalidateQueries({queryKey:["office-theme"]});
      return {ok:true};
    },
  }),
  listVisitors: defineAction({
    description:"Read temporary guest avatars. Keys are never returned.",
    request:z.object({}), response:z.object({players:z.array(guest)}),
    async handler(ctx){
      const {id,name,color,x,z}=v;
      const players=await ctx.db<typeof schema>().select({id,name,color,x,z}).from(v)
        .where(gt(v.seen,Date.now()-ttl)).orderBy(desc(v.seen)).limit(32);
      return {players};
    },
  }),
  visitOffice: defineAction({
    description:"Join or refresh a guest with private per-session key every 15 seconds. Set leave to exit.",
    request:guest.extend({key:z.string().uuid(),leave:z.boolean()}),
    response:z.object({ok:z.boolean()}),
    async handler(ctx,args){
      const db=ctx.db<typeof schema>();
      const {key,leave,...player}=args;
      const owner=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))))
        .map(b=>b.toString(16).padStart(2,"0")).join("");
      const own=and(eq(v.id,args.id),eq(v.owner,owner));
      const seen=Date.now();
      const [old]=await db.select().from(v).where(eq(v.id,args.id));
      if(old && old.owner!==owner)return {ok:false};
      if(leave)await db.delete(v).where(own);
      else {
        await db.delete(v).where(lt(v.seen,seen-ttl));
        const rows=await db.insert(v).values({...player,owner,seen})
          .onConflictDoUpdate({target:v.id,set:{...player,seen},setWhere:eq(v.owner,owner)})
          .returning({id:v.id});
        if(!rows.length)return {ok:false};
      }
      if(leave||!old||old.seen<=seen-ttl||old.name!==player.name||old.color!==player.color||
        old.x!==player.x||old.z!==player.z)ctx.invalidateQueries({queryKey:["office-visitors"]});
      return {ok:true};
    },
  }),

};
