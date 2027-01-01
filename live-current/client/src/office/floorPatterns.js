import { CREAM_GRASS } from './creamStyle.js';
// Shared source for the authored GLB textures and immediate fallback.
export function drawFloorPattern(style,ctx,w,h){
    /* cream style palettes: every floor style in the cream family,
       pattern/tone distinction between styles preserved (dark =
       warm walnut-cream, still darkest; grass = cream green
       (CREAM_GRASS, Animal-Crossing pale); carpet =
       oat with a sage accent tile; marble = cream terrazzo) */
    var P={oak:['#e8d0a8','#dcbf94','#c9a87c'],dark:['#b08d64','#a5835e','#8a6f55'],
      white:['#fff9e8','#f6ecd9','#e3d3b8'],marble:['#fdf6e9','#f2e6d3','#d9c9a8'],
      tatami:['#e9dfc0','#ded2ac','#a9ba7d'],stone:['#e0d4bc','#d3c4a4','#bfae94'],
      grass:[CREAM_GRASS.base,CREAM_GRASS.mid,CREAM_GRASS.deep],sand:['#f6e3b8','#eed9a8','#e2c98f'],
      concrete:['#e9dcc4','#ded0b4','#cbbfa8'],carpet:['#f2e6d3','#ead9c2','#d9c9a8'],
      plain:['#f6ecd9','#ead9c2','#d9c9a8']}[style]||['#f6ecd9','#ead9c2','#d9c9a8'];
    ctx.fillStyle=P[0];ctx.fillRect(0,0,w,h);
    if(style==='oak'||style==='dark'||style==='plain'){
      for(var r=0;r<4;r++){ctx.fillStyle=r%2?P[1]:P[0];
        ctx.fillRect(0,r*h/4,w,h/4-3);
        ctx.fillStyle=P[2];ctx.fillRect((r%2)*w/2,r*h/4,3,h/4-3);
        for(var i=0;i<14;i++){ctx.fillStyle='rgba(138,111,85,.14)';
          ctx.fillRect(0,r*h/4+4+i*(h/4-8)/14,w,1);}}
    }else if(style==='tatami'){
      ctx.strokeStyle=P[2];ctx.lineWidth=14;ctx.strokeRect(7,7,w-14,h-14);
      ctx.fillStyle=P[1];ctx.fillRect(w/2-2,0,4,h);
      for(var i2=0;i2<40;i2++){ctx.fillStyle='rgba(120,110,60,.15)';
        ctx.fillRect(0,i2*h/40,w,1);}
    }else if(style==='grass'||style==='sand'||style==='carpet'){
      for(var gy=0;gy<8;gy++)for(var gx=0;gx<8;gx++){
        ctx.fillStyle=(gx+gy)%2?P[1]:P[0];
        ctx.fillRect(gx*w/8,gy*h/8,w/8,h/8);}
      for(var i3=0;i3<500;i3++){ctx.fillStyle=P[2];
        ctx.fillRect((i3*73)%w,(i3*149)%h,2,2);}
      if(style==='carpet'){ctx.fillStyle='#c9d2b8'; /* sage accent tile */
        ctx.fillRect(w*0.62,h*0.62,w/8,h/8);}
    }else{
      var n=style==='marble'||style==='concrete'?2:4;
      for(var ty=0;ty<n;ty++)for(var tx2=0;tx2<n;tx2++){
        ctx.fillStyle=(tx2+ty)%2?P[1]:P[0];
        ctx.fillRect(tx2*w/n+2,ty*h/n+2,w/n-4,h/n-4);}
      if(style==='marble'){ctx.strokeStyle='rgba(201,168,124,.55)'; /* terrazzo vein */
        ctx.lineWidth=2;for(var i4=0;i4<6;i4++){ctx.beginPath();
          ctx.moveTo((i4*61)%w,0);ctx.lineTo((i4*61+80)%w,h);ctx.stroke();}}
    }
}
