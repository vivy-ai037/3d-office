import assert from 'node:assert/strict'
import {qualityProfile,shadowFraming,createRenderQuality,createFrameMonitor} from '../client/src/office/renderQuality.js'
class V{constructor(x=0,y=0,z=0){this.set(x,y,z)}set(x,y,z){Object.assign(this,{x,y,z});return this}add(v){return this.set(this.x+v.x,this.y+v.y,this.z+v.z)}}
class Color{constructor(){ }lerp(){return this}}
const renderer={capabilities:{maxTextureSize:4096},shadowMap:{needsUpdate:false}}
let disposed=0, projected=0
const sun={parent:{add(o){o.parent=this}},target:{position:new V()},position:new V(20,25,-5),shadow:{mapSize:{x:1024,set(x,y){this.x=x;this.y=y}},map:{dispose(){disposed++}},camera:{updateProjectionMatrix(){projected++}}}}
const q=createRenderQuality({Color},renderer,sun)
assert.equal(qualityProfile('refined',0).size,2048)
assert.equal(qualityProfile('refined',2).refined,false)
assert.equal(qualityProfile('efficient',0).size,512)
assert.equal(qualityProfile('refined',0,1024).size,1024)
assert.deepEqual(shadowFraming(true,10,{x:-13,z:5},false),{x:-12,z:4,hx:15,hz:15})
assert.deepEqual(shadowFraming(true,10,{x:-13,z:5},true),{x:0,z:0,hx:28,hz:24})
q.setMode('refined')
q.apply(0,10,{x:-13,z:5},false)
assert.equal(disposed,1)
assert.equal(projected,1)
assert.equal(q.stats().shadowSize,2048)
assert.deepEqual([sun.position.x-sun.target.position.x,sun.position.y-sun.target.position.y,sun.position.z-sun.target.position.z],[20,25,-5])
sun.position.set(20,25,-5);q.apply(0,10,{x:-13,z:5},false)
assert.equal(projected,1)
q.setMode('classic');sun.position.set(20,25,-5);q.apply(0,10,{x:-13,z:5},false)
assert.equal(q.stats().shadowSize,1024)
assert.deepEqual([sun.target.position.x,sun.target.position.z],[0,0])
const monitor=createFrameMonitor()
for(let i=0;i<=30;i++)monitor.sample(9,i*1000/30)
assert.equal(monitor.stats().fps,30)
assert.equal(monitor.stats().cpuMs,9)
console.log('PASS shadow profile / target alignment / reversible settings / measured FPS')
