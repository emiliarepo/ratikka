import {complete} from '../../../core/works.js'
import * as T from 'three'
import {masonry, type Point2} from '../skyline/masonry.js'
import {sites} from './sites.js'

type Builder = ReturnType<typeof masonry>
type Site = keyof typeof sites
const brick=0x9f503c, copper=0x456964, granite=0xb3ada2, steel=0x293939, cream=0xe6dac2
const roof={centre:15.55,library:17.6,metro:18.3,tuas:16.61,innovation:16.4,reading:13.02,lobby:8.92}
const bottom={centre:4.15,library:5.7,metro:5.4,tuas:1,innovation:.8,reading:8.54,lobby:1.9}
export const replacedIds=Object.values(sites).map(s=>s.id)

// Edge, distance from midpoint along local X, pavement level.
export const doors: Record<Site,readonly (readonly [number,number,number])[]>={
  centre:[[147,-14.45,6.71],[145,8.15,5.31],[140,.8,5.99]],
  library:[],reading:[[6,-2,9.2]],metro:[[1,2.56,6.71]],
  tuas:[],lobby:[[3,-11.5,2.65]],innovation:[[24,-.09,2.67]],
}

function portal(m:Builder,key:Site,y:number){
  const {box}=m,metro=key==='metro',trim=metro?0xad542d:0x91663f
  box(0,y+1.66,.25,3.28,3.5,.18,steel)
  for(const s of [-1,1]){
    box(s*.77,y+1.37,.37,1.48,2.81,.1,trim)
    box(s*.77,y+1.47,.43,1.31,2.43,.04,0x365764,0,true)
    box(s*.77,y+.96,.47,1.37,.064,.045,cream)
    box(s*.17,y+1.23,.54,.055,.83,.09,cream)
    box(s*1.52,y+3.26,.77,.38,.04,.32,0xffdb9e,0,true)
  }
  box(0,y+3.44,.78,4.52,.23,1.61,copper)
  box(0,y+3.32,1.56,4.5,.055,.055,trim)
  box(0,y+3.06,.36,2.95,.36,.055,0x799999,0,true)
  if(key==='centre'){
    // A bronze-framed side light, entrance number and a projecting copper head.
    box(2.42,y+1.54,.21,1.34,3.21,.2,steel)
    box(2.42,y+1.63,.32,1.13,2.77,.06,0x53727a,0,true)
    box(2.42,y+1.06,.38,1.17,.09,.08,trim)
    box(.52,y+3.68,.64,5.81,.32,1.39,copper)
    for(let j=0;j<12;j++)box(j*.48-2.14,y+3.68,1.36,.055,.32,.068,0x709087)
    box(3.64,y+2.35,.2,.77,1.06,.16,steel)
    box(3.64,y+2.37,.31,.095,.64,.06,cream)
    box(3.55,y+2.61,.31,.27,.1,.06,cream,.57)
    box(3.64,y+2.07,.31,.36,.08,.06,cream)
  }
  if(metro){
    box(0,y+4.58,.34,1.86,1.86,.22,0xff590c)
    for(const s of [-1,1]){
      box(s*.51,y+4.58,.49,.21,1.12,.08,0xffffff)
      box(s*.245,y+4.78,.49,.21,.9,.08,0xffffff,-s*.59)
    }
  }else{
    // Framed notice board and a planted trough against the facade, outside the apron.
    const side=key==='lobby'?1:-1
    if(key!=='reading'&&key!=='innovation'){
      box(side*2.94,y+1.65,.24,1.17,1.61,.14,steel)
      box(side*2.94,y+1.65,.32,1.04,1.47,.04,0xd4a347)
      for(let j=0;j<4;j++)box(side*2.94,y+2.13-j*.19,.35,.76-.09*j,.063,.02,cream)
      box(side*3.1,y+.22,.31,1.68,.54,.57,granite)
      for(let j=-2;j<=2;j++)box(side*3.1+j*.29,y+.56,.34,.34,.27+.1*Math.cos(j*2),.39,j%2?0x698342:0x496a39)
    }
  }
}

type Panel=(x:number,y:number,z:number,w:number,h:number,color:number)=>void

// Flush glass and mullions only need their street-facing plane.
function panels(){
  const positions:number[]=[],colors:number[]=[],indices:number[]=[]
  const tint=new T.Color()
  function wall(a:Point2,b:Point2):Panel{
    const dx=a[0]-b[0],dz=a[1]-b[1],w=Math.hypot(dx,dz)
    return (x,y,z,width,height,color)=>{
      const start=positions.length/3
      tint.setHex(color)
      for(const i of [-1,1])for(const j of [-1,1]){
        const u=(x+j*width/2)/w
        positions.push((a[0]+b[0])/2+dx*u-dz*z/w,y+i*height/2,(a[1]+b[1])/2+dz*u+dx*z/w)
        colors.push(tint.r,tint.g,tint.b)
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3)
    }
  }
  function finish(group:T.Group,material:T.MeshLambertMaterial,name=''){
    if(!indices.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,material)
    mesh.name=name
    mesh.receiveShadow=true
    group.add(mesh)
  }
  return {wall,finish}
}

function facade(m:Builder,key:Site,i:number,w:number,pane:Panel,trim:Panel){
  const {box}=m,top=roof[key],west=key==='tuas'||key==='innovation'
  if(key==='centre'&&i>=119&&i<=129){
    // The short chords below the fan form one continuous curved window band.
    trim(0,13.43,.04,w,2.93,steel)
    pane(0,13.43,.07,w-.16,2.68,i%3?0x415c62:0x668188)
    trim(0,14.06,.1,w,.09,copper)
    box(0,11.91,.12,w,.17,.41,granite)
    box(0,15.51,.18,w,.26,.56,copper)
    return
  }
  if(w<2.8)return
  const metro=key==='metro',library=key==='library'
  if(metro&&i===0)return // Party wall against A Bloc.
  const vestibule=key==='reading'||key==='lobby'
  if(key==='reading'&&i<5||key==='lobby'&&i===1)return
  const curtain=metro||vestibule||west&&(i===42||i===24||i===18||i===44&&key==='tuas')
  const count=Math.ceil(w/(curtain?2.1:west?3.5:3.1)),bay=w/count
  box(0,top,.01,w,.19,.23,copper)
  if(curtain){
    const sill=metro?6.48:key==='reading'?8.94:2.33
    box(0,(top+sill)/2,.035,w-.08,top-sill-.2,.06,steel)
    for(let j=0;j<count;j++){
      const x=(j+.5)*bay-w/2
      pane(x,(top+sill)/2,.11,bay-.11,top-sill-.35,j%3?0x486570:0x617d82)
      trim(x-bay/2+.055,(top+sill)/2,.16,.088,top-sill,metro?0x8e4529:granite)
    }
    const rows=vestibule?2:5
    for(let k=1;k<rows;k++)box(0,sill+(top-sill)*k/rows,.13,w,.11,.08,steel)
    if(vestibule){
      for(let j=0;j<count;j++){
        const x=(j+.5)*bay-w/2
        trim(x,sill+1.03,.185,bay-.13,.059,cream)
        trim(x,top-.86,.185,bay-.12,.41,j%3?0x6a8083:0x516869)
      }
      box(0,top-.24,.23,w,.49,.59,copper)
      for(let j=0;j<count;j+=2)box((j+.15)*bay-w/2,(top+sill)/2,.27,.25,top-sill,.38,steel)
    }
    if(metro){
      box(0,12.41,.2,w-.18,.43,.48,steel)
      for(let j=0;j<count;j++){
        const x=(j+.5)*bay-w/2
        trim(x,7.77,.172,bay-.12,.084,cream)
        trim(x,14.01,.173,bay-.12,1.28,j%2?0x668187:0x526b71)
      }
    }
    if(metro)for(let k=0;k<count*3;k++)box((k+.5)*bay/3-w/2,top-1.6,.18,.17,3.1,.24,k%3?0x924127:0xb76136)
    return
  }
  const track=key==='centre'&&[140,141,145,147].includes(i)
  if(track||library&&i===0){
    // Broken-bond joints fade into courses from the cab. Leave the openings proud.
    const low=library?9.8:5.2
    for(let j=0;j<(top-low)/.24-1;j++){
      const y=low+j*.24
      trim(0,y,.014,w-.06,.019,0xc08d76)
      const n=Math.floor(w/6)
      for(let k=0;k<n;k++){
        const x=(k+.5+(j%2)*.22)*w/n-w/2
        trim(x,y+.119,.017,.38,.194,(j*3+k*7)%5?0x954836:0xb15b41)
      }
    }
  }
  const blind=library&&(i===0||i===24||i===5)||key==='centre'&&[140,141,131,133,145].includes(i)
  if(blind){
    const y=library?10.3:i===145?5.7:6.25
    box(0,y,.025,w-.1,.64,.15,library?granite:0x454947)
    for(let j=1;j<count;j++){
      const x=j*bay-w/2
      trim(x,(top-2.6+y)/2,.025,.048,top-2.6-y,0x743c31)
    }
    if(track||library&&i===0){
      const base=library?10.09:i===145?5.39:6.11
      for(let j=0;j<count;j++){
        const x=(j+.5)*bay-w/2
        if(doors[key].some(([edge,offset])=>edge===i&&Math.abs(offset-x)<4.4))continue
        const height=library?2.45:3.37
        const mid=base+height/2+.63
        trim(x,mid,.065,bay-.34,height+.31,0x512f25)
        pane(x,mid,.14,bay-.64,height,0x405e65)
        trim(x,mid+.67,.175,bay-.57,.095,copper)
        trim(x-.32,mid,.18,.085,height,steel)
        box(x,mid-height/2-.07,.19,bay-.31,.15,.46,granite)
        for(const sign of [-1,1])box(x+sign*(bay-.4)/2,mid,.16,.17,height+.28,.34,0xa66046)
      }
      box(0,top-2.77,.24,w-.18,.22,.59,copper)
    }
    box(0,top-1.66,.04,w-.41,1.58,.09,0x385159,0,true)
    for(let j=1;j<count*2;j++)trim(j*bay/2-w/2,top-1.66,.16,.1,1.64,copper)
    box(0,top-2.51,.1,w-.21,.17,.34,granite)
    return
  }
  const levels=west?4:2
  for(let k=0;k<levels;k++){
    const y=top-(west?2.04+3.38*k:2.13+3.74*k)
    if(key==='centre'&&i===147&&k){
      for(let j=0;j<count;j++){
        const x=(j+.5)*bay-w/2
        if(Math.abs(x+14.45)<4.6)continue
        const mid=8.67
        trim(x,mid,.09,bay-.63,3.01,steel)
        pane(x,mid,.168,bay-.79,2.81,j%4?0x526c71:0x738a90)
        trim(x,mid+.72,.21,bay-.77,.1,copper)
        trim(x-.39,mid,.21,.08,2.87,copper)
        box(x,mid-1.58,.2,bay-.45,.2,.53,granite)
      }
      box(0,11.36,.23,w-.18,.24,.63,copper)
      continue
    }
    const width=west?w-.5:w-.94
    trim(0,y,.075,width,west?1.86:2.16,steel)
    box(0,y-(west?.97:1.13),.1,width+.18,.12,.32,west?granite:copper)
    for(let j=0;j<count;j++){
      const d=width/count,x=(j+.5)*d-width/2
      pane(x,y,.105,d-(west?.36:.16),west?1.66:1.96,(i+j+k)%4?0x506770:0x738a90)
      trim(x+d*.18,y,.14,.07,west?1.7:2,library?copper:steel)
    }
  }
  if(west&&w>9){
    for(let j=1;j<count;j++){
      const x=j*bay-w/2
      trim(x,9.43,.18,.19,13.55,key==='tuas'?0x854532:0x968983)
      for(let k=0;k<3;k++)trim(x-bay/2,top-3.68-3.38*k,.043,bay-.29,.17,0x763e32)
    }
    box(0,3.05,.11,w-.15,.65,.25,granite)
    if(key==='tuas'&&[40,48,52,56,60].includes(i)){
      box(0,top+.39,-1.47,w-.51,.74,2.63,copper)
      box(0,top+.43,-.105,w-.95,.41,.13,0x567580,0,true)
      box(0,top+.8,-1.39,w-.32,.14,2.97,steel)
    }
  }
  if(key==='innovation'&&i>=26&&i%2===0){
    for(let j=0;j<count*2;j++)trim((j+.5)*bay/2-w/2,9.5,.21,.19,13.66,cream)
  }
}

function auditorium(m:Builder){
  // Concentric arcs fitted to the Otakaari roof survey. The eastern half ends lower.
  function arc(radius:number,start:number,end:number):Point2[]{
    return Array.from({length:11},(_,j)=>{
      const a=start+(end-start)*j/10
      return [-6567.68+radius*Math.sin(a),-1768.12-radius*Math.cos(a)]
    })
  }
  for(const [a,b,peak] of [[-1.05,0,35.8],[0,.756,34.4]] as const){
    const band=(inner:number,outer:number,y:number,h:number,c:number)=>{
      m.foundation([...arc(outer,a,b),...arc(inner,b,a)],y,h,c)
    }
    band(12.4,33.5,15.46,20.56,brick)
    band(12.21,12.41,19.96,20.14,copper)
    for(let j=0;j<8;j++){
      const r=12.4+j*1.51,h=20.56+(j+1)*.94
      band(r,r+1.51,20.55,h,j%2?0x974930:brick)
      band(r-.045,r+1.52,h,h+.085,granite)
    }
    band(24.48,33.5,20.55,28.08,copper)
    for(let j=0;j<6;j++){
      const r=24.48+j*1.5,h=28.08+(peak-28.08)*(j+1)/6
      band(r,r+1.5,28.08,h,0x324d52)
      band(r-.14,r+1.51,h,h+.19,copper)
    }
    for(let j=0;j<=10;j++){
      const t=a+(b-a)*j/10
      if(a===0&&j===0)continue
      m.place(-6567.68+33.52*Math.sin(t),-1768.12-33.52*Math.cos(t),Math.PI-t,()=>{
        m.box(0,(peak+16)/2,0,.17,peak-16,.22,0x638278)
      })
    }
  }
}

function build(group:T.Group,key:Site,trim:ReturnType<typeof panels>){
  const {id,rings}=sites[key],m=masonry(group,id),top=roof[key]
  const [outer,...courts]=rings,glass=panels()
  if(key==='centre'){
    const path=(r:readonly Point2[])=>r.map(([x,z])=>new T.Vector2(x,-z))
    const outline=new T.Shape(path(outer))
    for(const court of courts)outline.holes.push(new T.Path(path(court)))
    const g=new T.ExtrudeGeometry(outline,{depth:top-bottom[key],bevelEnabled:false})
    g.rotateX(-Math.PI/2).translate(0,bottom[key],0)
    const shell=new T.Mesh(g,new T.MeshLambertMaterial({color:brick}))
    shell.receiveShadow=true
    group.add(shell)
    const deck=new T.ShapeGeometry(outline)
    deck.rotateX(-Math.PI/2).translate(0,top+.035,0)
    group.add(new T.Mesh(deck,new T.MeshLambertMaterial({color:0x646e6a})))
    auditorium(m)
    m.place(-6510,-1889,-.31,()=>{
      m.box(0,20.39,0,19,9.74,63,brick)
      for(const s of [-1,1])for(let j=0;j<3;j++){
        m.box(s*9.52,17.36+j*3,0,.08,1.91,59,0x4c6768,0,true)
        for(let l=-9;l<=9;l++)m.box(s*9.61,17.36+j*3,l*3,.16,2,.19,copper)
      }
      m.box(0,25.31,0,19.5,.22,63.4,copper)
    })
  }else m.foundation(outer,bottom[key],top,key==='metro'?steel:brick)
  if(key!=='centre')m.foundation(outer,top+.006,top+.085,key==='metro'?0x485455:0x67736f)
  for(const [i,[x,z]] of outer.entries()){
    const [u,v]=outer[(i+1)%outer.length]
    m.place((x+u)/2,(z+v)/2,Math.atan2(v-z,x-u),()=>{
      facade(m,key,i,Math.hypot(u-x,v-z),glass.wall([x,z],[u,v]),trim.wall([x,z],[u,v]))
      for(const [edge,offset,y] of doors[key])if(i===edge)m.place(offset,0,0,()=>portal(m,key,y))
    })
  }
  if(key==='library')m.place(-6568,-1675,-.81,()=>{
    m.box(0,18,0,39,1.15,22,brick)
    for(const z of [-8,6]){
      m.box(0,19.4,z,34,2,5.4,copper)
      m.box(0,19.6,z+2.72,33.6,1.46,.11,0x526d73,0,true)
      m.box(0,20.51,z,34.45,.24,5.85,0x709087)
      for(let j=-8;j<=8;j++)m.box(j*2,19.6,z+2.83,.11,1.51,.2,copper)
    }
  })
  const windows=m.finish()
  glass.finish(group,windows,key==='metro'?sites[key].id+' curtain glazing':'')
  return windows
}

export function createAalto(enabled:boolean){return complete(aaltoSteps(enabled))}
export function* aaltoSteps(enabled:boolean){
  const group=new T.Group()
  group.name='Otaniemi'
  const trim=panels()
  const panes:T.MeshLambertMaterial[]=[]
  if(enabled)for(const key of Object.keys(sites) as Site[]){
    yield
    panes.push(build(group,key,trim))
  }
  if(enabled)trim.finish(group,new T.MeshLambertMaterial({vertexColors:true}),'Aalto campus facade trim')
  return {group,update({night=0}:{night?:number}={}){
    for(const glass of panes)glass.emissive.setHex(0xffcb8d).multiplyScalar(night*.24)
  },dispose(){
    group.removeFromParent()
    for(const mesh of group.children)if(mesh instanceof T.Mesh){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    group.clear()
  }}
}
