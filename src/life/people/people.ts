import type {Instance,Part,Row} from './kit.js'
import type {StreetPerson} from './index.js'
import type {Position} from '../../vehicles/saloon/index.js'
import {headphones,studentCap} from './headwear.js'
import {wardrobe,costumesEnabled} from './costumes.js'
import {reach,footRise,shoulder as shoulderOffset} from '../walkers/pose.js'
import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {seed,sides,transform,V} from './kit.js'
import {bicycles} from './bike.js'
import {reachArm} from './arms.js'

const mBase=new Matrix4(),mPelvis=new Matrix4(),mTorso=new Matrix4(),mHead=new Matrix4()
const mLeg=new Matrix4(),mBoot=new Matrix4(),mShoulder=new Matrix4(),mFore=new Matrix4()

const skin=[0xf1c09b,0xd99870,0xb87753,0xeab18c,0x88533e,0xffcfac,0xe4aa80,0x643e31]
const hair=[0x382a25,0x221f21,0x865337,0xe3bd79,0xb3936c,0x574236,0x37231a,0xd2c7af]
const tops=[0x25565b,0xdb7137,0x375983,0x9b3d41,0xd1ae5e,0x202838,0xf6e8d2,0xa9bbc4,
  0x64705a,0x427b86,0xe8a499,0x484148,0x6184a0,0x852f4f,0x262b34,0xebe4da]
const pants=[0x273242,0x57718b,0x343338,0x262629,0x948677,0x425265,0x585644,0x272d34]
const white=0xffffff, ink=0x252327

// Sweep webbing over the shoulder and back under the arm. Each station
// gives the centre and the crossfall of its outer edge on the shirt.
function strap(side:number){
  const path:readonly (readonly [number,number,number,number,number])[]=[
    [.082,.337,.182,0,0],[.102,.392,.119,-.006,-.009],
    [.114,.455,.091,-.008,-.009],[.117,.486,.044,-.007,-.004],
    [.118,.491,-.024,-.007,.002],[.117,.469,-.083,-.006,.009],
    [.111,.415,-.111,0,.009],[.109,.332,-.138,0,.01],
    [.123,.262,-.109,0,.014],[.158,.205,-.054,-.017,.006],
    [.174,.177,.008,-.018,0],[.154,.147,.079,-.018,0],
    [.101,.107,.166,-.017,0]
  ]
  const vertices:number[]=[],indices:number[]=[]
  for(const [x,y,z,dy,dz] of path){
    const j=vertices.length/3
    for(const k of sides)vertices.push(side*(x+k*(j<18?.019:.009)),y+k*dy,z+k*dz)
    if(j)indices.push(j-2,j-1,j,j,j-1,j+1)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geo.setIndex(side<0?indices.reverse():indices)
  geo.computeVertexNormals()
  return geo
}

// Few scenes need these, so build them on first use.
function inspection(part:Part){
  const vest=part(4,({loft})=>{
    const ring=(y:number,w:number,d:number,z=0):Row=>[y,w+.014,d+.014,z]
    loft(0xe3ee2c,[ring(-.03,.198,.153),ring(.006,.19,.146),ring(.16,.178,.14),ring(.335,.207,.159,-.008),ring(.438,.205,.128),ring(.482,.14,.096)])
    for(const y of [.05,.2])loft(0xd9dedf,[ring(y,.197,.151),ring(y+.05,.193,.15)])
  })
  const fine=part(2,({box})=>{
    box(0xfffdf2,0,0,0,.108,.142,.003)
    box(0xb5352c,0,.055,-.002,.088,.014,.002)
    for(let i=0;i<4;i++)box(0x5b6063,-.008*(i%2),.026-i*.02,-.002,.078-.012*(i%2),.005,.002)
  })
  return {vest,fine}
}

function sauna(part:Part){
  const gown=part(1,({loft,box})=>{
    loft(white,[[-.5,.25,.23],[-.3,.225,.2],[-.05,.2,.165],[.06,.19,.15]],14)
    box(0xd9d2c4,0,.05,-.165,.05,.03,.02)
    for(const s of sides)box(0xd9d2c4,s*.03,-.06,-.19,.022,.17,.012,.12,0,s*.12)
  })
  // A towel wound round wet hair.
  const towel=part(1,({ball,loft})=>{
    loft(0xf3efe6,[[.13,.105,.121,.01],[.18,.118,.132,.012],[.235,.1,.112,.02],[.275,.05,.06,.03]])
    ball(0xe4ddcf,.02,.262,.02,.075,.05,.085,.2,.5,.3)
  })
  return {gown,towel}
}

export function pedestrians(part:Part) {
  const headwear:Partial<Record<'cap'|'headphones',Instance>>={}
  let bath:ReturnType<typeof sauna>|undefined
  let suits:ReturnType<typeof wardrobe>|undefined
  let papers:ReturnType<typeof inspection>|undefined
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
  const neck=part(120,({loft})=>loft(white,[[0,.074,.067],[.085,.054,.052,-.007],[.165,.049,.048,-.019]]))
  const trunk=part(120,({loft})=>{
    loft(white,[[-.018,.185,.147],[.002,.185,.147],[.15,.155,.115],[.329,.189,.138,-.012],[.426,.217,.117],[.465,.171,.098],[.495,.078,.073]])
  })
  const collar=part(120,({loft})=>loft(0xd8d4cd,[[.483,.117,.086],[.498,.087,.079],[.504,.078,.075]]))
  const tote=part(40,({loft,rod})=>{
    loft(white,[[-.215,.06,.142],[-.194,.077,.162],[.123,.059,.151]])
    for(const s of sides) rod(white,new V(0,.1,s*.112),new V(-.078,.473,s*.039),.013)
    rod(white,new V(-.078,.473,-.039),new V(-.078,.473,.039),.013)
  })
  const stripe=part(32,({loft})=>{
    for(const y of [.242,.286,.33,.374]) {
      // Match the two conical panels on either side of the chest seam.
      const ring=(h:number):Row=>h<.329
        ?[h,.193+(h-.329)*.19,.142+(h-.329)*.128,-.012*(h-.15)/.179]
        :[h,.193+(h-.329)*.289,.142-(h-.329)*.216,-.012*(.426-h)/.097]
      loft(0x29354a,[ring(y),ring(y+.014)])
    }
  })
  const coat=part(120,({loft,box,ball})=>{
    loft(white,[[-.092,.209,.167],[.006,.19,.146],[.16,.178,.14],[.335,.207,.159,-.008],[.438,.211,.13],[.486,.143,.098]])
    ball(0xdfdcd8,0,.421,.108,.174,.079,.095)
    box(0xc0bfbb,0,.25,-.162,.009,.232,.014)
    for(const s of sides) box(0xaaa7a4,s*.119,.074,-.112,.014,.131,.015,0,-s*.55,s*.42)
  })
  const scarf=part(120,({ball})=>ball(white,0,.489,-.008,.134,.078,.126))
  const pack=part(56,({loft,add,box})=>{
    loft(white,[[.026,.101,.063,.17],[.055,.143,.089,.17],[.315,.14,.083,.174],[.398,.09,.055,.165]])
    loft(0xd2d0ca,[[.064,.095,.047,.224],[.086,.117,.058,.221],[.184,.114,.052,.218],[.204,.094,.035,.22]])
    box(0xe5cc97,0,.287,.258,.049,.033,.007)
    for(const side of sides)add(strap(side),0xaba9a4)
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
  const sleeve=part(240,({loft})=>loft(white,[[-.329,.058,.063],[-.308,.061,.064],[-.138,.069,.074],[-.024,.079,.086],[.033,.068,.075],[.067,.033,.043]],10))
  const arm=part(240,({loft})=>loft(white,[[-.305,.032,.034],[-.218,.038,.042],[-.079,.054,.055],[-.018,.052,.054],[.023,.043,.045],[.041,.025,.026]],9))
  const hand=part(240,({ball})=>{
    ball(white,0,-.051,0,.033,.078,.046)
    ball(white,0,-.033,-.039,.02,.041,.018,-.43)
  })
  const phone=part(32,({box})=>box(ink,0,.033,0,.073,.139,.012))
  const helmet=part(24,({ball,box})=>{
    ball(white,0,.201,0,.111,.084,.146)
    for(const s of sides) box(ink,s*.044,.273,0,.016,.009,.093)
  })

  return ({id,x,y,z,yaw,speed,pose,hand:rail=0,grip=0,sill,aboard,footing,officer,checking,fined,robe,wears,hands,look,bow=0}:StreetPerson,time:number,season:string,distance:number,eye?:Position|null)=>{
    const a=seed(id+117), b=seed(id+533), phase=a%71
    const cycling=pose==='cycle', sitting=pose==='sit', walking=pose==='walk'
    const dress=costumesEnabled()&&!officer&&!robe&&!wears&&!cycling&&eye!==null&&
      (!eye||(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2<32**2)
    const compact=sitting||aboard||!!sill||!!grip
    const cold=season==='winter', jacket=cold||officer||dress&&a%3===0||(!cycling&&season!=='summer'&&(b%4!==0))
    const h=cycling?1:.929+(a%154)*.001, width=.91+(b%27)*.01
    const seatedSuit=dress&&sitting
    const fit=seatedSuit?.81:1
    const base=transform(null,x,y,z,0,yaw,0,h*fit,h,h,mBase)
    const gait=footing?.phase??(distance*(cycling?-2.1:4.48)+phase)
    const run=footing?.run??0
    const stride=footing?.effort??(walking?Math.min(1,speed):0)
    const bias=a%2?1:-1
    const sway=Math.sin(time*(1.14+.09*(a%6))+phase), swing=Math.sin(gait)*stride
    const rest=!cycling&&!sitting&&!walking
    const shift=rest?bias*(.022+.006*sway):.017*stride*Math.cos(gait)
    // Keep both ankles within reach when one shoe is on the lower tread.
    const shoeTarget=(side:number)=>{
      const lift=stride*Math.max(0,-side*Math.cos(gait))
      const z=Math.asin(.965*side*swing)/(4.48-1.17*run)*(1+.32*lift)
      const y=.09+lift*(.116+.115*run)+(footing?.rise(h*side*.092,h*z)??0)/h
      return {y,z,reach:y+Math.sqrt(.88**2-z*z)}
    }
    const feet=footing?[shoeTarget(-1),shoeTarget(1)]:null
    const bounce=.013*stride*(1+.75*run)*Math.cos(2*gait)
    const hipY=cycling?.959:sitting?.45/h+.108:
      Math.min(.961-.052*swing*swing+bounce,feet?Math.min(feet[0].reach,feet[1].reach):1)
    const hipZ=cycling?.17:0
    const pelvis=transform(base,shift,hipY,hipZ,0,0,0,1,1,1,mPelvis)
    const torso=transform(pelvis,0,0,0,(cycling?-.42:sitting?-.13:-.04-.045*stride-.15*run+.017*sway)-bow,.135*swing+(rest?.11*bias:0),.014*sway-shift*1.2,width,1,1,mTorso)
    const texting=!hands&&!look&&!dress&&!grip&&!walking&&!cycling&&(officer?!!checking:b%3===1)
    const glance=Math.tanh(2.2*Math.sin(time*(.39+.05*(b%5))+phase))
    const head=transform(torso,0,.522,-.036,look?look[1]:cycling?.32:texting?-.39:.054*Math.cos(time+phase),
      look?look[0]:texting?-.18:(rest?.41:.16)*glance,.043*sway,1/width,1,1,mHead)
    const suit=dress?(suits??=wardrobe(part)).draw(a,b,head,pelvis,compact,sitting,sway,swing):null
    const full=suit?.full ? suit : null
    const complexion=skin[(a>>>9)%8], locks=hair[(b>>>14)%8], shirt=officer?0x1f2937:robe?0xe6aebb:tops[(a>>>17)%16], jeans=full?full.fur:officer?0x20242c:pants[(b>>>6)%8]
    const striped=!full&&!jacket&&b%5===0, cloth=full?full.fur:striped?0xf9eedc:shirt
    neck(torso,suit?suit.fur:complexion,0,.423,-.009)
    if(!suit){
      face(head,complexion)
      haircut(head,locks,0,0,0,0,0,0,1,cold||cycling||officer||robe||wears==='cap'?.86:1,1)
      if(b%4===0) longHair(head,locks)
      if(b%4===1&&!cycling&&!cold) bun(head,locks)
      if(cycling) helmet(head,tops[b%16])
      else if(robe)(bath??=sauna(part)).towel(head)
      else if(wears==='cap')(headwear.cap??=part(6,kit=>studentCap(kit,.165)))(head)
      else if(cold||officer) hat(head,officer?0x18202c:tops[(b>>>3)%16])
      if(wears==='headphones')(headwear.headphones??=part(2,headphones))(head)
      if(!cold&&!officer&&a%5===1) shades(head)
    }
    hips(pelvis,jeans,0,0,0,0,0,0,width)
    if(full){
      suits?.body(torso,cloth)
      suits?.bib(torso)
      if(full.spotted)suits?.spots(torso,full.trim)
    }
    else if(jacket) coat(torso,cloth)
    else {trunk(torso,cloth);collar(torso,cloth)}
    if(striped) stripe(torso)
    if(officer||fined){
      papers??=inspection(part)
      if(officer)papers.vest(torso)
      if(fined)papers.fine(head,undefined,.012,.128,-.122,.1,0,.13)
    }
    if(robe)(bath??=sauna(part)).gown(pelvis,0xe6aebb,0,0,0,0,0,0,width)
    if((cold||suit&&a%3===0)&&!full&&!officer&&!robe) scarf(torso,tops[(a>>>5)%16])
    if(!full&&!sitting&&!officer&&!robe&&(cycling||a%3===0)) pack(torso,pants[(a>>>3)%8],0,0,0,0,0,0,jacket?1.046:1,1,jacket?1.16:1)
    else if(!full&&!sitting&&!officer&&!robe&&b%3===2) tote(torso,0xcdab7b,.242,0,.103,-.129)
    if(cycling) bike(base,tops[(b>>>4)%16],gait)
    for(const s of sides) {
      const step=s*swing
      const lift=stride*Math.max(0,-s*Math.cos(gait))
      // Flatten the planted arc and round off the change of direction at toe-off.
      const targetFoot=feet?.[s<0?0:1]
      const travel=targetFoot?.z??(Math.asin(.965*step)/4.48*(1+.32*lift))
      const footZ=cycling?.11+s*.165*Math.cos(gait):sitting?-.51:
        rest?s*bias*(.039+.012*(b%5)):travel
      const footX=s*(rest?.095+.006*(b%6):.092)
      const footY=targetFoot?.y??.09+(cycling?.314-s*.165*Math.sin(gait):lift*.116)+(sill?footRise(sill,h,footX,footZ):0)
      const dy=hipY-footY, dz=hipZ-footZ
      const bend=Math.acos(Math.min(1,Math.hypot(dy,dz)/.88))
      const angle=Math.atan2(dz,dy)
      const leg=transform(base,s*.092+shift,hipY,hipZ,angle+bend,0,
        (footX-s*.092-shift)/dy,1,1,1,mLeg)
      const bare=robe||!suit&&season==='summer'&&!officer&&a%4===2
      if(bare&&!robe) shorts(leg,jeans)
      thigh(leg,bare?complexion:jeans,0,0,0,0,0,0,bare?.77:1,1,bare?.81:1)
      shin(leg,bare?complexion:jeans,0,-.44,0,-2*bend,0,0,bare?.74:1,1,bare?.76:1)
      const boot=transform(base,footX,footY,footZ,-.24*lift+.1*step*stride,-s*(rest?.14+.064*Number(s===bias):.086),0,1,1,1,mBoot)
      if(full)suits?.foot(boot,full.trim)
      else {shoe(boot,robe?0xf0a5b8:b%3?ink:0xf7f0e2);sole(boot)}
      const check=texting&&s===1
      const folded=rest&&!texting&&s===bias&&b%4<2
      const hold=s===rail?grip:0
      const relaxed=cycling?.36:check?.3:sitting?.37:folded?-.24:-.14+(.44+.28*run)*step+.048*sway+.058*s*bias
      const bendArm=cycling?1.69:check?1.82+.07*sway:sitting?.87:folded?.94+.054*sway:.27+.15*stride+.72*run+.14*stride*Math.max(0,step)+.045*sway+.056*s*bias
      // Reach the grab pole with the existing shoulder, elbow and hand.
      // Anchor a planted arm in body space so the hand stays put during sway.
      const target=hold?reach(h):null
      const upper=target?relaxed+hold*(target.upper-relaxed):relaxed
      const elbow=target?bendArm+hold*(target.elbow-bendArm):bendArm
      const goal=s<0?hands?.left:hands?.right
      if(goal)reachArm(base,torso,s,goal,h,width,mShoulder,mFore)
      const shoulder=goal?mShoulder:hold?transform(base,s*shoulderOffset/h,hipY+.414,0,upper,0,0,1,1,1,mShoulder):
        transform(torso,s*(seatedSuit?.163:.189),.414,0,upper,0,s*(cycling?.164:seatedSuit?-.035:.108),1/width,1,1,mShoulder)
      sleeve(shoulder,cloth,0,0,0,0,0,0,1,full||jacket?1:.61,1)
      if(!full&&!jacket) arm(shoulder,complexion,0,-.032,0,0,0,0,1.04,1,1.04)
      const fore=goal?mFore:transform(shoulder,0,-.31,0,elbow,hold?0:seatedSuit?s*.19:check?.43:folded?s*.53:0,hold?0:-s*(folded?.22:.1),1,1,1,mFore)
      arm(fore,full?full.fur:jacket?cloth:complexion,0,0,0,0,0,0,full?1.29:jacket?1.2:.88,.9,full?1.29:jacket?1.2:.88)
      if(full)suits?.cuff(fore,full.trim)
      if(suit)suits?.paw(fore,suit.trim,0,-.267,0,0,0,0,hold?.81:1,1,hold?.81:1)
      else hand(fore,cold&&!robe?ink:complexion,0,-.267,0)
      if(check) phone(fore,undefined,-.018,-.329,-.025,-2.36)
    }
  }
}
