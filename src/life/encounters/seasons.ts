import {V,sides,type ShapeKit} from '../people/kit.js'
import type {ObjectInHand} from './street.js'

const ink=0x202838,cream=0xffefcf,red=0xe83740,blue=0x1689b9,gold=0xffc539,green=0x219565
const wood=0xb76131,silver=0xabbccc,orange=0xeb6825,teal=0x1b9aaa,plum=0x7c3b6f,pink=0xea6d8c
const {sin,cos,PI}=Math

function tray({box}:ShapeKit,c=wood){
  box(c,0,0,0,.44,.075,.24)
  for(const s of sides)box(c,s*.21,.05,0,.025,.08,.24)
}

export const seasonalProps={
  aria:{
    height:1.22,grip:.16,roll:.08,
    build({box,rod}){
      box(plum,0,-.06,0,.28,.18,.04)
      box(gold,0,-.06,-.025,.18,.04,.01)
      for(const s of sides)rod(gold,new V(s*.06,.06,.04),new V(s*.06,.06,-.12),.044,.054)
      box(ink,0,.06,-.04,.1,.025,.03)
    },detail({ball}){
      for(const s of sides)ball(blue,s*.06,.06,-.125,.038,.038,.012)
    },animate:t=>[0,.015*sin(t*2),0,0,.24*sin(t*1.5),0]
  },
  tulip:{
    height:1.05,grip:.11,roll:.18,
    build({rod,box}){
      box(cream,0,-.04,0,.16,.24,.14)
      for(let j=-2;j<=2;j++)rod(green,new V(j*.02,.04,0),new V(j*.08,.36,0),.012)
    },detail({ball}){
      const cols=[red,gold,pink,red,gold]
      for(let j=-2;j<=2;j++)ball(cols[j+2],j*.08,.37,0,.048,.072,.048)
    },animate:t=>[0,.02*sin(t*3),0,0,0,.16*sin(t*2)]
  },
  swimbag:{
    height:1.0,grip:.22,roll:.12,
    build({box,ball}){
      box(blue,0,0,0,.42,.24,.22)
      box(cream,0,.13,0,.38,.09,.18)
      ball(red,0,.21,0,.12,.09,.11)
      ball(cream,0,.28,0,.045,.045,.045)
    },detail({ball}){
      for(let i=-1;i<=1;i++)ball(cream,i*.09,.33,0,.032,.038,.032)
    },animate:t=>[0,.06*Math.abs(sin(t*2)),0,0,0,.15*sin(t*3)]
  },
  apple:{
    height:.98,grip:.24,
    build(k){
      tray(k)
      for(let j=-2;j<=2;j++){
        k.ball(j%2?green:red,j*.075,.09,0,.056,.056,.056)
        k.ball(j%2?red:gold,j*.068,.155,.04,.048,.048,.048)
      }
    },detail({ball,box}){
      ball(red,0,.23,0,.062,.062,.062)
      box(green,.03,.28,0,.045,.02,.015,0,0,.4)
    },animate:t=>[0,.08*Math.abs(sin(t*2.4)),0,0,t*1.5,0]
  },
  mask:{
    height:1.25,grip:.14,roll:.1,
    build({rod}){rod(wood,new V(0,-.26,0),new V(0,.12,0),.016)},
    detail({ball,box}){
      ball(gold,0,.18,0,.15,.19,.07)
      for(const s of sides)ball(ink,s*.055,.21,-.058,.024,.018,.014)
      box(red,0,.11,-.055,.09,.025,.014)
    },animate:t=>[0,0,0,.18*sin(t*2),.42*sin(t*1.4),0]
  },
  filmreel:{
    height:1.12,grip:.18,
    build({box}){box(ink,0,-.12,0,.34,.14,.14);box(gold,0,-.12,-.075,.2,.05,.01)},
    detail({rod,ball}){
      rod(silver,new V(0,0,.025),new V(0,0,-.025),.19,.19,16)
      ball(ink,0,0,-.028,.055,.055,.015)
      for(let i=0;i<5;i++){
        const a=i*2*PI/5
        ball(ink,.105*cos(a),.105*sin(a),-.028,.038,.038,.015)
      }
    },animate:t=>[0,.18,0,0,0,t*2.6]
  },
  gluhwein:{
    height:1.08,grip:.14,
    build({rod,box}){
      rod(red,new V(0,-.08,0),new V(0,.14,0),.095,.105)
      box(cream,.11,.03,0,.05,.12,.03)
      rod(wood,new V(.02,.08,0),new V(.07,.24,0),.012)
    },detail({ball}){
      for(let i=0;i<3;i++)ball(cream,0,.25+i*.06,0,.042-i*.008,.038,.042-i*.008)
    },animate:t=>[.02*sin(t*3),.05*Math.abs(sin(t*1.8)),0,0,0,0]
  },
  stetho:{
    height:1.02,grip:.2,
    build({box,rod}){
      box(cream,0,0,0,.34,.14,.22)
      box(red,0,.02,-.115,.08,.08,.012)
      rod(silver,new V(-.1,.07,0),new V(-.1,.29,0),.055,.055)
      rod(ink,new V(-.1,.29,0),new V(-.1,.33,0),.058,.052)
    },detail({ball}){
      ball(gold,.08,.11,0,.085,.05,.055)
    },animate:t=>[0,.03*sin(t*2.2),0,0,.3*sin(t*1.6),0]
  },
  lanyard:{
    height:1.08,grip:.16,
    build({box}){
      box(teal,0,-.06,0,.32,.34,.12)
      box(gold,0,-.04,-.065,.18,.12,.012)
    },detail({box}){
      box(cream,0,.22,-.04,.16,.21,.018)
      box(blue,0,.27,-.052,.14,.05,.01)
    },animate:t=>[.04*sin(t*3),.02*cos(t*3),0,0,.35*sin(t*2),0]
  },
  parasol:{
    height:1.22,grip:.08,roll:.14,
    build({rod}){rod(wood,new V(0,-.24,0),new V(0,.44,0),.016)},
    detail({rod,ball}){
      rod(pink,new V(0,.44,0),new V(0,.3,0),.04,.34,12)
      ball(cream,0,.46,0,.04,.04,.04)
    },animate:t=>[0,0,0,0,t*1.8,.12*sin(t*2)]
  },
  vappucap:{
    height:1.14,grip:.18,
    build({rod,box}){
      rod(cream,new V(0,0,0),new V(0,.12,0),.15,.19,16)
      rod(ink,new V(0,-.03,0),new V(0,.02,0),.154,.154,16)
      box(ink,0,-.02,-.15,.16,.024,.12)
      box(gold,0,.02,-.158,.032,.032,.015)
    },detail({ball}){
      const cols=[pink,gold,teal,red]
      for(let i=0;i<4;i++)ball(cols[i],(i-1.5)*.08,.18,0,.032,.032,.032)
    },animate:t=>[0,.08*Math.abs(sin(t*3)),0,0,.4*sin(t*2),.18*sin(t*2.5)]
  },
  berrybox:{
    height:.99,grip:.24,
    build(k){
      tray(k)
      for(let j=-2;j<=2;j++){
        k.ball(ink,j*.072,.085,-.03,.046,.046,.046)
        k.ball(gold,j*.072,.09,.04,.048,.048,.048)
      }
    },detail({ball}){
      ball(blue,0,.17,0,.056,.056,.056)
      ball(gold,.07,.16,0,.052,.052,.052)
    },animate:t=>[0,.04*sin(t*2.5),0,0,0,.12*sin(t*2)]
  },
  vinylbag:{
    height:1.06,grip:.2,
    build({box}){
      box(orange,0,0,0,.38,.38,.05)
      box(cream,0,.04,-.03,.24,.14,.01)
    },detail({rod,ball}){
      rod(ink,new V(0,0,.015),new V(0,0,-.015),.17,.17,16)
      ball(gold,0,0,-.018,.055,.055,.012)
    },animate:t=>[.09+.06*sin(t*2),.09,0,0,0,t*2.2]
  },
  kioskcup:{
    height:1.06,grip:.16,
    build({rod,box}){
      rod(green,new V(0,-.08,0),new V(0,.16,0),.068,.092)
      rod(cream,new V(0,.16,0),new V(0,.19,0),.096,.094)
      box(wood,.14,-.04,0,.16,.08,.14)
    },detail({ball}){
      ball(wood,.14,.04,0,.072,.048,.072)
      ball(cream,.14,.08,0,.028,.018,.028)
    },animate:t=>[0,.04*sin(t*2.2),0,0,.22*sin(t*1.5),0]
  },
  birchwhisk:{
    height:1.08,grip:.12,roll:.24,
    build({rod}){
      rod(wood,new V(0,-.2,0),new V(0,.04,0),.028,.038)
      for(let j=-2;j<=2;j++)rod(green,new V(0,.02,0),new V(j*.09,.44,0),.016)
    },detail({ball}){
      for(let j=-2;j<=2;j++){
        ball(green,j*.085,.32,0,.072,.092,.055)
        ball(0x3ab273,j*.065,.43,-.02,.058,.078,.048)
      }
    },animate:t=>[0,.02*sin(t*3),0,0,0,.28*sin(t*3.2)]
  },
  lantern:{
    height:1.15,grip:.12,
    build({box,rod}){
      box(ink,0,-.14,0,.19,.04,.19)
      box(ink,0,.18,0,.21,.05,.21)
      rod(ink,new V(0,.2,0),new V(0,.3,0),.09,.02)
      for(const sx of sides)for(const sz of sides)box(ink,sx*.08,.02,sz*.08,.02,.32,.02)
    },detail({ball}){
      ball(gold,0,.02,0,.075,.11,.075)
    },animate:t=>[0,.018*sin(t*4),0,0,0,.15*sin(t*1.8)]
  },
  umbrella:{
    height:1.25,grip:.08,roll:.2,
    build({rod}){rod(ink,new V(0,-.28,0),new V(0,.42,0),.015)},
    detail({rod}){
      rod(gold,new V(0,.42,0),new V(0,.26,0),.04,.38,10)
    },animate:t=>[0,.03*sin(t*4),0,.22*sin(t*3),0,.26*cos(t*2.6)]
  },
  oar:{
    height:1.12,grip:.24,roll:.22,
    build({rod}){rod(wood,new V(-.48,0,0),new V(.48,0,0),.018)},
    detail({box}){
      box(teal,-.54,0,0,.22,.11,.022,0,0,.2)
      box(gold,.54,0,0,.22,.11,.022,0,0,-.2)
    },animate:t=>[0,.03*sin(t*2.4),0,0,.25*sin(t*2),.24*cos(t*2)]
  },
  picnic:{
    height:.98,grip:.24,
    build({box}){
      box(wood,0,0,0,.42,.24,.24)
      box(red,0,.13,0,.43,.04,.25)
      box(cream,0,.14,-.128,.38,.03,.01)
    },detail({rod}){
      rod(gold,new V(.08,.16,0),new V(.08,.36,0),.044,.044)
      rod(green,new V(-.08,.16,0),new V(-.08,.33,0),.042,.042)
    },animate:t=>[0,.04*Math.abs(sin(t*2.2)),0,0,0,.14*sin(t*2)]
  },
  compass:{
    height:1.06,grip:.18,
    build({box,rod}){
      box(wood,0,-.04,0,.28,.1,.28)
      rod(gold,new V(0,.02,0),new V(0,.07,0),.12,.12,16)
      rod(cream,new V(0,.07,0),new V(0,.08,0),.105,.105,16)
    },detail({box}){
      box(red,0,.095,-.03,.024,.014,.08)
      box(ink,0,.095,.03,.024,.014,.08)
    },animate:t=>[0,0,0,0,t*1.9,0]
  },
  scroll:{
    height:1.1,grip:.22,roll:.12,
    build({rod,box}){
      rod(cream,new V(-.26,0,0),new V(.26,0,0),.062,.062,12)
      box(red,0,0,0,.055,.135,.135)
    },detail({ball}){
      ball(red,0,0,-.07,.036,.036,.016)
    },animate:t=>[0,.02*sin(t*2),0,.18*sin(t*1.8),0,0]
  },
  ryeloaf:{
    height:1.02,grip:.22,roll:.08,
    build({box,rod}){
      box(cream,0,-.06,0,.38,.06,.28)
      rod(0x6b4426,new V(0,-.02,0),new V(0,.09,0),.16,.14,16)
    },detail({ball}){
      ball(0x8c5a34,0,.095,0,.12,.03,.12)
      ball(cream,0,.12,0,.035,.012,.035)
    },animate:t=>[0,.03*sin(t*2),0,0,.2*sin(t*1.5),0]
  },
  reflector:{
    height:1.16,grip:.1,
    build({rod}){rod(ink,new V(0,.22,0),new V(0,-.08,0),.01)},
    detail({box}){
      box(0xd8ff3b,0,-.12,0,.18,.18,.025,0,0,PI/4)
      box(cream,0,-.12,-.015,.11,.11,.015)
    },animate:t=>[.06*sin(t*3.2),.02*cos(t*3.2),0,0,t*2.4,.3*sin(t*3.2)]
  },
  paintcan:{
    height:1.0,grip:.22,
    build(k){
      tray(k,silver)
      const cols=[red,gold,teal,pink]
      for(let i=0;i<4;i++)k.rod(cols[i],new V((i-1.5)*.09,.04,0),new V((i-1.5)*.09,.24,0),.034,.034)
    },detail({ball}){
      ball(teal,-.04,.27,0,.032,.024,.032)
      ball(gold,.05,.27,0,.032,.024,.032)
    },animate:t=>[0,.04*Math.abs(sin(t*4)),0,0,0,.12*sin(t*3)]
  },
  suitcase:{
    height:.95,grip:.2,
    build({box}){
      box(teal,0,.02,0,.36,.44,.16)
      box(ink,0,.27,0,.18,.04,.04)
      for(const s of sides)box(ink,s*.13,-.22,0,.05,.05,.05)
    },detail({box}){
      box(gold,0,.08,-.085,.18,.08,.012)
      box(red,.06,-.06,-.085,.1,.06,.012)
    },animate:t=>[0,.025*sin(t*2.5),0,0,.15*sin(t*1.8),.08*sin(t*2)]
  },
  skibag:{
    height:1.18,grip:.16,roll:.09,
    build({box}){
      for(const s of sides){
        box(red,s*.055,.12,0,.075,1.02,.024)
        box(cream,s*.055,.28,-.014,.065,.22,.01)
      }
      box(ink,0,.02,0,.18,.08,.06)
    },detail({rod}){
      for(const s of sides)rod(silver,new V(s*.12,-.3,0),new V(s*.12,.52,0),.01)
    },animate:t=>[0,.02*sin(t*2),0,0,0,.09*sin(t*1.6)]
  },
  boommic:{
    height:1.2,grip:.18,roll:.12,
    build({rod}){rod(ink,new V(-.26,-.12,0),new V(.28,.24,0),.016)},
    detail({ball}){
      ball(silver,.32,.27,0,.12,.075,.075)
      ball(ink,.32,.27,-.04,.04,.04,.04)
    },animate:t=>[0,.03*sin(t*2),0,0,.32*sin(t*1.7),.14*sin(t*2)]
  },
  bellchime:{
    height:1.14,grip:.14,
    build({box,rod}){
      box(green,0,.22,0,.32,.08,.09)
      rod(wood,new V(0,.22,0),new V(0,.3,0),.016)
    },detail({rod,ball}){
      rod(gold,new V(0,.16,0),new V(0,-.04,0),.045,.115,14)
      ball(gold,0,-.06,0,.032,.032,.032)
    },animate:t=>[0,0,0,0,0,.35*sin(t*3.2)]
  },
  binoculars:{
    height:1.28,grip:.15,roll:.06,
    build({rod,box}){
      for(const s of sides){
        rod(green,new V(s*.065,0,.06),new V(s*.065,0,-.15),.046,.058)
        rod(ink,new V(s*.065,0,-.15),new V(s*.065,0,-.17),.06,.06)
      }
      box(ink,0,0,-.04,.09,.035,.04)
    },detail({ball}){
      for(const s of sides)ball(blue,s*.065,0,-.172,.042,.042,.01)
    },animate:t=>[0,.02*sin(t*2),0,.08*sin(t*1.4),.48*sin(t*1.2),0]
  },
  snowglobe:{
    height:1.08,grip:.16,
    build({rod,ball}){
      rod(wood,new V(0,-.1,0),new V(0,0,0),.12,.14,14)
      ball(0xdbeeff,0,.13,0,.145,.145,.145)
    },detail({box,ball}){
      box(green,0,.09,0,.14,.055,.045)
      box(gold,0,.12,0,.14,.014,.047)
      for(let i=-1;i<=1;i++)ball(cream,i*.055,.19,0,.018,.018,.018)
    },animate:t=>[0,.025*Math.abs(sin(t*3.5)),0,0,t*1.4,.18*sin(t*3.5)]
  },
  mushroom:{
    height:1.0,grip:.24,
    build(k){
      tray(k)
      for(let j=-2;j<=2;j++)k.rod(cream,new V(j*.07,.04,0),new V(j*.07,.14,0),.022,.028)
    },detail({ball}){
      for(let j=-2;j<=2;j++)ball(gold,j*.07,.16,0,.056,.032,.056)
    },animate:t=>[0,.04*sin(t*2.4),0,0,0,.14*sin(t*2)]
  },
  thermos:{
    height:1.08,grip:.16,
    build({rod}){
      rod(blue,new V(0,-.14,0),new V(0,.18,0),.062,.062)
      rod(silver,new V(0,.18,0),new V(0,.25,0),.06,.056)
    },detail({rod,ball}){
      rod(red,new V(.15,-.06,0),new V(.15,.06,0),.048,.055)
      ball(cream,.15,.12,0,.034,.026,.034)
    },animate:t=>[0,.03*sin(t*2.2),0,0,0,.22*sin(t*2)]
  }
} satisfies Record<string,ObjectInHand>

export type SeasonalRole=keyof typeof seasonalProps
export type SeasonName='spring'|'summer'|'autumn'|'winter'
export interface SeasonalAppearance {
  code:string;along:number;from:number;to:number
  season?:SeasonName;seasons?:readonly SeasonName[];weather?:readonly string[]
  spacing:number;cast:[SeasonalRole,number,number][]
}

function event(code:string,along:number,role:SeasonalRole,
  opts:{from?:number;to?:number;seasons?:readonly SeasonName[];weather?:readonly string[];count?:number}={}):SeasonalAppearance{
  const count=opts.count??1
  return {
    code,along,from:opts.from??7,to:opts.to??22,
    seasons:opts.seasons,weather:opts.weather,spacing:1.32,
    cast:Array.from({length:count},(_,i)=>[role,count===1?-.18:.07+.14*i,count===1?-.08:i?-.24:.3])
  }
}

export const seasonalStreet:readonly SeasonalAppearance[]=[
  // Line 1
  event('H0242',20,'aria',{seasons:['autumn','winter'],from:18,to:23}),
  event('H0244',14,'tulip',{seasons:['spring'],from:8,to:19}),
  event('H0248',14,'swimbag',{seasons:['winter'],from:6,to:11}),
  event('H0280',13,'apple',{seasons:['autumn'],from:9,to:18}),
  // Line 1T
  event('H0805',12,'mask',{seasons:['autumn','winter'],from:17,to:23}),
  // Line 2
  event('H0101',19,'filmreel',{seasons:['autumn'],from:15,to:22}),
  event('H0102',16,'gluhwein',{seasons:['winter'],from:15,to:21}),
  event('H0639',20,'stetho',{seasons:['spring','summer'],from:6,to:10}),
  event('H0630',19,'lanyard',{seasons:['autumn'],from:8,to:18}),
  // Line 3
  event('H0442',13,'parasol',{seasons:['summer'],from:10,to:18,weather:['clear','clouds']}),
  event('H0701',14,'vappucap',{seasons:['spring'],from:10,to:23,count:2}),
  event('H0251',20,'berrybox',{seasons:['summer'],from:7,to:15}),
  event('H0631',14,'vinylbag',{seasons:['summer','autumn'],from:12,to:21}),
  event('H0256',13,'kioskcup',{seasons:['spring','summer'],from:8,to:14}),
  // Line 4
  event('H0117',12,'birchwhisk',{seasons:['summer'],from:16,to:22}),
  // Line 5
  event('H0408',12,'lantern',{seasons:['winter'],from:16,to:23}),
  event('H0214',13,'umbrella',{from:7,to:22,weather:['rain']}),
  event('H0832',13,'oar',{seasons:['summer'],from:8,to:20}),
  // Line 6
  event('H0328',13,'picnic',{seasons:['spring','summer'],from:11,to:20}),
  // Line 7
  event('H0236',14,'compass',{from:8,to:20}),
  event('H0453',14,'scroll',{seasons:['autumn','winter'],from:9,to:17}),
  event('H0307',20,'ryeloaf',{seasons:['autumn','winter'],from:7,to:14}),
  event('H0313',14,'reflector',{seasons:['autumn','winter'],from:16,to:24}),
  event('H0331',14,'paintcan',{seasons:['spring','summer'],from:9,to:19}),
  // Line 9
  event('H0288',15,'suitcase',{seasons:['summer'],from:7,to:21}),
  event('H0663',13,'skibag',{seasons:['winter'],from:7,to:18}),
  event('H0623',14,'boommic',{from:7,to:20}),
  // Line 10
  event('H0705',12,'bellchime',{seasons:['winter'],from:11,to:19}),
  // Line 11
  event('H0879',13,'binoculars',{seasons:['spring','autumn'],from:6,to:12}),
  // Line 12
  event('H0888',19,'snowglobe',{seasons:['winter'],from:9,to:20}),
  event('H0883',16,'mushroom',{seasons:['autumn'],from:8,to:17}),
  // Line 13
  event('H0859',20,'thermos',{seasons:['winter'],from:7,to:17,weather:['snow','clouds','overcast']}),
]
