// Horizontal ambient occlusion for the ground plane. Walls use the same
// solid intervals as pathfinding, so a door opening admits light. The field
// is rebuilt only when occluders change, never per camera movement.
import { isWallKind, worldColliders } from './doorAttach.js'

const strength = {
  desk:.27, pc_desk:.29, workstation:.31, table:.20, chair:.17, bench:.17,
  sofa:.48, armchair:.42, bookshelf:.65, wardrobe:.60, bed:.40, smallbed:.34,
  counter:.53, reception_counter:.50, fridge:.60, coffee_machine:.40,
  water_dispenser:.32, microwave:.40, snack_rack:.55, sink:.44, toilet:.27,
  plant:.26, flowerbed:.22, vending:.5, bathtub:.4, printer:.28, piano:.50
}

export function ambientFootprints(items) {
  const out=[]
  for (const item of items) {
    if (item.hidden || !Number.isFinite(item.x) || !Number.isFinite(item.z) ||
        !(item.w>0 && item.d>0)) continue
    if (isWallKind(item.kind)) {
      const glass=item.style ? item.style==='mint_glass' :
        item.kind==='glasswall'||item.kind==='wall_glass_mint'
      const segments=(item.attachments?.length || item.kind==='doorwall') ? worldColliders(item) : [item]
      for (const seg of segments) {
        out.push([seg.x,seg.z,seg.w,.10,seg.rot||0,glass ? .22 : .88,1])
      }
    } else if (Object.hasOwn(strength,item.kind)) {
      out.push([item.x,item.z,item.w*.90,item.d*.86,item.rot||0,strength[item.kind],0])
    }
  }
  return out
}

// A short-range falloff grounds feet/cabinets. The wider lobe models
// occluded skylight and warm reflected light on the floor near partitions.
// Independent coverage accumulates at corners without dark seams between
// adjacent wall panels (wall influence uses max along each principal axis).
export function bakeAmbientField(shapes, pixels=384) {
  const data=new Uint8Array(pixels*pixels*4)
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(const [x,z,w,d] of shapes){
    const r=Math.max(w,d)*.71+2
    x0=Math.min(x0,x-r);z0=Math.min(z0,z-r)
    x1=Math.max(x1,x+r);z1=Math.max(z1,z+r)
  }
  if(!shapes.length)return {data,rect:[0,0,1,1]}
  const width=Math.max(8,x1-x0), depth=Math.max(8,z1-z0)
  const dx=width/pixels,dz=depth/pixels
  for(const [x,z,w,d,rot,weight,wall] of shapes){
    const a=rot*Math.PI/180, c=Math.cos(a),s=Math.sin(a)
    const reach=wall?1.25:.58
    const rx=(Math.abs(c)*w+Math.abs(s)*d)/2+reach
    const rz=(Math.abs(s)*w+Math.abs(c)*d)/2+reach
    const xStart=Math.max(0,Math.floor((x-rx-x0)/dx))
    const xEnd=Math.min(pixels,Math.ceil((x+rx-x0)/dx))
    const zStart=Math.max(0,Math.floor((z-rz-z0)/dz))
    const zEnd=Math.min(pixels,Math.ceil((z+rz-z0)/dz))
    const channel=wall?(Math.abs(c)>.707?0:1):2
    for(let j=zStart;j<zEnd;j++){
      const v=z0+(j+.5)*dz-z
      for(let i=xStart;i<xEnd;i++){
        const u=x0+(i+.5)*dx-x
        const du=Math.max(0,Math.abs(u*c-v*s)-w/2)
        const dv=Math.max(0,Math.abs(u*s+v*c)-d/2)
        const dist=Math.sqrt(du*du+dv*dv)
        if(dist>=reach)continue
        const falloff=1-dist/reach,offset=4*(j*pixels+i)
        const horizon=weight*falloff*falloff
        const mask=horizon*(wall ? .54+.46*Math.exp(-dist*9) : 1)
        data[offset+channel]=Math.max(data[offset+channel],Math.round(255*mask))
        if(wall)data[offset+3]=Math.max(data[offset+3],Math.round(255*horizon))
      }
    }
  }
  return {data,rect:[x0,z0,1/width,1/depth]}
}
