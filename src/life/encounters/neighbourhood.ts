import {V,sides,type ShapeKit} from '../people/kit.js'
import type {ObjectInHand} from './street.js'

const ink=0x202838,cream=0xffefcf,red=0xef4944,blue=0x207aa2,gold=0xffbd36,green=0x14856e
const oak=0xb56637,orange=0xf57b27
const {sin,cos,PI}=Math

function face({ball}:ShapeKit,x:number,y:number,z:number){
  for(const s of sides)ball(ink,x+s*.055,y,z,.015,.022,.015)
}
function tray({box}:ShapeKit){
  box(green,0,0,0,.49,.08,.23)
  box(gold,0,0,-.116,.41,.026,.01)
}

export const neighbourhood={
  nesting:{
    grip:.18,height:.97,
    build({box,ball}){
      box(red,0,.14,0,.36,.48,.21)
      for(const s of sides)box(cream,s*.105,.43,0,.294,.048,.29,0,0,-s*.59)
      ball(ink,0,.21,-.104,.115,.115,.016)
      box(cream,0,.06,-.15,.22,.022,.106)
    },
    detail({ball,box}){
      ball(ink,0,0,0,.086,.084,.085)
      for(const s of sides)ball(cream,.049*s,-.013,-.052,.035,.038,.023)
      box(gold,0,-.027,-.091,.055,.038,.065)
    },animate:t=>[0,.21,-.078-.075*sin(t*3),0,.68*sin(t*4),0]
  },
  bargain:{
    grip:.22,height:1.04,
    build({box,ball,rod}){
      rod(green,new V(0,0,.07),new V(0,0,-.05),.245,.245,20)
      rod(cream,new V(0,0,-.05),new V(0,0,-.06),.209,.209,20)
      for(const s of sides){
        ball(gold,s*.16,.23,0,.12,.068,.084,0,0,-s*.54)
        box(green,s*.13,-.227,0,.05,.118,.074,0,0,s*.32)
      }
      for(let j=0;j<12;j++)box(ink,.174*sin(j*PI/6),.174*cos(j*PI/6),-.067,.022,.039,.01,0,0,-j*PI/6)
    },
    detail({box,ball}){
      box(red,0,.078,0,.027,.175,.017)
      box(ink,.05,0,0,.098,.03,.017)
      ball(gold,0,0,-.014,.028,.028,.022)
    },animate:t=>[0,0,-.084,0,0,-t*3+sin(t*3)]
  },
  beacon:{
    height:.88,build(kit){
      tray(kit)
      for(let j=0;j<4;j++)kit.rod(j%2?red:cream,new V(0,.04+j*.122,0),new V(0,.162+j*.122,0),.132-j*.014,.118-j*.014)
      kit.box(ink,0,.53,0,.26,.04,.22)
      kit.rod(red,new V(0,.696,0),new V(0,.82,0),.144,0)
    },
    detail({box,ball}){
      box(ink,0,0,0,.175,.15,.15)
      ball(gold,0,0,-.078,.081,.071,.044)
    },animate:t=>[0,.623,0,0,3*t,0]
  },
  otter:{
    height:.99,grip:.202,
    build(kit){
      kit.box(blue,0,0,0,.43,.229,.25)
      for(let i=-2;i<=2;i++)kit.ball(cream,i*.087,.104,-.125,.05,.032,.019)
    },
    detail(kit){
      const {ball,box}=kit
      ball(oak,0,0,0,.118,.179,.093)
      ball(oak,0,.135,0,.15,.123,.099)
      for(const s of sides){
        ball(oak,s*.116,.215,0,.044,.042,.032)
        ball(cream,.038*s,.11,-.085,.058,.043,.039)
      }
      face(kit,0,.168,-.091)
      ball(ink,0,.13,-.126,.028,.021,.022)
      ball(gold,0,.028,-.106,.138,.047,.03)
      box(gold,.143,.028,-.106,.069,.069,.022,0,0,.78)
    },animate:t=>[0,.156+.125*sin(2*t),0,0,.33*cos(t*3),.12*sin(2*t)]
  },
  orrery:{
    height:.99,grip:.184,
    build({box,ball}){
      box(ink,0,0,0,.405,.071,.19)
      box(ink,0,.165,0,.029,.33,.041)
      ball(gold,0,.34,0,.128,.128,.103)
    },
    detail({rod,ball}){
      rod(cream,new V(),new V(.286,0,0),.012)
      ball(blue,.286,0,0,.082,.082,.072)
      ball(green,.267,.023,-.053,.052,.044,.028)
      ball(cream,.379,.078,0,.035,.035,.035)
    },animate:t=>[0,.34,-.098,0,0,t*2]
  },
  midway:{
    height:.94,build(kit){
      tray(kit)
      for(const s of sides)kit.box(red,.098*s,.214,0,.041,.44,.051,0,0,.47*s)
    },
    detail({box,ball}){
      for(let i=0;i<8;i++){
        const a=i*PI/4
        box(cream,.146*cos(a),.146*sin(a),0,.292,.024,.027,0,0,a)
        ball([red,gold,blue,green][i%4],.29*cos(a),.29*sin(a),0,.073,.073,.06)
      }
      ball(gold,0,0,-.021,.067,.067,.054)
    },animate:t=>[0,.411,-.07,0,0,t*1.6]
  },
  forecast:{
    grip:.24,height:1.04,roll:.028,
    build({box,ball}){
      box(blue,0,0,0,.478,.29,.069)
      for(let i=-2;i<=2;i++)ball(cream,.084*i,.096,-.03,.099,.149-.031*Math.abs(i),.064)
      for(let i=-2;i<=2;i++)box(cream,i*.083,-.078,-.041,.014,.078,.018,0,0,-.39)
    },
    detail({ball,box}){
      ball(gold,0,0,0,.132,.132,.045)
      for(let j=0;j<8;j++)box(orange,.167*cos(j*PI/4),.167*sin(j*PI/4),0,.065,.028,.03,0,0,j*PI/4)
    },animate:t=>[.102*cos(t*2),.244+.185*sin(t*2),.054,0,0,t]
  },
  gallop:{
    grip:.065,lift:.112,roll:.21,
    build({box}){box(oak,0,0,0,.059,1.05,.062)},
    detail({ball,box}){
      ball(oak,0,.039,0,.116,.222,.098,0,0,-.27)
      ball(oak,.126,.172,0,.231,.107,.099,0,0,-.46)
      for(const s of sides){
        box(oak,.052,.301,s*.053,.052,.128,.039,0,0,-.19)
        ball(ink,.136,.208,s*.091,.02,.021,.016)
      }
      for(let j=0;j<6;j++)ball(ink,-.115+j*.024,.037*j,0,.068,.058,.079)
      box(red,.224,.128,0,.05,.219,.209,0,0,-.46)
    },animate:t=>[0,.461,0,0,0,.29*sin(5*t)]
  },
  regatta:{
    height:.968,grip:.254,roll:.18,delay:1.04,
    build({box,loft}){
      loft(red,[[-.098,.213,.063],[.047,.333,.097],[.072,.336,.1]],12)
      box(cream,0,.026,-.096,.478,.032,.019)
      box(oak,0,.345,0,.024,.607,.029)
    },
    detail({box}){
      for(let j=0;j<10;j++){
        const w=.026*(10-j)
        box(j===2?blue:cream,w/2,.048*j,0,w,.05,.024)
        box(gold,-w*.37,.037*j,0,w*.71,.04,.021)
      }
      box(red,.076,.522,0,.148,.073,.02)
    },animate:t=>[0,.108,0,0,.84*sin(t*3),0]
  },
  studio:{
    grip:.217,height:.98,roll:.153,
    build({box}){
      box(orange,0,0,0,.442,.071,.32)
      box(orange,0,.295,.144,.44,.202,.04)
      for(const s of sides){
        box(oak,s*.181,.135,.138,.047,.269,.048)
        for(const z of [-.125,.125])box(oak,s*.181,-.156,z,.048,.3,.05,0,0,s*.14)
      }
    },
    detail(kit){
      const {ball,rod}=kit
      ball(ink,0,0,0,.131,.114,.092)
      for(const s of sides)rod(ink,new V(s*.077,.057,0),new V(s*.101,.177,0),.052,0)
      for(const s of sides)ball(gold,s*.052,.018,-.083,.022,.015,.013)
      ball(cream,0,-.013,-.092,.014,.011,.01)
    },animate:t=>[0,.14,-.03,0,.91*sin(2*t),.17*sin(4*t)]
  },
  reeds:{
    height:.962,grip:.212,
    build({box,ball,rod}){
      box(blue,0,0,0,.46,.081,.22)
      for(const s of sides){
        rod(green,new V(s*.18,0,0),new V(s*.265,.377,0),.012)
        ball(oak,s*.265,.382,0,.032,.112,.032,0,0,-s*.2)
      }
      ball(cream,0,.142,0,.178,.12,.1)
      ball(ink,-.052,.141,-.068,.139,.065,.037)
    },
    detail({rod,ball}){
      rod(cream,new V(),new V(0,.255,0),.047)
      ball(cream,.026,.267,0,.083,.073,.068)
      ball(ink,.061,.282,-.058,.014,.014,.013)
      rod(orange,new V(.091,.266,0),new V(.269,.266,0),.037,0)
    },animate:t=>[.076,.206,-.023,0,0,-1.22*Math.max(0,sin(2.5*t))**4]
  },
  cello:{
    grip:.172,height:1.04,roll:.085,
    build({ball,box}){
      ball(oak,0,-.139,0,.228,.222,.098)
      ball(oak,0,.133,0,.171,.172,.093)
      box(ink,0,.326,0,.071,.574,.069)
      ball(oak,0,.626,0,.069,.073,.06)
      box(ink,0,-.223,-.09,.082,.141,.032)
      for(let i=-1;i<=1;i++)box(cream,i*.022,.142,-.106,.006,.688,.006)
      for(const s of sides)box(ink,s*.119,-.062,-.083,.019,.136,.021,0,0,s*.28)
    },
    detail({box}){
      box(ink,0,0,0,.662,.028,.027)
      box(cream,0,-.033,0,.604,.015,.019)
      box(gold,.284,-.014,0,.061,.069,.043)
    },animate:t=>[.158*sin(4*t),.048,-.13,0,0,.26]
  },
  harvest:{
    height:.984,grip:.208,delay:1.57,
    build({box,ball}){
      box(oak,0,0,0,.439,.214,.253)
      for(const y of [-.074,.074])box(gold,0,y,-.132,.444,.026,.015)
      for(const s of sides)ball(red,s*.151,.144,0,.066,.062,.067)
    },
    detail({rod,ball}){
      rod(orange,new V(0,-.21,0),new V(0,.179,0),.016,.112)
      ball(orange,0,.176,0,.112,.048,.109)
      for(let j=-1;j<=1;j++)ball(green,j*.078,.293,0,.052,.148,.06,0,0,-j*.6)
    },animate:t=>[0,.192+.128*sin(t*2),0,0,0,.27*cos(t*4)]
  },
  yarn:{
    grip:.192,height:1.12,
    build({box,ball}){
      for(let j=0;j<8;j++)box(j%2?red:cream,0,-.053*j,0,.348,.054,.054)
      for(let j=-3;j<=3;j++)box(cream,j*.05,-.444,0,.022,.113,.025)
      box(oak,0,.04,0,.539,.027,.027)
      ball(gold,.27,.04,0,.04,.04,.04)
    },
    detail({box,ball}){
      box(oak,0,.202,0,.027,.488,.027)
      ball(gold,0,.448,0,.042,.042,.042)
    },animate:t=>[.131*cos(t*5),.05,-.038,0,0,.66*sin(t*5)]
  },
  podium:{
    height:1.22,grip:.245,lift:.134,delay:.72,
    build({box,rod}){
      box(blue,0,0,0,.531,.095,.134)
      for(const s of sides)rod(red,new V(s*.201,0,0),new V(0,-.258,0),.028)
    },
    detail({rod,box}){
      rod(gold,new V(0,-.091,-.033),new V(0,-.091,.033),.134,.134,16)
      box(cream,0,-.091,-.038,.036,.151,.012)
      box(cream,-.031,-.04,-.038,.075,.034,.012,0,0,.62)
    },animate:t=>[0,-.242,0,0,1.22*sin(t*4),.44*sin(t*3)]
  },
  dragon:{
    height:1,grip:.264,
    build({box}){
      for(const s of sides){
        box(red,s*.145,0,0,.318,.041,.301,0,0,s*.23)
        box(cream,s*.145,.039,0,.289,.052,.284,0,0,s*.23)
      }
    },
    detail(kit){
      const {ball,rod}=kit
      ball(green,0,.154,0,.087,.164,.073)
      ball(green,0,.302,0,.141,.112,.107)
      for(const s of sides){
        rod(gold,new V(s*.076,.34,0),new V(s*.116,.486,0),.05,0)
        ball(orange,s*.143,.18,0,.069,.16,.031,0,0,-s*.84)
      }
      face(kit,0,.322,-.097)
      ball(green,0,.26,-.1,.102,.056,.076)
    },animate:t=>[0,.055,0,-.63+.59*sin(2*t),.37*cos(t*2),0]
  },
  heifer:{
    height:1.048,grip:.221,
    build(kit){
      const {ball,box,rod}=kit
      ball(cream,0,.063,0,.197,.208,.119)
      for(const s of sides){
        ball(ink,.211*s,.162,0,.092,.046,.039,0,0,s*.33)
        rod(gold,new V(s*.124,.184,0),new V(s*.169,.328,0),.043,0)
      }
      ball(ink,-.086,.164,-.083,.071,.088,.034)
      for(const s of sides)ball(blue,s*.076,.096,-.115,.019,.024,.016)
      ball(0xf99596,0,-.033,-.099,.159,.093,.069)
      for(const s of sides)ball(ink,s*.063,-.029,-.163,.02,.016,.009)
      box(red,0,-.152,0,.295,.051,.157)
      ball(gold,0,-.212,-.068,.067,.067,.051)
    },
    detail({rod,ball}){
      rod(green,new V(),new V(.244,0,0),.012)
      for(let i=0;i<6;i++)ball(cream,.244+.054*cos(i*PI/3),.054*sin(i*PI/3),0,.035,.035,.02)
      ball(gold,.244,0,-.017,.035,.035,.02)
    },animate:t=>[.051,-.089,-.161,0,0,.36*sin(6*t)]
  }
} satisfies Record<string,ObjectInHand>
