import {pocket} from './pocket.js'
import {neighbourhood} from './neighbourhood.js'
import {seasonalProps} from './seasons.js'
import {mod,smooth} from '../../core/route.js'
import {transform,V,sides,type Part,type ShapeKit} from '../people/kit.js'
import type {Matrix4} from 'three'
import {pickMoment} from './kamppi.js'

const ink=0x202838,cream=0xffefcf,red=0xef4944,blue=0x207aa2,gold=0xffbd36,green=0x14856e
const colors=[red,gold,green,blue,cream]
type Build=(kit:ShapeKit)=>void
export interface ObjectInHand {
  build:Build
  detail?:Build
  grip?:number
  height?:number
  roll?:number
  lift?:number
  delay?:number
  animate?:(t:number)=>[x:number,y:number,z:number,rx:number,ry:number,rz:number]
}

function bird({ball,box}:ShapeKit){
  ball(gold,0,0,0,.113,.087,.08)
  ball(ink,.075,.071,0,.069,.067,.067)
  ball(cream,.103,.08,-.05,.013,.013,.013)
  box(red,.151,.06,0,.065,.028,.034)
  box(ink,-.113,.016,0,.128,.057,.086,0,0,-.44)
  ball(blue,-.02,.003,-.056,.08,.05,.024)
}
function daisy({ball,box}:ShapeKit){
  box(green,0,-.165,0,.017,.33,.017)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    ball(cream,.084*Math.cos(a),.084*Math.sin(a),0,.072,.036,.027,0,0,a)
  }
  ball(gold,0,0,-.02,.056,.056,.043)
}
const props={
  ...neighbourhood,
  ...pocket,
  ...seasonalProps,
  lens:{
    height:1.38,grip:.14,roll:.04,
    build({box,rod}){
      box(ink,0,0,0,.33,.2,.13)
      rod(cream,new V(0,0,-.06),new V(0,0,-.39),.093,.125)
      for(const z of [-.16,-.37])rod(ink,new V(0,0,z),new V(0,0,z-.045),.129)
      rod(blue,new V(0,0,-.416),new V(0,0,-.425),.088)
    },detail:bird,animate:t=>[0,.21,-.31,0,Math.sin(t*2),0]
  },
  move:{
    height:1.01,grip:.284,
    build({box,rod}){
      box(0xc78246,0,.02,0,.54,.34,.31)
      box(cream,0,.02,-.16,.22,.11,.016)
      for(const s of sides)box(ink,s*.055,.02,-.171,.018,.069,.01)
      rod(red,new V(0,.15,0),new V(0,.33,0),.09,.135)
    },detail({rod,ball}){
      rod(green,new V(),new V(0,.5,0),.018)
      for(const s of sides)for(const y of [.15,.37])
        ball(green,s*.105,y,0,.165,.068,.084,0,0,s*.68)
    },animate:t=>[0,.31,0,0,0,.42*Math.sin(2*t)]
  },
  wind:{
    grip:.082,build({box}){box(ink,0,.24,0,.032,.87,.032)},
    detail({box,ball}){
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3
        box(colors[j%4],.186*Math.cos(a),.186*Math.sin(a),0,.327,.134,.03,0,0,a+.36)
      }
      ball(cream,0,0,-.042,.065,.065,.045)
    },animate:t=>[0,.64,-.061,0,0,3*t+1.4*Math.sin(2*t)]
  },
  cake:{
    height:1,grip:.28,roll:.045,
    build({rod,ball}){
      rod(blue,new V(),new V(0,.032,0),.322)
      rod(cream,new V(0,.03,0),new V(0,.23,0),.278)
      rod(red,new V(0,.104,0),new V(0,.14,0),.281)
      for(let j=0;j<10;j++)ball(red,.214*Math.sin(j*.628),.24,.214*Math.cos(j*.628),.04,.052,.04)
      for(const s of sides)rod(cream,new V(.06*s,.22,0),new V(.06*s,.4,0),.016)
    },detail({ball}){for(const s of sides)ball(gold,.06*s,0,0,.025,.052,.023)},
    animate:t=>[.014*Math.sin(t*5),.44,0,0,0,.25*Math.sin(t*5)]
  },
  fox:{
    grip:.084,lift:.144,
    build({box}){box(green,0,.02,0,.218,.2,.17);box(cream,0,.07,0,.225,.043,.178)},
    detail({ball,rod}){
      ball(0xeb6825,0,0,0,.186,.157,.15)
      for(const s of sides){
        rod(0xeb6825,new V(s*.109,.062,0),new V(s*.154,.262,0),.084,0)
        ball(ink,.078*s,.027,-.13,.019,.023,.02)
      }
      ball(cream,0,-.062,-.142,.106,.064,.073)
      ball(ink,0,-.047,-.209,.033,.026,.03)
    },animate:t=>[0,.221,0,0,.68*Math.sin(2*t),.27*Math.cos(3*t)]
  },
  willow:{
    grip:.071,build({rod,ball,box}){
      for(let j=-2;j<=2;j++){
        const end=new V(j*.168,.81-.08*Math.abs(j),0)
        rod(0x825532,new V(0,-.17,0),end,.013)
        for(const y of [.54,.78,1])ball(cream,end.x*y,end.y*y,0,.032,.052,.035)
        box(colors[j+2],end.x*.86,end.y*.86,-.03,.099,.176,.025,0,0,-j*.45)
      }
      box(red,0,.055,0,.181,.074,.075)
    },roll:.29
  },
  accordion:{
    grip:.252,build({box}){
      box(ink,0,0,0,.49,.332,.211)
      for(let i=-4;i<=4;i++)box(red,i*.038,0,-.106,.02,.332,.03)
      for(const s of sides)box(cream,s*.223,0,-.104,.094,.36,.038)
    },detail({box}){for(let j=-2;j<=2;j++)box(ink,0,j*.06,0,.071,.021,.012)},
    animate:t=>[.205,.013*Math.sin(8*t),-.13,0,0,0],roll:.19
  },
  key:{
    grip:.13,roll:.37,
    build({box,ball}){
      for(let j=0;j<18;j++){
        const a=j*Math.PI/9
        box(gold,-.323+.17*Math.cos(a),.17*Math.sin(a),0,.068,.093,.067,0,0,a)
      }
      box(gold,.136,0,0,.61,.087,.065)
      for(let j=0;j<3;j++)box(gold,.224+j*.087,-.082,0,.055,.12+j*.027,.06)
      ball(red,-.32,.168,0,.054,.054,.052)
    }
  },
  pup:{
    height:1.02,grip:.239,build({box}){
      box(blue,0,0,0,.446,.306,.287)
      for(const s of sides)box(cream,s*.141,0,-.147,.044,.306,.018)
      box(gold,0,0,-.16,.105,.094,.02)
    },detail({ball}){
      ball(0xc77a44,0,0,0,.166,.152,.136)
      for(const s of sides){
        ball(0x61362a,s*.154,0,0,.064,.139,.068,0,0,s*.29)
        ball(ink,s*.073,.034,-.121,.02,.024,.021)
      }
      ball(cream,0,-.038,-.131,.093,.069,.061)
      ball(ink,0,-.02,-.188,.04,.031,.023)
      ball(red,0,-.101,-.154,.031,.051,.014)
    },animate:t=>[0,.235+.047*Math.sin(3*t),0,0,.65*Math.sin(1.63*t),0]
  },
  kite:{
    grip:.066,build({rod,box}){
      rod(ink,new V(),new V(0,.56,0),.015)
      for(let j=0;j<3;j++)box(colors[j],.03*Math.sin(j*3),-.12*j,0,.119,.047,.03,0,0,.34*j)
    },detail({box}){
      box(red,0,0,0,.506,.506,.029,0,0,Math.PI/4)
      box(gold,0,0,-.026,.344,.344,.023,0,0,Math.PI/4)
      box(ink,0,0,-.043,.017,.722,.018)
      box(ink,0,0,-.043,.722,.017,.018)
    },animate:t=>[0,.539,0,0,.56*Math.sin(2*t),.16*Math.sin(t)]
  },
  map:{
    grip:.324,roll:.38,
    build({box}){
      for(let j=-1;j<=1;j++){
        box(cream,j*.213,0,0,.218,.432,.032,0,j*.22)
        box(blue,j*.213,.044*j,-.046,.191,.087,.014,0,0,.33)
        box(red,j*.213,0,-.056,.016,.346,.012,0,0,-.49)
      }
      box(green,0,.13,-.061,.12,.072,.014)
    }
  },
  scarf:{
    height:1.33,lift:.24,grip:.373,roll:.09,
    build({box}){
      box(blue,0,0,0,.87,.177,.042)
      for(let i=-3;i<=3;i++)box(cream,i*.114,0,0,.041,.183,.049)
      for(const s of sides){
        box(blue,s*.413,-.142,.024,.077,.32,.053)
        for(let j=0;j<4;j++)box(cream,s*.413+.018*(j-1.5),-.329,.024,.012,.07,.02)
      }
    }
  },
  slate:{
    grip:.234,build({box}){
      box(ink,0,0,0,.462,.302,.042)
      for(let i=0;i<3;i++)box(cream,0,.073-.075*i,-.023,.387,.01,.009)
      box(cream,-.103,0,-.023,.009,.202,.009)
    },detail({box}){
      box(ink,.214,0,0,.462,.078,.048)
      for(let i=0;i<5;i++)box(cream,.035+.089*i,0,-.025,.046,.078,.011,0,0,-.42)
    },animate:t=>[-.214,.191,0,0,0,.69*smooth((mod(t,4)-.6)*2)*smooth((2.3-mod(t,4))*7)]
  },
  duck:{
    grip:.269,build({ball}){
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        ball(i%4===0?cream:red,.21*Math.cos(a),0,.15*Math.sin(a),.091,.084,.085)
      }
    },detail({ball,box}){
      ball(gold,0,0,0,.162,.126,.133)
      ball(gold,.085,.118,0,.094,.094,.095)
      box(0xe86b22,.182,.101,0,.092,.044,.093)
      for(const s of sides)ball(ink,.112,.14,.083*s,.014,.017,.015)
    },animate:t=>[0,.074,0,0,.92*Math.sin(t*2),.12*Math.sin(t*3)]
  },
  books:{
    grip:.213,height:.97,roll:.14,
    build({box}){
      for(let i=0;i<7;i++){
        const x=.034*Math.sin(i*3),y=i*.066
        box(colors[i%4],x,y,0,.381,.066,.247)
        box(cream,x,y,-.012,.36,.043,.236)
      }
    },detail({box}){
      box(red,0,0,0,.39,.066,.232)
      box(cream,0,0,-.013,.368,.044,.22)
    },animate:t=>[.12*Math.sin(2*t),.462,0,0,0,0]
  },
  cup:{
    grip:.245,build({loft,ball,box}){
      loft(blue,[[-.156,.128,.128],[.135,.22,.22],[.163,.23,.23],[.164,.194,.194]],16)
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        ball(cream,.18*Math.sin(a),.023,.18*Math.cos(a),.032,.032,.032)
      }
      for(const s of sides)box(blue,s*.23,0,0,.11,.095,.082)
    },detail:daisy,animate:t=>[.06*Math.sin(t),.27+.1*Math.sin(t*2),-.03,0,0,.19*Math.sin(t)]
  }
} satisfies Record<string,ObjectInHand>

type Role=keyof typeof props
interface Appearance {code:string;along:number;from:number;to:number;season?:'spring'|'summer'|'autumn'|'winter';seasons?:readonly ('spring'|'summer'|'autumn'|'winter')[];weather?:readonly string[];spacing:number;cast:[Role,number,number][]}
function act(code:string,along:number,role:Role,count=1,season?:Appearance['season']):Appearance{
  return {code,along,from:7,to:22,season,spacing:1.32,
    cast:Array.from({length:count},(_,i)=>[role,role==='kite'?-.19:.07+.14*i,count===1?-.22:i?-.27:.34])}
}
function solo(code:string,along:number,role:keyof typeof neighbourhood|keyof typeof pocket,season?:Appearance['season']):Appearance{
  return {code,along,from:7,to:22,season,spacing:1.32,cast:[[role,-.18,-.08]]}
}
export const jokeriStreet=[
  solo('H0715',-21,'mill'),solo('H0717',-21,'honey'),
  solo('H0725',-19,'gate'),solo('H0727',-21,'vinyl'),
  solo('H0745',-15,'felt'),solo('H0751',-21,'forge'),
  solo('E0765',-21,'keep'),solo('E0769',-18,'floatplane','summer'),
  act('E0774',-22,'regatta',2),solo('E0772',-23,'studio'),
  solo('E0766',-18,'reeds'),solo('E0760',-13,'cello'),
  act('H0752',-23,'harvest',2),solo('H0748',-19,'yarn'),
  act('H0738',-21,'podium',3,'winter'),solo('H0734',-22,'dragon'),
  solo('H0720',-22,'heifer'),
]
export const street=[
  ...jokeriStreet,
  solo('H0866',-20,'punnet','summer'),solo('H0882',-26,'granite'),
  solo('H0865',-32,'tug'),solo('H0107',-29,'encore'),
  solo('H0105',-30,'cygnet','spring'),solo('H0269',-17,'relay'),
  solo('H0421',-20,'semaphore'),solo('H0125',-13,'kiln'),
  solo('H0279',-15,'nesting','spring'),solo('H0297',-10,'bargain'),
  solo('H0414',-12,'beacon'),solo('H0833',-32,'otter'),
  solo('H0323',-16,'orrery'),solo('H0245',-11,'midway','summer'),
  solo('H0627',-26,'forecast'),solo('H0141',-22,'gallop'),
  act('H0868',-26,'lens',2),act('H0870',24,'move'),act('H0874',-26,'wind',2),
  act('H0876',-31,'cake'),act('H0884',27,'fox'),act('H0886',-30,'willow',2,'spring'),
  act('H0857',-31,'accordion'),act('H0610',-26,'key'),act('H0881',-17,'pup'),
  act('H0128',-8,'kite'),act('H0301',-21,'map',2),act('H0638',28,'scarf',3),
  act('H0291',12,'slate'),act('H0239',-32,'duck'),act('H0333',-12,'books'),
  act('H0327',-12,'cup',2)
]

export function onStage(code:string,key:string,hour:number){
  return pickMoment([true,true,false],code+'/'+key,hour)
}

export function isStreetRole(role:string):role is Role{return Object.hasOwn(props,role)}

export function streetProps(part:Part){
  const built=new Map<Role,{main:ReturnType<Part>;detail?:ReturnType<Part>}>()

  return (role:string,i:number,base:Matrix4,clock:number)=>{
    if(!isStreetRole(role))return
    const spec:ObjectInHand=props[role]
    let mesh=built.get(role)
    if(!mesh){
      mesh={main:part(3,spec.build),detail:spec.detail?part(3,spec.detail):undefined}
      built.set(role,mesh)
    }
    const t=clock-(role==='scarf'&&i===2?1.82:i*(spec.delay??.28))
    const wave=Math.sin(t*1.57),lift=spec.lift??.054
    const y=(spec.height??1.13)+lift*wave,roll=(spec.roll??.105)*Math.sin(t*2.15)
    const width=role==='accordion'?1+.32*Math.sin(4*t):1
    const turn=role==='map'?(i?1:-1)*.34*Math.sin(t*1.35):role==='lens'?.39*Math.cos(t):0
    const pose=transform(null,0,y,-.371,0,turn,roll,width,1,1),world=pose.clone().premultiply(base)
    mesh.main(world)
    if(spec.animate&&mesh.detail&&(role!=='lens'||i===1))mesh.detail(world,0xffffff,...spec.animate(role==='wind'&&i?-t:t))
    const grip=spec.grip??.21
    return {left:new V(-grip,0,0).applyMatrix4(pose),right:new V(grip,0,0).applyMatrix4(pose),
      pitch:role==='lens'?.04:-.23+.14*wave,turn:turn+.15*Math.sin(t)}
  }
}
