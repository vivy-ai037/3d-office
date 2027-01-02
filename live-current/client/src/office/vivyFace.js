// Measured Vivy face, source mesh is fused (eyes/lips baked in atlas).
// Small geometric expression targets + shader-driven lid/iris appearance.
// Text-driven visemes are not audio phoneme alignment.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export function installVivyFace(T,mesh){
  const g=mesh.geometry,p=g.attributes.position;
  if(g.morphAttributes.position?.length)throw Error('Vivy face expects measured neutral mesh');
  const targets=['smile','mouthOpen','mouthRound','browLift','blinkLids'].map(()=>new Float32Array(p.count*3));
  let count=0;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ax=Math.abs(x),front=smooth(.047,.068,z);
    const lip=front*(1-smooth(.014,.023,ax))*(1-smooth(.007,.013,Math.abs(y-.988)));
    const corner=smooth(.004,.015,ax)*lip;
    const brow=front*smooth(.010,.018,ax)*(1-smooth(.034,.043,ax))*(1-smooth(.003,.008,Math.abs(y-1.035)));
    const eye=front*(1-smooth(.016,.024,Math.abs(ax-.0265)))*(1-smooth(.008,.016,Math.abs(y-1.0255)))*(1-smooth(.085,.090,z));
    if(lip>.001||brow>.001||eye>.001)count++;
    targets[0][i*3]=x*.045*lip;targets[0][i*3+1]=.005*corner-.001*lip;
    targets[1][i*3+1]=(y-.988)*.65*lip;targets[1][i*3+2]=.0015*lip;
    targets[2][i*3]=-x*.23*lip;targets[2][i*3+1]=(y-.988)*.48*lip;targets[2][i*3+2]=.003*lip;
    targets[3][i*3+1]=.003*brow;
    targets[4][i*3+1]=-(y-1.0245)*.68*eye;
    targets[4][i*3+2]=-.0018*eye;
  }
  g.morphTargetsRelative=true;g.morphAttributes.position=targets.map(a=>new T.BufferAttribute(a,3));
  mesh.updateMorphTargets();mesh.morphTargetDictionary={smile:0,mouthOpen:1,mouthRound:2,browLift:3,blinkLids:4};
  return count;
}
export function createVivyFaceController(mesh,uniforms){
  let blinkNext=2.8,blinkStart=-1,lastTime=0,cycle=0;
  const state={blink:0,smile:0,open:0,round:0,brow:0};
  function tick(input,dt,snap=false){
    const t=Number.isFinite(input.t)?input.t:0,delta=clamp(Number.isFinite(dt)?dt:0,0,.1);
    if(t<lastTime||t-lastTime>2){blinkNext=t+2.6;blinkStart=-1;}
    lastTime=t;
    if(t>=blinkNext){blinkStart=t;cycle++;blinkNext=t+2.6+(Math.sin(cycle*2.71)*.5+.5)*2.2;}
    let blink=0;
    if(blinkStart>=0){const d=t-blinkStart;blink=d<.075?smooth(0,.075,d):1-smooth(.10,.22,d);if(d>.22)blinkStart=-1;}
    const speaking=!!input.speaking,progress=clamp(input.speechProgress||0),text=String(input.speechText||'');
    const char=text[Math.min(text.length-1,Math.floor(progress*text.length))]||'';
    const pause=/[，。！？、,.!?;；\s]/.test(char);
    const voice=speaking&&!pause?(.16+.48*Math.pow(Math.sin(t*14),2)):0;
    const rounded=speaking&&!pause?(/[ouOwWuU哦喔嗚我好]/.test(char)?.8:.18+.24*Math.sin(t*5.6)**2):0;
    const goals={blink:input.blinkOverride==null?blink:clamp(input.blinkOverride),smile:input.waving?.70:speaking?.22:input.atDesk?.05:.12,
      open:input.openOverride==null?voice:clamp(input.openOverride),round:input.roundOverride==null?rounded:clamp(input.roundOverride),brow:input.waving?.55:speaking?.28:.05};
    if(input.smileOverride!=null)goals.smile=clamp(input.smileOverride);
    for(const k of Object.keys(state))state[k]=snap||k==='blink'?goals[k]:state[k]+(goals[k]-state[k])*(1-Math.exp(-delta*16));
    const m=mesh.morphTargetInfluences;
    m[0]=state.smile;m[1]=state.open;m[2]=state.round;m[3]=state.brow;m[4]=state.blink;
    uniforms.vivyExpression.value.set(state.blink,state.open,state.smile,state.round);
    
    return state;
  }
  return {tick,state};
}
