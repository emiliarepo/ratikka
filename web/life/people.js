import {pi,seed,sides,transform,V} from './kit.js'
import {bicycles} from './bike.js'

const skin=[0xf1c09b,0xd99870,0xb87753,0xeab18c,0x88533e,0xffcfac,0xe4aa80,0x643e31]
const hair=[0x382a25,0x221f21,0x865337,0xe3bd79,0xb3936c,0x574236,0x37231a,0xd2c7af]
const tops=[0x25565b,0xdb7137,0x375983,0x9b3d41,0xd1ae5e,0x202838,0xf6e8d2,0xa9bbc4,
  0x64705a,0x427b86,0xe8a499,0x484148,0x6184a0,0x852f4f,0x262b34,0xebe4da]
const pants=[0x273242,0x57718b,0x343338,0x262629,0x948677,0x425265,0x585644,0x272d34]
const white=0xffffff, ink=0x252327

export function pedestrians(part) {
  const bike=bicycles(part)
  const face=part(120,({loft,ball})=>{
    loft(white,[[.005,.037,.048,-.041],[.035,.068,.084,-.014],[.102,.084,.093],[.159,.086,.096,.008],[.207,.065,.074,.008],[.22,.025,.026]])
    ball(0xf4e6d9,0,.089,-.094,.014,.025,.019)
    ball(0xb66e63,0,.055,-.095,.023,.005,.004)
    for(const s of sides){
      ball(white,s*.084,.095,.006,.014,.028,.018)
      ball(0x483939,s*.036,.113,-.085,.012,.005,.005)
      ball(0x684940,s*.036,.131,-.084,.022,.005,.005,0,-s*.35)
    }
  })
  const haircut=part(120,({loft,ball})=>{
    loft(white,[[.15,.089,.092,.008],[.194,.092,.105,.006],[.224,.073,.085,.011],[.24,.032,.046,.014]])
    ball(white,0,.128,.057,.089,.094,.056)
    ball(white,-.026,.184,-.055,.071,.03,.051,0,0,.25)
    for(const s of sides) ball(white,s*.078,.151,.002,.016,.042,.054)
  })
  const longHair=part(44,({ball})=>{
    ball(white,0,.072,.077,.102,.164,.063)
    for(const s of sides) ball(white,.082*s,.046,.02,.025,.129,.054)
  })
  const bun=part(32,({ball})=>ball(white,0,.201,.106,.062,.059,.063))
  const hat=part(120,({loft})=>{
    loft(white,[[.134,.103,.119,.01],[.174,.105,.12,.01],[.177,.098,.113,.01],[.23,.091,.098],[.27,.042,.051]])
  })
  const shades=part(40,({box,ball})=>{
    box(ink,0,.115,-.101,.15,.008,.009)
    for(const s of sides){
      ball(0x273039,s*.041,.109,-.096,.036,.023,.011,0,-s*.32)
      box(ink,s*.082,.118,-.048,.006,.008,.106)
    }
  },'paint')
  const neck=part(120,({loft})=>loft(white,[[0,.068,.067],[.137,.052,.054]]))
  const trunk=part(120,({loft})=>{
    loft(white,[[-.018,.185,.147],[.002,.185,.147],[.15,.155,.115],[.329,.189,.138,-.012],[.429,.204,.113],[.47,.172,.095],[.497,.081,.075]])
  })
  const collar=part(120,({loft})=>loft(0xd8d4cd,[[.482,.104,.088,-.007],[.502,.083,.073,-.009]]))
  const tote=part(40,({loft,rod})=>{
    loft(white,[[-.215,.06,.142],[-.194,.077,.162],[.123,.059,.151]])
    for(const s of sides) rod(white,new V(0,.1,s*.112),new V(-.078,.473,s*.039),.013)
    rod(white,new V(-.078,.473,-.039),new V(-.078,.473,.039),.013)
  })
  const stripe=part(32,({loft})=>{
    for(const y of [.242,.286,.33,.374]) {
      const w=.195+(y-.33)*.17, d=.143-Math.abs(y-.33)*.15
      loft(0x29354a,[[y,w,d,-.012],[y+.014,w+.002,d,-.012]])
    }
  })
  const coat=part(120,({loft,box,ball})=>{
    loft(white,[[-.092,.209,.167],[.006,.19,.146],[.16,.178,.14],[.335,.207,.159,-.008],[.438,.211,.13],[.486,.143,.098]])
    ball(0xdfdcd8,0,.421,.108,.174,.079,.095)
    box(0xc0bfbb,0,.25,-.162,.009,.232,.014)
    for(const s of sides) box(0xaaa7a4,s*.119,.074,-.112,.014,.131,.015,0,-s*.55,s*.42)
  })
  const scarf=part(120,({ball})=>ball(white,0,.489,-.008,.134,.078,.126))
  const pack=part(56,({loft,rod,box})=>{
    loft(white,[[.026,.101,.063,.17],[.055,.143,.089,.17],[.331,.14,.075,.174],[.398,.09,.045,.165]])
    box(0xae9e87,0,.164,.261,.172,.014,.012)
    box(0xe5cc97,0,.291,.248,.055,.037,.009)
    for(const s of sides) {
      rod(ink,new V(s*.13,.43,.144),new V(s*.127,.456,-.075),.021)
      rod(ink,new V(s*.127,.456,-.075),new V(s*.138,.25,-.089),.021)
      rod(ink,new V(s*.138,.25,-.089),new V(s*.133,.144,.109),.021)
    }
  })
  const hips=part(120,({ball})=>ball(white,0,0,.009,.159,.099,.115))
  const thigh=part(240,({loft})=>loft(white,[[-.491,.053,.056],[-.443,.073,.078],[-.25,.081,.089],[-.106,.087,.102],[-.016,.077,.081],[.022,.052,.059]]))
  const shin=part(240,({loft})=>loft(white,[[-.421,.065,.066],[-.389,.068,.069],[-.17,.071,.077,.016],[0,.068,.074],[.046,.048,.045]]))
  const shoe=part(240,({loft,box})=>{
    loft(white,[[-.089,.055,.139,-.047],[-.059,.061,.142,-.047],[-.035,.061,.129,-.04],[.012,.054,.072,.009]])
    for(let i=0;i<3;i++) box(0xbeb9b1,0,-.013-i*.009,-.058-i*.017,.066,.007,.008)
  })
  const shorts=part(72,({loft})=>loft(white,[[-.399,.095,.098],[-.15,.095,.112],[-.025,.083,.086],[.012,.045,.052]]))
  const sole=part(240,({loft})=>loft(0xe5e2d9,[[-.09,.056,.139,-.047],[-.07,.062,.145,-.047]]))
  const sleeve=part(240,({loft})=>loft(white,[[-.33,.056,.061],[-.15,.068,.07],[-.02,.08,.079],[.035,.067,.067],[.062,.037,.046]]))
  const arm=part(240,({loft})=>loft(white,[[-.305,.037,.039],[-.218,.044,.047],[-.035,.054,.055],[.022,.042,.041]]))
  const hand=part(240,({ball})=>{
    ball(white,0,-.051,0,.033,.078,.046)
    ball(white,0,-.033,-.039,.02,.041,.018,-.43)
  })
  const phone=part(32,({box})=>box(ink,0,.033,0,.073,.139,.012))
  const helmet=part(24,({ball,box})=>{
    ball(white,0,.201,0,.111,.084,.146)
    for(const s of sides) box(ink,s*.044,.273,0,.016,.009,.093)
  })

  return ({id,x,y,z,yaw,speed,pose},time,season,distance)=>{
    const a=seed(id+117), b=seed(id+533), phase=a%71
    const cycling=pose==='cycle', sitting=pose==='sit', walking=pose==='walk'
    const cold=season==='winter', jacket=cold||(!cycling&&season!=='summer'&&(b%4!==0))
    const h=cycling?1:.929+(a%154)*.001, width=.91+(b%27)*.01
    const base=transform(null,x,y,z,0,yaw,0,h,h,h)
    const gait=distance*(cycling?-2.1:4.48)+phase
    const stride=walking?Math.min(1,speed*.73):0
    const sway=Math.sin(time*1.52+phase), swing=Math.sin(gait)*stride
    const hipY=cycling?.959:sitting?.45/h+.108:.965-.065*swing*swing
    const hipZ=cycling?.17:0
    const pelvis=transform(base,.006*sway*(cycling?0:1),hipY,hipZ)
    const torso=transform(pelvis,0,0,0,cycling?-.42:sitting?-.13:-.04-.04*stride+.017*sway,.092*swing,.018*sway,width,1,1)
    const texting=!walking&&!cycling&&b%3===1
    const head=transform(torso,0,.528,-.032,cycling?.32:texting?-.32:.044*Math.cos(time+phase),.22*Math.sin(time*.74+phase),0,1/width,1,1)
    const complexion=skin[(a>>>9)%8], locks=hair[(b>>>14)%8], shirt=tops[(a>>>17)%16], jeans=pants[(b>>>6)%8]
    const striped=!jacket&&b%5===0, cloth=striped?0xf9eedc:shirt
    neck(torso,complexion,0,.423,-.009)
    face(head,complexion)
    haircut(head,locks,0,0,0,0,0,0,1,cold||cycling?.86:1,1)
    if(b%4===0) longHair(head,locks)
    if(b%4===1&&!cycling&&!cold) bun(head,locks)
    if(cycling) helmet(head,tops[b%16])
    else if(cold) hat(head,tops[(b>>>3)%16])
    if(!cold&&a%5===1) shades(head)
    hips(pelvis,jeans,0,0,0,0,0,0,width)
    if(jacket) coat(torso,cloth)
    else {trunk(torso,cloth);collar(torso,cloth)}
    if(striped) stripe(torso)
    if(cold) scarf(torso,tops[(a>>>5)%16])
    if(!sitting&&(cycling||a%3===0)) pack(torso,pants[(a>>>3)%8])
    else if(!sitting&&b%3===2) tote(torso,0xcdab7b,.242,0,.103,-.129)
    if(cycling) bike(base,tops[(b>>>4)%16],gait)
    for(const s of sides) {
      const step=s*swing
      const lift=stride*Math.max(0,-s*Math.cos(gait))
      const footZ=cycling?.032+s*.165*Math.cos(gait)+.078:sitting?-.51:.024*(s-1)+step*.324
      const footY=.09+(cycling?.314-s*.165*Math.sin(gait):lift*.116)
      const dy=hipY-footY, dz=hipZ-footZ
      const bend=Math.acos(Math.min(1,Math.hypot(dy,dz)/.88))
      const angle=Math.atan2(dz,dy)
      const leg=transform(base,s*.092,hipY,hipZ,angle+bend)
      const bare=season==='summer'&&a%4===2
      if(bare) shorts(leg,jeans)
      thigh(leg,bare?complexion:jeans,0,0,0,0,0,0,bare?.77:1,1,bare?.81:1)
      shin(leg,bare?complexion:jeans,0,-.44,0,-2*bend,0,0,bare?.74:1,1,bare?.76:1)
      const boot=transform(base,s*.092,footY,footZ,-.21*lift,-.086*s)
      shoe(boot,b%3?ink:0xf7f0e2)
      sole(boot)
      const check=texting&&s===1
      const upper=cycling?.36:check?.3:sitting?.37:-.13+.36*step+.043*sway
      const elbow=cycling?1.69:check?1.82+.07*sway:sitting?.87:.24+.12*stride+.043*sway
      const shoulder=transform(torso,s*.193,.401,0,upper,0,s*(cycling?.164:.088),1/width,1,1)
      sleeve(shoulder,cloth,0,0,0,0,0,0,1,jacket?1:.59,1)
      if(!jacket) arm(shoulder,complexion,0,-.032,0)
      const fore=transform(shoulder,0,-.31,0,elbow,check?.43:0,-s*.1)
      arm(fore,jacket?cloth:complexion,0,0,0,0,0,0,jacket?1.2:.88,.9,jacket?1.2:.88)
      hand(fore,cold?ink:complexion,0,-.267,0)
      if(check) phone(fore,undefined,-.018,-.329,-.025,-2.36)
    }
  }
}
