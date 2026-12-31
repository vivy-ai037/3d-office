// Deterministic check for pointer routing (Leo 2026-12-30:
// indoors the view would not rotate, pressing the floor).
// Root causes pinned here: the selected 'room' plate / rug counted
// as furniture and swallowed the drag; a desktop placement ghost
// confirmed on pointerdown so dragging placed instead of rotating;
// build empty-ground mouse drag depended on OrbitControls.enabled,
// which a piece drag can leave false; pen had no threshold layer.
// Matrix runs the real pointerRoute/editDrag/isGroundKind from
// camera.js; source assertions pin the scene wiring.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {isGroundKind,editDrag,pointerRoute} from '../client/src/office/camera.js'

let n=0
const eq=(got,want,label)=>{assert.equal(got,want,label);n++;
  console.log(`PASS ${label}: ${got}`)}

// Ground classification: every floor tile + room plate + rug.
for(const k of ['floor','floor_oak','floor_dark','floor_white',
  'floor_marble','floor_tatami','floor_stone','floor_grass',
  'floor_sand','floor_concrete','floor_carpet','room','rug'])
  eq(isGroundKind(k),true,`ground ${k}`)
for(const k of ['desk','chair','workstation','wall','doorwall',
  'glasswall','sofa','table','plant','lamp','stairs'])
  eq(isGroundKind(k),false,`non-ground ${k}`)

const pick=kind=>({item:{id:kind+'-1',kind}})
const route=o=>pointerRoute({build:false,ghost:false,ghostHit:false,
  pick:null,selected:null,alt:false,button:0,shift:false,
  pointerType:'mouse',...o})

// Normal mode: drag anywhere rotates (floor/furniture/wall alike),
// short click keeps the pick meaning via the threshold layer.
for(const pt of ['mouse','pen'])
  for(const k of ['floor_oak','room','desk','wall'])
    eq(route({pointerType:pt,pick:pick(k)}),'rotate-pending',
      `normal ${pt} on ${k}`)
eq(route({pointerType:'touch',pick:pick('floor_oak')}),'rotate',
  'normal touch on floor')
eq(route({pointerType:'touch',pick:pick('desk')}),'rotate',
  'normal touch on furniture')

// Pan buttons win in both modes (mouse & pen).
for(const build of [false,true])
  for(const o of [{button:2},{button:1},{button:0,shift:true}])
    eq(route({build,...o}),'pan',`pan build=${build} ${JSON.stringify(o)}`)

// Build mode: empty / floor / room / rug rotate even when selected;
// Alt+drag is the deliberate ground move.
eq(route({build:true}),'rotate-pending','build empty mouse')
eq(route({build:true,pointerType:'touch'}),'rotate','build empty touch')
for(const k of ['floor_oak','room','rug']){
  eq(route({build:true,pick:pick(k)}),'rotate-pending',
    `build unselected ${k}`)
  eq(route({build:true,pick:pick(k),selected:k+'-1'}),'rotate-pending',
    `build selected ${k} still rotates`)
  eq(route({build:true,pick:pick(k),selected:k+'-1',pointerType:'touch'}),
    'rotate',`build selected ${k} touch rotates`)
  eq(route({build:true,pick:pick(k),selected:k+'-1',alt:true}),'piece',
    `build Alt+drag moves selected ${k}`)
}

// Build mode: dragging the selected furniture/wall moves it, never
// rotates; an unselected piece drag rotates, short click selects.
for(const k of ['desk','chair','wall','sofa']){
  eq(route({build:true,pick:pick(k),selected:k+'-1'}),'piece',
    `build selected ${k} drags piece`)
  eq(route({build:true,pick:pick(k),selected:k+'-1',pointerType:'touch'}),
    'piece',`build selected ${k} touch drags piece`)
  eq(route({build:true,pick:pick(k)}),'rotate-pending',
    `build unselected ${k} drag rotates (click selects)`)
}
eq(route({build:true,pick:{handle:'east',item:{id:'r',kind:'room'}},
  selected:'r'}),'piece','build room resize handle drags')

// Ghost: desktop press must not place (drag rotates, click
// confirms); touch drag on the ghost moves it, off it orbits.
eq(route({build:true,ghost:true}),'ghost-pending','ghost mouse')
eq(route({build:true,ghost:true,pointerType:'pen'}),'ghost-pending',
  'ghost pen')
eq(route({build:true,ghost:true,pointerType:'touch',ghostHit:true}),
  'ghost-drag','ghost touch on ghost')
eq(route({build:true,ghost:true,pointerType:'touch',ghostHit:false}),
  'rotate','ghost touch on empty/floor')

// editDrag direct: ground never consumes without Alt.
eq(editDrag(pick('room'),'room-1',isGroundKind,false),false,
  'editDrag selected room')
eq(editDrag(pick('desk'),'desk-1',isGroundKind,false),true,
  'editDrag selected desk')
eq(editDrag(null,null,isGroundKind,false),false,'editDrag empty')

// Scene wiring assertions.
const src=readFileSync(new URL('../client/src/office/scene.ts',
  import.meta.url),'utf8')
const has=(s,label)=>{assert.ok(src.includes(s),label);n++;
  console.log(`PASS wiring ${label}`)}
has("import { touchCamera, isGroundKind, pointerRoute, resolveFloorPick }",
  'routing imports')
has('function camStartRotate(e,build,shortClick)',
  'build rotate via camera layer, not OrbitControls')
has("e.pointerType!=='mouse'&&e.pointerType!=='pen'",
  'pen in threshold camera layer')
has('if(g.shortClick&&!g.moved)g.shortClick(e)',
  'short click select/confirm, drag rotates')
has('camStartRotate(e,true,function(up){','ghost pending wiring')
has("var route=pointerRoute({build:true","build route decision")
has('u.id===item.id&&u.cur<0.5','faded near-wall pick skip')
has('bmGhostDrag=null;controls.enabled=true; /* never carry',
  'mode-switch controls self-heal')
assert.ok(!src.includes('editDrag(pick,bmSelectedId,bmIsFloorKind'),
  'old floor-only editDrag call gone');n++;
console.log('PASS wiring old floor-only routing gone')

console.log(`pointer routing checks: ${n} pass`)
