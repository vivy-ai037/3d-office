// Touch only. Mouse / pen / wheel remain with OrbitControls.
export function touchCamera(T, canvas, camera, controls, interrupt) {
  const points = new Map()
  const offset = new T.Vector3(), spherical = new T.Spherical()
  const right = new T.Vector3(), forward = new T.Vector3()
  let mode, anchor, last, moved, plan, firstMove
  function metrics() {
    const [a,b] = points.values()
    if(!b) return a
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  function reset(){points.clear(); mode=null; moved=false}
  function start(e,onPiece,top) {
    if(e.pointerType!=='touch')return
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId,{x:e.clientX,y:e.clientY})
    plan=top
    mode=points.size>2?'hold':points.size===2?'pair':onPiece?'piece':'single'
    moved=points.size>1
    firstMove=null
    last=anchor=metrics()
    if(moved)interrupt()
  }
  function move(e) {
    if(!points.has(e.pointerId))return
    points.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(mode==='piece'||mode==='hold')return
    // Sample both fingers before locking. A parallel swipe often emits
    // two successive moves, the first of which resembles a pinch.
    if(mode==='pair'){
      if(!firstMove){firstMove={id:e.pointerId,time:e.timeStamp};return}
      if(firstMove.id===e.pointerId&&e.timeStamp-firstMove.time<30)return
    }
    const m=metrics(), travel=Math.hypot(m.x-anchor.x,m.y-anchor.y)
    if(mode==='single'||mode==='pair'){
      const pinch=Math.abs((m.span||0)-(anchor.span||0))
      if(Math.max(travel,pinch)<7)return
      mode=mode==='single'?(plan?'pan':'orbit'):(pinch>travel?'zoom':'pan')
      moved=true
      interrupt()
      last=m
      return
    }
    const dx=m.x-last.x, dy=m.y-last.y, h=Math.max(360,canvas.clientHeight)
    offset.copy(camera.position).sub(controls.target)
    if(mode==='orbit'){
      spherical.setFromVector3(offset)
      const speed=controls.rotateSpeed*4.4/h
      spherical.theta-=dx*speed
      spherical.phi=T.MathUtils.clamp(spherical.phi-dy*speed*.78,controls.minPolarAngle,controls.maxPolarAngle)
      offset.setFromSpherical(spherical)
    }else if(mode==='zoom'){
      offset.setLength(T.MathUtils.clamp(offset.length()*last.span/m.span,controls.minDistance,controls.maxDistance))
    }else{
      const k=2*offset.length()*Math.tan(camera.fov*Math.PI/360)/h
      right.setFromMatrixColumn(camera.matrix,0)
      forward.crossVectors(camera.up,right)
      controls.target.addScaledVector(right,-dx*k).addScaledVector(forward,dy*k)
    }
    camera.position.copy(controls.target).add(offset)
    last=m
  }
  function end(e){
    if(points.delete(e.pointerId))mode=points.size?'hold':null
  }
  return {start,move,end,reset,get mode(){return mode},get moved(){return moved}}
}

// Only an intentional edit should consume the camera gesture.
export function editDrag(pick,selected,isFloor,alt) {
  if(!pick?.item)return false
  return !!pick.handle || (selected===pick.item.id && (!isFloor(pick.item.kind)||alt))
}
