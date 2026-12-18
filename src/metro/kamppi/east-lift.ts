import {CanvasTexture,Group,Plane,SRGBColorSpace,Vector3} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {verticalLift,type LiftFloor} from '../access/vertical-lift.js'
import type {StationContact} from '../access/walk-surface.js'
import {eastLevel,eastPlatform,narinkkaAxis,narinkkaLocal,narinkkaWorld} from './east-fit.js'
import {eastLiftAperture as aperture,eastLiftBody as body,eastLiftDepth as depth,eastLiftFace as face,
  eastLiftHalf as width,eastLiftK,eastLiftU,eastLiftV as v0,eastOtherLiftU} from './east-lift-fit.js'

const deck=[eastLevel,eastPlatform] as const
const sill=.23,closed=.955,callU=(eastLiftU+eastOtherLiftU)*.5
const steel=0x888f90,trim=0x9ca09b,shade=0x383c3d,wall=0xd6d2c4,yellow=0xcab164
const other=(f:LiftFloor):LiftFloor=>f===0?1:0
const levelAt=(y:number)=>Math.abs(y-deck[0])<.13?0:Math.abs(y-deck[1])<.13?1:undefined
export function createNarinkkaMetroLift(u0=eastLiftU){
  const partner=u0===eastOtherLiftU
  const box=(u:number,v:number,pad=0)=>Math.abs(u-u0)<width+pad&&Math.abs(v-v0)<depth+pad
  const group=new Group(),cab=new Group(),free:(()=>void)[]=[]
  group.name=partner?'Kamppi D · west car · E ↔ M':'Kamppi D · KP-030-H H72153 · E ↔ M';cab.name=partner?'West cabin':'H72153 actual moving cabin';group.add(cab)
  const lift=verticalLift(deck,0,18.8)
  const C=new Batch(([u,y,v])=>narinkkaWorld([u0+u,y,v0+v])),D=new Batch(narinkkaWorld)
  C.box(0,-.074,0,2*width,.074,2*depth,0x777b78)
  C.box(0,2.349,0,2*width,.087,depth*2,steel)
  for(const sign of [-1,1]){
    C.box(sign*(width-.041),0,0,.082,2.37,depth*2,steel)
    C.box(sign*(width-.112),.91,-.20,.063,.078,1.73,trim)
    C.box(sign*(width+aperture)*.5,0,depth-.031,width-aperture,2.28,.077,shade)
    D.box(u0+sign*(width+.039),eastPlatform-.19,v0,.072,deck[0]-deck[1]+2.64,2*depth+.076,shade)
    C.box(sign*.60,2.328,-.04,.073,.021,1.43,0xfaf4e6)
  }
  // Documented opposite door for K. It remains closed throughout this
  // E/M fit; neither a label nor the landing exists on the playable side.
  C.box(0,0,-depth+.041,width*2,2.31,.081,steel)
  C.box(0,.03,-depth+.085,.023,2.22,.022,shade)
  C.box(.858,.688,.498,.062,.62,.193,shade)
  C.box(.823,.872,.517,.026,.065,.085,0xc9dbd9)
  C.box(.823,1.024,.517,.026,.065,.085,0xe3d8a4)
  free.push(C.finish(cab))

  function leaves(y:number,forCab:boolean){
    const plane=face+(forCab?-.038:.049)
    const items=([-1,1] as const).map(side=>{
      const node=new Group(),S=new Batch(narinkkaWorld)
      node.name=(forCab?'Cabin':'Landing')+' stainless leaf';(forCab?cab:group).add(node)
      S.box(u0+side*(aperture*.50+.005),y+.012,plane,aperture-.009,2.24,.068,steel)
      free.push(S.finish(node));return {node,side}
    })
    return (door:number)=>{
      for(const {node,side} of items){
        const t=side*(aperture+.038)*door
        node.position.set(narinkkaAxis.x*t,0,narinkkaAxis.z*t);node.visible=door<.996
      }
    }
  }
  const inner=leaves(0,true),doors=[leaves(deck[0],false),leaves(deck[1],false)] as const
  for(let i=0;i<4;i++)for(let j=0;j<9;j++){
    const u=u0-1.005+i*.67,v=face+.095+j*.219
    D.box(u,eastLevel+.003,v,.636,.009,.193,(i+j)%3?0x797e7c:0x7e8280)
  }
  for(const y of deck){
    for(const edge of [-1,1]){
      D.box(u0+edge*(width+aperture)*.50,y,face+.025,width-aperture,2.28,.104,wall)
      D.box(u0+edge*(aperture+.021),y,face+.064,.066,2.28,.126,trim)
    }
    D.box(u0,y+2.253,face+.058,width*2,.087,.16,trim)
    D.box(u0,y+2.34,face+.03,width*2,.99,.10,wall)
    D.box(u0,y-.026,face+.13,aperture*2,.026,.325,0x929592)
    D.box(u0,y+.011,face+.484,aperture*2,.011,.074,yellow)
    if(!partner)D.box(callU,y+.79,face+.101,.238,.526,.068,shade)
    if(!partner)D.box(callU-.058,y+.963,face+.149,.047,.05,.031,0xc5cbc2)
    if(!partner)D.box(callU,y+.851,face+.144,.073,.109,.019,0x121a1b)
    if(typeof document!=='undefined'){
      const t=document.createElement('canvas');t.width=512;t.height=88
      const g=t.getContext('2d')!;g.fillStyle='#365768';g.fillRect(0,0,512,88)
      g.fillStyle='#f2f2e9';g.font='bold 33px sans-serif';g.fillText('Hissi / Hiss   ·   '+(y===deck[0]?'E':'M'),21,57,484)
      const tex=new CanvasTexture(t);tex.colorSpace=SRGBColorSpace
      const b=new Batch(narinkkaWorld,tex),z=face+.117,h=y+2.49
      b.quad([u0-.78,h,z],[u0+.78,h,z],[u0+.78,h+.288,z],[u0-.78,h+.288,z],0xffffff)
      const drop=b.finish(group);free.push(()=>{drop();tex.dispose()})
      if(partner)continue
      const p=document.createElement('canvas');p.width=112;p.height=98
      const ink=p.getContext('2d')!;ink.fillStyle='#393d3e';ink.fillRect(0,0,112,98)
      ink.fillStyle='#f8eee0';ink.font='bold 19px sans-serif';ink.fillText('Hissi 25',10,28);ink.fillText('Hiss',10,50)
      ink.font='14px sans-serif';ink.fillText('1900 kg',10,73)
      const plate=new CanvasTexture(p);plate.colorSpace=SRGBColorSpace
      const b2=new Batch(narinkkaWorld,plate),v=face+.139
      b2.quad([callU-.096,y+1.072,v],[callU+.096,y+1.072,v],[callU+.096,y+1.273,v],[callU-.096,y+1.273,v],0xffffff)
      const del=b2.finish(group);free.push(()=>{del();plate.dispose()})
    }
  }
  D.box(u0,eastPlatform+2.34,face+.021,2*width,deck[0]-deck[1]-2.34,.071,shade)
  D.box(u0,eastPlatform-.25,v0-depth-.041,2*width,deck[0]-deck[1]+2.73,.083,shade)
  // Real K rear landing is explicitly represented but never opened by
  // this two-stop runtime. It is not in contains(), floor(), or the menu.
  D.box(u0,eastLiftK,v0-depth-.09,1.30,2.31,.048,steel)
  const recess=2.86
  if(partner){
    const y=eastPlatform
    D.box(u0+.87,y-.08,face+recess/2,3.8,.079,recess,0xb9b5b0)
    D.box(u0+.87,y+3.16,face+recess/2,3.8,.09,recess,0xeee9dd)
    D.box(u0-.99,y,face+recess/2,.085,3.16,recess,wall)
    D.box(u0+.87,y,face+recess-.04,3.8,3.16,.08,wall)
    D.box(u0+.87,y+3.11,face+1.4,2.77,.05,.17,0xfff7dc)
    for(let i=0;i<34;i++)D.box(u0-.91+i*.104,y+.18,face+recess-.095,.086,2.12,.035,0xad815e)
    D.box(u0+.83,y+2.42,face+recess-.102,3.59,.204,.044,0xc93222)
  }
  const inRecess=(u:number,y:number,v:number)=>partner&&Math.abs(y-eastPlatform)<.13&&
    u>u0-.73&&u<u0+2.13&&v>=face&&v<face+recess-.33
  free.push(D.finish(group))

  const cabin=(u:number,y:number,v:number)=>box(u,v)&&Math.abs(lift.state().y-y)<.133
  const crossing=(u:number,v:number)=>Math.abs(u-u0)<aperture-body&&v>=face-.016&&v<=face+sill
  function sync(){
    const q=lift.state()
    cab.position.y=q.y
    inner(q.doors[q.level])
    doors[0](q.doors[0]);doors[1](q.doors[1])
    group.updateMatrixWorld(true)
  }
  const contact:StationContact={
    floor(from,x,z){
      const [u,y,v]=narinkkaLocal([x,from[1],z])
      if(inRecess(u,y,v))return eastPlatform
      if(cabin(u,y,v))return lift.state().y
      const i=levelAt(y)
      if(i!==undefined&&crossing(u,v))return deck[i]
    },
    obstructed(from,to){
      const [u,y,v]=narinkkaLocal(from),[w,,t]=narinkkaLocal(to)
      const old=box(u,v),next=box(w,t)
      if(!old&&!next)return false
      const f=levelAt(y),q=lift.state(),open=f!==undefined&&q.doors[f]>closed&&Math.abs(y-q.y)<.1
      if(old&&next){
        if(!cabin(u,y,v)||Math.abs(w-u0)>width-body||t<v0-depth+body)return true
        return t>face-body&&!((open||q.phase==='closing'&&t<=v)&&Math.abs(w-u0)<aperture-body)
      }
      if(!open||Math.abs(w-u0)>aperture-body||Math.abs(u-u0)>aperture-body+.05)return true
      const edge=old?t:v
      return edge<face-.013||edge>face+sill
    },
    advanceSupport(at,dt){
      const [u,y,v]=narinkkaLocal(at),boarded=cabin(u,y,v)
      if(lift.state().phase==='ready')return boarded?lift.state().y:undefined
      const next=lift.step(dt);sync()
      return boarded?next.y:undefined
    },
    interaction(at,apply){
      const [u,y,v]=narinkkaLocal(at),f=levelAt(y),q=lift.state()
      if(cabin(u,y,v)){
        if(q.phase!=='ready')return {hint:q.phase==='travelling'?'Lift moving':'Lift doors'}
        if(Math.abs(u-u0)>width-body||v>face-.24||v<v0-depth+.23)return {hint:'Step all the way inside'}
        const label=q.level===0?'Lift to platform · M':'Lift to Narinkka hall · E'
        return {label,handled:apply?lift.request(other(q.level)):undefined}
      }
      if(f===undefined||v<face||v>face+1.6||
        (Math.abs(u-u0)>width+.24&&Math.abs(u-callU)>.24))return
      if(q.phase!=='ready')return {hint:'Wait for lift'}
      if(q.level===f)return {hint:'Enter the lift'}
      return {label:'Call lift',handled:apply?lift.request(f):undefined}
    },
    canSave(at){const [u,y,v]=narinkkaLocal(at);return !box(u,v,.06)||!cabin(u,y,v)},
    ownsFloor(at){const [u,y,v]=narinkkaLocal(at);return levelAt(y)!==undefined&&crossing(u,v)},
  }
  const contains=(at:Point)=>{
    const [u,y,v]=narinkkaLocal(at)
    return inRecess(u,y,v)||cabin(u,y,v)||levelAt(y)!==undefined&&(box(u,v,.047)||crossing(u,v))
  }
  const roomCut=()=>{
    const tx=narinkkaWorld([u0,0,v0]),U=new Vector3(narinkkaAxis.x,0,narinkkaAxis.z)
    const V=new Vector3(-narinkkaAxis.z,0,narinkkaAxis.x),p=new Vector3(...tx),a=U.dot(p),b=V.dot(p)
    return [new Plane(U.clone().negate(),a-width-.075),new Plane(U,-a-(partner?2.75:width+.075)),
      new Plane(V.clone().negate(),b-depth-.085),new Plane(V,-b-depth-(partner?recess:.085)),
      new Plane(new Vector3(0,-1,0),eastPlatform+.082)]
  }
  sync()
  return {group,contact,contains,roomCut,snapshot:lift.state,update:sync,
    dispose(){for(const fn of free)fn();group.removeFromParent();group.clear()}}
}
