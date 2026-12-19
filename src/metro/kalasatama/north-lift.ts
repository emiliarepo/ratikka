import {CanvasTexture,FrontSide,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {verticalLift,type LiftFloor} from '../access/vertical-lift.js'
import type {StationContact} from '../access/walk-surface.js'

// HSL change 192127616 ties n12618371531 to west approaches on both
// floors; it is not one of the REDI lifts. Preserve the public aisle
// just west of the door. Interior sizes are modeled, not surveyed.
export const kalaNorthLift={u:-23.52,v:-23.388,door:-24.30,back:-22.74,side:.79,leaf:.58} as const
// HSL change 192127616: the separate southern car n12618371529
// has one west leaf on each level. It opens to H0027, not H0026.
export const kalaSouthLift={u:-22.582,v:-2.821,door:-23.362,back:-21.802,side:.79,leaf:.58} as const
const clean=0x739199,steel=0x6d7979,dark=0x37484b,amber=0xcda65b
const body=.188,entered=.285
const opposite=(f:LiftFloor):LiftFloor=>f===0?1:0

type Setup={world:(p:Point)=>Point;local:(p:Point)=>Point;levels:readonly [deck:number,street:number]}
type Side='north'|'south'
export const createKalaNorthLift=(setup:Setup)=>createKalaLift('north',setup)
export const createKalaSouthLift=(setup:Setup)=>createKalaLift('south',setup)
function createKalaLift(bank:Side,{world,local,levels}:Setup){
  const south=bank==='south', title=south?'South':'North'
  const {u,v,door,back,side,leaf}=south?kalaSouthLift:kalaNorthLift
  const shaft=(s:number,d:number,pad=0)=>s>=door-pad&&s<=back+pad&&Math.abs(d-v)<=side+pad
  const flush=(s:number,d:number)=>s>=door-.19&&s<door&&Math.abs(d-v)<=leaf-body+.03
  const [top,grade]=levels
  const lift=verticalLift(levels,0,8.6)
  const group=new Group(),car=new Group(),steelwork=new Batch(world)
  const glass=new Batch(world),releases:(()=>void)[]=[]
  group.name='Kalasatama A: '+bank+' public lift shaft'
  car.name='Kalasatama A: '+bank+' moving cabin'
  group.add(car)
  const framing=(batch:Batch,z:number,a:number,b:number,offset=0)=>{
    const x=door+offset
    batch.quad([x,a,z-side],[x,a,z+side],[x,b,z+side],[x,b,z-side],clean)
  }
  function transparent(batch:Batch,parent:Group,opacity:number){
    releases.push(batch.finish(parent))
    const m=(parent.children.at(-1) as Mesh<never,MeshBasicMaterial>).material
    m.transparent=true;m.opacity=opacity;m.depthWrite=false
  }
  for(const s of [door,back])for(const d of [v-side,v+side])
    steelwork.box(s,grade-.17,d,.082,top-grade+2.77,.08,steel)
  // Rear and sides are glazed, like the photographed original car. Opaque
  // low skirts make the shaft floor readable, even outside the cabin.
  for(const d of [v-side,v+side]){
    glass.quad([door,grade+.15,d],[back,grade+.15,d],[back,top+2.43,d],[door,top+2.43,d],clean)
    steelwork.box(u,grade-.07,d,1.55,.31,.075,dark)
  }
  framing(glass,v,grade+.16,top+2.43,back-door)
  steelwork.box(u,top+2.54,v,1.64,.081,1.67,dark)
  // No level-one call or landing: its shaft face remains sealed.
  framing(glass,v,grade+2.30,top-.062,-.018)
  steelwork.box(door,grade+2.20,v,.068,.16,1.64,steel)
  steelwork.box(door,top+2.20,v,.068,.16,1.64,steel)
  for(let i=0;i<5;i++)steelwork.box(back,grade+.85+i*1.94,v,.063,.078,1.55,0x7d8f93)
  for(const d of [v-side,v+side]){
    for(let i=1;i<6;i++)steelwork.box(u,grade+i*1.94,d,1.56,.058,.068,0x8e9ca1)
    steelwork.box(back-.13,grade,d,.056,top-grade+2.36,.063,dark)
    steelwork.box(u+.45,grade,d,.035,top-grade+2.43,.052,0xb0bfbe)
    for(let i=0;i<5;i++){
      const y=grade+1.39+i*1.94
      steelwork.box(u+.418,y,d,.25,.115,.083,steel)
      steelwork.box(u+.418,y+.033,d,.183,.034,.09,0x122b35)
    }
  }
  for(const y of levels){
    steelwork.box(door-.025,y+2.287,v,.064,.416,1.51,dark)
    steelwork.box(door-.029,y+2.686,v,.104,.033,1.568,0xb6c1c4)
    steelwork.box(door-.074,y+2.28,v,.102,.049,1.47,0xfff3ce)
    for(const s of [-1,1]){
      const z=v+s*.657
      steelwork.box(door-.068,y+.08,z,.026,2.11,.039,0xc0c6c6)
      steelwork.box(door-.085,y+.024,z,.031,.13,.117,dark)
      steelwork.box(door-.065,y+.997,z,.032,.082,.113,amber)
    }
    for(let j=0;j<3;j++)steelwork.box(door-.089-.029*j,y+.004,v,.006,.003,1.165,dark)
  }
  const carSolid=new Batch(world)
  const carGlass=new Batch(world)
  carSolid.box(u,-.085,v,1.52,.085,1.506,0x555e5d)
  carSolid.box(u,2.268,v,1.57,.056,1.555,0x6c797c)
  framing(carGlass,v,.17,2.22,back-door-.06)
  carSolid.box(back-.077,.88,v,.048,.046,1.37,steel)
  carSolid.box(back-.091,.925,v,.045,.022,1.37,0xc7d7d2)
  carSolid.box(back-.084,.035,v,.027,.127,1.416,0x6a7472)
  carSolid.box(back-.12,2.086,v,.047,.142,1.424,0xbfc6bf)
  for(const z of [v-.53,v+.53]){
    carSolid.box(u,2.218,z,1.29,.032,.107,0xfff6de)
    carSolid.box(back-.089,.125,z,.039,2.08,.044,0xb7c0ba)
  }
  carSolid.box(back-.087,.96,v-.38,.056,.31,.13,dark)
  for(const y of [1.04,1.17])carSolid.box(back-.121,y,v-.38,.029,.043,.044,0xc3d4d2)
  for(const d of [v-.735,v+.735]){
    carGlass.quad([door+.024,.168,d],[back-.046,.168,d],[back-.046,2.232,d],[door+.024,2.232,d],clean)
    carSolid.box(u,.86,d,.99,.04,.052,steel)
    carSolid.box(u,.022,d,1.48,.134,.055,steel)
    carSolid.box(u,2.229,d,.97,.018,.066,0xf1eee0)
  }
  releases.push(carSolid.finish(car))
  transparent(carGlass,car,.34)
  function leaves(parent:Group,y:number,offset:number){
    return ([-1,1] as const).map(sign=>{
      const panel=new Group(),frame=new Batch(world),pane=new Batch(world)
      panel.name='Kalasatama '+bank+' lift sliding glass leaf'
      parent.add(panel)
      const z=v+sign*(leaf/2+.015),x=door+offset
      for(const d of [z-leaf*.48,z+leaf*.48])frame.box(x,y+.027,d,.062,2.155,.055,steel)
      for(const h of [y+.028,y+.86,y+2.165])frame.box(x,h,z,.068,.052,leaf-.014,steel)
      for(const dz of [-.175,-.088,0,.088,.175])
        frame.box(x-.006,y+1.28,z+dz,.014,.026,.057,0xc4d2d0)
      frame.box(x,y+.055,z,.067,.099,leaf-.011,0x96a3a4)
      pane.quad([x,y+.082,z-leaf*.43],[x,y+.082,z+leaf*.43],
        [x,y+2.165,z+leaf*.43],[x,y+2.165,z-leaf*.43],clean)
      releases.push(frame.finish(panel))
      transparent(pane,panel,.35)
      return {panel,sign,z,x}
    })
  }
  const carLeaves=leaves(car,0,.042),landingLeaves=[leaves(group,top,-.037),leaves(group,grade,-.037)] as const
  const lights:MeshBasicMaterial[]=[]
  for(const [i,y] of levels.entries()){
    for(const s of [-1,1]){
      steelwork.box(door-.015,y,v+s*(leaf+.10),.093,2.24,.17,steel)
      glass.quad([door-.021,y+.09,v+s*(leaf+.04)],[door-.021,y+.09,v+s*(side+.023)],
        [door-.021,y+2.16,v+s*(side+.023)],[door-.021,y+2.16,v+s*(leaf+.04)],clean)
    }
    steelwork.box(door-.067,y-.020,v,.21,.021,1.26,0x9fa7a3)
    for(let z=v-.52;z<=v+.52;z+=.103)steelwork.box(door-.45,y+.004,z,.22,.014,.031,amber)
    steelwork.box(door-.064,y+.87,v+.725,.078,.28,.106,dark)
    for(const h of [.895,1.118])steelwork.box(door-.106,y+h,v+.725,.01,.021,.081,0xc6c7ba)
    const light=new Batch(world)
    light.box(door-.11,y+.996,v+.725,.035,.041,.042,0x70e4c0)
    releases.push(light.finish(group))
    lights.push((group.children.at(-1) as Mesh<never,MeshBasicMaterial>).material)
    if(typeof document!=='undefined'){
      const c=document.createElement('canvas');c.width=512;c.height=120
      const p=c.getContext('2d')!
      p.fillStyle='#efede0';p.fillRect(0,0,512,120)
      p.fillStyle='#155582';p.fillRect(0,0,118,120);p.fillStyle='#fff';p.font='bold 65px sans-serif'
      p.fillText(i===0?'↓':'↑',28,82);p.fillStyle='#212a30';p.font='bold 35px sans-serif'
      p.fillText('Hissi / Hiss',137,49);p.font='bold 25px sans-serif'
      p.fillText(i===0?'A · Katutaso / Gatplan':(south?'1   Itään / Österut':'2   Keskusta / Centrum'),137,88)
      const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace
      const sign=new Batch(world,t),s=door-.063,d0=v-.66,d1=v+.66,h=y+2.377
      sign.quad([s,h,d0],[s,h,d1],[s,h+.31,d1],[s,h+.31,d0],0xffffff)
      const dispose=sign.finish(group)
      ;(group.children.at(-1) as Mesh<never,MeshBasicMaterial>).material.side=FrontSide
      releases.push(()=>{dispose();t.dispose()})
    }
  }
  releases.push(steelwork.finish(group))
  transparent(glass,group,.29)
  function setLeaves(panels:typeof carLeaves,amount:number){
    for(const {panel,sign,z,x} of panels){
      const a=world([x,0,z]),b=world([x,0,z+sign*amount*leaf])
      panel.position.set(b[0]-a[0],0,b[2]-a[2]);panel.visible=amount<.998
    }
  }
  function update(){
    const {y,doors,level,phase}=lift.state()
    car.position.y=y
    setLeaves(carLeaves,doors[level])
    for(const f of [0,1] as const){
      setLeaves(landingLeaves[f],doors[f])
      lights[f].color.setHex(phase==='ready'&&f===level?0xffffff:0x686e67)
    }
    group.updateMatrixWorld(true)
  }
  update()
  const floorAt=(y:number)=>Math.abs(y-top)<.12?0:Math.abs(y-grade)<.12?1:undefined
  function insideCar(s:number,y:number,d:number){
    return shaft(s,d)&&Math.abs(y-lift.state().y)<.12
  }
  const contact:StationContact={
    floor(from,x,z){
      const [s,y,d]=local([x,from[1],z]),f=floorAt(y)
      if(insideCar(s,y,d))return lift.state().y
      if(f!==undefined&&flush(s,d))return levels[f]
    },
    obstructed(from,to){
      const [a,y,b]=local(from),[s,,d]=local(to),before=shaft(a,b),after=shaft(s,d)
      if(!before&&!after)return false
      const state=lift.state(),f=floorAt(y)
      if(Math.abs(state.y-y)>.14)return true
      if(after&&(Math.abs(d-v)>side-body||s>back-body))return true
      if(before!==after&&(before?s:a)>door+.005)return true
      if(before&&after&&s>door+body)return false
      return f===undefined||f!==state.level||state.doors[f]<.955||
        Math.abs(d-v)>leaf-body||Math.abs(b-v)>leaf-body+.10
    },
    advanceSupport(at,dt){
      const [s,y,d]=local(at),aboard=insideCar(s,y,d)
      const state=lift.step(dt)
      return aboard?state.y:undefined
    },
    interaction(at,apply){
      const [s,y,d]=local(at),state=lift.state(),f=floorAt(y)
      const message=title+' lift'
      if(insideCar(s,y,d)){
        if(state.phase!=='ready')return {hint:message+(state.phase==='travelling'?' moving':' · doors')}
        if(s<door+entered)return {hint:message+' · step inside'}
        return {label:state.level===0?'Lift to street hall':(south?'Lift to eastbound platform':'Lift to westbound platform'),hint:message,
          handled:apply?lift.request(opposite(state.level)):undefined}
      }
      if(f===undefined||s>door||s<door-1.15||Math.abs(d-v)>.77)return
      if(state.phase!=='ready')return {hint:message+' · wait for doors'}
      if(state.level===f)return {hint:message+' · enter the cabin'}
      return {label:'Call '+bank+' lift',hint:message,handled:apply?lift.request(f):undefined}
    },
    canSave(at){
      const [s,,d]=local(at)
      return !shaft(s,d,.055)
    },
    ownsFloor(at){
      const [s,y,d]=local(at)
      return floorAt(y)===0&&s<door&&(south?s>=-24.92&&d>=-3.54&&d<=-2.14:s>=-25.13&&d>=-24.03&&d<=-22.68)
    },
  }
  return {group,contact,update,contains(at:Point){
    const [s,y,d]=local(at)
    return insideCar(s,y,d)||floorAt(y)!==undefined&&shaft(s,d,.04)
  }, occupies(at:Point){
    const [s,,d]=local(at)
    return shaft(s,d,.013)
  },snapshot:lift.state,dispose(){for(const f of releases)f();group.removeFromParent();group.clear()}}
}
