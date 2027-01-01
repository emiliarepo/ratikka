import assert from 'node:assert/strict'
import test from 'node:test'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import type {Opening,PaintedWall} from '../web/town/buildings/index.js'
import {CLOTHS,DIM,HOME,clothOf,lampWorth,roomShare} from '../web/town/buildings/glass.js'
import {given,lanes} from '../web/town/buildings/residential/joinery.js'
import {comesIn,createFitter,moulded,panesOf,standing,stretched,unitsFor} from '../web/town/buildings/residential/units.js'
import {AGES,clothOver,diceOf,freeOf,leafOf,postOf,woodOf} from '../web/town/buildings/residential/sashes.js'
import {HEAD,fitOut} from '../web/town/buildings/shopfronts/fitout.js'
import {shopDoor,streetSign,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import {BoxGeometry,Color,MeshBasicMaterial,Vector3} from 'three'
import {bool,float,property,vec2,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {pieceOf} from '../web/render/optics/shapes.js'

const before=levels.indexOf(initialLevel),HIGH=4,ULTRA=5
test.afterEach(()=>{startGraphics(before)})
const shop={x:10,y:2,width:6,kind:'cafe',name:'Kahvila',id:'n1'}
const row=(more:Partial<StreetRow>={}):StreetRow=>({wall:[0,0,30,0],doors:[],shops:[shop],street:{fi:'Siltasaarenkatu',sv:'Broholmsgatan',right:true,y:2},...more})

test('only Ultra gives a shop a door, inside its front and never beside the door of the house',()=>{
  startGraphics(HIGH)
  assert.equal(shopDoor(row(),shop),undefined)
  startGraphics(ULTRA)
  for(const id of ['n1','n2','n3','n4','n5'])for(const width of [2.3,3,9]){
    const door=shopDoor(row(),{...shop,id,width})!
    assert.ok(Math.abs(door.x-shop.x)+door.wide/2<=width/2+1e-9)
    assert.ok(door.wide<width/2)
  }
  assert.equal(shopDoor(row(),{...shop,width:1.8}),undefined)
  assert.equal(shopDoor(row({doors:[{x:14,y:2,label:'A'}]}),shop),undefined)
})

test('a street sign on Ultra has the size of a real plate at the same height',()=>{
  startGraphics(HIGH)
  const wide=streetSign(row())!
  startGraphics(ULTRA)
  const plate=streetSign(row())!
  assert.ok(plate.width<wide.width*.7&&plate.height<.4)
  assert.equal(plate.y,wide.y)
})

const wall={dx:1,dz:0,pitch:3,room:0,at:(u:number)=>({x:u,z:0})} as unknown as PaintedWall
const opening=(width:number,rhythm:number)=>({left:0,right:width,bottom:1,top:2.8,bay:[4,2,rhythm]}) as unknown as Opening
test('a pair of windows becomes two models with a pier between them, and an odd one none',()=>{
  const one=[...unitsFor(wall,opening(1.3,.3),'classic',false,7,{paint:0xc0b080})],two=[...unitsFor(wall,opening(2.4,.9),'classic',false,7,{paint:0xc0b080})]
  assert.equal(one.length,1)
  assert.deepEqual(one[0].size.map(v=>+v.toFixed(3)),[1.3,1.8])
  assert.equal(two.length,2)
  assert.ok(two[0].middle.x+two[0].size[0]/2<two[1].middle.x-two[1].size[0]/2-.1)
  assert.equal([...unitsFor(wall,opening(.3,.3),'classic',false,7,{paint:0xc0b080})].length,0)
})

test('rays of light meet a dark pane in every window, and nobody sees it',()=>{
  const units=[...unitsFor(wall,opening(1.3,.3),'classic',false,7,{paint:0xc0b080},true)],panes=panesOf(units)!
  assert.equal(panes.count,1)
  assert.equal(panes.layers.mask,0)
  const piece=pieceOf(panes)!,corner=(i:number)=>new Vector3(...Array.from(piece.at.array.slice(i*3,i*3+3)) as [number,number,number]).applyMatrix4(panes.matrixWorld.clone().fromArray(piece.places))
  assert.ok(piece.tints[0]<.3)
  const [a,b,c]=[0,1,2].map(k=>corner(piece.index![k])),out=b.clone().sub(a).cross(c.clone().sub(a))
  assert.ok(out.z>0,'it faces the street')
  const corners=[0,1,2,3].map(corner)
  assert.deepEqual([Math.min,Math.max].map(f=>+f(...corners.map(v=>v.y)).toFixed(2)),[1,2.8])
  assert.deepEqual([Math.min,Math.max].map(f=>+f(...corners.map(v=>v.x)).toFixed(2)),[0,1.3])
})

test('few windows of a street are half model and half paint at once',()=>{
  const at=(metres:number)=>valueOf(given(float(metres),float(60)))[0]
  assert.deepEqual([at(53),at(61)],[1,0])
  assert.ok(at(57)>0&&at(57)<1)
})

test('what is moulded on a wall is hardly paler than the wall, or it flickers as a tram goes by',()=>{
  const light=({r,g,b}:Color)=>.2126*r+.7152*g+.0722*b
  for(const paint of [0xc0b080,0x8a6a4c,0xb58a5e,0xd8cfb8])assert.ok(light(moulded(paint))<light(new Color(paint))*1.2)
})

test('an old window has a bench under its sill where nothing hangs below, and never at the pavement',()=>{
  const parts=(age:'classic'|'modern',bottom:number,free:boolean)=>[...unitsFor({...wall,bottom},opening(1.3,.3),age,false,7,{paint:0xc0b080},free)].map(u=>u.part)
  assert.deepEqual(parts('classic',-3,true),['window-classic','bench-classic'])
  assert.deepEqual(parts('classic',-3,false),['window-classic'])
  assert.deepEqual(parts('classic',.5,true),['window-classic'])
  assert.deepEqual(parts('modern',-3,true),['window-modern'])
})

test('the simple shape of a part knows from where its model takes over',()=>{
  const {fit,units,stands}=createFitter()
  fit('vent',[1,2,3,1,0],[.4,.2],{reach:25}).push([units[0].matrix,0x808080])
  const mesh=standing(new BoxGeometry(),new MeshBasicMaterial(),stands)!
  assert.equal(mesh.count,1)
  assert.deepEqual([...mesh.geometry.getAttribute('stand').array].map(v=>+v.toFixed(3)),[1,2.1,3,25])
  assert.ok(units[0].coat instanceof Color)
})

test('a part knows how high above the pavement it is, on a slope too',()=>{
  const {fit,units}=createFitter(x=>x/10)
  fit('vent',[10,5,0,1,0],[.4,.2])
  fit('vent',[20,5,0,1,0],[.4,.2])
  assert.deepEqual(units.map(u=>+u.above.toFixed(2)),[4,3])
})

test('every window has one of the known curtains, and a street has all of them',()=>{
  const seen=new Set(Array.from({length:256},(_,i)=>clothOf(i/255)))
  assert.deepEqual([...seen].toSorted((a,b)=>a-b),CLOTHS.map((_,i)=>i))
})

test('a part leaves room for the places of its copies, so that all parts share a shader',()=>{
  const of=(...numbers:number[])=>new Uint8Array(numbers)
  const shape=lanes(stretched({position:new Float32Array([-.65,0,0,.65,0,0,0,1.8,0]),normal:new Float32Array(9),open:of(0,200,255),wear:of(255,0,100),material:of(0,7,29),index:new Uint16Array([0,1,2])},{wide:1.3,high:1.8}),4)
  // Three counts eight names, one of them for the places. See `lanes`.
  assert.ok(Object.keys(shape.attributes).length<=7)
  // The shader reads sixteen bits as a number from -1 to 1, and must find the same three numbers again.
  const made=shape.getAttribute('made')
  assert.deepEqual([0,1,2].map(i=>[Math.round(made.getX(i)),Math.round(made.getY(i))]),[[-1,0],[1,0],[0,1]])
  assert.deepEqual([0,1,2].map(i=>{
    const both=Math.floor(made.getZ(i)*32767+.5),worn=Math.floor(both/256)
    return [both-256*worn,Math.round(worn/127*255),Math.floor(made.getW(i)*32767+.5)]
  }),[[0,255,0],[200,0,7],[255,100,29]])
})

test('the wall paints the bars of a window where its model has them',()=>{
  const at=vec2(property('float','x'),property('float','y')),size={half:float(.65),high:float(1.8)},age=property('float','age')
  const wood=woodOf({at,...size,post:postOf(age)},age,vec2(.002))
  const covered=(name:typeof AGES[number],x:number,y:number)=>valueOf(wood,{x,y,age:AGES.indexOf(name)+1})[0]
  for(const name of AGES)assert.ok(covered(name,-.62,.5)>.9&&covered(name,.62,.5)>.9)
  // Two equal leaves, or a wide one beside a narrow one.
  assert.ok(covered('classic',0,.3)>.9&&covered('functional',0,.3)<.1&&covered('functional',.65*.49,.3)>.9)
  assert.ok(covered('jugend',-.2,1.8*.66)>.9&&covered('modern',-.2,1.8*.66)<.1)
})

test('who looks along a wall sees the glass of a deep window neither as paint nor as a model',()=>{
  const at=vec2(property('float','x'),.9),free=freeOf({at,half:float(.35),high:float(1.8)},property('float','age'),vec2(property('float','along'),0))
  const seen=(name:typeof AGES[number],along:number,x=0)=>{const given={x,along,age:AGES.indexOf(name)+1};return {share:valueOf(free.share,given)[0],gap:valueOf(free.gap,given)[0]}}
  assert.ok(seen('classic',0).share>.99&&seen('classic',0).gap>.3)
  for(const x of [-.34,0,.34])for(const along of [-4,4]){
    assert.equal(seen('classic',along,x).share,0)
    assert.ok(seen('classic',along,x).gap<0)
  }
  // The window of a newer house lies nearer to the wall and still shows half of its glass.
  assert.ok(seen('timber',4).share>.5&&seen('timber',4).gap>0)
})

test('on a grey day a room is far darker than its wall, with its lamp on too',()=>{
  startGraphics(ULTRA)
  const day=(lid:number)=>valueOf(roomShare({lid:float(lid)}))[0],lamp=(up:number,cloud:number)=>valueOf(lampWorth({sunDir:vec3(0,up,1),cloud:float(cloud)},HOME))[0]
  assert.equal(day(0),1)
  assert.ok(day(1)<.5)
  assert.ok(lamp(.5,1)>.1&&lamp(.5,1)<.3)
  assert.ok(lamp(.5,0)<.02&&lamp(-.2,0)>.95)
  // As many lamps burn, but the pane mirrors more than comes through it. At night they are as bright as ever.
  const seen=(up:number,cloud:number)=>valueOf(lampWorth({sunDir:vec3(0,up,1),cloud:float(cloud)},HOME,DIM))[0]
  assert.ok(seen(.11,1)<.12&&seen(.11,1)>.05&&seen(-.2,1)>.95)
})

test('both leaves of a window hang by dice of their own',()=>{
  const leaf=leafOf({at:vec2(property('float','x'),.9),half:float(.65),high:float(1.8),post:float(.49)}),dice=diceOf(leaf.right,vec3(.1,.2,.3))
  const thrown=(x:number)=>valueOf(dice,{x})
  assert.notDeepEqual(thrown(-.3),thrown(.5))
  assert.deepEqual(thrown(-.3),thrown(.2))
  for(const x of [-.6,.2,.5])assert.ok(Math.abs(valueOf(leaf.at,{x})[0])<=1)
})

test('a painted curtain hangs or is let down as its model does',()=>{
  const at=vec2(property('float','x'),property('float','y')),own=vec3(property('float','tint'),property('float','room'),.5)
  const cloth=clothOver({at,half:float(.65),high:float(1.8),own,pixel:vec2(.002)}),covers=(x:number,y:number,tint:number,room:number)=>valueOf(cloth,{x,y,tint,room})[0]
  // Tied back it leaves more of the window free further down.
  assert.ok(covers(.3,1.7,.9,.3)>.9&&covers(.3,.4,.9,.3)<.1)
  assert.ok(covers(.6,.4,.2,.3)>.9&&covers(0,.4,.2,.3)<.1)
  assert.ok(covers(0,1.7,.7,.9)>.9&&covers(0,.3,.7,.9)<.1)
  assert.equal(covers(.6,.4,.5,.6),0)
})

test('an office has blinds and no curtains, painted or as a model',()=>{
  const cloth=clothOver({at:vec2(property('float','x'),property('float','y')),half:float(.65),high:float(1.8),own:vec3(.7,property('float','room'),.5),office:bool(true),pixel:vec2(.002)})
  const covers=(x:number,y:number,room:number)=>valueOf(cloth,{x,y,room})[0]
  for(const x of [0,.6])assert.equal(covers(x,1.7,.3),0)
  for(const room of [.6,.9])assert.ok(covers(0,1.7,room)>.9&&covers(.6,.3,room)<.1)
})

test('all parts of a shop come and go together, and its simple front has the same frames',()=>{
  const fitter=createFitter(),{cuts,entry,middle,reach}=fitOut(fitter,{spot:(u,up=0)=>[10+u,up,0,1,0],width:8,count:3,trade:1,kind:'clothes',seed:3,paint:0x293f56,timber:false,
    awning:0,build:{sign:'slim',porch:true},stone:new Color(.3,.3,.3),door:{wide:1.1,side:-1},look:{light:3,plan:2+1},chance:.4,depth:()=>true})
  assert.equal(entry,0)
  assert.deepEqual([cuts[0],cuts.at(-1)],[-4,4])
  assert.ok(Math.abs(cuts[1]-cuts[0]-1.1)<1e-9)
  for(const unit of fitter.units){
    assert.ok(Math.abs(unit.middle.x-middle.x)<1e-6,unit.part)
    assert.equal(unit.reach,reach)
    // The shader finds the middle of the shop again by the last number of `bay`.
    const m=unit.matrix.elements,far=Math.hypot(m[8],m[10])
    assert.ok(Math.abs(m[12]-m[0]*unit.bay[3]/Math.hypot(m[0],m[2])-m[8]*unit.bay[2]/far-middle.x)<1e-6,unit.part)
  }
  const bays=fitter.units.filter(u=>u.part==='bay-metal')
  assert.deepEqual(bays.map(u=>+(u.matrix.elements[12]-10).toFixed(3)),cuts.slice(1,-1).map((from,i)=>+((from+cuts[i+2])/2).toFixed(3)))
  assert.ok(bays.every(u=>u.size[1]===HEAD))
})

test('a front keeps its simple shape until its model can be drawn, and has the same colours at every distance',()=>{
  let shown=0
  const picture=(tried:boolean,lacking:boolean,unseen=false)=>shown=comesIn(shown,{tried,lacking,unseen})
  assert.equal(picture(false,false),0,'nobody has asked the graphics card yet')
  for(let i=0;i<50;i++)assert.equal(picture(true,true),0,'a shader is missing')
  const steps=Array.from({length:40},()=>{const before=shown;return picture(true,false)-before})
  assert.ok(steps.every(step=>step<.04)&&shown===1)
  shown=0
  assert.equal(picture(false,true,true),1,'behind the loading cover nothing has to fade')
  for(const timber of [true,false])for(let seed=0;seed<8;seed++){
    const paint=[0x293f56,0x7d2f2a,0x355342][seed%3],fitter=createFitter()
    const {coat}=fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:6,count:3,trade:0,kind:'cafe',seed,paint,timber,awning:1,build:{sign:'board',porch:false},stone:new Color(.3,.3,.3),door:{wide:1.1,side:1},look:{light:0,plan:2+0},chance:.4,depth:()=>false})
    const of=(part:string)=>fitter.units.filter(u=>u.part.startsWith(part))
    for(const unit of [...of('bay-'),...of('entry-')])assert.equal(unit.coat.getHex(),coat.getHex(),unit.part)
    assert.deepEqual([of('fascia')[0].coat.getHex(),of('awning')[0].trim.getHex()],[paint,paint])
    if(timber)assert.equal(coat.getHex(),paint)
  }
})
