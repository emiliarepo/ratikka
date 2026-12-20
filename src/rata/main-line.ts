import type {Group} from 'three'
import {xyz,lerp3,type Point,type Batch,type LinePose} from '../view/mesh.js'
import {accessDeck} from './access.js'
import type {Canopy} from './canopy.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'

const sand={x:5742,y:0,z:-14905,tx:.224,tz:-Math.sqrt(1-.224**2)}
const moss={x:4593,y:0,z:-10337,tx:.51,tz:-Math.sqrt(1-.51**2)}
const steel=0x46525b,blue=0x244e8a,white=0xe0ded4,light=0xfff3cc
const along=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
const across=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
const southSteps={r:-1.3,s:-108.5,w:3.1,l:20}
const southLift={r:-1.3,s:-136,w:2.1,l:2.48}
const openings=[southSteps,southLift]

export function sandIsland(ids:string[]){
  return ids.includes('w462493915')||ids.includes('w30744222')
}

// Tracks 3 and 4 share an island. The common boundary has no kerb or warning stripe.
type Platform={ids:string[],points:Point[],seams?:number[],faces?:number[][]}
export function joinIslands(islands:Platform[]){
  const pairs=[['w166810743','w462170320'],['w462493915','w30744222'],['w167646258','w462148768']]
  return islands.map(island=>{
    const pair=pairs.find(ids=>ids.some(id=>island.ids.includes(id)))
    if(!pair)return island
    const other=islands.find(row=>row!==island&&pair.some(id=>row.ids.includes(id)))
    if(!other)return island
    const key=([x,,z]:Point)=>x+','+z
    const common=new Set(other.points.map(key)),seams=new Set(island.seams)
    for(let i=1;i<island.points.length;i++){
      if(common.has(key(island.points[i-1]))&&common.has(key(island.points[i])))seams.add(i-1)
    }
    return {...island,seams:[...seams]}
  })
}

// The packed island spans the full width of the south stairwell and lift.
export function sandPaving(m:Batch,triangle:Point[]){
  let pieces=[triangle]
  for(const {r,s,w,l} of openings){
    const outside:Point[][]=[]
    for(let poly of pieces){
      for(const [axis,sign,edge] of [[across,1,r-w/2],[across,-1,r+w/2],[along,1,s-l/2],[along,-1,s+l/2]] as const){
        const keep:Point[]=[],discard:Point[]=[]
        const distance=([x,,z]:Point)=>sign*(axis(sand,x,z)-edge)
        for(let i=0;i<poly.length;i++){
          const a=poly[i],b=poly[(i+1)%poly.length],u=distance(a),v=distance(b)
          ;(u<0?keep:discard).push(a)
          if((u<0)!==(v<0)){
            const cut=lerp3(a,b,u/(u-v))
            keep.push(cut)
            discard.push(cut)
          }
        }
        if(keep.length>=3)outside.push(keep)
        poly=discard
        if(poly.length<3)break
      }
    }
    pieces=outside
  }
  for(const poly of pieces){
    const start=m.p.length/3
    for(const v of poly)m.vertex(v,0xb58d7c)
    for(let i=2;i<poly.length;i++)m.i.push(start,start+i-1,start+i)
  }
}

function trim({axis:[a,b],name,width}:Canopy,m:Batch,root:Group){
  const [x,y,z]=a,len=Math.hypot(b[0]-x,b[2]-z)
  const p={x,y,z,tx:(b[0]-x)/len,tz:(b[2]-z)/len}
  const tapanila=name==='Tapanila',colour=tapanila?blue:white
  const bays=Math.round((len-6)/8.5)
  for(let i=0;i<=bays;i++){
    const s=3+(len-6)*i/bays
    m.axis(p,0,1.56,s,.44,3.54,.23,colour)
    m.axis(p,0,.26,s,.46,.48,.25,0x939698)
    for(const side of [-1,1]){
      m.axis(p,side*width*.25,3.29,s,width*.5,.17,.22,colour)
      if(tapanila)for(let j=0;j<6;j++){
        const arch=(k:number)=>xyz(p,side*(.21+1.6*(1-Math.cos(k*Math.PI/12))),1.82+1.46*Math.sin(k*Math.PI/12),s)
        m.beam(arch(j),arch(j+1),.23,.14,blue)
      }
      if(i===1||i===bays-1){
        const track=(side*p.tz>0)?'3':'4'
        platformBoard(root,m,p,side*1.94,2.77,s,track,name,tapanila?'Mosabacka':'Sandkulla')
        for(const offset of [-.9,.9])m.axis(p,side*1.94+offset,3.21,s,.05,.35,.05,steel)
      }
    }
  }
  for(const side of [-1,1]){
    m.axis(p,side*width/2,3.56,len/2,.14,.33,len,colour)
    m.axis(p,side*1.3,3.4,len/2,.12,.1,len,colour)
  }
}

export function mainLine(canopies:Canopy[],m:Batch,root:Group){
  const lifts:StationLift[]=[],roofs:string[]=[]
  const paths:ReturnType<typeof accessDeck>[]=[]
  const cuts:{p:LinePose,r:number,s:number,w:number,l:number}[]=[]
  const relevant=canopies.filter(c=>['w1458289084','w1458289085','w1029012030'].includes(c.id))
  for(const canopy of relevant)trim(canopy,m,root)
  const hasSand=relevant.some(c=>c.name==='Hiekkaharju')
  function path(p:LinePose,id:string,width:number,steps:number,...points:Point[]){
    paths.push(accessDeck({id,width,steps,covered:false,points:points.map(([r,y,s])=>xyz(p,r,y,s))},m))
  }
  function lift(p:LinePose,id:string,r:number,s:number,top:number,bottom:number,end:number){
    const [x,,z]=xyz(p,r,0,s)
    const hint=p===sand?'Hiekkaharju · Sandkulla':'Tapanila · Mosabacka'
    lifts.push({id,hint,center:[x,z],direction:[end*p.tx,end*p.tz],levels:[top,bottom],
      destinations:p===sand?['Raiteet 3–4','Alikulku']:['Ylikulku','Raiteet 3–4']})
    m.axis(p,r,top+2.68,s,2.64,.24,3.08,steel)
    for(const side of [-1,1]){
      m.axis(p,r+side*1.11,(top+bottom)/2+1.26,s,.15,top-bottom+2.62,2.7,p===sand?white:blue)
      for(const edge of [-1,1])m.axis(p,r+side*1.13,(top+bottom)/2+1.26,s+edge*1.31,.2,top-bottom+2.62,.17,steel)
    }
  }
  function pavilion(p:LinePose,r:number,a:number,b:number,h:number,w:number){
    const colour=p===sand?white:blue,n=Math.ceil((b-a)/3)
    m.axis(p,r,h+3.46,(a+b)/2,w+.42,.21,b-a,colour)
    for(const side of [-1,1]){
      m.axis(p,r+side*(w/2-.23),h+3.33,(a+b)/2,.1,.06,b-a,light)
      for(let j=0;j<=n;j++){
        const s=a+(b-a)*j/n
        m.axis(p,r+side*w/2,h+1.6,s,.15,3.6,.15,colour)
        m.axis(p,r+side*w/2,h+.21,s,.23,.49,.23,steel)
      }
    }
    for(let j=0;j<=n;j++)m.axis(p,r,h+3.29,a+(b-a)*j/n,w,.13,.14,steel)
  }
  function stairWalls(p:LinePose,r:number,start:number,end:number,top:number,bottom:number,width:number){
    for(const side of [-1,1]){
      const x=r+side*width/2
      m.axis(p,x,(top+bottom)/2,(start+end)/2,.16,top-bottom,Math.abs(end-start),0xaba9a4)
      m.axis(p,x,top+.55,(start+end)/2,.08,1.1,Math.abs(end-start),p===sand?white:blue)
      m.axis(p,x,top+1.12,(start+end)/2,.15,.07,Math.abs(end-start),steel)
    }
  }
  function subway(p:LinePose,s:number,h:number,west:number,east:number){
    path(p,'Alikulku',5,0,[west,h,s],[east,h,s])
    cuts.push({p,r:(east+west)/2,s,w:east-west,l:5})
    for(const r of [-10,10]){
      for(const side of [-1,1]){
        const mouth=p===moss&&r<0&&side<0
        m.axis(p,mouth?-11.1:r,h+1.72,s+side*2.52,mouth?9.8:12,3.48,.24,0xb9b5ab)
        m.axis(p,mouth?-11.1:r,h+1,s+side*2.38,mouth?9.8:12,.28,.05,p===sand?0x9f4e3a:blue)
      }
      m.axis(p,r,h+3.47,s,12,.23,5.3,0x8c8d89)
      for(const offset of [-4,0,4])m.axis(p,r+offset,h+3.31,s,.14,.07,2.8,light)
    }
  }
  if(hasSand){
    roofs.push('bw1458289082','bw1458289088','bw1458289089')
    path(sand,'w94999683',3.1,36,[-1.3,25.99,-98.5],[-1.3,19.74,-118.5])
    stairWalls(sand,-1.3,-98.5,-118.5,26,19.74,3.2)
    stairWalls(sand,.8,111.1,127,26.64,20.61,3.35)
    path(sand,'Eteläinen alikulku',3.2,0,[-1.3,19.74,-118.5],[-1.3,19.74,-134.76])
    subway(sand,-125,19.74,-24,13)
    lift(sand,'Hiekkaharju etelä',-1.3,-136,25.73,19.74,-1)
    pavilion(sand,-1.3,-141,-98.5,25.85,4.35)
    path(sand,'w388709928',3.2,35,[.8,26.64,111.1],[.8,20.61,127])
    path(sand,'w1458289086',3,0,[.8,20.61,127],[1.75,20.61,136.76])
    subway(sand,132,20.61,-22,19)
    lift(sand,'w1458289088',1.75,138,26.6,20.61,1)
    path(sand,'w1458289090',3,0,[1.75,26.6,139.24],[1.75,26.6,141.5],[-2.8,26.6,141.5])
    pavilion(sand,.8,111,127,26.64,3.9)
    cuts.push({p:sand,r:.8,s:121,w:3.2,l:20},{p:sand,r:1.75,s:135,w:3,l:7})
    m.axis(sand,1.05,25.96,131.8,4.7,.76,9.6,0x948f88)
    m.axis(sand,-1.05,26.06,137.6,.36,.95,6.1,steel)
    for(const o of openings)cuts.push({...o,p:sand})
    cuts.push({p:sand,r:-1.3,s:-126.5,w:3.2,l:16.5})
  }
  if(relevant.some(c=>c.name==='Tapanila')){
    roofs.push('bw607249799','bw1029012029','bw1029012027')
    path(moss,'w16087076',2.24,32,[-1.04,21.73,-61],[-1.04,27.15,-87.3])
    path(moss,'w462150404',2.04,0,[1.25,21.73,-61],[1.25,21.73,-86.06])
    lift(moss,'Tapanila',1.25,-87.3,27.15,21.73,-1)
    path(moss,'w462150405',2.24,0,[-1.04,27.15,-87.3],[-1.04,27.15,-94])
    path(moss,'Ylikulku',2.24,0,[1.25,27.15,-88.54],[1.25,27.15,-94])
    path(moss,'w43759154',4.3,0,[0,27.15,-92],[-18,27.15,-92],[-36,26.39,-94])
    pavilion(moss,0,-94,-62,27.15,5.2)
    for(const side of [-1,1]){
      const r=side*2.6
      for(let j=0;j<=11;j++){
        const s=-94+32*j/11
        m.axis(moss,r,24.34,s,.15,5.65,.15,blue)
      }
      for(const h of [21.72,24.43,27.15])m.axis(moss,r,h,-78,.15,.15,32,blue)
      m.beam(xyz(moss,r,21.73,-62),xyz(moss,r,27.15,-87.3),.15,.15,blue)
    }
    for(const side of [-1,1]){
      const edge=side*2.1
      m.beam(xyz(moss,-2.5,28.2,-92+edge),xyz(moss,-18,28.2,-92+edge),.09,.1,blue)
      m.beam(xyz(moss,-18,28.2,-92+edge),xyz(moss,-36,27.44,-94+edge),.09,.1,blue)
      for(let i=0;i<17;i++){
        const r=-3-i*2,t=Math.max(0,(-r-18)/18)
        m.axis(moss,r,27.64-.76*t,-92+edge-2*t,.08,1.1,.08,steel)
      }
    }
    path(moss,'w167641348',2.72,0,[-.8,21.58,83],[-4.5,17.42,150.8])
    subway(moss,151,17.42,-20,26)
    path(moss,'Pohjoinen alikulku',5,0,[-20,17.42,151],[-35,18.36,151])
    cuts.push({p:moss,r:-27.5,s:151,w:15,l:5})
    cuts.push({p:moss,r:-2.65,s:117,w:6.8,l:68})
    for(const side of [-1,1]){
      const r=side*1.48
      m.beam(xyz(moss,-.8+r,22.94,83),xyz(moss,-4.5+r,18.78,148.5),.2,3.35,0xa9a8a4)
      m.beam(xyz(moss,-.8+r,22.49,83),xyz(moss,-4.5+r,18.33,148.5),.29,.1,blue)
    }
    m.beam(xyz(moss,-.8,24.71,83),xyz(moss,-4.5,20.55,148.5),3.22,.21,steel)
    m.beam(xyz(moss,-.8,24.54,83),xyz(moss,-4.5,20.38,148.5),.16,.06,light)
    pavilion(moss,13,135,152,17.42,4.25)
  }
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||(Math.abs(x-sand.x)>90||Math.abs(z-sand.z)>180)&&
      (Math.abs(x-moss.x)>130||Math.abs(z-moss.z)>180))return null
    for(const path of paths){
      const hit=path(x,z,y)
      if(hit)return hit
    }
    if(hasSand&&y>24&&openings.some(o=>Math.abs(across(sand,x,z)-o.r)<o.w/2&&Math.abs(along(sand,x,z)-o.s)<o.l/2))
      return {x,z,y,blocked:true,kind:'steps',id:'Hiekkaharju'}
    return null
  }
  function cut(x?:number,z?:number,size=0){
    let out=''
    for(const {p,r,s,w,l} of cuts){
      const [u,,v]=xyz(p,r,0,s),radius=Math.hypot(w,l)/2
      if(x!==undefined&&z!==undefined&&(x>u+radius||x+size<u-radius||z>v+radius||z+size<v-radius))continue
      out+=`{vec2 d=worldPos.xz-vec2(${u.toFixed(3)},${v.toFixed(3)}),a=vec2(${p.tx.toFixed(6)},${p.tz.toFixed(6)});
        if(abs(dot(d,a))<${(l/2).toFixed(3)}&&abs(dot(d,vec2(-a.y,a.x)))<${(w/2).toFixed(3)})discard;}`
    }
    return out
  }
  return {surface,cut,lifts,roofs}
}
