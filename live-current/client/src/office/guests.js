// Short-lived guest markers. They never inherit CEO/COO commands.
export function guestLayer(T,scene,ground){
  const markers=new Map()
  function create(player){
    const g=new T.Group()
    const mat=new T.MeshStandardMaterial({color:player.color})
    function part(geometry,y,material){
      const m=new T.Mesh(geometry,material)
      m.position.y=y
      g.add(m)
      return m
    }
    part(new T.CapsuleGeometry(.25,.37,5,16),.52,mat)
    part(new T.SphereGeometry(.37,18,12),1.22,mat)
    const face=new T.MeshBasicMaterial({color:0xfff6df})
    for(const sign of [-1,1]){
      part(new T.SphereGeometry(.11,12,8),1.49,mat).position.x=.25*sign
      part(new T.SphereGeometry(.05,10,6),1.24,face).position.set(.13*sign,1.24,.34)
      part(new T.SphereGeometry(.12,12,8),.12,face).position.x=.14*sign
    }
    const c=document.createElement('canvas'); c.width=512;c.height=96
    const ctx=c.getContext('2d')
    ctx.fillStyle='#163934';ctx.beginPath();ctx.roundRect(4,6,504,84,42);ctx.fill()
    ctx.fillStyle='white';ctx.font='bold 40px sans-serif';ctx.textAlign='center'
    ctx.fillText('訪客 · '+player.name,256,62,450)
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
    const label=new T.Sprite(new T.SpriteMaterial({map,transparent:true}))
    label.position.y=1.96;label.scale.set(2.4,.45,1);g.add(label)
    scene.add(g)
    return {g,player}
  }
  window.addEventListener('office-guests',({detail:players})=>{
    for(const [id,{g,player}] of markers){
      if(players.some(p=>p.id===id&&p.name===player.name&&p.color===player.color))continue
      scene.remove(g)
      g.children.forEach(m=>{
        if(m.isMesh)m.geometry.dispose()
        m.material.map?.dispose();m.material.dispose()
      })
      markers.delete(id)
    }
    for(const p of players){
      if(!markers.has(p.id))markers.set(p.id,create(p))
      markers.get(p.id).g.position.set(p.x,ground(p.x,p.z),p.z)
    }
  })
}
