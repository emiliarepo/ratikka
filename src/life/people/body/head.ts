import {blend,bones,bump,curve,ease,gazing,ink,lerp,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'
import type {Look} from './look.js'
import {comber,type Lock} from './strands.js'

/** Where the head turns, from the ground of a person who stands straight. */
export const headPivot:XYZ=[0,1.483,-.036]
const onHead:Skin=[bones.head,bones.torso,0],onEyes:Skin=[gazing.eyes,bones.head,0],onLids:Skin=[gazing.lids,bones.head,0]
/** Height of the eyes over the pivot of the head. */
export const EYES=.1135

// Height above the chin, half width, front and back, all in metres of an adult.
const skull=curve([[.241,.004,.004,.004],[.236,.026,.026,.036],[.222,.049,.053,.069],[.198,.066,.074,.093],[.168,.0735,.086,.1],[.135,.0745,.0895,.1],
  [.114,.073,.0885,.096],[.086,.071,.0895,.086],[.058,.0645,.088,.072],[.034,.055,.085,.059],[.012,.043,.081,.042],[.002,.034,.073,.034],[-.007,.024,.062,.028],[-.014,.011,.045,.022]])
const ridge=curve([[.155,0,.014],[.136,.0028,.012],[.114,.0072,.0088],[.099,.0142,.0098],[.0885,.0205,.0114],[.0835,.02,.0125],[.0775,.0128,.0128],[.0725,.0055,.0125],[.066,.0012,.012],[.06,0,.01]])

/** A direction round the head: how far to the side, and whether it is behind. */
export type Way=readonly [side:number,back:boolean]
const half:readonly (readonly Way[])[]=[
  [[0,false],[.72,false],[1,false],[0,true]],
  [[0,false],[.16,false],[.42,false],[.8,false],[1,false],[.72,true],[0,true]],
  [[0,false],[.07,false],[.14,false],[.21,false],[.29,false],[.38,false],[.46,false],[.56,false],[.68,false],[.8,false],[.9,false],[.97,false],[1,false],[.97,true],[.88,true],[.7,true],[.38,true],[0,true]]]
/** The direction at an angle from the front, for what is not tied to the points of the face. */
function towards(a:number,wide:number):Way{
  const [w,f,b]=skull(.12),c=Math.cos(a),n=Math.sin(a),back=c<-1e-6,t=Math.abs(n)/Math.max(1e-6,Math.abs(c))*(back?b:f)/(w*wide)
  return [Math.sign(n)*(t>1e4?1:t/(1+t**DEPTH)**(1/DEPTH)),back]
}
const round=(list:readonly Way[]):Way[]=>[...list,...list.slice(1,-1).reverse().map(([u,b]):Way=>[-u,b])]
const ways=half.map(round)
const rowsOf=[[.21,.15,.09,.04,-.008],
  [.226,.19,.155,.13,.114,.098,.087,.076,.058,.036,.012,-.01],
  [.232,.217,.196,.174,.154,.141,.132,.124,.114,.105,.097,.093,.089,.0835,.08,.076,.0725,.065,.057,.048,.038,.027,.02,.014,.007,.001,-.006,-.011]]
const DEPTH=2.15

/** From 1 for a child to 0 for an adult. */
const youth=(age:number)=>ease((17-age)/4)
/** The skin of the head at this height, before the size of the head. */
function surface({face,age}:Look,x:number,y:number,back:boolean,direct=false,portrait=false):XYZ{
  const [w0,f,b]=skull(y),old=ease((age-48)/34)
  // Below the cheekbone the jaw runs back to the ear before narrowing into the chin.
  const jaw=portrait?(.013-.005*youth(age))*(1-.86*ease((face.jaw-.91)/.22))*bump(y,.019,.027):0
  const w=(w0+jaw)*face.width*(y<.075?lerp(1,face.jaw,ease((.075-y)/.05)):1)*(1+.075*face.round*bump(y,.05,.032)+.05*old*bump(y,.022,.016))
  const u=direct?Math.max(-1,Math.min(1,x/w)):x,across=u*w,a=Math.abs(across)
  const depth=(1-Math.abs(u)**DEPTH)**(1/DEPTH)
  if(back)return [across,y,b*depth]
  if(portrait){
    const child=youth(age),round=face.round
    const bridge=bump(a,0,.009+.003*face.bridge)*bump(y,.105,.032)
    const tip=bump(a,0,.011)*bump(y,.082,.011)
    const wing=bump(a,.012*face.wings,.0055)*bump(y,.079,.006)
    const nose=face.nose*((.007+.004*face.bridge)*bridge+.010*tip+.006*wing)
    const socket=bump(a,.031,.019)*bump(y,EYES,.012)
    const brow=bump(a,.028,.022)*bump(y,.131,.011)
    const cheek=bump(a,.043,.023)*bump(y,.087-.008*round,.025)
    const hollow=bump(a,.048,.017)*bump(y,.052,.022)
    const lips=bump(a,0,.029)*bump(y,.054,.018)
    const chin=bump(a,0,.025)*bump(y,.019,.012)
    const relief=nose-.005*socket+(.002+.004*face.brow)*(1-.55*child)*brow+
      (.004+.008*face.cheek+.003*round)*cheek-(.003*old+.003*(1-round))*hollow+
      .005*lips+(.001+.004*face.chin)*chin
    return [across,y,-f*depth-relief]
  }
  // The wings of the nose sit higher than its tip.
  const r=ridge(y-.0045*Math.min(1,(a/.015)**2)*bump(y,.078,.012))
  const nose=y<.15&&y>.06?1.12*r[0]*face.nose*(.66*Math.exp(-((a/(r[1]*face.wings))**2))+.34*Math.exp(-((a/(1.9*r[1]*face.wings))**2)))*(1+.5*(face.bridge-.5)*bump(y,.112,.014)):0
  const push=nose+.011*face.nose*bump(a,.0135*face.wings,.007)*bump(y,.081,.0065)
    -.008*bump(a,.0315,.019)*bump(y,.1135,.013)
    +(.0028+.006*face.brow)*(1-.7*youth(age))*bump(a,.028,.024)*bump(y,.1315,.0075)
    +(.003+.01*face.cheek+.004*face.round)*bump(a,.044,.017)*bump(y,.088-.012*face.round,.023)
    -(.0045*old+.003*(1-face.round)*face.cheek)*bump(a,.045,.014)*bump(y,.054,.015)
    +.0045*bump(a,0,.027)*bump(y,.055,.013)
    -.0035*bump(a,0,.021)*bump(y,.0365,.007)
    +(.001+.0075*face.chin)*bump(a,0,.022)*bump(y,.0155,.012)
  return [across,y,-f*depth-push]
}
const outward=([x,y,z]:XYZ,t:number):XYZ=>{
  const up=(y-.115)*1.15,k=t/Math.hypot(x,up,z)
  return [x+x*k,y+up*k,z+z*k]
}

/** Long hair hides the ears. */
const earless=({hair}:Look)=>hair==='fringe'||hair==='long'||hair==='waves'||hair==='bob'

/** The middle of the lips, from the pivot of the head. */
export const mouthOf=(look:Look):XYZ=>{const [x,y,z]=surface(look,0,.0545,false,true);return [x,y,z-.002]}

export function buildHead(clay:Clay,look:Look,detail:number,spare=false,portrait=false){
  const {head:size,face}=look,skin=ink(look.skin),grey=ink(look.hairInk),locksInk=blend(grey,ink(look.hairBase),look.hairLeft)
  // Shape the lower face and the crown on the existing rings. Keep the
  // eye line fixed so the small lids still meet over the pupil.
  const length=.13*(face.chin-.5)-.16*(face.round-.54)-.54*(face.width-1)
  const full=.12*(face.round-.54)+.08*(face.jaw-1)
  const put=([x,y,z]:XYZ):XYZ=>{
    // Keep eyes at the hinge of the lids. Shorten the crown and lift the angle of the jaw.
    if(portrait){
      const jaw=ease((.092-y)/.071)
      x*=1+full*jaw
      y+=.013*ease((.057-y)/.064)+.013*ease((.06-y)/.06)*ease((z+.07)/.06)-.12*Math.max(0,y-.14)-length*Math.max(0,.091-y)
      z-=.003*jaw*face.chin
    }
    return [x*size,headPivot[1]+y*size,headPivot[2]+z*size]
  }
  const cols=ways[detail],near=detail===2,bald=look.hair==='bald',woman=look.form>.5
  // A blush shows on light skin and hardly on dark skin.
  const light=Math.min(1,skin[1]/.42),old=ease((look.age-46)/36),young=youth(look.age)
  const flush=blend(skin,ink(0xb04c42),.012+.085*light),deep=shade(skin,.76-.1*old)
  const rough=look.beard==='stubble'?.4:look.beard==='none'?woman||look.age<18?0:.12:look.beard==='moustache'?.14:.3
  // Between points this far apart a blush or a shadow would spread over half the face, like a beard.
  const soft=near?1:.3
  const tone=(x:number,y:number,back:boolean):Ink=>{
    let c=skin
    if(!back){
      c=blend(c,flush,soft*(.56*bump(Math.abs(x),.043,.03)*bump(y,.083,.029)+.5*bump(x,0,.014)*bump(y,.087,.009)))
      c=blend(c,deep,.72*bump(Math.abs(x),.0315,.017)*bump(y,.112,.014)+.12*bump(x,0,.019)*bump(y,.076,.004))
      if(rough)c=blend(c,ink(look.browInk),rough*ease((.076-y)/.02)*(1-.75*bump(x,0,.017)*bump(y,.066,.006)))
      if(old)c=shade(c,1-old*(.14*bump(Math.abs(x),.031,.012)*bump(y,.098,.005)+.16*bump(Math.abs(x),.03+(.07-y)*.35,.006)*bump(y,.066,.014)+.07*Math.abs(Math.sin(x*190+y*330))*Number(y>.02)))
    }
    if(back)return shade(c,.86)
    // Soft shadow under the brow, alae, lower lip and jaw. These remain
    // readable even in the flat light under a shelter or inside a tram.
    const a=Math.abs(x)
    const socket=bump(a,.032,.02)*bump(y,.119,.014)
    const nostril=bump(a,.01,.009)*bump(y,.076,.005)
    const cheek=bump(a,.044,.022)*bump(y,.087,.019)
    const bridge=bump(a,0,.014)*bump(y,.096,.022)
    const jaw=1-ease((y-.002)/.036),temple=ease((a-.049)/.03)
    if(portrait){
      const orbit=bump(a,.032,.021)*bump(y,.113,.019)
      const lip=bump(x,0,.019)*bump(y,.044,.004)
      const crease=bump(a,.016+(.074-y)*.4,.005)*bump(y,.062,.015)
      const warmth=cheek*.04+nostril*.12
      const cap=look.hat==='cap'||look.hat==='helmet'||look.hat==='sunhat'
      const value=1-.26*jaw-(cap?.24*ease((y-.105)/.053):.14*ease((y-.151)/.045))-.12*temple-.18*orbit-.18*lip-.23*nostril-.49*bump(a,.010*face.wings,.004)*bump(y,.076,.0028)-(.055+.16*old)*crease+.05*bridge
      return [c[0]*(value+warmth),c[1]*value,c[2]*(value-.5*warmth+.06*orbit)]
    }
    // A broad warm half-tone leads into the cooler plane below each
    // cheekbone. Keep a little red light in the shaded side of the nose.
    const hollow=bump(a,.046,.017)*bump(y,.058,.025)
    const hairline=look.hat!=='none'?.157:look.hair==='fringe'?.145:bald?.29:.181
    const awning=ease((y-hairline+.032)/.043)
    const wing=bump(a,.013,.007)*bump(y,.092,.017)
    const value=1-.3*jaw-.12*temple-.26*awning
      -soft*(.24*socket+.08*nostril+.2*bump(y,.039,.006)*bump(x,0,.021)-.07*cheek-.05*bridge+.12*hollow+.05*wing)
    const warm=soft*(cheek*.04+wing*.05+nostril*.07)
    return [c[0]*(value+warm),c[1]*value,c[2]*(value-.46*warm+.08*hollow)]
  }
  // Skin.
  const rows=rowsOf[detail].map(y=>cols.map(([u,back])=>{
    const p=surface(look,u,y,back,false,portrait)
    return clay.vertex(put(p),tone(p[0],y,back),onHead,near&&!back&&rough?.05*rough*ease((.08-y)/.02):0)
  }))
  clay.lid(rows[0],put([0,.241,.004]),bald?skin:locksInk,onHead,true)
  clay.sheet(rows,true)
  clay.lid(rows[rows.length-1],put([0,-.008,.006]),shade(skin,.7),onHead)

  // Everything on the face follows its skin.
  const on=(x:number,y:number,lift:number):XYZ=>{const p=surface(look,x,y,false,true,portrait);return [p[0],p[1],p[2]-lift]}
  const strip=(points:readonly (readonly [x:number,top:number,bottom:number])[],lift:number|((t:number)=>number),colour:Ink)=>{
    const at=(i:number)=>typeof lift==='number'?lift:lift(i/(points.length-1))
    clay.sheet([points.map(([x,t],i)=>clay.vertex(put(on(x,t,at(i))),colour,onHead)),
      points.map(([x,,b],i)=>clay.vertex(put(on(x,b,at(i)*.6)),colour,onHead))],false)
  }
  const fold=(points:readonly (readonly [x:number,top:number,bottom:number])[],above:number,below:number,colour:Ink,upper=onHead,lower=onHead)=>{
    clay.sheet([points.map(([x,t])=>clay.vertex(put(on(x,t,above)),colour,upper)),points.map(([x,,b])=>clay.vertex(put(on(x,b,below)),colour,lower))],false)
  }
  const disc=(cx:number,cy:number,w:number,h:number,n:number,lift:number,dome:number,colour:Ink,edge:Ink|((up:number)=>Ink)=colour,skin=onHead)=>{
    const p=(x:number,y:number,d:number)=>on(x,y,lift+d)
    clay.lid(Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n
      return clay.vertex(put(p(cx+w*Math.sin(a),cy+h*Math.cos(a),0)),typeof edge==='function'?edge(Math.cos(a)):edge,skin)
    }).reverse(),put(p(cx,cy,dome)),colour,skin,true)
  }
  // Hair or a cloth over the ears.
  const hidden=earless(look)||['headscarf','earflaps','towel','hood'].includes(look.hat)
  /** Short hairs on the face, denser in the middle of the band than at its edges. `slant` tilts them away from the upright. */
  const hairs=(points:readonly (readonly [x:number,top:number,bottom:number,few?:number])[],edges:readonly [number,number,number],lift:number,slant:number,colour:Ink)=>clay.of('hair',()=>
    clay.sheet([0,.5,1].map((v,j)=>points.map(([x,t,b,few=0])=>{
      const y=lerp(t,b,v)
      return clay.vertex(put(on(x,y,lift*(j===1?1:.4))),colour,onHead,(Math.abs(x)+(y-.1)*slant)*2.2+.04,Math.max(edges[j],few))
    })),false))
  if(detail)for(const side of [-1,1])clay.of('wet',()=>{
    const x=side*.0312,y=EYES,h=.0066*face.eyes*(1+.16*young),w=.0139*face.eyes,n=near?12:6
    if(look.eyesClosed){disc(x,y,w,.0013,n,.002,.001,ink(0x412e29));return}
    if(portrait)eye(side,x,y)
    else plainEye(side,x,y,w,h,n)
    // The brows of a child are thin and pale, sit high and start as high as they end.
    const lift=.0011+face.brow*.001,full=lerp((look.form>.5?.0033:.0046)+face.brow*.0012,.0021,young),k=near?8:3
    hairs(Array.from({length:k},(_,i):[number,number,number,number]=>{
      const t=i/(k-1),mid=lerp(.1292+.0066*Math.sin(Math.PI*(.04+.8*t)),.1334+.0052*Math.sin(Math.PI*(.37+.48*t)),young),thick=full*(1-.6*t*t)
      const arch=portrait?mid-.001-.002*t*t:mid
      return [side*(.0125+.0375*t),arch+thick,arch-thick,near?Math.max(.62-3*t,.9*ease((t-.72)/.28)):0]
    }).sort((a,b)=>a[0]-b[0]),near?[.6,lerp(.1*(1-face.brow),.2,young),.56]:[.3,0,.3],lift,1.1,blend(ink(look.browInk),skin,lerp(portrait?.045:.16,.5,young)))
    if(!hidden)clay.of('skin',()=>ear(side))
  })
  function plainEye(side:number,x:number,y:number,w:number,h:number,n:number){
    // The lids shade the white of the eye, which is never white.
    disc(x,y,w,h,n,.0012,.0042,ink(0xb9aea6),up=>blend(ink(0x8b6f66),ink(0x54403a),ease(up)))
    disc(x-side*.0006,y+.0004,.0061*face.eyes,h*.93,near?10:6,.0042,.0014,ink(look.iris),up=>shade(ink(look.iris),.34-.16*up),onEyes)
    if(near){
      disc(x-side*.0006,y+.0004,.0026,.0026,8,.0058,.0002,ink(0x070606),undefined,onEyes)
      disc(x+.0017,y+.0019,.0012,.001,6,.0074,0,ink(0xe8eef2))
    }
    const segs=near?11:3
    /** An arc over the eye between two heights, in shares of half an open eye. Its top is nearer to the nose. */
    const arc=(top:number,bottom:number,rise:number,fall:number,wide=w)=>Array.from({length:segs},(_,i):[number,number,number]=>{
      const t=1-2*i/(segs-1),bend=Math.sqrt(Math.max(0,1-(t*.96)**2))*(1-.13*t),tilt=.0007*t
      return [x+side*t*wide,y+h*bend*top+rise+tilt,y+h*bend*bottom+fall+tilt]
    }).sort((a,b)=>a[0]-b[0])
    // The upper lid rests on the iris. Its edge has the lashes.
    const open=lerp(lerp(.56,.86,face.lids)-.16*old,1,.85*young),lash=.0008+(look.form>.5?.0005:0)
    clay.of('skin',()=>{
      if(near){
        fold(arc(lerp(1.5,1.3,young),1.06,lerp(.0026,.0014,young),lerp(.0012,.0008,young),w*1.09),.0006,.0046,shade(blend(skin,flush,.5),lerp(.68,.94,young)))
        fold(arc(1.06,open,lerp(.0012,.0008,young),0,w*1.07),.0048,.0063,shade(blend(skin,flush,.35),lerp(.9,1,young)),onHead,onLids)
        disc(side*.0098,.0775,.0033,.0016,9,.0015,.0006,shade(skin,.16),shade(blend(skin,flush,.5),.62))
        // Below the eye the lid ends in a pale edge, and a bag hangs under it.
        fold(arc(-.8,-1.02,0,-.0003,w),.0052,.0044,shade(blend(skin,flush,.8),1.02))
        fold(arc(-1.02,-1.5,-.0003,-.0026,w*1.02),.0044,.0004,shade(blend(skin,flush,.35),lerp(.86-.13*old,.98,young)))
      }else fold(arc(1.12,open,.0022,0,w*1.07),.0012,.0063,shade(skin,.8),onHead,onLids)
    })
    if(near)clay.sheet([arc(-.74,0,0,0,w*.97).map(([u,v])=>clay.vertex(put(on(u,v,.0047)),ink(0xc9b7ae),onHead)),arc(-.86,0,0,0,w*.97).map(([u,v])=>clay.vertex(put(on(u,v,.0052)),ink(0xb08e84),onHead))],false)
    clay.of('hard',()=>fold(arc(open,open,lash*.7,-lash*.4,w*1.02),.0066,.0066,ink(0x1d1512),onLids,onLids))
    if(near){
      const long=look.form>.5?.0052:.003
      clay.of('hair',()=>clay.sheet([[0,0,.25],[-.35,1,1]].map(([up,out,few])=>arc(open,open,0,0,w*1.03).map(([u,v])=>
        clay.vertex(put(on(u+side*out*.0016*Math.sign((u-x)*side)*Math.min(1,Math.abs(u-x)/.008),v+up*long*.4,.0066+out*long)),ink(0x1a1310),onLids,u*.7,few))),false))
    }
  }
  // Continue the plane of the cheek across the boundary of the lids and lips.
  function inset(x:number,y:number,lift:number,colour:Ink,bone:Skin,fade:number,tilt:number){
    const p=on(x,y,lift),dx=.003
    const nx=(on(x+dx,y,0)[2]-on(x-dx,y,0)[2])/(2*dx)
    const ny=(on(x,y+dx,0)[2]-on(x,y-dx,0)[2])/(2*dx)
    const i=clay.vertex(put(p),blend(colour,tone(x,y,false),fade),bone)
    return clay.comb(i,[nx,lerp(tilt,ny,fade),-1])
  }
  function eye(side:number,x:number,y:number){
    const w=.014*lerp(1,face.eyes,.64),h=(.0035+.0014*face.lids-.0007*old)*(1+.12*young)
    const corner=blend(skin,flush,.8),white=blend(ink(0x918785),skin,.13)
    // The upper lid peaks towards the nose. The lower one is flatter and rises at the temple.
    const arc=(up:number,lift:number,colour:Ink,bone:Skin=onHead,offset=0)=>Array.from({length:11},(_,i)=>{
      const t=i/5-1,u=t*side,open=1-t*t,tilt=.00125*u-.00045
      const top=h*(1-.27*u),bottom=-.0035*(1+.25*u)
      const v=tilt+open*(up>0?up*top:-up*bottom)+offset
      const outside=Math.abs(offset)>.004
      const fade=outside?1:t**4
      return inset(x+t*w,y+v,(outside?-.0006:.0007)+lift*(.12+.88*open),colour,bone,fade,-up*.1)
    })
    clay.sheet([arc(1,.003,shade(white,.51)),arc(0,.004,white),arc(-1,.003,shade(white,.86))],false)
    const iris=x-side*.0009
    disc(iris,y,.0059,.0052,12,.0045,.0009,shade(ink(look.iris),.55),up=>shade(ink(look.iris),.32-.16*up),onEyes)
    disc(iris,y,.003,.003,8,.0056,.0001,ink(0x100d0b),undefined,onEyes)
    disc(iris+.0017,y+.0011,.00085,.00075,6,.006,0,ink(0xb9c6cd),undefined,onEyes)
    clay.of('skin',()=>{
      clay.sheet([arc(1,.0002,shade(skin,.89),onHead,.006),arc(1,.002,shade(corner,.75),onHead,.0034),
        arc(1,.0063,shade(corner,.92),onLids)],false)
      clay.sheet([arc(-1,.006,shade(corner,.81)),arc(-1,.0035,skin,onHead,-.0017),
        arc(-1,0,shade(skin,.92),onHead,-.0055)],false)
    })
    const lash=shade(blend(ink(look.browInk),skin,.07),.19)
    clay.of('hard',()=>clay.sheet([arc(1,.0067,lash,onLids,.0008),arc(1,.0067,lash,onLids,-.00045)],false))
  }
  function ear(side:number){
    const n=near?16:5,at=skullSide(.104),warm=blend(skin,flush,.75)
    // From the head outwards, over the rolled rim, down into the groove, over the inner ridge and into the hollow.
    const lobe=(k:number,low:number,high:number,colour:Ink,thin:number)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,c=Math.cos(a),q=Math.sin(a),open=ease((q+1.1)/1.5)*ease((c+1.15)/.8)
      return clay.vertex(put([side*(at+lerp(low,high,open)),.103+k*(.0325-.0015*q)*c,.007+k*(.0165+.0045*c)*q+.005*c]),colour,onHead,0,thin)
    })
    const rings=near?[lobe(.82,-.008,-.004,shade(skin,.6),.3),lobe(1,.003,.0135,warm,.9),lobe(.93,.006,.0175,warm,.9),lobe(.8,.0045,.0095,shade(warm,.7),.8),lobe(.62,.0035,.0125,warm,.6),lobe(.38,.0005,.0025,shade(warm,.55),.2)]:
      [lobe(.86,-.008,-.008,shade(skin,.8),0),lobe(1,.007,.009,warm,0),lobe(.72,.0145,.0145,warm,0)]
    if(side<0)rings.forEach(ring=>ring.reverse())
    clay.sheet(rings,true)
    clay.lid(rings[rings.length-1],put([side*(at-.002),.1,.004]),shade(skin,.3),onHead)
  }
  function skullSide(y:number){return Math.abs(surface(look,1,y,false)[0])}

  // Mouth.
  if(detail){
    const w=(portrait?.0275:.0225)*face.mouth*(1+.07*face.smile),n=near?9:5,full=face.lips*(1-.3*old)
    // Lips are a little redder than light skin and a little browner than dark skin.
    const red=blend(blend(shade(skin,.74),ink(0x8a5248),.25),blend(skin,ink(look.form>.5?0xb0504a:0xa05a50),look.form>.5?.5:.36),light)
    const row=(y:number,lift:number,colour:Ink)=>Array.from({length:n},(_,i)=>{
      const u=2*i/(n-1)-1,open=Math.sqrt(Math.max(0,1-u*u)),dip=near?.0011*bump(u,0,.16):0
      const h=(y-.0545)*open*full*(y>.055?face.upper:1)+(y>.056?-dip:0)
      if(portrait){
        const line=.0545+(.0028+.0016*face.smile)*u*u+.00035*bump(Math.abs(u),.28,.2)
        const edge=ease((Math.abs(u)-.55)/.45)
        const seam=y>.054&&y<.056
        const hue=seam?shade(red,.44):y>.056?shade(red,.81):shade(red,.96)
        const mix=seam?.65*edge:.12+.88*Math.max(edge,ease(Math.abs(y-.0545)/.007))
        return inset(u*w,line+h,.0005+lift*open*.45-.001*mix,hue,onHead,mix,y>.055?-.15:.07)
      }
      return clay.vertex(put(on(u*w,.0545+h+(.0004+.0034*face.smile)*u*u,.0008+lift*open)),colour,onHead)
    })
    clay.sheet([row(.0605,.0014,blend(skin,red,.3)),row(.0586,.0029,blend(skin,red,.8)),row(lerp(.0552,.0546,face.parted),lerp(.0013,.0002,face.parted),shade(red,lerp(.34,.16,face.parted))),
      row(.0514-.001*face.parted,.0038,shade(red,1.08)),row(.0486,.0034,blend(red,skin,.25)),row(.0466,.0009,shade(blend(skin,red,.15),.88))],false)
  }
  // Lines of age: beside the mouth and across the forehead.
  if(near&&old>.12){
    const line=shade(skin,1-.3*old)
    for(const side of [-1,1])fold([[side*.0195,.0775,.0757],[side*.026,.068,.0662],[side*.0305,.055,.0538]].map(([x,t,b]):[number,number,number]=>[x,t,b]).sort((a,b)=>a[0]-b[0]),.0009,.0009,line)
    if(old>.3)for(const [k,y] of [.149,.1575,.1665].entries())clay.sheet([1,0,-1].map(v=>Array.from({length:11},(_,i)=>{
      // The skin around it runs into the line.
      const u=i/5-1,x=u*(.033-.004*k),at=y-x*x*2.4+.0007*Math.sin(x*130+k*2+look.age)+v*.0021
      return clay.vertex(put(on(x,at,v?.0002:.001)),shade(tone(x,at,false),v?1:1-.26*old*(1-u*u)),onHead)
    })),false)
  }
  if(look.beard!=='none'&&look.beard!=='stubble'&&detail)clay.of('hair',beard)
  function beard(){
    const full=look.beard==='full',colour=blend(ink(look.browInk),locksInk,.45),n=near?15:7
    hairs(Array.from({length:near?9:3},(_,i):[number,number,number,number]=>{
      const u=2*i/((near?9:3)-1)-1
      return [u*.029,.0725-.01*u*u,.0605-.012*u*u,.8*ease((Math.abs(u)-.6)/.4)]
    }),[.7,.05,.5],full?.0042:.0026,.35,colour)
    if(look.beard==='moustache')return
    // Side to side under the mouth, up to the ears. It thins out over the cheeks and hangs in tips below.
    const thick=full?.015:.0045,rows=near?[1,.84,.66,.45,.22,0]:[1,.5,0]
    clay.sheet(rows.map(v=>Array.from({length:n},(_,i)=>{
      const u=(2*i/(n-1)-1)*.985,a=Math.abs(u)
      const top=a>.42?lerp(.046,.106,ease((a-.42)/.53)**1.25):.0415-.004*bump(u,0,.2)
      const bottom=full?-.036:-.011,y=lerp(bottom,top,v),edge=Math.sin(Math.PI*Math.min(.97,Math.max(.04,1-v)))**.6
      const p=surface(look,u*.99,Math.max(y,-.01),false,false,portrait),t=(near?.0024:.005)*(1-.5*a**8)+(v===1?0:thick*(.15+.85*Math.min(edge,ease((1-v)/.7)))*(1-.9*a*a))
      const q=outward(p,t),hang=Math.min(0,y+.01)
      return clay.vertex(put([q[0]*(1+hang*4),q[1]+hang,q[2]-t*.4-hang*.15]),shade(colour,lerp(1.05,.72,ease((.02-y)/.04))),onHead,u*.09,v===1?.97:v>.8?.6:v>.6&&!full?.3:v===0?1:full?0:.22)
    })),false)
  }

  // Directions for hair and hats, evenly spread from the front round to the front.
  const many=near?32:detail?16:8,turns=Array.from({length:many},(_,i)=>{const a=i*2*Math.PI/many;return a>Math.PI+1e-6?a-2*Math.PI:a})
  const rim=turns.map(a=>towards(a,face.width))
  clay.of(look.hair==='curls'||look.hair==='afro'?'curls':'hair',hair)
  clay.of(['beanie','pompom','earflaps','beret','towel'].includes(look.hat)?'knit':look.hat==='hood'?look.top==='raincoat'?'shell':'knit':look.hat==='helmet'||look.hat==='hardhat'?'hard':'cloth',hats)
  clay.of('hard',()=>buildGlasses(clay,look,detail,put))

  /** A layer over the skull from the crown down to a hem. `lined` closes hair that hangs free, and `gather` draws the front together under the chin. */
  function shell(colour:(i:number,v:number)=>Ink,hem:(a:number,i:number)=>number,thick:(a:number,v:number,y:number,i:number)=>number,rows:number,from=.241,power=1.55,hang=.07,lined=false,gather=0,grain:(a:number,v:number)=>[across:number,gone:number]=()=>[0,0]){
    const list:number[][]=[]
    for(let j=1;j<=rows+(lined?2:1);j++){
      const inner=j>rows,v=Math.min(1,j/rows)
      list.push(rim.map((way,i)=>{
        const a=turns[i],far=Math.abs(a),low=hem(a,i)
        const y=j>rows+1?Math.max(low,.06):from-(from-low)*v**power,held=Math.max(y,hang),p=surface(look,way[0],Math.min(.239,held),way[1])
        // The nose is not part of what lies on the skull.
        const q=outward([p[0],held,way[1]?p[2]:Math.max(p[2],-.094)],inner?-.004:thick(a,v,y,i))
        const drop=held-y,behind=ease((far-1.7)/.9),before=ease((1.5-far)/.4)
        return clay.vertex(put([q[0]*(1+drop*.35)*(1-gather*ease((1.75-far)/.8)*Math.min(1,drop/.08)),q[1]-drop,q[2]+(behind*.052-before*.03)*ease(drop/.17)]),
          inner?shade(colour(i,1),.45):colour(i,v),hung(y),...grain(a,j/rows))
      }))
    }
    if(from>.24)clay.lid(list[0],put([0,.241+thick(0,0,.241,0),.006]),colour(0,.1),onHead,true)
    clay.sheet(list,true)
  }
  /** What hangs below the chin follows the shoulders more than the head. */
  function hung(y:number):Skin{return y<-.02?[bones.head,bones.torso,.75*ease((-.02-y)/.16)]:onHead}
  function tube(path:readonly XYZ[],radius:(t:number)=>number,colour:Ink){
    const n=near?8:5
    const rings=path.map((p,i)=>Array.from({length:n},(_,k)=>{
      const a=k*2*Math.PI/n,rad=radius(i/(path.length-1))
      return clay.vertex(put([p[0]+rad*Math.sin(a),p[1],p[2]-rad*Math.cos(a)]),shade(colour,.94),hung(p[1]),Math.min(k,n-k)*.012)
    }))
    clay.lid(rings[0],put([path[0][0],path[0][1]+.008,path[0][2]]),colour,hung(path[0][1]),true)
    clay.sheet(rings,true)
    const end=path[path.length-1]
    clay.lid(rings[rings.length-1],put([end[0],end[1]-.012,end[2]]),colour,hung(end[1]))
  }
  function knot(x:number,y:number,z:number,rad:number,colour:Ink){
    tube([.9,.45,-.1,-.6,-.92].map((v):XYZ=>[x,y+v*rad,z]),t=>rad*Math.sqrt(1-Math.min(.98,Math.abs(.92-1.84*t))**2),colour)
  }

  function hair(){
    const h=look.hair,covered=look.hat!=='none'
    if(bald||look.hat==='headscarf'||look.hat==='towel')return
    // Locks differ between people, and are the same for one person at every distance.
    const salt=look.hairBase%13+Math.round(face.nose*50)
    const chance=(i:number,j=0)=>{const x=Math.sin(i*127.1+j*311.7+salt*74.7)*43758.5;return 2*(x-Math.floor(x))-1}
    /** The same place of the hem at every level of detail. */
    const jagged=(i:number)=>chance(i*32/many,3)
    const long=h==='long'||h==='waves',medium=h==='bob'||h==='fringe',tight=h==='ponytail'||h==='bun'||h==='pigtails'||h==='braids'
    const free=h==='curls'||h==='afro',cropped=h==='buzz'||h==='undercut'
    const line=.181+.012*face.brow-(woman?0:ease((look.age-25)/40)*.006)
    // Where the hair divides.
    const divided=long||medium||h==='side'||tight,part=divided?[.34,-.34,.02,.5,-.5][salt%5]:9
    const parting=(a:number)=>bump(a,part,.17)
    const strand=(i:number,v:number):Ink=>{
      // It is darkest at the roots and at the nape, and grey first at the temples.
      const left=look.hairLeft===1?1:ease(look.hairLeft*1.15-.3*bump(Math.abs(turns[i]),1.3,.5))
      const c=shade(blend(grey,ink(look.hairBase),left),lerp(.7,.98,ease(v*1.8))*(1-.2*ease((Math.abs(turns[i])-2)/.8)*v))
      // Clippers leave it shorter at the sides and the neck, and the skin shows through where it ends.
      if(h==='buzz')return blend(c,skin,.1+.2*ease((Math.abs(turns[i])-.7)/.8)*v+.5*ease((v-.82)/.18))
      return h==='thinning'?blend(skin,c,ease(v*2.2)):cropped&&Math.abs(turns[i])>1?blend(c,skin,.22):c
    }
    const nape=tight?.045:free?.03:cropped?.045:.026
    const temples=h==='receding'?.03:woman?.004:.004+.012*ease((look.age-22)/45)
    const hem=(at:number,i:number)=>{
      const a=Math.abs(at),jag=jagged(i)
      if(h==='fringe'&&a<.72)return .142+.004*jag+.006*a
      // A hairline has a middle, corners above the temples and a lock before the ear.
      const front=line+temples*bump(a,.5,.24)+.0035*jag+.008*parting(at)-(h==='receding'?.004*bump(a,0,.2):0)
      if(long||medium){
        const end=h==='bob'?.004+.012*(a>2?1:0):h==='fringe'?.02:a<1.28?(h==='long'?-.125:-.075):a<2.05?-.045:h==='long'?-.165:-.12
        return lerp(front,end+.012*jag,ease((a-.68)/.34))
      }
      if(a<.98)return lerp(front,.15,ease((a-.6)/.38))
      if(a<1.5)return lerp(.15,cropped||tight?.122:.088,ease((a-.98)/.3))+.003*jag
      return lerp(a<1.95?.127:.1,nape,ease((a-1.95)/.45))+.004*jag
    }
    const body=(y:number,far:number)=>{
      const top=ease((y-.12)/.09)
      return h==='buzz'?.0032+.0035*top:h==='undercut'?.0035+.022*top:h==='short'?.007+.011*top:h==='receding'?.006+.005*top:h==='side'?.008+.014*top:
        h==='curls'?.02+.012*top:h==='afro'?.05+.012*top:h==='thinning'?.002:long||medium?.012+.007*top:.0055+.003*top+(tight?.002*ease((far-1.6)/.8):0)
    }
    const thick=(a:number,v:number,y:number,i:number)=>{
      const far=Math.abs(a)
      let t=body(y,far)
      if(free)t+=(h==='afro'?.005:.007)*chance(i*32/many,Math.round(v*9))
      if(h==='thinning')t+=.006*ease(v*2)
      if(h==='fringe'&&far<.8&&v>.6)t+=.006
      // Fuller beside the jaw, and turned in at the ends.
      if(long||medium){
        t+=(.016+(h==='waves'?.007*Math.sin(11*v+3*a+salt):0))*ease((.13-y)/.1)*ease((far-.75)/.4)
        if(v>.86)t-=.012*(v-.86)/.14
      }
      t-=(long||medium?.009:.005)*parting(a)*ease((y-.13)/.05)
      if(look.hat==='hood')t=Math.min(t,.008)
      if(covered&&y>.1)t=Math.min(t,long||medium?y<.15?.014:.007:.004)
      // Close by, single locks lie on top of it.
      if(near&&!covered&&!cropped&&!tight)t*=.86
      // Thin towards the hairline, so that it grows out of the skin.
      return Math.max(.0012,t*(far<1||!long&&!medium&&!free?1-.72*ease((v-.78)/.22):1))
    }
    // The strands run from the parting to the sides, or from the crown all round. The last ones are few.
    // There is room for .3 metres of strands, so the numbers go up and down again.
    const fold=(x:number)=>.15-Math.abs(x%.3-.15),count=(a:number,v:number)=>divided?2*fold(.105*Math.abs(a)):.085*Math.abs(a)+(free?.015*(1+Math.sin(9*v+5*a)):0)
    const end=near&&!covered||detail===1?.75:0,few=(a:number,v:number)=>h==='buzz'?.95*ease((v-.72)/.28):end*(v>=1?1.3:.4*ease((v-(Math.abs(a)<1?.74:.86))/.12))
    const rows=near?long||free?11:8:detail?6:3
    const grain=(a:number,v:number):[number,number]=>[count(a,v),few(a,v)]
    if(h==='thinning')shell(strand,(a,i)=>Math.abs(a)<1.15?.158:hem(a,i),(a,v,y,i)=>Math.abs(a)<1.1?-.006:thick(a,v,y,i),near?6:3,.172,1,.02,false,0,grain)
    // Long hair stays inside a hood.
    else shell(strand,look.hat==='hood'?(a,i)=>Math.max(.05,hem(a,i)):hem,thick,rows,.241,1.55,long||medium?.07:.02,long||medium,0,grain)
    if(look.hat==='hood')return
    if(near&&h!=='buzz'&&h!=='thinning')locks()
    /** Comb single locks over it: from a parting to both sides, or from the crown outwards. */
    function locks(){
      const comb=comber(clay,skull,face.width,put,hung,free?4:long?8:medium?7:5),base=(a:number)=>strand(turns.reduce((b,t,i)=>Math.abs(t-a)<Math.abs(turns[b]-a)?i:b,0),.62)
      const add=(root:XYZ,way:XYZ,size:number,wide:number,lift:Lock['lift'],n:number,more:Partial<Lock>={})=>
        comb.lock({root,way,long:size,wide:wide*(1+.2*chance(n,5)),lift,fall:3.5,colour:base(Math.atan2(root[0],-root[2])),lot:chance(n,8),...more})
      const x0=divided?Math.sin(part)*.052:0,edge=(a:number)=>hem(Math.atan2(Math.sin(a),Math.cos(a)),Math.round(a/2/Math.PI*many+many)%many)
      if(covered){
        // What comes out from under a hat.
        if((long||medium)&&!spare)for(let i=0;i<10;i++){
          const a=(1.05+.24*i)*(i%2?1:-1)*1,[x,z]=[Math.sin(a)*.08,-Math.cos(a)*.09]
          add([x,.12,z],[x*2,-1,z*2],.12-edge(a)+.02*chance(i),.019,[.008,.014,.012],i,{free:true})
        }
        return
      }
      if(tight){
        // Short hairs that have come loose at the temples and the nape.
        for(let i=0;i<8;i++){
          const side=i%2?1:-1,a=side*(1+.24*i),y=edge(a)+.008
          add([Math.sin(a)*.08,y,-Math.cos(a)*.09],[side*.8,-.35+.3*chance(i,2),.5],.05+.015*chance(i),.006,[.003,.005,.008],i,{sparse:.56,fall:1.5,veil:true})
        }
        return
      }
      if(divided){
        const size=h==='long'?.4:h==='waves'?.35:h==='bob'?.235:h==='fringe'?.215:.135,wave=h==='waves'?[.007,2.6] as const:undefined,hangs=long||medium
        const top=body(.23,0)
        for(const side of [-1,1])for(let k=0;k<9;k++){
          // From the forehead back to the crown. The front ones go round the face, and can be seen from behind.
          const t=k/8,z=-.066+.1*t,n=k+side*20,back=h==='side'?.75:.12+.2*t,front=t<.2?h==='side'?.045:.03:0
          add([x0+side*.004,.24,z],[side,.12,(t<.3?back-.2:back)+.12*chance(n)],(size-front)*(1+.09*chance(n,1)),.0165,[top*.55,top+.004,hangs?.016:.007],n,{wave,free:hangs&&t<.3,fall:h==='side'?2:3.5,bare:.12})
        }
        for(let k=0;k<8;k++){
          const a=Math.PI*(.62+.76*k/7),n=k+60
          add([Math.sin(a)*.03,.236,.028-Math.cos(a)*.03],[Math.sin(a),-.1,-Math.cos(a)],size*(h==='side'?.95:.92)*(1+.07*chance(n,1)),.021,[top*.7,top+.004,hangs?.018:.005],n,{wave})
        }
        // The hairline at the temples, and a fringe over the forehead.
        if(h==='fringe')for(let k=0;k<7;k++){
          const a=-.62+1.24*k/6
          add([Math.sin(a)*.05,.232,-.035],[Math.sin(a)*.8,.1,-1],.094+.006*chance(k),.0165,[.012,.017,.012],k+80,{fall:3,veil:true})
        }else if(hangs)for(const side of [-1,1])for(let k=0;k<3;k++){
          const a=side*(.62+.26*k),y=edge(a)+.02
          add([Math.sin(a)*.075,y,-Math.cos(a)*.088],[side*.75,-.1,.7],size*.62*(1+.12*chance(k,side)),.012,[.004,.01,.014],k+90+side*5,{wave,sparse:.3,free:true,fall:2.2})
        }
        return
      }
      // Rings of locks from the crown, like tiles, that end at the hairline.
      const lively=h==='short'?.35:h==='receding'?.2:.5,swirl=salt%2?.5:-.5
      const rings=free?[[.2,6,.05],[.6,10,.046],[.95,14,.046],[1.3,17,.044],[1.7,13,.04],[2.1,9,.036]]:cropped?[[.2,6,.075],[.62,10,.06]]:[[.2,6,.08],[.62,10,.062],[1.05,14,.05],[1.45,16,.036]]
      for(const [ring,[polar,many,size]] of rings.entries())for(let k=0;k<many;k++){
        const n=ring*31+k,a=(k+.5*(ring%2)+.25*chance(n,2))*2*Math.PI/many,s=Math.sin(a),c=-Math.cos(a),y=.125+.115*Math.cos(polar),low=edge(a)
        if(y<low+.014)continue
        // On top it goes forward and to one side.
        const ahead=ring<2?.55:.1,way:XYZ=[s+swirl*c*.6+swirl*ahead,.1+lively*(.5+.5*chance(n,4))*Number(ring<3),c-swirl*s*.6-ahead]
        const over=body(y,Math.abs(a))
        add([s*Math.sin(polar)*.08,y,.012+c*Math.sin(polar)*.09],way,Math.min(size*(1+.22*chance(n,1)),ring>1||Math.abs(s)>.6&&c<.3?(y-low)*1.1+.008:1),free?.016:.0145,
          free?[over*.8,over+.004,over*.7]:[over*.55,over+.0015,over*.75+.002+.003*chance(n,6)],n,{fall:free?5:1.6,veil:true})
      }
    }
    const steps=near?7:4,path=(f:(t:number)=>XYZ,n=steps)=>Array.from({length:n},(_,i)=>f(i/(n-1)))
    if(h==='bun')knot(0,covered?.075:.185,covered?.115:.105,.036,shade(locksInk,.95))
    if(h==='ponytail'){
      const high=covered?.08:.165
      tube(path(t=>[.004*Math.sin(t*5),high-.02*t-.19*t*t,.098+.05*Math.sin(t*2.2)]),t=>.014+.02*Math.sin(Math.PI*(.12+.8*t)),locksInk)
    }
    if(h==='pigtails')for(const side of [-1,1])
      tube(path(t=>[side*(.07+.035*Math.sin(t*2.4)),.105-.16*t*t-.02*t,.05]),t=>.011+.014*Math.sin(Math.PI*(.1+.8*t)),locksInk)
    if(h==='braids'){
      // Two in front of the shoulders, or one down the back.
      const n=near?13:5,plait=(t:number)=>(.0135-.004*t)*(near?1+.22*Math.cos(t*n*Math.PI):1)
      if(salt%2)tube(path(t=>[.006*Math.sin(t*14),.06-.25*t,.092+.04*Math.sin(t*2.4)],n),t=>plait(t)*1.35,locksInk)
      else for(const side of [-1,1])tube(path(t=>[side*(.066+.03*Math.sin(t*2)),.075-.235*t,.035-.1*ease(t*1.2)],n),plait,locksInk)
    }
  }

  function hats(){
    const {hat}=look
    if(hat==='none')return
    const main=ink(look.hatInk),trim=hat==='pompom'?ink(look.second):shade(main,.8)
    const rows=near?8:detail?5:3
    const band=(top:(a:number)=>number,tall:number,lift:number,colour:Ink)=>{
      const ring=(k:number,t:number,c:Ink)=>rim.map((way,i)=>{
        const y=top(Math.abs(turns[i]))-tall*k,p=surface(look,way[0],y,way[1])
        return clay.vertex(put(outward([p[0],y,way[1]?p[2]:Math.max(p[2],-.094)],t)),c,onHead)
      })
      clay.sheet([ring(0,lift-.004,colour),ring(.15,lift,colour),ring(.85,lift,colour),ring(1,lift-.007,shade(colour,.6))],true)
    }
    const slope=(front:number,side:number,back:number)=>(at:number)=>{const a=Math.abs(at);return a<1.4?lerp(front,side,ease((a-.3)/1.1)):lerp(side,back,ease((a-1.6)/1.2))}
    const ribbed=(i:number)=>shade(main,i%2?.9:1.06)
    if(hat==='beanie'||hat==='pompom'){
      const hem=portrait?slope(.162,.131,.094):slope(.166,.118,.092)
      // Let the crown fall back. The turn-up must stand proud of the
      // knitted cap underneath it, all the way round the forehead.
      shell(ribbed,hem,portrait?(a,v)=>.009+(.012-.007*Math.cos(a))*(1-v*v):(_,v)=>.0085+.011*Math.sin(Math.PI*Math.min(1,v*.75)),rows)
      band(a=>hem(a)+.032,.036,portrait?.023:.0125,trim)
      if(hat==='pompom')clay.of('curls',()=>knot(0,.279,.01,.04,ink(0xe4ddd0)))
    }else if(hat==='earflaps'){
      shell(()=>main,a=>Math.abs(a)<.95?.17:Math.abs(a)<2.05?.02:.075,()=>.017,rows)
      band(a=>a<.95?.205:.17,.036,.026,ink(0xd9cdb8))
    }else if(hat==='headscarf'){
      // It lies close along the cheeks, folds fan out from under the chin, and one end is thrown round the neck.
      const pleat=(a:number,v:number)=>Math.sin(9*Math.abs(a)-7*v)*ease((v-.35)/.4)
      shell((i,v)=>shade(main,1+.13*pleat(turns[i],v)-.1*v),at=>{const a=Math.abs(at);return lerp(lerp(.19,.165,ease((a-.3)/.4)),-.004,ease((a-.62)/.36))},
        (a,v)=>.007+.007*Math.sin(Math.PI*Math.min(1,v))+.004*pleat(a,v)+.012*ease((Math.abs(a)-1.6)/.8)*ease((v-.4)/.4),rows+3,.241,1.3,.028)
      const m=near?20:detail?10:6
      clay.sheet([[.05,.062,.078,.045,.6],[.043,.078,.09,.046,1.06],[.012,.084,.09,.038,1.1],[-.03,.086,.086,.024,.88],[-.05,.1,.092,.02,1.06],[-.09,.124,.102,.02,1],[-.124,.144,.108,.02,.88],[-.15,.138,.1,.02,.6]].map(([y,w,d,low,c],j)=>Array.from({length:m},(_,i)=>{
        // Up over the jaw at the sides, and under the chin in front.
        const a=i*2*Math.PI/m,late=Math.min(1,j/3),turn=5*a+j*1.7,fold=1+.035*Math.sin(turn)*late,front=Math.max(0,Math.cos(a))
        return clay.vertex(put([w*fold*Math.sin(a),y-low*front**.7+.016*Math.sin(a+.6)*late,.012-d*fold*Math.cos(a)]),shade(main,c*(.96+.1*Math.sin(turn))),hung(y-.03))
      })),true)
    }else if(hat==='hood'){
      // Open round the face with a peak over the brow, roomy behind, and closed under the chin where it goes into the collar.
      const peak=(a:number,v:number)=>.026*bump(Math.abs(a),0,.6)*ease((v-.55)/.45)
      shell((i,v)=>shade(main,(1+.06*Math.sin(6*turns[i]+5*v))*(1-.12*bump(Math.abs(turns[i]),0,.03))),at=>{const a=Math.abs(at);return lerp(lerp(.2,.17,ease((a-.3)/.4)),lerp(-.012,-.05,ease((a-1)/.6)),ease((a-.66)/.34))},
        (a,v)=>.021+.012*Math.sin(Math.PI*Math.min(1,v))+peak(a,v)+.018*ease((Math.abs(a)-1.7)/.9)*bump(v,.55,.3)+.003*Math.sin(5*a+6*v),rows+2,.241,1.35,.05,true,.92)
    }else if(hat==='towel'){
      shell((i)=>shade(ink(0xf3efe6),i%2?.93:1),slope(.17,.12,.075),(a,v)=>.022+.02*Math.sin(Math.PI*v*.8)+.006*Math.sin(a*2+v*5),rows)
      knot(.01,.29,.02,.04,ink(0xe4ddcf))
    }else if(hat==='helmet'){
      const hem=portrait?slope(.156,.13,.093):slope(.168,.142,.105)
      shell(i=>i%4===0?ink(0x2a2d31):main,hem,(a,v)=>.03-.008*v+.006*Math.abs(Math.cos(a)),rows)
    }else{
      const soft=hat==='beret',hard=hat==='hardhat'
      const hem=soft?slope(.178,.15,.12):slope(.166,.146,.118)
      shell(()=>main,hem,(a,v)=>hard?.032-.006*v+.006*bump(Math.sin(a),0,.16):soft?.01+.034*Math.sin(Math.PI*Math.min(1,v*1.05))*(1+.45*Math.sin(a)):.011+.007*(1-v),rows)
      if(!hard)band(a=>hem(a)+.012,.014,soft?.01:.0145,trim)
      if(hard)brim(a=>.03+.035*Math.max(0,Math.cos(a)),.2)
      if(hat==='cap')brim(a=>Math.abs(a)<.75?.064*Math.cos(a/.75*Math.PI/2)**.5:0,.13)
      if(hat==='sunhat')brim(()=>.072,.12)
      function brim(out:(a:number)=>number,fall:number){
        const row=(k:number,down:number,c:Ink)=>rim.map((way,i)=>{
          const a=turns[i],y=hem(Math.abs(a)),p=surface(look,way[0],y,way[1])
          const e=out(a)*k,q=outward([p[0],y,way[1]?p[2]:Math.max(p[2],-.094)],.011),l=Math.hypot(q[0],q[2])
          return clay.vertex(put([q[0]*(1+e/l),y-e*fall-down,q[2]*(1+e/l)]),c,onHead)
        })
        clay.sheet([row(0,-.004,main),row(1,-.002,main),row(1,.003,trim),row(0,.004,shade(trim,.6))],true)
      }
    }
  }
}

export function buildGlasses(clay:Clay,look:Look,detail:number,put:(point:XYZ)=>XYZ){
  const near=detail===2
  const kind=look.glasses
  if(kind==='none'||!detail)return
  const dark=kind==='sun',frame=ink(dark||look.hairBase%3?0x1d1b1d:look.hairBase%2?0x6a4630:0xa58d5c)
  // Broad above and narrower below. Sunglasses are larger and squarer, or drop like a pilot's.
  const pilot=dark&&look.hairBase%4===1,taper=pilot?.2:dark?.1:kind==='square'?.05:.12
  const w=dark?.0245:.0225,h=dark?pilot?.021:.0185:kind==='square'?.0148:.018,cy=dark?.1085:.1105,front=surface(look,.013,.118,false,true)[2]-.0105,n=near?14:6
  const p=(x:number,y:number,z:number)=>put([x,y,z])
  const at=(x:number)=>front+Math.abs(x)*.16
  const shape=(i:number,k:number)=>{
    const a=i*2*Math.PI/n,c=Math.cos(a),q=Math.sin(a),e=pilot?.86:dark?.72:kind==='square'?.6:.9
    return [Math.sign(q)*Math.abs(q)**e*w*k*(1+taper*c),Math.sign(c)*Math.abs(c)**e*h*k] as const
  }
  for(const side of [-1,1]){
    const cx=side*.0335,ring=(k:number,z:number,c=frame)=>Array.from({length:n},(_,i)=>{
      const [x,y]=shape(n-i,k)
      return clay.vertex(p(cx+x,cy+y,at(cx+x)+z),c,onHead)
    })
    const a=ring(.93,0),b=ring(1.07,-.0012),c=ring(1.07,.0025),d=ring(.93,.0028)
    clay.sheet([a,b,c,d,a],true)
    if(dark)clay.lid(ring(.95,.0004,ink(0x1b1d1f)),p(cx,cy,at(cx)-.003),ink(0x34383a),onHead,true)
    const bar=(from:XYZ,to:XYZ,t:number)=>{
      const side=(q:XYZ)=>[[t,t],[-t,t],[-t,-t],[t,-t]].map(([u,v])=>clay.vertex(p(q[0]+(Math.abs(from[2]-to[2])>.02?u:0),q[1]+v,q[2]+(Math.abs(from[2]-to[2])>.02?0:u)),frame,onHead))
      const a=side(from),b=side(to)
      clay.sheet([a,b],true)
      clay.sheet([b,a],true)
    }
    const ear=Math.abs(surface(look,1,.12,false)[0])+.004
    bar([side*.0565,cy+.006,at(.0565)],[side*ear,cy+.008,.012],.0014)
    if(side>0)bar([-.0125,cy+.004,front],[.0125,cy+.004,front],.0014)
  }
}
