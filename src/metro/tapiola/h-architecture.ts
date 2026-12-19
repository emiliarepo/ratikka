import {BoxGeometry,CanvasTexture,Group,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace} from 'three'
import {eastScreen} from './public-plan.js'
import {hShaftYaw} from './h-shaft-optics.js'
import {H_BEARING,H_HALL_Y,H_POINT,lowerHRoute} from './h-route.js'

const metal=0x9ca5a6, dark=0x2d3335, light=0xe6e1d7
function parts(root:Group){
  const disposable:(()=>void)[]=[]
  function box(x:number,y:number,z:number,a:number,b:number,c:number,tint:number,alpha=1){
    const geometry=new BoxGeometry(a,b,c),material=new MeshBasicMaterial({color:tint,transparent:alpha<1,opacity:alpha})
    const m=new Mesh(geometry,material)
    m.position.set(x,y,z);root.add(m)
    disposable.push(()=>{geometry.dispose();material.dispose()})
    return m
  }
  function board(word:string,small:string,x:number,y:number,z:number,width:number,rotation=0){
    if(typeof document==='undefined')return
    const c=document.createElement('canvas');c.width=640;c.height=192
    const p=c.getContext('2d')!
    p.fillStyle='#b93123';p.fillRect(0,0,640,92)
    p.fillStyle='#e7e6dc';p.fillRect(0,92,640,100)
    p.fillStyle='#fff';p.font='bold 59px sans-serif';p.fillText('Tapiola   Hagalund',18,70,604)
    p.fillStyle='#162529';p.font='bold 48px sans-serif';p.fillText(word,20,155,410)
    p.fillStyle='#087abe';p.fillRect(455,105,167,73)
    p.fillStyle='#fff';p.font='bold 37px sans-serif';p.fillText(small,468,159,141)
    const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
    const geometry=new PlaneGeometry(width,width*.3), material=new MeshBasicMaterial({map})
    const m=new Mesh(geometry,material);m.position.set(x,y,z);m.rotation.y=rotation;root.add(m)
    disposable.push(()=>{map.dispose();geometry.dispose();material.dispose()})
  }
  return {box,board,dispose(){for(const f of disposable)f();root.removeFromParent();root.clear()}}
}

export function helmakujaFront(streetView=false){
  const group=new Group(),p=parts(group)
  group.position.set(...H_POINT);group.rotation.y=Math.PI-H_BEARING
  // Modern framed glazing and a marked tactile route. Open split leaf in
  // the tested middle; opaque frame and mat read as the photographed H.
  p.box(0,2.77,-.04,3.8,.26,.23,dark)
  p.box(0,3.02,-.48,3.8,.16,1.02,0x373c3c)
  for(const k of [-1,1]){
    p.box(k*1.79,1.40,0,.19,2.81,.22,dark)
    p.box(k*1.10,1.31,0,.072,2.61,.14,dark)
    p.box(k*1.43,1.40,0,.56,2.65,.025,0x668c8d,.51)
    p.box(k*1.46,1.06,.025,.62,.034,.05,metal)
  }
  const depth=streetView?3.72:1.34
  p.box(0,-.013,-depth/2,2.9,.027,depth,0x57534a)
  p.box(0,.01,-depth/2,.153,.008,depth-.08,0xc0ad65)
  p.board('Helmakuja  Fållgränden','H',0,2.79,.154,2.22)
  // Viewed from the raised street only: frame the signed opening with
  // a shallow dark-ceilinged vestibule. Its apparent depth is fitted to
  // the guide, not treated as an indoor wall or nav boundary.
  if(streetView){
    p.box(0,2.995,-depth/2,3.54,.132,depth,0x3e3b36)
    p.box(-1.70,1.47,-depth/2,.16,2.94,depth,0x716e62)
    p.box(1.70,1.47,-depth/2,.16,2.94,depth,0x827e72)
    p.box(-.55,1.47,-depth+.04,2.30,2.94,.13,0x868175)
    p.box(.966,1.44,-depth-.47,1.68,2.88,.085,0x655f55)
    for(const z of [-.88,-2.62])p.box(0,2.914,z,2.56,.022,.081,0xe4ddca)
    for(const x of [-1.4,1.4]){
      p.box(x,.076,-depth/2,.074,.114,depth,0x383934)
      p.box(x,1.10,-depth/2,.050,.044,depth-.32,0xadada1)
    }
  }
  return {group,dispose:p.dispose}
}

export function helmakujaEastThreshold(){
  const group=new Group(),p=parts(group)
  // The documented E–I/10–11 glazing sits before the long flight in
  // the platform-to-lift sequence. Exact leaf widths are art fits.
  const {axis,middle}=eastScreen
  group.position.set(middle[0],H_HALL_Y,middle[1])
  group.rotation.y=Math.atan2(...axis)
  for(const s of [-1,1]){
    p.box(s*1.25,1.42,0,.057,2.84,.12,dark)
    p.box(s*1.64,1.42,0,.057,2.84,.12,dark)
    p.box(s*1.45,1.42,0,.36,2.82,.024,0x829694,.44)
    p.box(s*1.45,.95,.018,.34,.032,.055,metal)
  }
  p.box(0,2.91,0,3.35,.20,.16,dark)
  p.board('Ulos E–I · Utgång','10–11',0,2.73,.120,2.64)
  return {group,dispose:p.dispose}
}

export function helmakujaLift(){
  const group=new Group(),car=new Group(),lower=lowerHRoute[0]
  group.add(car);car.position.set(...lower)
  const heading=hShaftYaw
  car.rotation.y=heading
  const p=parts(car)
  p.box(0,-.085,0,1.97,.17,2.42,0x777878)
  p.box(0,2.51,0,1.97,.17,2.42,dark)
  p.box(0,2.413,0,1.60,.013,1.68,0xf5ebca)
  for(const s of [-1,1]){
    p.box(s*.967,1.210,0,.065,2.444,2.43,metal)
    p.box(s*.918,.98,0,.06,.048,1.94,dark)
  }
  // Both car ends need jambs and a continuous transom. The leaf blanket
  // by itself exposes the actual Stage water and terrain through four
  // side slits on a trip. Keep the original effective clear opening and
  // the animated leaves: no change to the lift logic, shaft or terrain.
  for(const side of [-1,1]){
    const end=side*1.18
    for(const x of [-.866,.866])p.box(x,1.157,end,.235,2.326,.12,0x657070)
    p.box(0,2.375,end,1.967,.278,.12,0x657070)
    p.box(0,-.004,end,1.967,.034,.12,0x525956)
  }
  const leaves=[-1,1].flatMap(side=>[-1,1].map(s=>({
    s,side,mesh:p.box(s*.39,1.156,side*1.18,.79,2.32,.066,0x7d8587)
  })))
  // Physical lobby surrounds at both heights. The cabin animates only
  // between the two enabled landings; other photographed buttons are
  // not doors unless independently modeled and checked in-game.
  const fronts=new Group();group.add(fronts)
  function landing(level:number,bearing:number,caption:string,mark:string){
    const g=new Group();g.position.set(lower[0],level,lower[2]);g.rotation.y=bearing
    fronts.add(g)
    const h=parts(g)
    h.box(0,2.55,1.23,1.99,.23,.15,dark)
    h.box(-.936,1.28,1.23,.19,2.56,.14,dark);h.box(.936,1.28,1.23,.19,2.56,.14,dark)
    h.board(caption,mark,0,2.93,1.308,2.10)
    return h.dispose
  }
  const disposeTop=landing(H_POINT[1],heading,'Helmakuja','1')
  const disposeLow=landing(H_HALL_Y,heading+Math.PI,'Ulos E–I','L')
  const wayfind=new Group()
  wayfind.position.set(lower[0],H_HALL_Y,lower[2]);wayfind.rotation.y=heading;fronts.add(wayfind)
  const directions=parts(wayfind)
  // Visible when the lower cabin doors open, before the passenger
  // needs to choose the right turn out of the signed ticket hall.
  directions.board('Laituri · Plattform','M →',-.12,2.25,-3.05,1.58)
  function move(pose?:{y:number;door:number}){
    car.position.y=pose?.y??H_HALL_Y
    for(const {s,side,mesh} of leaves){
      const landingY=side>0?H_POINT[1]:H_HALL_Y
      const open=Math.abs(car.position.y-landingY)<.025?(pose?.door??1):0
      mesh.position.x=s*(.39+open*.52)
    }
  }
  move()
  return {group,move,dispose(){p.dispose();disposeTop();disposeLow();directions.dispose();group.clear();group.removeFromParent()}}
}
