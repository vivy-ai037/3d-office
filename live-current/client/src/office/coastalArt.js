// Phase 4: deterministic, seamless, once-baked canvas textures. No per-frame
// canvas drawing, images, network requests, or layout mutations.
import { stage4Parts } from './stage4FurnitureData.js';
function rng(seed) {
  return () => { seed = Math.imul(1664525,seed)+1013904223|0; return (seed>>>0)/4294967296; };
}
function wrapped(ctx,w,h,x,y,r,paint) {
  for(const dx of [-w,0,w]) for(const dy of [-h,0,h]) {
    const xx=x+dx, yy=y+dy;
    if(xx+r>=0 && xx-r<=w && yy+r>=0 && yy-r<=h) paint(xx,yy);
  }
}
export function paintCoastalGrass(ctx,w,h,base) {
  const rand=rng(4602);
  ctx.fillStyle=base; ctx.fillRect(0,0,w,h);
  for(let i=0;i<44;i++){
    const x=rand()*w,y=rand()*h,r=20+rand()*53;
    wrapped(ctx,w,h,x,y,r,(xx,yy)=>{
      const g=ctx.createRadialGradient(xx,yy,0,xx,yy,r);
      g.addColorStop(0,i%2?'rgba(245,250,206,.20)':'rgba(65,133,63,.13)');
      g.addColorStop(1,'rgba(135,175,91,0)');
      ctx.fillStyle=g;ctx.fillRect(xx-r,yy-r,r*2,r*2);
    });
  }
  ctx.lineCap='round';
  for(let i=0;i<250;i++){
    const x=rand()*w,y=rand()*h,l=3+rand()*5;
    ctx.strokeStyle=i%3?'rgba(64,131,65,.19)':'rgba(255,248,202,.32)';
    ctx.lineWidth=1.15;
    wrapped(ctx,w,h,x,y,10,(xx,yy)=>{
      ctx.beginPath();ctx.moveTo(xx,yy);ctx.quadraticCurveTo(xx-1,yy-l*.62,xx-3,yy-l);
      ctx.moveTo(xx,yy);ctx.quadraticCurveTo(xx+2,yy-l*.4,xx+4,yy-l*.82);ctx.stroke();
    });
  }
}
export function paintCoastalSea(ctx,w,h) {
  const rand=rng(2719);
  ctx.fillStyle='#4baac8';ctx.fillRect(0,0,w,h);
  for(let i=0;i<36;i++){
    const x=rand()*w,y=rand()*h,r=35+rand()*55;
    wrapped(ctx,w,h,x,y,r,(xx,yy)=>{
      const g=ctx.createRadialGradient(xx,yy,0,xx,yy,r);
      g.addColorStop(0,i%2?'rgba(134,220,215,.23)':'rgba(24,113,160,.18)');
      g.addColorStop(1,'rgba(66,162,189,0)');ctx.fillStyle=g;ctx.fillRect(xx-r,yy-r,r*2,r*2);
    });
  }
  ctx.lineCap='round';
  for(let row=0;row<9;row++)for(let col=0;col<7;col++){
    const x=(col+.5+(row%2)*.35)*w/7+(rand()-.5)*32;
    const y=(row+.5)*h/9+(rand()-.5)*20;
    const l=8+rand()*19,a=2+rand()*2;
    wrapped(ctx,w,h,x,y,l+8,(xx,yy)=>{
      ctx.strokeStyle='rgba(209,250,242,.35)';ctx.lineWidth=1.8;
      ctx.beginPath();ctx.moveTo(xx-l,yy);ctx.bezierCurveTo(xx-l*.3,yy-a,xx+l*.3,yy+a,xx+l,yy);ctx.stroke();
      ctx.strokeStyle='rgba(27,123,159,.18)';ctx.lineWidth=2.6;
      ctx.beginPath();ctx.moveTo(xx-l*.7,yy+5);ctx.quadraticCurveTo(xx,yy+3,xx+l*.6,yy+5);ctx.stroke();
    });
  }
}
// Same source part dimensions as the authored GLBs. Preview, ghost and
// fallback remain available even when the server catalogue is offline.
export function buildCoastalFurniture(g,item,{box,sph}) {
  const spec=stage4Parts[item.kind];
  if(!spec)return false;
  const sx=item.w/spec.w,sz=item.d/spec.d;
  for(const [kind,pos,size,color,r] of spec.parts){
    const [x,y,z]=pos,[w,h,d]=size;
    if(kind==='box')box(g,w*sx,h,d*sz,color,x*sx,y,z*sz,{round:Math.min(r*sx,r*sz,r),rough:.78});
    else sph(g,1,color,x*sx,y,z*sz,{sx:w*sx/2,sy:h/2,sz:d*sz/2,seg:10,rough:.78});
  }
  return true;
}
// Existing tree items only; never add vegetation to the saved layout.
// Crown silhouettes and branch structure remain inside the original footprint.
export function buildCoastalTree(g,item,{cyl,sph}) {
  const s=Math.min(item.w,item.d)/2.5, cherry=item.kind==='cherry_tree';
  const height=cherry?3.45:2.75;
  cyl(g,.14*s,.23*s,height*.48*s,0x91694b,0,height*.24*s,0,{seg:10,rough:.9});
  for(const sign of [-1,1]){
    cyl(g,.055*s,.10*s,.66*s,0x91694b,sign*.23*s,height*.44*s,.025*s,{rz:-sign*.56,seg:8,rough:.9});
  }
  const cols=cherry?[0xe4a9c3,0xf3c2d3,0xf8d5dd]:[0x7fb66d,0x9bc47a,0xb2d38b];
  for(const [x,y,z,r,k] of [[0,.71,0,.89,0],[-.55,.64,.18,.62,1],[.58,.66,-.14,.61,1],[.12,.83,.13,.49,2],[-.16,.67,-.43,.52,0]]){
    sph(g,r*s,cols[k],x*s,y*height*s,z*s,{sy:.84,seg:14,rough:.95});
  }
  if(cherry)for(let j=0;j<6;j++){
    const a=j*Math.PI/3;
    sph(g,.075*s,0xffe8e2,Math.cos(a)*.81*s,height*.73*s,Math.sin(a)*.76*s,{seg:8,cast:false});
  }
}
