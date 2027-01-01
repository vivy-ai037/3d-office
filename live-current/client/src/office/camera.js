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
  function claimPiece(id){
    if(points.size!==1||!points.has(id)||mode!=='single'||moved)return false
    mode='piece';return true
  }
  return {start,move,end,reset,claimPiece,get mode(){return mode},get moved(){return moved}}
}

// Ground layers cover the indoor floor: floor tiles, the big
// 'room' plate and rugs. Pressing one must rotate the camera even
// when it is the selected piece (2026-12-30: indoors the selected
// room plate swallowed every drag, so the view would not turn);
// Alt+drag is the deliberate move for a ground layer.
export function isGroundKind(kind) {
  return kind==='room'||kind==='rug'||/^floor(_|$)/.test(kind||'')
}

// Only an intentional edit should consume the camera gesture:
// a resize handle, or dragging the already-selected non-ground
// piece. Everything else (empty ground, floor/room/rug, an
// unselected piece) is a camera rotate; a short click selects.
export function editDrag(pick,selected,isGround,alt) {
  if(!pick?.item)return false
  return !!pick.handle || (selected===pick.item.id && (!isGround(pick.item.kind)||alt))
}

// Single pointer-routing decision for mouse / pen / touch, normal
// and build mode. Returns who owns the drag:
//   'pan'            right/middle/Shift+left (mouse & pen)
//   'rotate-pending' drag past the threshold rotates; a short
//                    click keeps its pick/select/confirm meaning
//   'piece'          build drag moves/resizes the selected piece
//   'ghost-drag'     touch drag moves the placement ghost
//   'ghost-pending'  desktop ghost: short click confirms/aims,
//                    drag rotates (press must not place at once)
//   'rotate'         touch orbit (threshold inside touchCamera)
export function pointerRoute(o) {
  const {build,ghost,ghostHit,pick,selected,alt,button,shift,pointerType}=o
  if(pointerType!=='touch'&&(button===1||button===2||(button===0&&shift)))
    return 'pan'
  if(!build)return pointerType==='touch'?'rotate':'rotate-pending'
  if(ghost){
    if(pointerType==='touch')return ghostHit?'ghost-drag':'rotate'
    return 'ghost-pending'
  }
  return (editDrag(pick,selected,isGroundKind,alt)
    || (pointerType!=='touch' && pick?.item && !isFloorPickItem(pick.item)))?'piece'
    :(pointerType==='touch'?'rotate':'rotate-pending')
}

// Floor-select block (Leo 2026-12-31): build-mode hit planes all sit
// at floor height, so a click on a floor cell covered by furniture
// could resolve to the floor tile instead of the piece on top.
// Candidates arrive in ray order as {item, covers}, where covers
// says the item footprint covers the first hit point (scene.ts
// computes it). If the first hit is a floor/ground layer (floor
// tiles, room plate, rug, or the built-in base plate prop1) and a
// later non-floor candidate covers that point, the covering piece
// is the pick. Uncovered floor, a non-floor first hit, and Alt
// (the deliberate ground-layer pick behind Alt+drag) are unchanged.
export function isFloorPickItem(item) {
  return !!item&&(isGroundKind(item.kind)||item.exist==='prop1')
}
export function resolveFloorPick(candidates,alt) {
  if(!candidates||!candidates.length)return null
  const first=candidates[0]
  if(alt||!isFloorPickItem(first.item))return first
  for(const c of candidates.slice(1))
    if(c.covers&&!isFloorPickItem(c.item))return c
  return first
}
