// Only plain, static, opaque procedural floor boxes qualify.
// Originals remain available for construction, picking and rollback.
export function floorBatches(T,office,isFloor){
  const root=new T.Group();root.name='Office floor instances';office.add(root)
  const unit=new T.BoxGeometry(1,1,1), originals=new Set()
  const inverse=new T.Matrix4(),scale=new T.Matrix4(),world=new T.Matrix4()
  let source=0,draws=0
  function clear(){
    for(const m of originals)m.visible=true
    originals.clear()
    for(const batch of [...root.children]){root.remove(batch);batch.dispose()}
    source=draws=0
  }
  function rebuild(items,groups,enabled){
    clear()
    if(!enabled)return
    office.updateMatrixWorld(true);inverse.copy(office.matrixWorld).invert()
    const bins=new Map()
    for(const item of items){
      if(item.hidden||item.exist||!isFloor(item.kind))continue
      const g=groups[item.id]?.group
      if(!g?.visible)continue
      g.traverse(n=>{
        const m=n.material,p=n.geometry?.parameters
        if(!n.isMesh||!n.visible||n.geometry.type!=='BoxGeometry'||!p||
          p.widthSegments!==1||p.heightSegments!==1||p.depthSegments!==1||
          !m?.isMeshStandardMaterial||m.transparent||m.opacity!==1||m.map||
          m.normalMap||m.roughnessMap||m.metalnessMap||m.emissiveMap||
          m.alphaMap||m.aoMap||m.envMap||m.emissive.getHex()||n.castShadow)return
        // Spatial bins keep frustum culling useful even for large maps.
        const key=[Math.floor(item.x/12),Math.floor(item.z/12),m.color.getHex(),
          m.roughness,m.metalness,m.side,n.receiveShadow].join('|')
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(n)
      })
    }
    for(const list of bins.values()){
      if(list.length<2)continue
      const batch=new T.InstancedMesh(unit,list[0].material,list.length)
      batch.receiveShadow=list[0].receiveShadow
      list.forEach((n,i)=>{
        const p=n.geometry.parameters
        scale.makeScale(p.width,p.height,p.depth)
        world.multiplyMatrices(inverse,n.matrixWorld).multiply(scale)
        batch.setMatrixAt(i,world)
        originals.add(n);n.visible=false
      })
      batch.instanceMatrix.needsUpdate=true
      batch.computeBoundingSphere();batch.raycast=()=>{}
      root.add(batch);source+=list.length;draws++
    }
  }
  return {clear,rebuild,stats:()=>({sourceMeshes:source,instanceDraws:draws,savedDraws:source-draws})}
}
