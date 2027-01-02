// Coastal office material collection. Original deterministic tile artwork.
// Texture relief is painted in the albedo; runtime 4D handles lighting.
// No external image source or runtime noise computation is needed.
const pi2=2*Math.PI
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const frac=x=>x-Math.floor(x)
const mod=(x,n)=>((x%n)+n)%n
const mix=(a,b,t)=>a+(b-a)*t
const smooth=t=>t*t*(3-2*t)
const ss=(a,b,x)=>smooth(clamp((x-a)/(b-a)))
function hash(x,y,seed){
  let n=Math.imul(x+seed*13,374761393)^Math.imul(y+seed*7,668265263)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967295
}
function noise(u,v,nx,ny,seed=0){
  const x=u*nx,y=v*ny,ix=Math.floor(x),iy=Math.floor(y),fx=smooth(frac(x)),fy=smooth(frac(y))
  const h=(a,b)=>hash(mod(a,nx),mod(b,ny),seed)
  return mix(mix(h(ix,iy),h(ix+1,iy),fx),mix(h(ix,iy+1),h(ix+1,iy+1),fx),fy)-.5
}
const edge=t=>Math.min(frac(t),1-frac(t))
const shade=(rgb,n)=>[rgb[0]+n,rgb[1]+n,rgb[2]+n,255]
function tint(a,b,t){return a.map((x,i)=>mix(x,b[i],t))}
function bevel(t,width=.045,depth=22){
  const f=frac(t)
  return -depth*(1-ss(0,width,f))+depth*.55*(1-ss(0,width,1-f))
}
function wood(u,v,seed=1){
  // u along the board, v across the grain, periodic in both axes.
  const warp=.018*noise(u,v,4,7,seed)+.009*Math.sin(pi2*(2*u+3*v))
  const grain=Math.sin(pi2*(29*(v+warp)+.2*Math.sin(pi2*3*u)))
  const fine=Math.sin(pi2*(97*(v+warp)+.3*Math.sin(pi2*(7*u+v))))
  const pores=noise(u,v,9,120,seed+4)
  const growth=noise(u,v,3,16,seed+3)
  return 5.5*grain+2*fine+11*growth+8*pores
}
function linen(u,v,seed=0){
  const weave=Math.sin(pi2*126*u)*Math.sin(pi2*126*v)
  return 4*weave+5*noise(u,v,44,44,seed)+3*noise(u,v,192,192,seed+1)
}
function plaster(u,v,seed=0){
  return 10*noise(u,v,5,5,seed)+5*noise(u,v,25,25,seed+1)+4*noise(u,v,103,103,seed+2)
}
function planks(u,v,rows,base,seed=0,stagger=true){
  const row=Math.floor(v*rows),j=frac(v*rows),x=u*2+(stagger?(row%2)*.5:0)
  const board=Math.floor(x),variation=(hash(mod(board,2),mod(row,rows),seed)-.5)*19
  const joint=Math.min(edge(x)*.5,edge(v*rows)/rows)
  if(joint<.0023)return shade(base,-37)
  return shade(base,variation+wood(u,v,seed)+bevel(v*rows,.035,19)+bevel(x,.012,13))
}
function tiles(u,v,n,base,seed=1,grout=0.007,detail=0){
  const a=u*n,b=v*n,ix=Math.floor(a),iy=Math.floor(b),j=Math.min(edge(a),edge(b))
  if(j<grout)return shade(base,-31)
  const varc=(hash(mod(ix,n),mod(iy,n),seed)-.5)*15
  return shade(base,varc+detail+bevel(a,.024,15)+bevel(b,.024,15))
}
function marble(u,v){
  const wave=u+v+.065*Math.sin(pi2*(v+u))+.025*Math.sin(pi2*(3*u-2*v))
  const branch=2*u-v+.055*Math.sin(pi2*(u+2*v))
  const a=Math.exp(-Math.pow(edge(wave)/.009,2)),b=Math.exp(-Math.pow(edge(branch)/.005,2))
  const halo=Math.exp(-Math.pow(edge(wave)/.042,2))
  return -29*a-12*b-9*halo+6*noise(u,v,7,7,2)
}
function carpet(u,v){
  const x=Math.floor(u*4),y=Math.floor(v*4),accent=mod(x+2*y,7)===4
  const base=accent?[162,177,155]:[208,193,170]
  return tiles(u,v,4,base,11,.008,linen((x+y)%2?v:u,(x+y)%2?u:v,9)*1.4)
}
function grass(u,v){
  let rgb=[154,185,133]
  const a=plaster(u,v,8)+14*noise(u,v,7,7,8)
  const n=9,x=u*n,y=v*n,ix=Math.floor(x),iy=Math.floor(y)
  // Irregular clusters of tiny, softly tapered blades. Periodic hash keeps the seams quiet.
  const px=frac(x)-.25-.45*hash(mod(ix,n),mod(iy,n),5)
  const py=frac(y)-.35-.3*hash(mod(ix,n),mod(iy,n),9)
  const blade=(dx,dy,angle)=>{
    const sx=dx*Math.cos(angle)+dy*Math.sin(angle),sy=-dx*Math.sin(angle)+dy*Math.cos(angle)
    return ss(.044,.005,Math.abs(sx))*ss(.18,.06,Math.abs(sy))
  }
  const b=Math.max(blade(px,py,.45),blade(px+.11,py+.05,-.55),blade(px-.11,py+.04,.85))
  return shade(rgb,a-20*b)
}
function wall(style,u,v){
  const n=plaster(u,v,3)
  if(style==='cream_panel'){
    // Four elegant painted wainscot bays and a low horizontal chair rail.
    let c=shade(v<.68?[242,232,213]:[220,207,183],n*.6)
    if(v>.66&&v<.69)return shade([230,216,191],bevel((v-.66)/.03,.18,25))
    if(v>.965)return shade([219,203,175],bevel((v-.965)/.035,.17,19))
    if(v>.705){
      const x=edge(u*4),y=Math.min(v-.705,.96-v)
      const d=Math.min(x*.25,y)
      const rim=ss(.009,.013,d)*(1-ss(.021,.028,d))
      c=shade(c,-21*rim+12*ss(.028,.031,d)*(1-ss(.036,.041,d)))
    }else{
      const seam=edge(u*4)
      c=shade(c,-9*(1-ss(.006,.013,seam)))
    }
    return c
  }
  if(style==='mint_glass'){
    // Slim warm anodised frame, translucent upper glass, frosted lower band.
    const frame=Math.min(edge(u)*2,edge(v)*2.5,Math.abs(u-.5)*2,Math.abs(v-.64)*2.5)
    if(frame<.032){
      const c=shade([167,156,130],bevel(frame/.032,.18,22)+3*noise(u,v,20,4,7))
      c[3]=255;return c
    }
    const frost=v>.64
    const c=shade(frost?[176,198,184]:[176,206,205],(frost?10:2)*noise(u,v,37,49,12)+4*Math.sin(pi2*(u*.5+v*.6)))
    const highlight=ss(.045,.032,frame)
    c[3]=frost?164:Math.round(69+highlight*32)
    return c
  }
  if(style==='wood_slat'){
    const f=frac(u*12),slot=Math.min(f,1-f)
    if(slot<.085)return shade([137,105,74],wood(v,u,15)*.35)
    const profile=bevel((f-.085)/.83,.11,27)
    const variation=(hash(Math.floor(u*12),0,4)-.5)*17
    return shade([211,178,132],variation+profile+wood(v,u,5))
  }
  if(style==='cream_padded'){
    const a=u*3,b=v*4,dx=edge(a),dy=edge(b)
    // Rounded rectangular upholstered panels, gentle cushion edges and linen surface.
    const d=Math.sqrt(Math.max(0,.085-dx)**2+Math.max(0,.10-dy)**2)
    const seam=ss(.056,.092,d)
    const bulge=ss(0,.18,dx)*ss(0,.18,dy)
    const stitch=ss(.035,.025,Math.abs(dx-.10))*ss(.12,.02,edge(v*68))
    return shade([229,217,194],-35*seam+8*bulge+linen(u,v,8)-7*stitch)
  }
  if(style==='cream_brick'){
    const row=Math.floor(v*10),a=u*4+(row%2)*.5,b=v*10
    const near=Math.min(edge(a),edge(b))
    if(near<.028)return shade([219,207,186],n*.42)
    const variation=(hash(mod(Math.floor(a),4),row,10)-.5)*27
    return shade([232,218,195],variation+bevel(a,.06,17)+bevel(b,.09,19)+n*.66)
  }
  if(style==='oak_plank')return planks(u,v,5,[199,160,112],13,true)
  // Cool greige microcement with soft trowel marks and a low skirting.
  if(v>.967)return shade([167,174,155],bevel((v-.967)/.033,.12,14))
  return shade([187,188,173],n*1.18+7*noise(u,v,4,8,15)+4*noise(u+.05*Math.sin(pi2*v),v,12,4,7))
}
function floor(style,u,v){
  if(style==='oak')return planks(u,v,5,[219,188,143],5,true)
  if(style==='dark')return planks(u,v,4,[149,109,74],12,true)
  if(style==='plain'){
    // Pale ash basketweave parquet. Four-by-four alternating grain blocks.
    const x=Math.floor(u*4),y=Math.floor(v*4)
    const a=frac(u*4),b=frac(v*4),vertical=(x+y)%2===0
    const jt=Math.min(edge(u*4),edge(v*4))
    if(jt<.009)return shade([209,185,149],-35)
    const t=vertical?a:b
    return shade([226,205,168],wood(vertical?v:u,vertical?u:v,7)+bevel(t*3,.035,14)+(hash(x,y,9)-.5)*15)
  }
  if(style==='white'){
    const terrazzo=hash(Math.floor(u*112),Math.floor(v*112),2)>.985?-18:0
    return tiles(u,v,4,[241,232,214],3,.010,terrazzo+plaster(u,v,6)*.6)
  }
  if(style==='marble')return tiles(u,v,2,[235,225,210],1,.004,marble(u,v))
  if(style==='tatami'){
    const border=Math.min(edge(u),edge(v))
    if(border<.055)return shade([151,171,125],linen(u,v,4)+bevel(border/.055,.11,16))
    const fiber=5*Math.sin(pi2*148*u)+6*noise(u,v,150,8,3)+linen(u,v,5)*.65
    return shade([220,207,162],fiber)
  }
  if(style==='stone')return tiles(u,v,3,[188,185,169],8,.012,plaster(u,v,9)*1.25)
  if(style==='grass')return grass(u,v)
  if(style==='sand')return shade([224,200,154],plaster(u,v,11)*.65+3*Math.sin(pi2*(7*v+1.4*Math.sin(pi2*u)))+5*noise(u,v,130,130,7))
  if(style==='concrete')return tiles(u,v,2,[193,187,172],7,.003,plaster(u,v,5)+5*noise(u,v,7,18,8))
  return carpet(u,v)
}
export function renderStructureTexture(family,style,width,height){
  const alpha=style==='mint_glass',channels=alpha?4:3
  const data=new Uint8Array(width*height*channels)
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=(i+.5)/width,v=(j+.5)/height
    const rgb=family==='wall'?wall(style,u,v):floor(style,u,v)
    for(let c=0;c<channels;c++)data[(j*width+i)*channels+c]=Math.round(clamp(rgb[c],0,255))
  }
  return {data,channels,alpha}
}
