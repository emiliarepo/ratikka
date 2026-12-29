import * as T from 'three'
import {Batch} from '../../../render/mesh.js'
import {bicycle} from '../../places/leonkatu/index.js'
import type {Piece} from './pavement.js'
import {shapes} from '../../streets/clutter/shapes.js'

const iron=0x283336,wood=0xb47c49,pine=0xe6be82,linen=0xffefd7,zinc=0x858d87,green=0x225348
const origin={x:0,y:0,z:0,tx:0,tz:-1}
export function wares(kind:Piece,capacity:number,material:T.MeshLambertMaterial){
  const m=new Batch(),sides=[-1,1]
  let leans=false
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>m.axis(origin,x,y,-z,w,h,d,c)
  function leaf(x:number,y:number,z:number,h:number,bloom:boolean){
    for(let i=0;i<8;i++){
      const a=i*2.4,r=h*(.24+.16*(i%3)),u=x+Math.sin(a)*r,v=z+Math.cos(a)*r
      const top=y+h*(1-i*.069)
      m.beam([x,y,z],[u,top,v],.045,.074,[0x437135,0x27562d,0x699141][i%3])
      if(bloom)box(u,top,v,.087,.081,.086,[0xffbd36,0xd54754,linen][i%3])
    }
  }
  function cap(y:number,r:number,c:number,x=0,z=0){
    for(let i=0;i<6;i++){
      const point=(k:number):[number,number,number]=>[x+r*Math.cos(k*Math.PI/6),y,z+r*Math.sin(k*Math.PI/6)]
      m.quad([x,y,z],point(i*2+2),point(i*2+1),point(i*2),c)
    }
  }
  switch(kind){
    case 'table':
      m.post([0,.66,0],.415,.07,wood,.415,14)
      cap(.73,.416,pine)
      box(0,.35,0,.094,.7,.094,iron)
      box(0,.048,0,.53,.066,.46,iron)
      m.post([.15,.73,.11],.05,.112,linen)
      cap(.842,.043,0x522d1b,.15,.11)
      box(-.12,.744,-.14,.18,.024,.12,green)
      for(const s of sides){
        for(const z of sides)for(const t of sides)box(s*(.75+t*.166),.232,z*.172,.036,.48,.036,iron)
        box(s*.75,.47,0,.42,.055,.44,wood)
        for(const z of sides)box(s*.95,.66,.17*z,.034,.45,.038,iron)
        for(const y of [.72,.847])box(s*.96,y,0,.054,.096,.43,0xae4a32)
      }
      break
    case 'board':
      for(const s of sides){
        box(s*.264,-.018,0,.088,.18,.646,iron)
        for(const t of sides)m.beam([s*.27,.046,t*.29],[0,1.05,t*.29],.051,.045,wood)
        const at=(y:number,z:number):[number,number,number]=>[s*(.279-y*.24),y,z]
        m.quad(at(.19,-.27),at(.19,.27),at(.99,.27),at(.99,-.27),green)
        for(let j=0;j<4;j++){
          const y=.84-j*.15,w=j%3?.18:.127
          const ink=(h:number,z:number):[number,number,number]=>[s*(.285-h*.24),h,z]
          m.quad(ink(y,-w),ink(y,w),ink(y+.025,w),ink(y+.025,-w),j%3?linen:0xf9bd54)
        }
      }
      break
    case 'flowers':case 'crate':
      for(const i of [-1,0,1]){
        const x=i*.46
        if(kind==='flowers'){
          const h=i?.34:.53
          m.post([x,0,0],.12,h,zinc,.19)
          m.post([x,h-.04,0],.198,.04,linen)
          cap(h,.19,green,x)
          leaf(x,h,0,.55,true)
          leaf(x,h,.06,.34,true)
        }else{
          for(let j=0;j<(i?1:2);j++){
            box(x,.14+j*.28,0,.44,.28,.52,wood)
            for(let k=0;k<3;k++)box(x,.047+j*.28+k*.09,.263,.44,.067,.018,pine)
          }
          for(let j=-1;j<2;j++)for(let k=-1;k<2;k++)
            box(x+j*.133,i?.314:.594,k*.145,.117,.11,.129,[0xcb4230,0xe9ae2f,0x799533][i+1])
        }
      }
      break
    case 'rail':
      for(const s of sides){
        box(.68*s,.72,0,.044,1.44,.044,iron)
        box(.68*s,.05,0,.082,.084,.59,iron)
      }
      box(0,1.43,0,1.49,.045,.045,zinc)
      for(let i=0;i<10;i++){
        const x=i*.132-.6,h=.63+i%3*.13,c=[0x963831,linen,0x2a545a,0xd09b46,0x3b4162][i%5]
        box(x,1.36,0,.026,.13,.025,zinc)
        box(x,1.31-h*.5,0,.115,h,.46,c)
        box(x,1.17,.23,.105,.23,.094,c)
      }
      break
    case 'pot':
      m.post([0,0,0],.19,.47,0x93503c,.26)
      m.post([0,.41,0],.28,.071,0xbc7452)
      cap(.481,.27,0x3e3223)
      leaf(0,.42,0,.53,false)
      leaf(0,.46,0,.69,false)
      break
    case 'bike':
      // Each one gets its colour from the pool.
      bicycle({...origin,z:.25},m,9,0xf4f4f0)
      leans=true
      break
    case 'grit':
      box(0,.335,0,1,.64,.56,0xbe7934)
      box(0,.67,0,1.05,.085,.61,0xe4aa37)
      box(0,.49,.286,.33,.13,.012,linen)
      box(0,.49,.295,.25,.045,.012,iron)
      break
    case 'bin':
      m.post([0,.05,0],.216,.79,green,.24)
      m.post([0,.84,0],.26,.085,iron)
      box(0,.69,.223,.296,.14,.035,iron)
      cap(.925,.26,iron)
      break
    case 'outlet':
      m.beam([0,.18,-.116],[0,1.08,-.116],.113,.113,zinc)
      m.beam([0,1.08,-.116],[0,1.25,-.53],.116,.116,zinc)
      box(0,.81,-.116,.137,.052,.142,iron)
      m.beam([0,.18,-.116],[0,.081,.14],.13,.13,zinc)
      box(0,.09,.148,.107,.081,.021,iron)
      break
    case 'cover':{
      // A street access lid has a circular seating ring. The long slotted
      // grates belong only against the cellar wall.
      const rim=(i:number,r:number,y:number):[number,number,number]=>[r*Math.cos(i*Math.PI/12),y,r*Math.sin(i*Math.PI/12)]
      for(let i=0;i<24;i++){
        m.quad(rim(i,.31,-.015),rim(i,.31,.009),rim(i+1,.31,.009),rim(i+1,.31,-.015),iron)
        m.quad(rim(i,.31,.009),rim(i,.277,.011),rim(i+1,.277,.011),rim(i+1,.31,.009),0x6a6961)
        if(i%2===0)m.quad(rim(i,.234,.014),rim(i,.09,.014),rim(i+1,.09,.014),rim(i+1,.234,.014),0x545450)
      }
      cap(.01,.278,iron)
      cap(.014,.073,0x64635d)
      break
    }
    case 'grate':
      box(0,.009,0,1,.025,.36,iron)
      for(let i=-5;i<=5;i++)box(i*.087,.026,0,.033,.012,.32,zinc)
      break
    case 'scuff':
      for(let i=0;i<11;i++){
        const a=i*2.39
        box(Math.sin(a)*.33,.012+i*.0004,Math.cos(a)*.32,.33+.17*Math.sin(a),.002,.145,0x362915)
      }
      break
    case 'joint':
      for(const z of [-.6,.01,.62])box(0,.012,z,3,.008,.016,0x524e4b)
      for(let i=0;i<5;i++)box(i*.6-1.49,.012,0,.016,.008,1.23,0x524e4b)
      break
    default:shapes[kind](m)
  }
  const mesh=m.mesh(material,kind)!
  // The wheels stand further out than the bars, which rest on the wall or the post.
  if(leans)mesh.geometry.rotateX(-.13).translate(0,0,-.03)
  const instances=new T.InstancedMesh(mesh.geometry,material,capacity)
  instances.name=kind
  instances.receiveShadow=true
  instances.count=0
  return instances
}
