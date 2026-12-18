import {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,section,type Plan} from '../access/passage.js'
import {Batch,type Point} from '../stations/frame.js'

const upper=13.3,street=3.19
const banks=[{z:-3.86,edge:-5.47,side:1,letter:'D'},{z:-24.2,edge:-22.55,side:-1,letter:'C'}] as const
const half=1.48
const black=0x20272d,metal=0xa7b0b1,glass=0x80a6ae,white=0xf9f6ec
const within=(x:number,l:number,r:number)=>x>=l&&x<=r
const cabin=([x,y,z]:Point):Point=>[-z,y,x]
const grade=(v:number)=>3.741+.229*Math.max(0,Math.min(1,(-v-19)/5))

export function createRediRoutes(quality:'high'|'light'){
  const group=new Group(),art=new Batch(p=>p),windows=new Batch(p=>p)
  group.name='Kalasatama B · REDI Sköne C · Stadi D'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  const signs=concourseSigns(art,'Kalasatama','Fiskehamnen')
  const box=art.box.bind(art)
  const ramps=banks.map(({z})=>passage(section([38,z],[1,0],half),section([59,z],[1,0],half),
    upper,street,{lanes:[-1,1],skirt:'glass'}))
  const moving=passageEscalators(group,ramps,quality)
  const cars=banks.map(({z,letter})=>{
    const car=createLiftCar({cx:-z,cz:31.3,width:.92,depth:1,door:.61,levels:[upper,street],upperSide:1,
      travel:6,name:'REDI '+letter,cab:'Hissi · Hiss '+letter,hint:'REDI '+letter,
      destinations:['3  Metro '+letter,'1  Hermannin rantatie · Hermanstads strandväg']})
    car.group.rotation.y=Math.PI/2
    group.add(car.group)
    return car
  })
  function tiles(a:number,b:number,l:number,r:number,y:number){
    const nx=Math.ceil((b-a)/.86),nz=Math.ceil((r-l)/.86),w=(b-a)/nx,d=(r-l)/nz
    box((a+b)/2,y-.13,(l+r)/2,b-a,.125,r-l,0x787777)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const x=a+i*w,z=l+j*d,c=(i*17+j*31)%5
      art.quad([x,y,z],[x+w-.007,y,z],[x+w-.007,y,z+d-.007],[x,y,z+d-.007],0xbdb9b2+c*0x030303,
        [j?.98:.78,j?.96:.81,j===nz-1?.79:.97,j===nz-1?.75:1])
    }
  }
  function ceiling(a:number,b:number,l:number,r:number,y:number){
    const n=Math.ceil((b-a)/4),w=(b-a)/n
    box((a+b)/2,y,(l+r)/2,b-a,.16,r-l,0xaeaead)
    for(let i=0;i<n;i++){
      const x=a+i*w,p=i%2?l+.28:r-.28,q=l+r-p
      box(x,y-.025,(l+r)/2,.028,.027,r-l,metal)
      art.quad([x,y-.05,p],[x+w,y-.05,q],[x+w,y-.05,q+.105],[x,y-.05,p+.105],white,[2,2,2,2])
    }
  }
  function screen(a:number,b:number,z:number,y:number,h:number){
    const n=Math.ceil((b-a)/1.45),w=(b-a)/n
    windows.quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],glass)
    for(let i=0;i<=n;i++)box(a+i*w,y,z,.067,h,.116,black)
    for(const dy of [.04,1.08,h-.09])box((a+b)/2,y+dy,z,b-a,.075,.117,metal)
  }
  signs.entrance({point:[-33.2,3.97,-24],outward:0,halfWidth:1.28},'B')
  signs.entrance({point:[20,street,-8.63],outward:-Math.PI/2,halfWidth:1.37},'C/D')
  for(const [a,b,l,r] of [[-34.87,-31.53,-24.12,-18.95],[-34.87,-28.44,-18.95,-15.75]]){
    art.quad([a,grade(l),l],[b,grade(l),l],[b,grade(r),r],[a,grade(r),r],0xb5b0a7)
    ceiling(a,b,l,r,7.19)
  }
  box(-34.9,3.72,-19.88,.08,3.47,8.25,0x856157)
  box(-31.49,3.72,-21.48,.08,3.47,5.08,0x856157)
  box(-31.64,3.72,-15.72,6.45,3.47,.08,0x875b51)
  box(-29.97,3.72,-18.99,3.1,3.47,.08,0x885f56)
  signs.hanging([-30,-17.35],[1,0],3.741,2.48,'platform',['B','Ulos','Utgång','↑'],3.45)
  for(const z of [-2.26,-28.21])box(61.5,street+4.08,z,5,10,.08,0x826f65)
  for(const [x,w] of [[26.64,7.28],[61.5,5]]){
    for(const z of [-3.86,-24.2])box(x,street+4.08,z,w,.16,3.68,0x737a7d)
  }
  tiles(20,23,-11.3,-5.96,street)
  tiles(23,30.29,-28.2,-2.27,street)
  tiles(30.29,59,-11.3,-5.96,street)
  tiles(30.29,59,-28.2,-26,street)
  tiles(59,64,-28.2,-2.27,street)
  for(const [l,r] of [[-11.3,-5.96],[-28.2,-26]]){
    ceiling(20,64,l,r,7.27)
    for(const z of [l,r]){
      screen(30.3,59,z,street,4.08)
      const s=z===l?-1:1
      for(let i=0;i<8;i++){
        const x=32.1+i*3.58
        box(x,street,z+s*.22,3.58,4.06,.08,black)
        box(x,street+.27,z+s*.14,3.32,2.67,.04,[0x914936,0x47787d,0x998466,0x536973][i%4])
        for(let j=0;j<4;j++)box(x,street+.48+j*.55,z+s*.08,3.26,.04,.08,metal)
        box(x,street+3.06,z+s*.12,3,.064,.08,white)
      }
    }
  }
  for(const x of [23,59]){
    ceiling(x,x===23?30.29:64,-26,-11.3,7.27)
    const outside=x===23?23:64,inside=x===23?30.29:59
    if(x===23)box(outside,street,-19.75,.11,4.08,16.9,0x827875)
    box(inside,street,-17.01,.11,4.08,11.42,0x827875)
    for(let i=0;i<8;i++){
      const u=outside+(x===23?.11:-.11)
      box(u,street+.14,-12.33-i*1.82,.095,3.8,1.79,i%2?0xa38d72:0xaa9279)
      box(u,street+3.46,-12.33-i*1.82,.15,.043,1.63,white)
    }
  }
  box(64,street,-15.22,.13,4.08,25.96,0x826f65)
  box(23,street,-4.115,.1,4.08,3.69,metal)
  box(21.5,street,-5.96,3,4.08,.11,black)
  box(21.5,street,-11.3,3,4.08,.11,black)
  ceiling(23,30.29,-5.96,-2.27,7.27)
  ceiling(59,64,-5.96,-2.27,7.27)
  for(const z of [-2.26,-28.21])box(43.5,street,z,41,4.08,.073,0x8e8380)
  signs.hanging([24,-8.63],[1,0],street,3.65,['D','Itään','Österut','→'],['C/D','Ulos','Utgång','↑'],4.08)
  signs.hanging([26,-12.4],[0,-1],street,3.55,['C','Keskusta','Centrum','↑'],['C/D','Ulos','Utgång','↑'],4.08)
  signs.hanging([57,-8.63],[1,0],street,3.62,['D','Itään','Österut','→'],['C/D','Ulos','Utgång','↑'],4.08)
  signs.hanging([57,-27.1],[1,0],street,2.1,['C','Keskusta','Centrum','→'],['C/D','Ulos','Utgång','↑'],4.08)
  for(const {z,side,edge,letter} of banks){
    const l=z-half,r=z+half
    tiles(32.3,38,l,r,upper)
    ceiling(30.29,59,l,r,17.29)
    const inner=z-side*half
    for(const x of [30.29,59]){
      for(const d of [-1,1])box(x,street,z+d*1.28,.135,4.08,.395,0x686563)
    }
    const backdrop=z+side*(half+.26)
    box(44.65,street,backdrop,28.7,14.12,.08,0x30414a)
    for(let i=0;i<14;i++){
      const x=31.315+i*2.05
      for(const y of [4.1,8.8,13.4])box(x,y,backdrop-side*.07,1.95,3.59,.061,
        [0x6a8b8b,0x89a6a7,0x486573,0x95afb2][i%4])
      box(x,16.18,backdrop-side*.11,1.71,.046,.054,white)
    }
    {
      const x=36.84
      box(x,upper,z+side*1.16,.41,.8,.42,black)
      box(x,upper+.8,z+side*1.16,.44,.037,.44,metal)
      box(x,upper+.838,z+side*1.16,.31,.012,.22,0x0c1217)
    }
    box(33.05,upper,z+side*1.35,.93,2.25,.13,black)
    signs.face([33.05,z+side*1.28],[0,side],upper+1.93,.89,.147,'tickets')
    for(let i=0;i<8;i++){
      const y=upper+.4+i*.18
      box(33.05,y,z+side*1.275,.8,.168,.025,i===7?0x0278b2:0xe9eff0)
      for(let j=0;j<3;j++)box(32.76+j*.24,y+.095,z+side*1.257,.16,.022,.018,0x335570)
    }
    box(35,upper+2.86,z,3.03,.4,.105,black)
    signs.face([35,z+side*.06],[0,-side],upper+2.885,2.95,.34,'name')
    for(const x of [33.8,36.2])box(x,upper+3.26,z,.027,.73,.027,black)
    for(const x of [33.42,36.58]){
      windows.quad([x,upper,inner],[x+(35-x)*.15,upper,inner],[x+(35-x)*.15,upper+2.36,inner],[x,upper+2.36,inner],glass)
      box(x+(35-x)*.15,upper,inner,.047,2.36,.092,metal)
      box(x,upper,inner,.097,2.38,.155,metal)
      box(x,upper+.92,inner+side*.215,.05,.05,.36,metal)
    }
    for(const x of [34.35,35.65]){
      box(x,upper+.008,inner+side*.4,1.17,.012,.728,0x383c3e)
      box(x,upper+.012,inner+side*.79,1.2,.009,.054,0xf5bd4a)
    }
    for(const [a,b] of [[32.3,33.42],[36.58,38]]){
      screen(a,b,inner,upper,3.99)
      box((a+b)/2,upper,inner,b-a,.16,.13,metal)
    }
    const p=Math.min(edge-side*1.6,inner),q=Math.max(edge-side*1.6,inner)
    box(35,upper-.132,(p+q)/2,3.16,.128,q-p,0xb9b8af)
    box(35,upper+2.36,inner,3.2,.39,.18,black)
    signs.face([35,inner+side*.1],[0,-side],upper+2.39,3.08,.333,{letter,fascia:true})
    signs.face([35,inner-side*.1],[0,side],upper+2.39,3.08,.333,[letter,'Ulos','Utgång','↑'])
    signs.hanging([37.57,z],[1,0],upper,2.63,[letter,'Ulos','Utgång','↑'],'platform',3.99)
    signs.hanging([60.23,z],[-1,0],street,2.49,[letter,side>0?'Itään':'Keskusta',side>0?'Österut':'Centrum','↑'],['C/D','Ulos','Utgång',side>0?'←':'→'],4.08)
    signs.hanging([29.16,z],[1,0],street,2.46,'lift',[letter,'Ulos','Utgång','↑'],4.08)
    for(const x of [33.66,36.34]){
      box(x,upper,inner+side*.24,.12,.94,.13,metal)
      box(x,upper+.87,inner+side*.24,.21,.32,.165,black)
      box(x,upper+1,inner+side*.33,.164,.135,.023,0x1386bc)
      box(x,upper+.9,inner+side*.33,.095,.052,.025,0x9deea7)
    }
    box(37.32,upper+.006,z,1.07,.009,1.95,0x424443)
    for(const offset of [-1.12,1.12])for(let i=0;i<22;i++){
      const a=32.3+i*.255
      box(a,upper+.01,z+offset+.105*Math.sin(i*.27),.225,.007,.034,i%2?0x695f51:0xf3edda)
    }
    for(const v of [l,r]){
      screen(38,59,v,street,14.1)
      for(let i=1;i<=4;i++)box(48.5,street+i*2.85,v,21,.11,.14,metal)
    }
    screen(30.29,38,z+side*half,upper,3.99)
  }
  const frees=[art.finish(group),windows.finish(group,.28),signs.finish(group)]
  function floor(p:Point){
    const [x,y,z]=p
    if(x<0){
      if(within(x,-34.68,-31.72)&&within(z,-24.92,-17.2)&&
        (z> -23.8||Math.abs(x+33.2)<1.056)||within(x,-34.68,-28.19)&&within(z,-18.75,-15.95))return grade(z)
      return
    }
    const local=cabin(p)
    for(const car of cars){
      const h=car.contact.floor(local,local[0],local[2])
      if(h!==undefined)return h
    }
    const at:Plan=[x,z]
    for(const ramp of ramps)if(inPassage(ramp,at))return passageFloor(ramp,at)
    if(Math.abs(y-upper)<.18){
      for(const {z:v,side,edge} of banks){
        if(Math.abs(x-35)<1.08&&within((z-edge)*side,-1.62,1.28))return upper
        if(within(x,32.3,38)&&Math.abs(v-z)<half-.21){
          if((z-v)*side>.71&&[33.16,36.84].some(u=>Math.abs(x-u)<.42))return
          if((z-v)*side< -.8&&Math.abs(x-35)>1.08)return
          return upper
        }
      }
    }
    if(Math.abs(y-street)>.18)return
    if(within(x,19.1,23.5)&&Math.abs(z+8.63)<(x<20.25?1.14:2.41))return street
    if(within(z,-27.97,-2.51)&&(within(x,23.21,30.05)||within(x,59,63.77)))return street
    if(within(x,29.9,59)&&(within(z,-11.06,-6.18)||within(z,-27.97,-26.23)))return street
    if(within(x,29.9,30.3)&&banks.some(b=>Math.abs(z-b.z)<.37))return street
  }
  return {group,floor,
    blocked:(p:Point,q:Point)=>cars.some(c=>c.contact.obstructed(cabin(p),cabin(q))),
    carrying(p:Point){
      const at:Plan=[p[0],p[2]],ramp=ramps.find(r=>inPassage(r,at))
      if(!ramp)return
      const d=passageCarry(ramp,at)
      if(!d)return
      const a=-group.rotation.y
      return {x:d.x*Math.cos(a),z:d.x*Math.sin(a)}
    },
    advance(p:Point,dt:number){
      const heights=cars.map(c=>c.contact.advanceSupport?.(cabin(p),dt))
      return heights.find(h=>h!==undefined)
    },
    interaction:(p:Point,apply?:boolean)=>cars.map(c=>c.contact.interaction?.(cabin(p),apply)).find(Boolean),
    canSave:(p:Point)=>cars.every(c=>c.contact.canSave?.(cabin(p))),
    update:(clock:number)=>moving.update(clock),
    dispose(){moving.dispose();for(const car of cars)car.dispose();for(const f of frees)f();group.removeFromParent()},
  }
}
