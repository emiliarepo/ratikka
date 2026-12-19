import {CanvasTexture,Group,Plane,SRGBColorSpace,Vector3} from 'three'
import {paint} from '../stations/finishes.js'
import {exitBoard} from '../stations/wayfinding.js'
import {Batch,type Point} from '../stations/frame.js'
import {servedLift} from '../access/vertical-lift.js'
import type {StationContact} from '../access/walk-surface.js'
import {eastLevel,eastPlatform,narinkkaAxis,narinkkaLocal,narinkkaWorld} from './east-fit.js'
import {eastLiftAperture as aperture,eastLiftBody as body,eastLiftDepth as depth,eastLiftFace as face,
  eastLiftHalf as width,eastLiftService as deck,eastLiftRear as rear,eastLiftK,eastLiftU,eastLiftV as v0,eastOtherLiftU} from './east-lift-fit.js'

const stops=[0,1,2] as const
type Stop=typeof stops[number]
const labels=['Narinkka hall · E','platform · M','bus terminal · K'] as const
const sill=.23,callU=(eastLiftU+eastOtherLiftU)*.5
const steel=0x888f90,trim=0x9ca09b,shade=0x383c3d,wall=0xd6d2c4,yellow=0xcab164
const levelAt=(y:number)=>stops.find(i=>Math.abs(y-deck[i])<.13)
const outside=(v:number,f:Stop)=>f===2?rear-v:v-face
export function createNarinkkaMetroLift(u0=eastLiftU){
  const partner=u0===eastOtherLiftU
  const box=(u:number,v:number,pad=0)=>Math.abs(u-u0)<width+pad&&Math.abs(v-v0)<depth+pad
  const group=new Group(),cab=new Group(),free:(()=>void)[]=[]
  group.name=partner?'Kamppi D · west car · E ↔ K ↔ M':'Kamppi D · KP-030-H H72153 · E ↔ K ↔ M';cab.name=partner?'West cabin':'H72153 actual moving cabin';group.add(cab)
  const lift=servedLift([eastLevel,eastPlatform],0,18.8,eastLiftK)
  const local=([u,y,v]:Point)=>narinkkaWorld([u0+u,y,v0+v])
  const C=new Batch(local),D=new Batch(narinkkaWorld)
  C.box(0,-.074,0,2*width,.074,2*depth,0x777b78)
  C.box(0,2.349,0,2*width,.087,depth*2,steel)
  for(const sign of [-1,1]){
    C.box(sign*(width-.041),0,0,.082,2.37,depth*2,steel)
    C.box(sign*(width-.112),.91,-.20,.063,.078,1.73,trim)
    const x=sign*(width-.083)
    for(const z of [-.79,-.4,0,.4,.79]){
      C.box(x,.13,z,.005,2.18,.008,shade)
      C.quad([x,.13,z-.184],[x,.13,z+.184],[x,2.3,z+.184],[x,2.3,z-.184],0xb8b8b2,[.4,.51,.89,.73])
    }
    C.box(x,0,0,.013,.13,2*depth,shade)
    C.box(x,2.33,0,.087,.015,2*depth,0xffffef)
    C.box(0,2.252,sign*(depth-.035),width*2,.10,.079,steel)
    for(const side of [-1,1]){
      C.box(sign*(width+aperture)*.5,0,side*(depth-.031),width-aperture,2.28,.077,shade)
    }
    D.box(u0+sign*(width+.039),eastPlatform-.19,v0,.072,deck[0]-deck[1]+2.64,2*depth+.076,shade)
    C.box(sign*.60,2.328,-.04,.073,.021,1.43,0xfaf4e6)
  }
  C.box(.858,.702,.498,.062,.76,.211,shade)
  for(const [i,y] of [.89,1.015,1.14].entries()){
    C.box(.823,y,.517,.026,.076,.085,trim)
    C.box(.805,y+.01,.517,.014,.056,.059,i===2?0xe3d8a4:0xc9dbd9)
  }
  C.box(.818,1.285,.5,.022,.104,.147,0x15191a)
  if(typeof document!=='undefined'){
    const letters=paint(96,384,g=>{
      g.fillStyle='#babcb6';g.fillRect(0,0,96,384)
      g.font='bold 54px Arial';g.fillStyle='#242528'
      for(const [i,t] of ['E','K','M'].entries())g.fillText(t,26,81+126*i)
    })
    const b=new Batch(local,letters)
    b.quad([.811,.872,.399],[.811,.872,.483],[.811,1.25,.483],[.811,1.25,.399],0xffffff)
    const dispose=b.finish(cab)
    free.push(()=>{dispose();letters.dispose()})
  }
  free.push(C.finish(cab))

  function leaves(y:number,forCab:boolean,back=false){
    const dir=back?-1:1,plane=(back?rear:face)+dir*(forCab?-.038:.049)
    const items=([-1,1] as const).map(side=>{
      const node=new Group(),S=new Batch(narinkkaWorld)
      node.name=(forCab?'Cabin':'Landing')+' stainless leaf';(forCab?cab:group).add(node)
      S.box(u0+side*aperture*.5,y,plane,aperture,2.253,.068,shade)
      const z=plane+dir*(forCab?-.035:.035)
      const bands=[.7,.73,.75,.86,1.06,1.18,1.03,.86,.75,.7,.69,.66]
      for(const [i,l] of bands.entries()){
        const a=u0+side*(.004+i*(aperture-.004)/bands.length),b=a+side*(aperture-.004)/bands.length
        const r=bands[i+1]??l
        S.quad([a,y+.012,z],[b,y+.012,z],[b,y+2.25,z],[a,y+2.25,z],0xb3b4af,[l*.6,r*.6,r,l])
      }
      free.push(S.finish(node));return {node,side}
    })
    return (door:number)=>{
      for(const {node,side} of items){
        const t=side*(aperture+.038)*door
        node.position.set(narinkkaAxis.x*t,0,narinkkaAxis.z*t);node.visible=door<.996
      }
    }
  }
  const inner=leaves(0,true),backDoor=leaves(0,true,true)
  const doors=deck.map(y=>leaves(y,false,y===eastLiftK))
  for(const f of stops){
    const y=deck[f],dir=f===2?-1:1,plane=f===2?rear:face
    const out=(d:number)=>plane+dir*d
    if(f!==1)for(let i=0;i<4;i++)for(let j=0;j<9;j++){
      const u=u0-1.005+i*.67,v=out(.115+j*.219)
      D.box(u,y+.003,v,.656,.009,.208,(i+j)%3?0x797e7c:0x7e8280)
    }
    for(const edge of [-1,1]){
      D.box(u0+edge*(width+aperture)*.50,y,out(.025),width-aperture,2.28,.104,wall)
      D.box(u0+edge*(aperture+.021),y,out(.064),.066,2.28,.126,trim)
    }
    D.box(u0,y+2.253,out(.058),width*2,.087,.16,trim)
    D.box(u0,y+2.34,out(.049),width*2,.99,.114,wall)
    D.box(u0,y-.026,out(.13),aperture*2,.026,.325,0x929592)
    D.box(u0,y+.011,out(.484),aperture*2,.011,.074,yellow)
    if(!partner)D.box(callU,y+.79,out(.101),.238,.539,.068,shade)
    if(!partner)D.box(callU-.058,y+.963,out(.149),.047,.05,.031,0xc5cbc2)
    if(!partner)D.box(callU,y+.851,out(.144),.073,.109,.019,0x121a1b)
    if(typeof document!=='undefined'){
      const t=document.createElement('canvas');t.width=512;t.height=88
      const g=t.getContext('2d')!;g.fillStyle='#365768';g.fillRect(0,0,512,88)
      g.fillStyle='#f2f2e9';g.font='bold 33px sans-serif';g.fillText('Hissi / Hiss   ·   '+(['E','M','K'][f]),21,57,484)
      const tex=new CanvasTexture(t);tex.colorSpace=SRGBColorSpace
      const b=new Batch(narinkkaWorld,tex),z=out(.117),h=y+2.49
      b.quad([u0-dir*.78,h,z],[u0+dir*.78,h,z],[u0+dir*.78,h+.288,z],[u0-dir*.78,h+.288,z],0xffffff)
      const drop=b.finish(group);free.push(()=>{drop();tex.dispose()})
      if(partner)continue
      const p=document.createElement('canvas');p.width=112;p.height=98
      const ink=p.getContext('2d')!;ink.fillStyle='#393d3e';ink.fillRect(0,0,112,98)
      ink.fillStyle='#f8eee0';ink.font='bold 19px sans-serif';ink.fillText('Hissi 25',10,28);ink.fillText('Hiss',10,50)
      ink.font='14px sans-serif';ink.fillText('1900 kg',10,73)
      const plate=new CanvasTexture(p);plate.colorSpace=SRGBColorSpace
      const b2=new Batch(narinkkaWorld,plate),v=out(.139)
      b2.quad([callU-dir*.096,y+1.072,v],[callU+dir*.096,y+1.072,v],[callU+dir*.096,y+1.273,v],[callU-dir*.096,y+1.273,v],0xffffff)
      const del=b2.finish(group);free.push(()=>{del();plate.dispose()})
    }
  }
  D.box(u0,eastPlatform+2.34,face+.021,2*width,deck[0]-deck[1]-2.34,.071,shade)
  D.box(u0,eastPlatform-.25,rear-.041,2*width,eastLiftK-eastPlatform+.25,.083,shade)
  D.box(u0,eastLiftK+2.34,rear-.015,2*width,eastLevel-eastLiftK+.14,.083,shade)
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
    D.box(callU,y,face+.012,eastLiftU-eastOtherLiftU-2*width,3.16,.093,wall)
    const edge=u0-width-.083,end=face+recess
    const turn=typeof document==='undefined'?undefined:paint(1024,176,c=>
      exitBoard(c,0,176,['D','Narinkka','Narinken'],'→',0,1024,176,true))
    const plates=new Batch(narinkkaWorld,turn)
    for(const side of [false,true]){
      const span=side?u0+2.77-edge:recess+depth*2
      const p=(s:number,h:number,inset:number):Point=>side?[edge+s,y+h,end+inset]:[edge-inset,y+h,end-span+s]
      const strip=(a:number,b:number,h:number,top:number,d:number,tint:number)=>{
        D.quad(p(a,h,d),p(b,h,d),p(b,top,d),p(a,top,d),tint,[.64,.65,1,1])
      }
      strip(0,span,0,.72,.01,0xd3c0aa)
      strip(0,span,.72,2.38,.011,0x443425)
      for(let s=.014;s<span-.06;s+=.088)strip(s,s+.06,.74,2.37,.024,0xba9270)
      strip(0,span,2.38,2.62,.015,0xfffcf0)
      strip(0,span,2.62,2.86,.015,0xd91f20)
      strip(0,span,2.86,3.16,.015,0x2a292c)
      const m=span*.5
      strip(m-1.45,m+1.45,2.34,2.9,.026,0x28272d)
      plates.quad(p(m-1.4,2.38,.038),p(m+1.4,2.38,.038),p(m+1.4,2.86,.038),p(m-1.4,2.86,.038),0xffffff)
    }
    const drop=plates.finish(group)
    free.push(()=>{drop();turn?.dispose()})
  }
  const inRecess=(u:number,y:number,v:number)=>partner&&Math.abs(y-eastPlatform)<.13&&
    u>u0-.73&&u<u0+2.13&&v>=face&&v<face+recess-.33
  free.push(D.finish(group))

  const cabin=(u:number,y:number,v:number)=>box(u,v)&&Math.abs(lift.state().y-y)<.133
  const crossing=(u:number,v:number,f:Stop|undefined)=>f!==undefined&&Math.abs(u-u0)<aperture-body&&
    outside(v,f)>=-.016&&outside(v,f)<=sill
  function sync(){
    const q=lift.state()
    cab.position.y=q.y
    inner(q.doors[0]+q.doors[1]);backDoor(q.doors[2])
    doors.forEach((move,i)=>move(q.doors[i]))
    group.updateMatrixWorld(true)
  }
  const contact:StationContact={
    floor(from,x,z){
      const [u,y,v]=narinkkaLocal([x,from[1],z])
      if(inRecess(u,y,v))return eastPlatform
      if(cabin(u,y,v))return lift.state().y
      const i=levelAt(y)
      if(i!==undefined&&crossing(u,v,i))return deck[i]
    },
    obstructed(from,to){
      const [u,y,v]=narinkkaLocal(from),[w,,t]=narinkkaLocal(to)
      const old=box(u,v),next=box(w,t)
      if(!old&&!next)return false
      const f=levelAt(y),q=lift.state()
      const open=f!==undefined&&q.level===f&&q.phase==='ready'&&Math.abs(y-q.y)<.1
      if(old&&next){
        if(!cabin(u,y,v)||Math.abs(w-u0)>width-body)return true
        if(Math.abs(t-v0)<=depth-body)return false
        return !open||outside(t,f)<-body||Math.abs(w-u0)>aperture-body
      }
      if(!open||Math.abs(w-u0)>aperture-body||Math.abs(u-u0)>aperture-body+.05)return true
      const edge=outside(old?t:v,f)
      return edge<-.013||edge>sill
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
        const panel=u>u0+.37
        const centre=q.level===1?0:1,side=q.level===2?0:2
        const target=panel?side:centre
        const hint=(panel?'Centre':'By the buttons')+' · '+labels[panel?centre:side]
        return {label:'Lift to '+labels[target],hint,handled:apply?lift.request(target):undefined}
      }
      if(f===undefined||outside(v,f)<0||outside(v,f)>1.6||
        (Math.abs(u-u0)>width+.24&&Math.abs(u-callU)>.24))return
      if(q.phase!=='ready')return {hint:'Wait for lift'}
      if(q.level===f)return {hint:'Enter the lift'}
      return {label:'Call lift',handled:apply?lift.request(f):undefined}
    },
    canSave(at){const [u,y,v]=narinkkaLocal(at);return !box(u,v,.06)||!cabin(u,y,v)},
    ownsFloor(at){const [u,y,v]=narinkkaLocal(at);return crossing(u,v,levelAt(y))},
  }
  const contains=(at:Point)=>{
    const [u,y,v]=narinkkaLocal(at)
    return inRecess(u,y,v)||cabin(u,y,v)||levelAt(y)!==undefined&&(box(u,v,.047)||crossing(u,v,levelAt(y)))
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
