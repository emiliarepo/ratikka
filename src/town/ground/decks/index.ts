import type {Object3D} from 'three'
import {Batch,lerp3,paint,type Vertex,type Point} from '../../../render/mesh.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import {crossingRows,deckAxis,rim,rows,vertex} from '../../bridges/raised/packed.js'

type Step=readonly [a:Vertex,b:Vertex]
type Bank=readonly [a:Vertex,b:Vertex,base:number,ground?:number[]|null]
type Kansi={
  kansi:Bank[],name?:string|null,depth:number,rim:Vertex[],flanks:Vertex[][],
  kansiSteps?:Step[],bankSteps?:Step[][]
}
type Span={x:number,z:number,u:number,v:number,L:number,half:number,low:boolean}
type XZ={x:number,z:number}

function step(row:unknown):row is Step{
  return list(row)&&vertex(row[0])&&vertex(row[1])
}
function stairs(row:unknown):row is Step[]{return rows(row,step)}
function bank(row:unknown):row is Bank{
  return list(row)&&vertex(row[0])&&vertex(row[1])&&finite(row[2])&&(row[3]==null||numbers(row[3]))
}
function kansi(value:Record<string,unknown>):value is Record<string,unknown> & Kansi{
  return rows(value.kansi,bank)&&(value.name==null||typeof value.name==='string')&&finite(value.depth)&&
    rim(value.rim)&&rows(value.flanks,rim)&&(value.kansiSteps===undefined||stairs(value.kansiSteps))&&
    (value.bankSteps===undefined||rows(value.bankSteps,stairs))
}
function hasMainlineWestSpan(paths:unknown){
  if(!record(paths)||!record(paths.routes)||!paths.routes['3-0']||
     !record(paths.rata)||!list(paths.rata.spans))return false
  return paths.rata.spans.some(span=>record(span)&&span.id==='w581960522')
}

const lower=([x,y,z]:Vertex,h:number):Point=>[x,y-h,z]

function addStairs(m:Batch,steps:readonly Step[],handrails:boolean){
  for(let i=1;i<steps.length;i++){
    const [a,b]=steps[i-1],[c,e]=steps[i]
    const h=Math.max(a[1],b[1])+.026
    const top=(p:Vertex):Point=>[p[0],h,p[2]]
    m.quad(top(a),top(b),top(e),top(c),0xbcb7a8)
    m.quad(top(c),top(e),lower(e,.05),lower(c,.05),0x797875)
    m.beam(top(c),top(e),.042,.016,0xe3dac3)
    if(handrails)for(const [p,q] of [[a,c],[b,e]]){
      if(i%4===1)m.beam(p,lower(p,-1),.055,.055,0x405655)
      m.beam(lower(p,-1),lower(q,-1),.069,.069,0x465b59)
      m.beam(lower(p,-.08),lower(q,-.08),.14,.28,0x87887f)
    }
  }
}

export function addKansi(root:Object3D,paths:unknown){
  const material=paint()
  for(const d of crossingRows(paths)){
    if(!record(d)||!d.kansi)continue
    if(!kansi(d))throw new Error('Bad RC covered crossing')
    const m=new Batch()
    for(const [a,b,base,ground] of d.kansi){
      const count=ground?ground.length-1:Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.85)
      for(let i=0;i<count;i++){
        const p=lerp3(a,b,i/count),q=lerp3(a,b,(i+1)/count)
        const foot=(v:Vertex):Point=>[v[0],base,v[2]]
        m.quad(p,q,foot(q),foot(p),[0xa49f93,0xaaa79c,0xa7a49b][i%3])
        m.beam(foot(p),lower(p,d.depth),.047,.047,0x686966)
        if(ground){
          const plinth=(v:Vertex,y:number):Point=>[v[0],y,v[2]]
          const l=plinth(p,ground[i]),r=plinth(q,ground[i+1])
          const rise=Math.min(p[1]-l[1],q[1]-r[1])-d.depth
          if(rise>1){
            m.beam(lower(l,-.16),lower(r,-.16),.15,.52,0x625f59)
            m.beam(lower(l,-.43),lower(r,-.43),.17,.064,0x928e84)
          }
          if(rise>2.65){
            // Recessed green ceramic bays between pale concrete ribs.
            const ledge=lower(p,d.depth+.72),end=lower(q,d.depth+.72)
            m.beam(ledge,end,.086,.24,i%4===0?0x506660:0x607a72)
            m.beam(lower(l,-.45),lower(p,d.depth+.5),.18,.16,0xaca99e)
            if(i%3===1){
              const centre=lerp3(p,q,.5)
              m.beam(lower(centre,d.depth+.52),lower(centre,d.depth+1.25),.11,.12,0x394742)
              m.beam(lower(centre,d.depth+.82),lower(centre,d.depth+1.13),.17,.14,0xffe6b4)
            }
          }
        }
        m.beam(lower(p,d.depth+.2),lower(q,d.depth+.2),.42,.39,0x89857a)
        m.beam(lower(p,d.depth+.53),lower(q,d.depth+.53),.08,.18,0x406367)
        if(i%3===1)m.beam(lower(p,d.depth+.34),lower(q,d.depth+.34),.47,.07,0xffefc6)
      }
    }
    if(d.kansiSteps)addStairs(m,d.kansiSteps,!d.kansi[0]?.[3])
    for(const steps of d.bankSteps||[])addStairs(m,steps,true)
    for(const rim of [d.rim,...d.flanks]){
      for(let i=1;i<rim.length;i++){
        const a=rim[i-1],b=rim[i]
        if(!a[3])continue
        m.beam(lower(a,.19),lower(b,.19),.115,.08,0x406367)
        m.beam(lower(a,d.depth-.035),lower(b,d.depth-.035),.125,.065,0x555955)
      }
    }
    m.add(root,material,d.name+' • maatukimuuri',true)
  }
}

// Called on the tram alignment. Keep suspension spans and high fittings
// outside every deck, including the open parts of the paired walkways.
export function kansiWires(paths:unknown){
  const spans:Span[]=[]
  for(const d of crossingRows(paths)){
    if(!record(d)||!d.kansi)continue
    if(!deckAxis(d))throw new Error('Bad RC covered crossing axis')
    const [x,z,u,v,L]=d.axis
    const half=Math.max(...d.outline.map(([a,b])=>Math.abs((b-z)*u-(a-x)*v)))
    spans.push({x,z,u,v,L,half,low:d.way!=='w24424772'})
  }
  // The depot spans immediately west of Pasila sit above the line 3
  // underpass. Drop the collector only for the lower west span.
  if(hasMainlineWestSpan(paths)){
    spans.push({x:-729.5,z:-2604,u:0,v:1,L:60,half:9.5,low:true})
    spans.push({x:-687,z:-2622,u:0,v:1,L:82,half:29,low:false})
  }
  function distance(p:XZ,s:Span){
    const x=p.x-s.x,z=p.z-s.z
    return Math.max(Math.abs(x*s.u+z*s.v-s.L/2)-s.L/2,Math.abs(z*s.u-x*s.v)-s.half)
  }
  return {
    covered:(p:XZ)=>spans.some(s=>distance(p,s)<10),
    contactHeight(p:XZ){
      let t=1
      for(const s of spans)if(s.low)t=Math.min(t,Math.max(0,(distance(p,s)-4)/38))
      return 4.78+.72*t*t*(3-2*t)
    }
  }
}
