import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,type Material,Matrix4,Vector3} from 'three'
import type {Ground} from '../web/town/ground/spatial.js'
import {createScenes,type Moment} from '../web/life/sketches/index.js'
import {scenes} from '../web/life/sketches/scenes.js'
import {bird,canoe} from '../web/life/sketches/props.js'
import type {Scene} from '../web/life/sketches/staging.js'
import type {StreetPerson} from '../web/life/people/index.js'
import {batches} from '../web/life/people/kit.js'
import {tiny} from '../web/render/calm.js'
import {shapeKey} from '../web/render/hold.js'

type Point={x:number;y:number;z:number}
const flat=(kind='ground',blocked=false):Pick<Ground,'surface'>=>({surface:(x,z,y=0)=>({x,z,y,kind,blocked,tile:'t'})})
const moment=(s:Scene,clock:number):Moment=>{
  const from=s.gate.fromHour??11
  return {clock,hour:(from+1)%24,season:s.gate.seasons?.[0]??'summer',weather:s.gate.weather?.[0]??'clear',wind:(s.gate.minWind??0)+.1}
}
/** A point in the scene's own frame, in the city. */
const at=(s:Scene,x:number,z:number):Point=>({x:s.x+x*Math.cos(s.yaw)+z*Math.sin(s.yaw),y:s.y,z:s.z-x*Math.sin(s.yaw)+z*Math.cos(s.yaw)})
const eyeOf=(s:Scene)=>({...at(s,1,14),y:s.y+1.6})
function shapes(group:{children:unknown[]}){
  return group.children.flatMap(m=>m instanceof InstancedMesh&&m.visible?[m]:[])
}
interface Shot {t:number;people:readonly StreetPerson[]}
/** Play a scene on flat ground. The walker and the camera can follow a script. */
function play(s:Scene,hz:number,seconds:number,walker?:(t:number)=>Point|null,forward?:(t:number)=>{x:number;z:number},crowd:0|1|2=2){
  const lines:string[]=[],shots:Shot[]=[],show=createScenes(flat(),undefined,7)
  let most={draws:0,triangles:0}
  show.on=line=>lines.push(line)
  show.summon(s.id)
  for(let i=0;i<=seconds*hz;i++){
    const t=i/hz
    const people=show.update({...moment(s,1000+t),walker:walker?.(t)??null,forward:forward?.(t),crowd},eyeOf(s))
    const meshes=shapes(show.group)
    const triangles=meshes.reduce((n,m)=>n+m.count*(m.geometry.index?.count??0)/3,0)
    most={draws:Math.max(most.draws,meshes.length),triangles:Math.max(most.triangles,triangles)}
    for(const m of meshes)for(let k=0;k<m.count*16;k++)assert.ok(Number.isFinite(m.instanceMatrix.array[k]),s.id+' prop')
    if(i%(hz/5)===0)shots.push({t,people})
  }
  return {lines,shots,most,show}
}
const facing=(s:Scene,away=false)=>{
  const e=eyeOf(s),k=away?-1:1
  return {x:(s.x-e.x)*k,z:(s.z-e.z)*k}
}

test('every scene has its own name, place, hours and captions in both languages',()=>{
  assert.equal(new Set(scenes.map(s=>s.id)).size,scenes.length)
  for(const s of scenes){
    assert.ok(s.gate.fromHour!==undefined&&s.gate.toHour!==undefined,s.id)
    for(const o of scenes)if(o!==s)assert.ok(Math.hypot(o.x-s.x,o.z-s.z)>220,s.id+' is close to '+o.id)
  }
})
for(const s of scenes)test(`${s.id} starts, ends and cleans up at 15 and 60 Hz`,()=>{
  const slow=play(s,15,s.length+6),fast=play(s,60,s.length+6)
  assert.equal(slow.show.playing?.id,s.id)
  assert.equal(slow.show.playing?.ended,true)
  assert.deepEqual(slow.lines,fast.lines)
  for(const line of slow.lines)assert.match(line,/^\S.* · \S.*$/)
  assert.ok(slow.shots[0].people.length>0)
  for(const [i,{t,people}] of slow.shots.entries()){
    const other=fast.shots[i].people
    assert.deepEqual(people.map(p=>p.id),other.map(p=>p.id),s.id+' cast at '+t)
    for(const [k,p] of people.entries()){
      assert.ok([p.x,p.y,p.z,p.yaw,p.speed,...p.look??[],...p.hands?.left??[],...p.hands?.right??[]].every(Number.isFinite))
      assert.ok(Math.hypot(p.x-s.x,p.z-s.z)<=s.room+.05,`${s.id} person ${k} leaves at ${t}`)
      // One slow frame of walking is the most the two may differ.
      assert.ok(Math.hypot(p.x-other[k].x,p.z-other[k].z)<.3,`${s.id} person ${k} drifts at ${t}`)
      for(const q of people.slice(k+1))assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>.33,`${s.id} people ${k} and ${q.id%100} overlap at ${t}`)
    }
  }
  // Nobody walks on the spot.
  for(const [i,{t,people}] of fast.shots.entries())for(const p of people){
    const then=fast.shots.slice(Math.max(0,i-10),i).map(s=>s.people.find(q=>q.id===p.id))
    if(then.length===10&&then.every(q=>q&&q.speed>.4))assert.ok(then.some(q=>Math.hypot(q!.x-p.x,q!.z-p.z)>.25),`${s.id} person ${p.id%100} walks on the spot at ${t}`)
  }
  assert.ok(slow.most.draws<=9&&slow.most.triangles<9000,JSON.stringify(slow.most))
  // Paused, nothing moves.
  const {show}=slow,end=moment(s,1000+s.length+6),still=show.update(end,eyeOf(s))
  assert.deepEqual(show.update(end,eyeOf(s)),still)
  // Away from it, nothing is left.
  assert.deepEqual(show.update(moment(s,1001+s.length+6),{x:s.x+140,y:s.y,z:s.z}),[])
  assert.equal(show.playing,undefined)
  assert.equal(show.group.children.length,0)
})
test('the dice, the season, the hour and the ground decide who appears',()=>{
  for(const s of scenes){
    let shown=0
    for(let seed=1;seed<=60;seed++){
      const show=createScenes(flat(),undefined,seed)
      if(show.update(moment(s,1000),eyeOf(s)).length)shown++
      show.dispose()
    }
    assert.ok(shown>25&&shown<55,`${s.id} on ${shown} of 60 visits`)
    for(const [change,ground] of [[{hour:(s.gate.toHour!+.5)%24},flat()],[{},flat('water')],[{},flat('ground',true)],[{},flat('tracks')],[{},flat('platform')],
      ...s.gate.seasons?[[{season:['spring','summer','autumn','winter'].find(n=>!s.gate.seasons!.includes(n))??'none'},flat()] as const]:[]] as const){
      const show=createScenes(ground,undefined,7)
      show.summon(s.id)
      assert.deepEqual(show.update({...moment(s,1000),...change},eyeOf(s)),[],s.id)
      assert.equal(show.group.children.length,0)
    }
  }
})
test('a scene waits for the player, and a clock jump ends it',()=>{
  const s=scenes[0],show=createScenes(flat())
  show.summon(s.id)
  for(let i=0;i<60;i++)show.update(moment(s,1000+i),{x:s.x+60,y:s.y,z:s.z})
  assert.equal(show.playing?.t,0)
  show.update(moment(s,1061),eyeOf(s))
  assert.ok(show.playing!.t>0)
  show.update(moment(s,9000),{x:s.x+400,y:s.y,z:s.z})
  assert.equal(show.playing,undefined)
  assert.throws(()=>show.summon('nobody'))
})
test('nobody stands inside the player',()=>{
  for(const s of scenes){
    const {shots}=play(s,15,s.length,t=>at(s,4*Math.sin(t*.4),2*Math.sin(t*.9)))
    for(const {t,people} of shots){
      const w=at(s,4*Math.sin(t*.4),2*Math.sin(t*.9))
      for(const p of people)assert.ok(Math.hypot(p.x-w.x,p.z-w.z)>=.44,`${s.id} at ${t}`)
    }
  }
})
const find=(id:string)=>scenes.find(s=>s.id===id)!
test('the line in Tikkurila makes room and keeps the same gap',()=>{
  const s=find('vali'),{shots}=play(s,15,14,()=>at(s,.7,0))
  const line=shots.at(-1)!.people.filter(p=>p.id%100<5).map(p=>Math.hypot(p.x-at(s,.7,0).x,p.z-at(s,.7,0).z)).sort((a,b)=>a-b)
  assert.deepEqual(line.map(d=>Math.round(d*10)/10),[2,2,4,4,6])
})
test('the snowman never moves while it is watched',()=>{
  const s=find('lumiukko')
  const spots=(forward:(t:number)=>{x:number;z:number})=>{
    const {show,lines}=play(s,15,30,undefined,forward)
    show.dispose()
    return lines
  }
  assert.deepEqual(spots(()=>facing(s)),[])
  const lines=spots(t=>facing(s,t%5>2))
  assert.ok(lines.some(l=>l.startsWith('Yksi glögi'))&&lines.some(l=>l.startsWith('Kiitos käynnistä')),lines.join())
})
test('Light queues shorter, and the last bucket still goes to the one who asked',()=>{
  const s=find('ampari')
  for(const [crowd,size] of [[0,12],[1,20],[2,30]] as const){
    const {shots,lines,show}=play(s,15,s.length,undefined,undefined,crowd)
    assert.equal(shots[0].people.length,size+2)
    assert.equal(shots.at(-1)!.people.length,size+2)
    // Three served, one asker, and everybody else empty-handed in the queue.
    const holding=shots.at(-1)!.people.filter(p=>p.hands?.right)
    assert.equal(holding.length,4)
    assert.ok(holding.some(p=>p.id%100===99))
    assert.ok(lines.at(-1)!.startsWith('Ei.'))
    show.dispose()
  }
})
test('the judges score the player by how they move, once per visit to the grass',()=>{
  const s=find('tuomarit')
  const lines=(walker:(t:number)=>Point|null)=>play(s,15,s.length,walker).lines
  assert.ok(lines(()=>null).at(-1)!.startsWith('Täydellistä'))
  assert.ok(!lines(()=>null).some(l=>/suoritusta|askelua|vauhtia/.test(l)))
  assert.equal(lines(()=>at(s,0,-2)).filter(l=>l.startsWith('Odotamme')).length,1)
  const pace=(v:number)=>lines(t=>at(s,2*Math.sin(t*v/2),-2))
  assert.ok(pace(1.4).some(l=>l.startsWith('Siistiä')))
  assert.ok(pace(6).some(l=>l.startsWith('Tyyli')))
})
test('the mower goes home on its own, and sooner when somebody stops it',()=>{
  const s=find('leikkuri'),alone=play(s,15,s.length)
  assert.ok(alone.lines.at(-1)!.startsWith('No niin'))
  assert.ok(!alone.lines.some(l=>l.startsWith('Kiitos')))
  // On its first leg, until it has turned round.
  const blocked=play(s,15,s.length,t=>t<9?at(s,-2.7,-.6):null)
  assert.ok(blocked.lines.some(l=>l.startsWith('Kiitos')))
  assert.ok(blocked.lines.at(-1)!.startsWith('No niin'))
})
test('the gull is back in the queue ahead of the customer',()=>{
  const {lines}=play(find('lokki'),15,find('lokki').length)
  assert.deepEqual(lines.map(l=>l.split(/[,.! ]/)[0]),['Yksi','Kevyttä','Seuraava','Yksi'])
  // The bird itself, with its cone, not only its lines.
  const g=find('lokki'),{show}=play(g,15,g.length),post=at(g,0,-.4)
  assert.ok(shapes(show.group).some(m=>Array.from({length:m.count},(_,k)=>k*16).some(k=>{
    const a=m.instanceMatrix.array
    return Math.hypot(a[k+12]-post.x,a[k+14]-post.z)<.1
  })),'the gull is not at the counter')
  // Following it around does not spoil the ending.
  const s=find('lokki'),chased=play(s,15,s.length,t=>t<20?at(s,2.4,1.6):null)
  assert.ok(chased.lines.at(-1)!.startsWith('Yksi vanilja, kiitos. Vahva'))
})
test('the tea light lights its circle until it is put out',()=>{
  const s=find('kokko'),show=createScenes(flat(),undefined,7),lit:number[]=[]
  show.summon(s.id)
  for(let i=0;i<=s.length*15;i++){
    show.update(moment(s,1000+i/15),eyeOf(s))
    if(i%15===0)lit.push(show.lamps.reduce((n,l)=>n+l[4],0))
  }
  assert.ok(lit[5]>8&&lit[19]<lit[5]&&lit[25]===0)
  show.dispose()
})
test('the bonfire waits while somebody stands too close',()=>{
  const s=find('kokko'),{lines,shots}=play(s,15,s.length,t=>t>5&&t<15?at(s,0,2):null)
  assert.ok(lines.some(l=>l.startsWith('Turvaväli')))
  assert.ok(!lines.some(l=>l.startsWith('Kokko on sammutettu')))
  assert.equal(shots[0].people.length,9)
  const late=play(s,15,s.length+10,t=>t>5&&t<15?at(s,0,2):null)
  assert.ok(late.lines.at(-1)!.startsWith('Kokko on sammutettu'))
  assert.equal(play(s,15,1,undefined,undefined,0).shots[0].people.length,6)
})
test('a bird folds its wings along its back and pecks downwards whichever way it faces',()=>{
  for(const yaw of [0,Math.PI,1.1]){
    const group=new Group(),pool=batches(group),draw=bird(pool.part,'pigeon'),back=new Matrix4().makeRotationY(-yaw)
    const corners=(peck:number)=>{
      pool.reset()
      draw(new Matrix4(),0,0,0,yaw,{peck,clock:0})
      return shapes(group).flatMap(m=>Array.from({length:m.count},(_,k)=>{
        const at=new Matrix4(),p=m.geometry.attributes.position
        m.getMatrixAt(k,at)
        at.premultiply(back)
        return Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(at))
      }).flat())
    }
    const still=corners(0),beak=(all:Vector3[])=>all.reduce((a,b)=>a.z<b.z?a:b).y
    assert.ok(still.every(v=>Math.abs(v.x)<.12&&v.y>-.01),'wings at '+yaw)
    assert.ok(beak(corners(1))<beak(still)-.05,'peck at '+yaw)
    pool.dispose()
  }
})
test('the dancers return to their places, and ask a player who stays',()=>{
  const s=find('tango'),{shots,lines}=play(s,15,s.length)
  const [a,b]=shots[0].people,[c,d]=shots.at(-1)!.people
  assert.ok(Math.hypot(a.x-c.x,a.z-c.z)<.05&&Math.hypot(b.x-d.x,b.z-d.z)<.05)
  assert.ok(lines.at(-1)!.startsWith('Merisäätä'))
  const asked=play(s,15,s.length+4,t=>t>40?at(s,-2.3,-.5):null)
  assert.ok(asked.lines.at(-1)!.startsWith('Saanko luvan'))
})
test('the canoe keeps its length between the carriers and ends on the ground',()=>{
  const s=find('kanootti'),{shots,lines}=play(s,15,s.length)
  for(const {t,people:[a,b]} of shots)assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-1.9)<.1,'at '+t)
  assert.ok(shots.at(-1)!.people.every(p=>p.pose==='sit'))
  assert.ok(lines.at(-1)!.startsWith('Perillä'))
  // They stop to ask, once, and still arrive.
  const met=play(s,15,s.length+8,()=>at(s,0,4))
  assert.equal(met.lines.filter(l=>l.startsWith('Anteeksi')).length,1)
  assert.ok(met.lines.at(-1)!.startsWith('Perillä'))
})
test('the runners stay in single file and stop when the commuter does',()=>{
  const s=find('rasti'),{shots,lines}=play(s,15,s.length)
  const still=shots.filter(({t})=>t>17&&t<19.5)
  assert.ok(still.every(({people})=>people.every(p=>p.speed<.2)))
  assert.ok(lines.at(-1)!.startsWith('Toki'))
  const met=play(s,15,s.length,t=>t>40?at(s,0,0):null)
  assert.ok(met.lines.at(-1)!.startsWith('Hetkinen'))
})
test('the canoe is painted on the outside and wooden on the inside',()=>{
  const group=new Group(),pool=batches(group)
  canoe(pool.part)
  const {normal}=shapes(group).concat(group.children as InstancedMesh[])[0].geometry.attributes,skin=15*9,middle=7*9+4
  assert.ok(normal.getY(middle)<-.9&&normal.getY(skin+middle)>.9)
  pool.dispose()
})
test('everybody in Kontula puts a cap on after the bollard has its own',()=>{
  const s=find('lakitus'),{shots,lines}=play(s,15,s.length)
  assert.equal(shots[0].people.length,10)
  assert.ok(shots.filter(({t})=>t<20).every(({people})=>people.every(p=>!p.wears)))
  assert.ok(shots.at(-1)!.people.every(p=>p.wears==='cap'))
  assert.ok(!lines.some(l=>l.startsWith('Älä nojaa')))
  assert.ok(play(s,15,5,()=>at(s,.3,-1.1)).lines.some(l=>l.startsWith('Älä nojaa')))
  assert.equal(play(s,15,1,undefined,undefined,0).shots[0].people.length,7)
})
test('the mushroom pickers send the player away, then lie to each other',()=>{
  const s=find('marja'),{lines}=play(s,15,s.length)
  assert.deepEqual(lines.map(l=>l.split(/[,.]/)[0]),['No','Ei mitään','Ei mitään','Huono vuosi'])
  const asked=play(s,15,s.length+10,t=>t<8?at(s,-4,0):t<14?at(s,4.2,0):null)
  assert.ok(asked.lines[0].startsWith('Ei täällä')&&asked.lines[1].startsWith('Eikä täällä'))
  assert.ok(asked.lines.at(-1)!.startsWith('Huono vuosi'))
})

test('the shaders of all scenes can be built before a scene is there',()=>{
  const show=createScenes(flat(),undefined,7),kinds=new Set<string>()
  const each=(group:Group,look:(o:InstancedMesh,kind:string)=>void)=>{group.traverse(o=>{
    if(o instanceof InstancedMesh)look(o,(o.material as Material).uuid+shapeKey(o))
  })}
  each(show.stock,(o,kind)=>{
    kinds.add(kind)
    assert.ok(tiny(o,o.material as Material),'a phone can build it with a small shape')
  })
  assert.equal(show.stock.visible,false)
  assert.equal(kinds.size,5)
  let seen=0
  for(const scene of scenes){
    show.reset()
    show.summon(scene.id)
    show.update(moment(scene,1000),eyeOf(scene))
    each(show.group,(_,kind)=>{seen++;assert.ok(kinds.has(kind),scene.id)})
  }
  assert.ok(seen>0)
  show.dispose()
})
