import {V,sides,type ShapeKit} from '../people/kit.js'
import type {ObjectInHand} from './street.js'

const navy=0x202838,white=0xfff3da,red=0xe83740,blue=0x1689b9,yellow=0xffc539,green=0x219565
const wood=0xb76131,silver=0xabbccc
const {sin,cos,PI}=Math

function stage({box}:ShapeKit){
  box(wood,0,0,0,.46,.085,.23)
  box(yellow,0,0,-.116,.38,.024,.01)
}
function water({box,ball}:ShapeKit){
  box(blue,0,0,0,.45,.16,.18)
  for(let i=-2;i<=2;i++)ball(white,i*.088,.08,-.077,.049,.026,.023)
}
function dial({rod}:ShapeKit,c:number,r:number){
  rod(c,new V(0,0,.04),new V(0,0,-.04),r,r,20)
}
function eyes({ball}:ShapeKit){
  for(const s of sides)ball(navy,s*.058,.025,-.111,.017,.024,.016)
}

export const pocket={
  punnet:{
    height:.99,build({box,ball}){
      box(wood,0,0,0,.44,.17,.22)
      for(let j=-2;j<=2;j++){
        ball(red,j*.079,.109,0,.064,.074,.072)
        ball(green,j*.079,.167,0,.04,.019,.032)
      }
    },detail({ball,rod}){
      rod(red,new V(0,-.127,0),new V(0,.044,0),.018,.117)
      ball(red,0,.045,0,.116,.061,.116)
      for(const s of sides)ball(green,s*.055,.112,0,.088,.022,.042,0,0,s*.36)
      for(let j=-1;j<=1;j++)ball(yellow,j*.047,.018,-.095,.008,.014,.009)
    },animate:t=>[0,.27+.23*Math.abs(sin(t*2)),0,0,0,.5*sin(2*t)]
  },
  granite:{
    height:.93,build(k){
      stage(k)
      for(const s of sides)k.ball(silver,s*.108,.14,0,.128,.145,.086)
    },detail({ball,box}){
      ball(wood,0,0,0,.087,.09,.076)
      box(yellow,0,-.022,-.076,.144,.045,.045)
      for(const s of sides)ball(navy,.034*s,.02,-.067,.01,.015,.013)
      box(red,0,.096,0,.2,.05,.16)
      ball(red,0,.119,0,.075,.056,.075)
    },animate:t=>[0,.253+.137*Math.max(0,sin(2*t)),.016,0,.56*cos(3*t),0]
  },
  tug:{
    build:water,detail({box,ball}){
      ball(red,0,0,0,.2,.078,.084)
      box(white,.024,.082,0,.196,.108,.13)
      box(navy,.024,.094,-.067,.147,.05,.012)
      box(yellow,-.04,.18,0,.072,.118,.074)
      for(const s of sides)ball(navy,.112*s,-.013,-.078,.041,.041,.02)
    },animate:t=>[.046*sin(2*t),.127,0,0,0,.256*cos(t*3)]
  },
  encore:{
    height:1,build(k){
      stage(k)
      for(const s of sides)k.box(red,s*.192,.245,0,.076,.42,.092)
      k.box(yellow,0,.458,0,.48,.034,.099)
    },detail({ball,rod}){
      rod(blue,new V(0,-.115,0),new V(0,.043,0),.119,.047)
      ball(white,0,.106,0,.063,.071,.056)
      ball(navy,0,.16,.027,.059,.042,.054)
      for(const s of sides)ball(white,s*.085,.049,0,.064,.018,.02,0,0,s*.57)
    },animate:t=>[0,.16+.081*Math.abs(sin(2*t)),0,0,t*3,0]
  },
  cygnet:{
    build:water,detail({ball,box}){
      ball(white,0,0,0,.147,.092,.084)
      ball(white,.088,.09,0,.036,.13,.04,0,0,.24)
      ball(white,.062,.197,0,.061,.051,.056)
      box(yellow,.131,.185,0,.085,.035,.038)
      for(const s of sides)ball(navy,.077,.21,s*.05,.01,.012,.01)
    },animate:t=>[.05*sin(t),.13,0,0,PI/2+1.5*sin(t),0]
  },
  relay:{
    build:water,detail({ball,box}){
      ball(yellow,0,0,0,.104,.104,.09)
      box(navy,0,.006,-.081,.19,.047,.03)
      for(const s of sides){
        ball(blue,.047*s,.006,-.1,.033,.02,.012)
        ball(white,.157*s,.038*s,0,.1,.036,.039,0,0,.39)
      }
    },animate:t=>[.071*sin(t*2),.144+.039*cos(t*4),0,0,0,.6*sin(t*4)]
  },
  semaphore:{
    grip:.13,build({box}){
      box(navy,0,.15,0,.046,.64,.046)
      box(white,0,0,0,.32,.045,.058)
    },detail({box}){
      box(blue,.135,.002,0,.28,.198,.031)
      box(white,.135,.002,-.018,.28,.049,.013)
      box(white,.098,0,-.019,.05,.198,.012)
    },animate:t=>[0,.35,-.044,0,.6*sin(4*t),.21*sin(5*t)]
  },
  kiln:{
    build(k){
      stage(k)
      for(const s of sides)k.box(wood,s*.155,.129,0,.108,.175,.157)
      k.box(red,0,.245,0,.412,.068,.168)
    },detail({box}){
      for(let i=0;i<3;i++)box(i===1?white:red,0,i*.068,0,.184,.065,.114)
    },animate:t=>[.085*sin(t*2),.313,0,0,0,.18*cos(t*2)]
  },
  mill:{
    height:.94,build(k){
      stage(k)
      k.rod(wood,new V(0,.04,0),new V(0,.392,0),.145,.092)
      k.rod(red,new V(0,.39,0),new V(0,.51,0),.123,0)
    },detail({box,ball}){
      for(let j=0;j<4;j++){
        const a=j*PI/2
        box(white,.128*cos(a),.128*sin(a),0,.222,.058,.027,0,0,a+.16)
      }
      ball(yellow,0,0,-.023,.047,.047,.034)
    },animate:t=>[0,.335,-.142,0,0,2*t+sin(t)]
  },
  honey:{
    build({rod,box}){
      rod(yellow,new V(0,-.12,0),new V(0,.125,0),.164)
      box(red,0,0,-.159,.216,.07,.022)
    },detail(k){
      k.ball(wood,0,0,0,.155,.14,.124)
      eyes(k)
      for(const s of sides)k.ball(wood,s*.108,.104,0,.061,.063,.041)
      k.ball(white,0,-.039,-.118,.077,.047,.026)
      k.ball(navy,0,-.024,-.145,.03,.021,.015)
    },animate:t=>[0,.172+.092*sin(2*t),0,0,.62*cos(2*t),0],grip:.17
  },
  gate:{
    build(k){
      stage(k)
      for(const s of sides)k.box(green,s*.184,.193,0,.064,.316,.067)
    },detail({box}){
      for(let i=0;i<5;i++)box(yellow,i*.068,0,0,.048,.221,.038)
      for(const s of sides)box(wood,.132,s*.063,0,.323,.032,.056)
    },animate:t=>[-.144,.184,-.055,0,.65+.65*sin(2*t),0]
  },
  vinyl:{
    build(k){
      dial(k,red,.246)
      k.box(white,0,0,-.045,.388,.058,.015)
    },detail(k){
      dial(k,navy,.201)
      k.ball(yellow,0,0,-.044,.076,.076,.012)
      k.ball(red,.121,0,-.045,.039,.037,.012)
    },animate:t=>[0,.242+.086*sin(t*2),.091,0,0,4*t]
  },
  felt:{
    build({box}){
      box(red,0,0,0,.431,.15,.19)
      box(white,0,0,-.097,.231,.052,.014)
    },detail({ball,box}){
      ball(green,0,0,0,.151,.163,.104)
      box(green,0,-.111,0,.444,.046,.231)
      box(yellow,0,-.062,-.095,.274,.037,.028)
      ball(red,.127,.097,0,.036,.122,.026,0,0,-.48)
    },animate:t=>[0,.236+.145*Math.abs(sin(2*t)),0,0,0,.34*cos(2*t)]
  },
  forge:{
    build(k){
      stage(k)
      k.box(navy,0,.137,0,.173,.2,.148)
      k.box(silver,0,.237,0,.327,.055,.169)
      k.box(yellow,0,.281,0,.211,.04,.093)
    },detail({box}){
      box(wood,.111,0,0,.287,.032,.039)
      box(navy,.23,0,0,.084,.144,.083)
    },animate:t=>[-.23,.375,0,0,0,.75*Math.abs(sin(3*t))]
  },
  keep:{
    height:1,build(k){
      stage(k)
      for(const s of sides){
        k.box(silver,s*.151,.194,0,.146,.316,.168)
        for(const x of [-.045,.045])k.box(silver,s*.151+x,.379,0,.047,.063,.156)
      }
      k.box(navy,0,.158,0,.181,.235,.127)
    },detail({box}){
      for(let i=-2;i<=2;i++)box(wood,i*.034,0,0,.029,.212,.031)
      box(yellow,0,0,-.021,.17,.028,.025)
    },animate:t=>[0,.239+.088*sin(2*t),-.088,0,0,0]
  },
  floatplane:{
    build:water,detail({ball,box}){
      ball(yellow,0,0,0,.193,.055,.056)
      box(red,0,.032,0,.092,.027,.348)
      box(red,-.141,.053,0,.065,.112,.036,0,0,.31)
      for(const s of sides)ball(white,.017,-.062,s*.069,.134,.025,.024)
    },animate:t=>[.046*sin(2*t),.167+.207*Math.max(0,sin(2*t)),0,.29*sin(t),0,.33*cos(2*t)]
  }
} satisfies Record<string,ObjectInHand>
