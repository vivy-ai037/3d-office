import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import {staffLitePayloads} from "./assets/staff-lite";
const table = schema.officeStaff;
const coordinate = z.number().finite().min(-40).max(40);
const fields = z.object({
  name:z.string().trim().min(1).max(24),
  department:z.string().trim().max(32),
  model:z.enum(["female","male"]),
  mode:z.enum(["npc","bot","player"]),
});
const position=z.object({x:coordinate,z:coordinate});
const identifier=z.object({id:z.string().uuid()});
const record=fields.extend({...position.shape,...identifier.shape,updatedAt:z.number()});
const ok=z.object({ok:z.boolean()});
export const staffActions={
  getOfficeStaffLite:defineAction({
    description:"Fetch the on-demand, distance-optimized staff GLB; shared by all employees of the same model.",
    request:z.object({model:z.enum(["female","male"])}),
    response:z.object({bytes:z.number(),sha256:z.string(),chunk:z.string()}),
    async handler(_ctx,args){return staffLitePayloads[args.model];}
  }),
  listOfficeStaff:defineAction({
    description:"List persistent office employees for all collaborating clients. Independent of scene layout.",
    request:z.object({}), response:z.object({staff:z.array(record)}),
    async handler(ctx){return {staff:await ctx.db<typeof schema>().select().from(table).orderBy(table.id).limit(64)};}
  }),
  createOfficeStaff:defineAction({
    description:"Create a persistent employee using a catalogued staff model at an open floor coordinate.",
    request:fields.extend(position.shape),response:record,
    async handler(ctx,args){
      const db=ctx.db<typeof schema>();
      const rows=await db.select({id:table.id}).from(table).limit(64);
      if(rows.length>=64)throw new Error("Staff limit reached (64)");
      const row={...args,id:crypto.randomUUID(),updatedAt:Date.now()};
      await db.insert(table).values(row);
      ctx.invalidateQueries({queryKey:["office-staff"]});return row;
    }
  }),
  editOfficeStaff:defineAction({
    description:"Rename, change department, model or control classification of an existing employee.",
    request:fields.extend(identifier.shape),response:ok,
    async handler(ctx,args){
      const {id,...fields}=args;
      const rows=await ctx.db<typeof schema>().update(table).set({...fields,updatedAt:Date.now()}).where(eq(table.id,id)).returning({id:table.id});
      ctx.invalidateQueries({queryKey:["office-staff"]});return {ok:rows.length>0};
    }
  }),
  moveOfficeStaff:defineAction({
    description:"Set desired floor destination of an employee. Client walks via current layout pathfinding; blocked goals are declined by client.",
    request:position.extend(identifier.shape),response:ok,
    async handler(ctx,args){
      const rows=await ctx.db<typeof schema>().update(table).set({x:args.x,z:args.z,updatedAt:Date.now()}).where(eq(table.id,args.id)).returning({id:table.id});
      ctx.invalidateQueries({queryKey:["office-staff"]});return {ok:rows.length>0};
    }
  }),
  removeOfficeStaff:defineAction({
    description:"Remove a persistent employee. Built-in CEO, COO and Vivy are not part of this roster.",
    request:identifier,response:ok,
    async handler(ctx,args){
      const rows=await ctx.db<typeof schema>().delete(table).where(eq(table.id,args.id)).returning({id:table.id});
      ctx.invalidateQueries({queryKey:["office-staff"]});return {ok:rows.length>0};
    }
  }),
};
