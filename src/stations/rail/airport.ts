import type {Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {paint,xyz,type Batch,type Point,type LinePose} from '../../render/mesh.js'
import {islandSigns} from './rail-signs.js'
import {airportAccess} from './airport-access.js'
import {platformBoard} from './platform-boards.js'
import {glowing,StationBatch} from './station-batch.js'

export type AirportTunnel={tubes:Point[][],airport:Point[],aviapolis:Point[]}

function frames(points:Point[]){
  return points.map(([x,y,z],i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
    return {x,y,z,tx:dx/len,tz:dz/len}
  })
}

function arch(p:LinePose,j:number,n:number,width:number,rise:number){
  const angle=Math.PI*j/n
  return xyz(p,width*Math.cos(angle),1.2+rise*Math.sin(angle))
}

export function tubeSections(points:Point[],register:(points:Point[],draw:(m:Batch)=>void)=>void,width=4){
  const poses=frames(points)
  for(let start=1;start<poses.length;start+=30){
    const end=Math.min(start+30,poses.length)
    register(points.slice(start-1,end),m=>tube(poses,start,end,m,width))
  }
}

function tube(poses:LinePose[],start:number,end:number,m:Batch,width:number){
  for(let i=start;i<end;i++){
    const a=poses[i-1],b=poses[i]
    m.stripe(a,b,-width,width,-.46,0x353639)
    for(let j=0;j<12;j++){
      const colour=[0x302f2e,0x363537,0x3a393a,0x323234][(i+j*j)%4]
      m.quad(arch(a,j,12,width,6.1),arch(a,j+1,12,width,6.1),
        arch(b,j+1,12,width,6.1),arch(b,j,12,width,6.1),colour)
    }
    for(const side of [-1,1]){
      const r=side*width
      m.quad(xyz(a,r,-.46),xyz(b,r,-.46),xyz(b,r,1.2),xyz(a,r,1.2),0x47474a)
      m.stripe(a,b,side*(width-1.3),r,.11,0x5c5b5c)
      m.beam(xyz(a,side*(width-.15),.85),xyz(b,side*(width-.15),.85),.08,.08,0x929190)
    }
    if(i%3===0)m.axis(a,width-.2,1.85,0,.13,.14,1.3,glowing)
  }
}

// Join the two individual bores to the single vaulted room. Each half
// shares its outer edge with the hall and its inner edge with one tube.
function endWall(m:Batch,p:LinePose,rise:number,tracks:LinePose[]){
  for(const [index,t] of tracks.entries()){
    const side=index===0?-1:1
    const outer=(j:number)=>arch(p,12-side*j,24,13.5,rise)
    const inner=(j:number)=>arch(t,side<0?j:12-j,12,4,6.1)
    for(let j=0;j<12;j++)m.quad(outer(j),outer(j+1),inner(j+1),inner(j),0x38383c)
    const foot=xyz(p,0,-.47)
    m.quad(outer(0),inner(0),xyz(t,-side*4,-.46),foot,0x444448)
    m.quad(outer(12),inner(12),xyz(t,side*4,-.46),xyz(p,side*13.5,-.47),0x444448)
  }
}

function information(m:Batch,root:Group,p:LinePose,side:number,airport:boolean){
  const r=side*2.15,blue=0x172b5e
  m.axis(p,r,1.82,0,1.04,2.54,5.6,blue)
  m.axis(p,r,3.13,0,1.16,.11,5.76,0xcacbc6)
  m.axis(p,r,.65,0,1.12,.2,5.7,0x353942)
  for(const face of [-1,1]){
    for(const s of [-1.77,-.59,.59,1.77]){
      m.axis(p,r+face*.54,1.98,s,.05,1.32,1.04,0xe3e6e2)
      m.axis(p,r+face*.58,2.54,s,.04,.16,1.03,0x3081ac)
      for(let j=0;j<6;j++){
        m.axis(p,r+face*.575,2.36-j*.16,s-.07,.023,.047,.73,0x7d8f99)
        m.axis(p,r+face*.575,2.36-j*.16,s+.38,.023,.08,.08,j%2?0xb83c51:0x4490ac)
      }
    }
    const s=face*4.85
    for(const h of [.73,.99])m.axis(p,r,h,s,.62,.09,2.94,0x40464b)
    for(const u of [-1.2,0,1.2])m.axis(p,r,.78,s+u,.45,.46,.085,0x9ca5a6)
    for(const u of [-.24,0,.24])m.axis(p,r+u,1.05,s,.22,.077,2.96,0xaaa799)
  }
  platformBoard(root,m,p,r,3.66,0,'i',airport?'Lentoasema':'Aviapolis',airport?'Flygplatsen':'Info')
  return (x:number,z:number)=>{
    const u=(z-p.z)*p.tx-(x-p.x)*p.tz-r,s=Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)
    return Math.abs(u)<.79&&s<3.05||Math.abs(u)<.59&&Math.abs(s-4.85)<1.72
  }
}

function* hall(points:Point[],airport:boolean,root:Group,structures:Batch[],material:ReturnType<typeof paint>,bores:Point[][]){
  const m=new StationBatch()
  const poses=frames(points)
  const sign=airport?islandSigns('Lentoasema','Flygplatsen',root,m):islandSigns('Aviapolis','Aviapolis',root,m)
  const width=13.5,rise=airport?10.3:13.9
  endWall(m,poses[0],rise,bores.slice(0,2).map(path=>frames(path).at(-1)!))
  endWall(m,poses.at(-1)!,rise,bores.slice(2).map(path=>frames(path)[0]))
  for(let i=1;i<poses.length;i++){
    yield
    const a=poses[i-1],b=poses[i]
    m.stripe(a,b,-width,width,-.47,0x4c4947)
    for(let j=0;j<24;j++){
      const pale=j>=9&&j<15
      const shade=pale?0xd9d9d3:[0x47474c,0x515158,0x5e5e61,0x52545a][(j*j+i)%4]
      const v=arch(a,j,24,width,rise),w=arch(a,j+1,24,width,rise)
      m.quad(v,w,arch(b,j+1,24,width,rise),arch(b,j,24,width,rise),shade)
      m.beam(v,w,.095,.1,pale?0xb7b9b9:0x88898b)
      if(j%3===0)m.beam(v,arch(b,j,24,width,rise),.07,.08,0xb4b6b5)
    }
    for(const side of [-1,1]){
      const edge=side*width
      m.quad(xyz(a,edge,-.47),xyz(a,edge,1.2),xyz(b,edge,1.2),xyz(b,edge,-.47),0x595858)
      m.stripe(a,b,edge,edge-side*1.35,.18,0xa7a6a4)
      m.beam(xyz(a,edge-side*.42,1.42),xyz(b,edge-side*.42,1.42),.2,.35,0xc0c0bc)
      m.beam(xyz(a,side*3.7,5.3),xyz(b,side*3.7,5.3),.2,.22,0x414044)
      m.beam(xyz(a,side*3.7,5.17,.23),xyz(b,side*3.7,5.17,-.23),.24,.09,glowing)
      m.beam(xyz(a,side*3.7,5.38),xyz(a,side*3.7,rise+.9),.055,.055,0x616163)
    }
    const clear=airport?i>=14&&i<=25:i>=16&&i<=31
    if(clear&&i%5===3)sign(a,rise+1)
    if(clear&&i%6===0){
      for(const side of [-1,1]){
        platformBoard(root,m,a,side*4.38,3.54,0,side<0?'1':'2',side<0?'P  Tikkurila':'I  Myyrmäki','Helsinki · Helsingfors')
        m.axis(a,side*4.38,4.59,0,.065,1.42,.065,0x44484a)
      }
    }
    for(const side of [-1,1]){
      m.beam(xyz(a,side*3.82,5.25),xyz(b,side*3.82,5.25),.055,.084,airport?0x2d99ca:0xd54d2d)
      if(!airport)continue
      for(let j=0;j<12;j++){
        const s=i*12+j,theta=.16*s+.62*Math.sin(s*.052)
        const vein=(p:LinePose,t:number,h:number)=>{
          const phi=.45+.21*Math.cos(t*.16+.62*Math.sin(t*.052))+h
          return xyz(p,side*13.32*Math.cos(phi),1.2+10.14*Math.sin(phi))
        }
        const u={...a,x:a.x+(b.x-a.x)*j/12,z:a.z+(b.z-a.z)*j/12}
        const v={...u,x:u.x+(b.x-a.x)/12,z:u.z+(b.z-a.z)/12}
        for(const h of [-.08,0,.055,.09])m.quad(vein(u,s,h),vein(v,s+1,h),vein(v,s+1,h+.025),vein(u,s,h+.025),
          Math.cos(theta*.26+h*8)>0?0xc57959:0x89a6b0)
      }
    }
  }
  const blocked=information(m,root,poses[20],airport?1:-1,airport)
  yield
  const mesh=yield* m.meshing(material,airport?'Lentoasema':'Aviapolis')
  if(mesh)root.add(mesh)
  m.clear()
  // Its light fittings are drawn with the rest of the station.
  structures.push(m)
  return blocked
}

/** The ground gives way where a tunnel opens to the air. The track runs inwards from its first point. */
export function mouthCut(inwards:Point[],width=4):Cut{
  const p=frames(inwards)[0]
  return {p,s:[-5,30],r:[-width-.05,width+.05],below:p.y+7.3,floor:p.y-.5}
}

/** A short tunnel brings its own floor. Clear all the ground there, as far in as the bore runs straight. */
export function shortCut(inwards:Point[],width:number):Cut{
  const cut=mouthCut(inwards,width),{p}=cut
  let end=30
  for(const [x,,z] of inwards){
    const s=(x-p.x)*p.tx+(z-p.z)*p.tz,r=(z-p.z)*p.tx-(x-p.x)*p.tz
    if(Math.abs(r)>.6)end=Math.min(end,Math.max(8,s))
  }
  return {...cut,s:[-5,end],floor:p.y-1}
}

/** A concrete face around an open end, wide enough to hide the edge of the cut ground. */
export function mouthFace(inwards:Point[],width:number,m:Batch){
  const p=frames(inwards)[0],side=width+1.4,top=8.4,concrete=0x8f8b84
  for(let j=0;j<12;j++){
    const a=arch(p,j,12,width,6.1),b=arch(p,j+1,12,width,6.1)
    const edge=(k:number)=>{
      const u=Math.cos(Math.PI*k/12),v=Math.sin(Math.PI*k/12),reach=Math.min(side/Math.max(1e-6,Math.abs(u)),(top-1.2)/Math.max(1e-6,v))
      return xyz(p,reach*u,1.2+reach*v)
    }
    m.quad(a,b,edge(j+1),edge(j),concrete)
    // The corner between a side and the top.
    if(j===2||j===3||j===8||j===9)m.quad(edge(j),edge(j+1),xyz(p,j<6?side:-side,top),edge(j),concrete)
  }
  for(const s of [-1,1])m.quad(xyz(p,s*width,-.46),xyz(p,s*width,1.2),xyz(p,s*side,1.2),xyz(p,s*side,-.46),concrete)
  m.beam(xyz(p,-side,top),xyz(p,side,top),.5,.35,0xa5a19a)
  // A hill can stand higher than the tunnel just outside it. Wing walls and a floor close the cut there.
  const rim:[s:number,h:number][]=[[0,7.3],[-2,7.3],[-5,2.6]]
  m.quad(xyz(p,-width,-.47),xyz(p,width,-.47),xyz(p,width,-.47,-5),xyz(p,-width,-.47,-5),0x353639)
  for(const side of [-1,1])for(let i=1;i<rim.length;i++){
    const [s0,h0]=rim[i-1],[s1,h1]=rim[i]
    const [near,far]=[side*width,side*(width+.3)].map(r=>
      [xyz(p,r,-.46,s0),xyz(p,r,-.46,s1),xyz(p,r,h1,s1),xyz(p,r,h0,s0)] as const)
    m.quad(...near,concrete)
    m.quad(...far,concrete)
    m.quad(far[3],far[2],near[2],near[3],concrete)
    if(i===rim.length-1)m.quad(near[1],near[2],far[2],far[1],concrete)
  }
}

export function airportPortals(data:AirportTunnel){
  return [data.tubes[0],data.tubes[1],data.tubes[4].slice().reverse(),data.tubes[5].slice().reverse()].map(p=>mouthCut(p))
}

export function* airportTunnel(data:AirportTunnel,root:Group,structures:Batch[],terminal:boolean){
  const access=yield* airportAccess(root,structures,terminal),lining=paint()
  lining.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 stationPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nstationPosition=position;')
    shader.fragmentShader='varying vec3 stationPosition;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '{vec3 worldPos=stationPosition;'+access.openings+'}')
  }
  const blocked=terminal?yield* hall(data.airport,true,root,structures,lining,data.tubes.slice(2)):
    yield* hall(data.aviapolis,false,root,structures,lining,data.tubes.slice(0,4))
  return {...access,blocked,dispose(){lining.dispose();access.dispose()}}
}
