import {type Matrix4, Vector3} from 'three'

type Role = 'grower' | 'sprinter' | 'traveller' | 'ferry' | 'lamp' | 'poster'
interface Scene {
  code:string
  along:number
  from:number
  to:number
  spacing:number
  cast:[Role,number,number][]
}

// Downstream of the flag and shelter, inside the level platform section.
export const northern:Scene[] = [
  {code:'H0853',along:-26,from:7,to:21,spacing:1,cast:[['grower',.17,.64]]},
  {code:'H0618',along:-33,from:6,to:22,spacing:1.55,cast:[['sprinter',.06,.74],['sprinter',.47,.36]]},
  {code:'H0664',along:-24,from:5,to:23,spacing:1,cast:[['traveller',.12,.52]]}
]

// One cast per physical site, including both through-service platforms.
export const southern:Scene[] = [
  {code:'H0435',along:-9.4,from:7,to:22,spacing:1.58,cast:[['ferry',0,0],['ferry',0,0],['ferry',0,0]]},
  {code:'H0255',along:-18.5,from:9,to:21,spacing:1,cast:[['lamp',.09,.57]]},
  {code:'H0614',along:7.32,from:8,to:20,spacing:1.37,cast:[['poster',.04,-.48],['poster',.15,.62]]}
]

export const adultScale=(i:number)=>1+i%3*.023

export function clearance(role:string,walking:boolean){
  if(role==='ferry'||role==='lamp')return walking?1.32:1.14
  if(role==='poster')return walking?1.06:.84
  if(role==='traveller')return walking?1:.93
  if(role==='visitor'&&walking)return 1
  return walking?.76:.56
}

// Turn the right shoulder inward so the palm stays on the spinning hub.
const hubGrip={reach:.53,bend:.98,yaw:.44}
export function wardrobe(role:string,season:string){
  const grower=role==='grower', traveller=role==='traveller', cyclist=role==='sprinter'
  const lamp=role==='lamp'
  return {
    traveller, grower, grip:cyclist?hubGrip:undefined,
    scarf:(grower||traveller||cyclist||lamp||role==='ferry')&&season==='winter',
    coat:grower?0x277865:traveller?0x6a4079:lamp?0x146866:undefined,
    pitch:traveller?.30:grower?-.13:undefined
  }
}

type Solid = (color:number,x:number,y:number,z:number,w:number,h:number,d:number,
              rx?:number,ry?:number,rz?:number)=>void
interface Kit {
  box:Solid
  ball:Solid
  rod:(color:number,a:Vector3,b:Vector3,r:number,r2?:number,n?:number)=>void
  loft:(color:number,rows:number[][],n?:number)=>void
}
export type Instance = (parent:Matrix4,color?:number,x?:number,y?:number,z?:number,
                 rx?:number,ry?:number,rz?:number,sx?:number,sy?:number,sz?:number)=>void
export type Part = (count:number,build:(kit:Kit)=>void)=>Instance
const ink=0x202739, white=0xffffff, sun=0xffbd19, spruce=0x14614d
const sides=[-1,1]

export function accessories(part:Part){
  const crate=part(1,({box,ball})=>{
    box(0x543429,0,0,0,.49,.15,.25)
    for(const s of sides){
      for(const y of [-.055,.035])box(0xd99854,0,y,s*.13,.54,.07,.017)
      box(0xf4c676,s*.26,0,0,.022,.21,.27)
      for(let j=-1;j<=1;j++)ball(0x336f37,j*.14,.12,s*.058,.105,.055,.062,s*.74,0,j*.52)
    }
  })
  const bloom=part(3,({rod,ball})=>{
    rod(spruce,new Vector3(),new Vector3(0,.38,0),.011)
    for(const s of sides)ball(0x4c9c46,s*.053,.18+s*.041,0,.076,.027,.028,0,0,s*.57)
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      ball(white,.083*Math.cos(a),.38+.083*Math.sin(a),0,.05,.028,.022,0,0,a)
    }
    ball(0x68351b,0,.38,-.015,.063,.063,.033)
  })
  const fir=part(3,({rod,ball})=>{
    for(const y of [0,.10,.2])for(const s of sides)
      rod(spruce,new Vector3(),new Vector3(s*(.12-y*.35),y+.22,0),.027)
    ball(0xd73527,0,.19,-.04,.052,.052,.052)
  })
  const helmet=part(2,({ball,box})=>{
    ball(white,0,.209,0,.144,.103,.188)
    for(const s of sides){
      ball(ink,s*.061,.292,0,.024,.016,.093)
      box(ink,s*.105,.107,0,.015,.163,.024,0,0,s*.25)
    }
    ball(0x143555,0,.116,-.08,.121,.043,.053)
  })
  // Three broad track spokes and a contrasting valve patch make rotation legible.
  const wheel=part(2,({box,ball})=>{
    for(let i=0;i<28;i++){
      const a=i*Math.PI/14
      box(i<4?white:ink,.316*Math.cos(a),.316*Math.sin(a),0,.052,.075,.039,0,0,a)
    }
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3
      box(ink,.152*Math.cos(a),.152*Math.sin(a),0,.31,.053,.027,0,0,a)
    }
    ball(white,0,0,0,.043,.043,.049)
  })
  const pigeon=part(1,({ball,box})=>{
    for(const s of sides)box(0xcb624b,s*.032,.024,0,.019,.053,.023)
    ball(0x8992aa,0,.098,0,.086,.084,.144,.27)
    box(ink,0,.088,.145,.116,.032,.144,.25)
    ball(0x147478,0,.158,-.074,.067,.088,.062)
    ball(0x394659,0,.22,-.093,.061,.061,.058)
    for(const s of sides)ball(sun,s*.055,.224,-.114,.01,.012,.012)
    box(0xefaa60,0,.204,-.158,.032,.025,.065,.17)
  })
  const wing=part(2,({ball})=>{
    ball(0xb9c4d2,.114,0,0,.129,.027,.101)
    for(let i=0;i<4;i++)ball(ink,.224-i*.012,0,i*.038-.05,.093,.017,.024,0,-.17)
  })

  return (role:string,base:Matrix4,face:Matrix4,i:number,t:number,season:string)=>{
    if(role==='grower'){
      crate(base,white,0,1.14,-.452)
      for(let j=-1;j<=1;j++){
        const size=j===0?.39:1
        const color=season==='spring'?0xff8eca:season==='autumn'?0xff791c:sun
        const plant=season==='winter'?fir:bloom
        plant(base,season==='winter'?white:color,j*.146,1.22,-.46,0,.17*j,
          -.39*j+.13*Math.sin(t*3+j),size,size,size)
      }
    }else if(role==='sprinter'){
      helmet(face,i?0xf25d34:0x36d5ce)
      // A short spin, a coast and another push, offset between the pair.
      const a=t*2.7+i*Math.PI
      wheel(base,i?0x36d5ce:sun,0,.98,-.437,0,0,a+.86*Math.sin(a))
    }else if(role==='traveller'){
      pigeon(face,white,0,.25,0,0,.53*Math.sin(t*3),0)
      const beat=Math.max(0,Math.sin(t*2.3))
      for(const s of sides){
        const lift=-.26+beat*(.77+.68*Math.sin(t*19))
        wing(face,white,s*.057,.374,0,0,s<0?Math.PI:0,lift)
      }
    }
  }
}
