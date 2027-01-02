// Stage 6.2: illuminate actual bulb geometry. Never attach a transparent
// billboard to a lamp: override-depth passes can turn its entire quad into
// a visible rectangle. The existing PointLight pool supplies room lighting.
export function applyLampEmission(f,level){
  level=Math.max(0,Math.min(1,Number.isFinite(level)?level:0));
  const bulb=f.bulbMat;
  if(bulb?.color){
    bulb.color.copy(f.bulbOff).lerp(f.bulbOn,level);
    // MeshBasicMaterial is the actual bulb's unlit surface; linear HDR color
    // triggers Bloom on capable tiers and tone maps normally on direct paths.
    if(bulb.isMeshBasicMaterial)bulb.color.multiplyScalar(1+2.25*level);
    else if(bulb.emissive){
      bulb.emissive.copy(f.bulbOn);bulb.emissiveIntensity=2.25*level;
    }
  }
  if(f.shadeMat?.emissive)f.shadeMat.emissiveIntensity=f.shadeEmissive*level;
}
