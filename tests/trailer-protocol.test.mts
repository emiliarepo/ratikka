import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,FRONT,halves,hitch,PIN,REAR} from '../web/life/traffic/hitch.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// A lorry with a trailer on tram streets, on the compiled code. The room it reserves holds the
// tractor and the trailer at every place of every turn, it touches nobody from any place on a
// grid, and the street gives it away only when the end of the trailer is out of the junction.
type Point=[number,number,number]
test('the reserved room holds both bodies at every place of a turn',()=>{
  let widest=0
  for(let radius=6;radius<=40;radius+=2)for(let angle=15;angle<=135;angle+=15)for(const side of [1,-1]){
    const turn=angle*Math.PI/180,length=radius*turn
    const at=(s:number)=>{
      const [x,z]=s<0?[s,0]:s<length?[radius*Math.sin(s/radius),radius*(1-Math.cos(s/radius))]:
        [radius*Math.sin(turn)+(s-length)*Math.cos(turn),radius*(1-Math.cos(turn))+(s-length)*Math.sin(turn)]
      return {x,y:0,z:z*side}
    }
    for(let s=-12;s<length+16;s+=.5){
      const p=at(s),q=at(s+3),d=Math.hypot(q.x-p.x,q.z-p.z),lorry=hitch(at(s+FRONT),at(s+PIN),at(s+REAR))
      const box=cover({...p,tx:(q.x-p.x)/d,tz:(q.z-p.z)/d,h:8.2,w:1.28},lorry)
      widest=Math.max(widest,box.w)
      assert.ok(Math.hypot(box.h,box.w)<9.5,'longer than the search for neighbours allows for')
      for(const b of halves(lorry))for(const end of [-1,1])for(const flank of [-1,1]){
        const x=b.x+b.tx*b.h*end-b.tz*1.28*flank-box.x,z=b.z+b.tz*b.h*end+b.tx*1.28*flank-box.z
        const out=Math.max(Math.abs(x*box.tx+z*box.tz)-box.h,Math.abs(x*box.tz-z*box.tx)-box.w)
        assert.ok(out<1e-6,`sticks out ${out.toFixed(2)} m at ${s} m, radius ${radius} m, ${angle} degrees`)
      }
      if(s<-FRONT-2)assert.ok(Math.abs(box.w-1.28)<1e-6&&Math.abs(box.h-8.2)<.03,'as large as a straight lorry before the turn')
    }
  }
  assert.ok(widest>3)
})

const line=(x0:number,x1:number,z:number,n=40):Point[]=>Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n,10,z])
const bend=(x:number,z:number,s:number):Point[]=>[0,1,2,3,4].map(i=>[x+s*8*Math.sin(i*Math.PI/4),10,z*Math.cos(i*Math.PI/4)])
const data={version:1,modes:{car:[
  {p:line(-150,150,3.4),v:11,w:1,next:[[1,bend(150,3.4,1)]]},
  {p:line(150,-150,-3.4),v:11,w:1,next:[[0,bend(-150,-3.4,-1)]]}] as {p:Point[];v:number;w:number;next:[number,Point[]][]}[]}}
const lane=(x:number,z:number[])=>({x:z.map(()=>x),y:z.map(()=>10),z,length:Math.abs(z[0]-z[z.length-1])})
const focus={x:0,z:30},into=2,out=5
function pass(starts:RoadStart[],id:number,name:string){
  const traffic=createTraffic(data,{surface:()=>({y:10})},{},starts)
  traffic.advance(0,[],focus)
  const back=traffic.open(into,lane(1.7,[90,70,50,30,14]),true)
  assert.ok(back!==undefined)
  traffic.open(out,lane(-1.7,[14,30,50,70,90]),false)
  const s=76-back-8.8
  let taken=-1,left=0
  for(let i=0;i<900;i++){
    const time=i/10
    if(taken<0&&traffic.enter(into,{key:into,id,type:'artic',half:8.2,s,v:0,wait:time}))taken=time
    traffic.around(taken<0?[{x:1.7,y:10,z:90-s,tx:0,tz:-1,h:8.2,w:1.28,speed:0}]:[])
    const seen=traffic.update({dt:.1,focus,limit:Infinity})
    const boxes=seen.flatMap(a=>a.type==='artic'?halves(a).map(b=>({...b,y:a.y,w:1.25,id:a.id})):
      [{x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.25,w:.95,id:a.id}])
    boxes.forEach((a,j)=>{for(let k=0;k<j;k++)if(a.id!==boxes[k].id&&overlaps(a,boxes[k]))
      assert.fail(`${name}: ${a.id} touches ${boxes[k].id} at ${time} s`)})
    for(const a of traffic.leaving()){
      if(a.type==='artic'){
        left++
        for(const b of boxes.filter(b=>b.id===a.id)){
          const tail=Math.min(...[-1,1].flatMap(e=>[-1,1].map(f=>b.z+b.tz*b.h*e+b.tx*1.28*f)))
          // The side road starts 14 m from the middle of the street.
          assert.ok(tail>14,`${name}: given away with its end at ${tail.toFixed(1)} m`)
        }
      }
      traffic.release(a.id)
    }
  }
  assert.ok(taken>=0,name+': never got out')
  return left
}
for(const id of [900,901])test('a lorry with a trailer touches nobody on its way in, along the street and out, '+(id===900?'to the left':'to the right'),()=>{
  let left=0
  const places=[undefined,-60,-35,-18,-8,8,22]
  for(const a of places)for(const b of places)for(const speed of [0,8]){
    const starts:RoadStart[]=[]
    if(a!==undefined)starts.push({id:1,kind:'car',edge:0,s:150+a,speed})
    if(b!==undefined)starts.push({id:2,kind:'car',edge:1,s:150+b,speed})
    left+=pass(starts,id,`cars at ${a} and ${b}, ${speed} m/s`)
  }
  assert.ok(left>5,left+' lorries turned off again')
})
