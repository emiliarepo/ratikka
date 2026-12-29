import {blend,bones,bump,curve,ease,gazing,ink,lerp,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'
import type {Look} from './look.js'

/** Where the head turns, from the ground of a person who stands straight. */
export const headPivot:XYZ=[0,1.483,-.036]
const onHead:Skin=[bones.head,bones.torso,0],onEyes:Skin=[gazing.eyes,bones.head,0],onLids:Skin=[gazing.lids,bones.head,0]
/** Height of the eyes over the pivot of the head. */
export const EYES=.1135

// Height above the chin, half width, front and back, all in metres of an adult.
const skull=curve([[.241,.004,.004,.004],[.236,.026,.026,.036],[.222,.049,.053,.069],[.198,.066,.074,.093],[.168,.0735,.086,.1],[.135,.0745,.0895,.1],
  [.114,.073,.0885,.096],[.086,.071,.0895,.086],[.058,.0645,.088,.072],[.034,.055,.085,.059],[.012,.0405,.081,.042],[.002,.029,.072,.034],[-.007,.026,.067,.028],[-.014,.014,.049,.022]])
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

/** The skin of the head at this height, before the size of the head. */
function surface({face,age}:Look,x:number,y:number,back:boolean,direct=false):XYZ{
  const [w0,f,b]=skull(y),old=ease((age-48)/34)
  const w=w0*face.width*(y<.075?lerp(1,face.jaw,ease((.075-y)/.05)):1)*(1+.075*face.round*bump(y,.05,.032)+.05*old*bump(y,.022,.016))
  const u=direct?Math.max(-1,Math.min(1,x/w)):x,across=u*w,a=Math.abs(across)
  const depth=(1-Math.abs(u)**DEPTH)**(1/DEPTH)
  if(back)return [across,y,b*depth]
  const r=ridge(y)
  const nose=y<.15&&y>.06?1.12*r[0]*face.nose*(.66*Math.exp(-((a/(r[1]*face.wings))**2))+.34*Math.exp(-((a/(1.9*r[1]*face.wings))**2)))*(1+.5*(face.bridge-.5)*bump(y,.112,.014)):0
  const push=nose+.011*face.nose*bump(a,.0135*face.wings,.007)*bump(y,.081,.0065)
    -.008*bump(a,.0315,.019)*bump(y,.1135,.013)
    +(.0028+.006*face.brow)*bump(a,.028,.024)*bump(y,.1315,.0075)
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

const earless=(look:Look)=>{
  const {hair,face}=look
  // The same dice as the locks: behind the ears or over them.
  return hair==='fringe'||(hair==='long'||hair==='waves'||hair==='bob')&&(look.hairBase%13+Math.round(face.nose*50))%5!==0
}

/** The middle of the lips, from the pivot of the head. */
export const mouthOf=(look:Look):XYZ=>{const [x,y,z]=surface(look,0,.0545,false,true);return [x,y,z-.002]}

export function buildHead(clay:Clay,look:Look,detail:number){
  const {head:size,face}=look,skin=ink(look.skin),grey=ink(look.hairInk),locks=blend(grey,ink(look.hairBase),look.hairLeft)
  const put=([x,y,z]:XYZ):XYZ=>[x*size,headPivot[1]+y*size,headPivot[2]+z*size]
  const cols=ways[detail],near=detail===2,bald=look.hair==='bald',woman=look.form>.5
  // A blush shows on light skin and hardly on dark skin.
  const light=Math.min(1,skin[1]/.42),old=ease((look.age-46)/36)
  const flush=blend(skin,ink(0xb54538),.09+.37*light),deep=shade(skin,.72-.1*old)
  const rough=look.beard==='stubble'?.34:look.beard==='none'?0:.55
  // Between points this far apart a blush or a shadow would spread over half the face, like a beard.
  const soft=near?1:.3
  const tone=(x:number,y:number,back:boolean):Ink=>{
    let c=skin
    if(!back){
      c=blend(c,flush,soft*(.78*bump(Math.abs(x),.043,.022)*bump(y,.083,.021)+.5*bump(x,0,.014)*bump(y,.087,.009)))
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
    const jaw=1-ease((y-.002)/.036)
    const temple=ease((a-.049)/.03)
    // A broad warm half-tone leads into the cooler plane below each
    // cheekbone. Keep a little red light in the shaded side of the nose.
    const hollow=bump(a,.046,.017)*bump(y,.058,.025)
    const hairline=look.hat!=='none'?.157:look.hair==='fringe'?.145:bald?.29:.181
    const awning=ease((y-hairline+.032)/.043)
    const wing=bump(a,.013,.007)*bump(y,.092,.017)
    const value=1-.35*jaw-.25*temple-.29*awning
      -soft*(.29*socket+.08*nostril+.27*bump(y,.039,.006)*bump(x,0,.021)-.17*cheek-.06*bridge+.18*hollow+.05*wing)
    const warm=soft*(cheek*.09+wing*.05+nostril*.09)+temple*.04
    return [c[0]*(value+warm),c[1]*value,c[2]*(value-.46*warm+.08*hollow)]
  }
  // Skin.
  const rows=rowsOf[detail].map(y=>cols.map(([u,back])=>{
    const p=surface(look,u,y,back)
    return clay.vertex(put(p),tone(p[0],y,back),onHead)
  }))
  clay.lid(rows[0],put([0,.241,.004]),bald?skin:locks,onHead,true)
  clay.sheet(rows,true)
  clay.lid(rows[rows.length-1],put([0,-.008,.006]),shade(skin,.7),onHead)

  // Everything on the face follows its skin.
  const on=(x:number,y:number,lift:number):XYZ=>{const p=surface(look,x,y,false,true);return [p[0],p[1],p[2]-lift]}
  const strip=(points:readonly (readonly [x:number,top:number,bottom:number])[],lift:number|((t:number)=>number),colour:Ink)=>{
    const at=(i:number)=>typeof lift==='number'?lift:lift(i/(points.length-1))
    clay.sheet([points.map(([x,t],i)=>clay.vertex(put(on(x,t,at(i))),colour,onHead)),
      points.map(([x,,b],i)=>clay.vertex(put(on(x,b,at(i)*.6)),colour,onHead))],false)
  }
  const fold=(points:readonly (readonly [x:number,top:number,bottom:number])[],above:number,below:number,colour:Ink,upper=onHead,lower=onHead)=>{
    clay.sheet([points.map(([x,t])=>clay.vertex(put(on(x,t,above)),colour,upper)),points.map(([x,,b])=>clay.vertex(put(on(x,b,below)),colour,lower))],false)
  }
  const disc=(cx:number,cy:number,w:number,h:number,n:number,lift:number,dome:number,colour:Ink,edge=colour,skin=onHead)=>{
    const p=(x:number,y:number,d:number)=>on(x,y,lift+d)
    clay.lid(Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n
      return clay.vertex(put(p(cx+w*Math.sin(a),cy+h*Math.cos(a),0)),edge,skin)
    }).reverse(),put(p(cx,cy,dome)),colour,skin,true)
  }
  // Hair or a cloth over the ears.
  const hidden=earless(look)||['headscarf','earflaps','towel','hood'].includes(look.hat)
  if(detail)for(const side of [-1,1])clay.of('hard',()=>{
    const x=side*.0312,y=EYES,h=.0069*face.eyes,w=.0143*face.eyes,n=near?12:6
    if(look.eyesClosed){disc(x,y,w,.0013,n,.002,.001,ink(0x412e29));return}
    disc(x,y,w,h,n,.0012,.0042,ink(0xe9e1d7),ink(0xb59788))
    disc(x-side*.0006,y+.0002,.0064*face.eyes,h*.92,near?10:6,.0042,.0014,shade(ink(look.iris),1.1),shade(ink(look.iris),.45),onEyes)
    if(near){
      disc(x-side*.0006,y+.0002,.0029,.0029,8,.0058,.0002,ink(0x0c0a0a),undefined,onEyes)
      disc(x+.0019,y+.0015,.00145,.00145,6,.0065,0,ink(0xffffff))
    }
    const segs=near?11:3
    /** An arc over the eye between two heights, in shares of half an open eye. */
    const arc=(top:number,bottom:number,rise:number,fall:number,wide=w)=>Array.from({length:segs},(_,i):[number,number,number]=>{
      const t=side*(1-2*i/(segs-1)),bend=Math.sqrt(Math.max(0,1-(t*.96)**2))
      return [x+t*wide,y+h*bend*top+rise,y+h*bend*bottom+fall]
    }).sort((a,b)=>a[0]-b[0])
    // The upper lid rests on the iris. Its edge has the lashes.
    const open=lerp(.57,.91,face.lids)-.16*old,lash=.0011+(look.form>.5?.0007:0)
    if(near){
      fold(arc(1.44,1,.0026,.001,w*1.07),.0008,.005,shade(flush,.58))
      fold(arc(1,open,.001,0,w*1.07),.005,.0063,blend(skin,flush,.3),onHead,onLids)
      disc(side*.0105,.078,.0035,.0018,9,.0015,.0006,shade(skin,.23),shade(flush,.55))
    }else fold(arc(1.12,open,.0022,0,w*1.07),.0012,.0063,shade(skin,.88),onHead,onLids)
    fold(arc(open,open,lash*.6,-lash*.4,w*1.03),.0066,.0066,ink(0x2a1d18),onLids,onLids)
    if(near)fold(arc(-.74,-1.25,0,-.0022,w*1.02),.0046,.0006,shade(flush,.83-.08*old))
    // Brow.
    const lift=.0008+face.brow*.0012,full=(look.form>.5?.0024:.0034)+face.brow*.001,k=near?6:3
    strip(Array.from({length:k},(_,i):[number,number,number]=>{
      const t=i/(k-1),mid=.1295+.0068*Math.sin(Math.PI*(.04+.8*t)),thick=full*(1-.72*t*t)
      return [side*(.0135+.035*t),mid+thick,mid-thick]
    }).sort((a,b)=>a[0]-b[0]),.0022+lift,blend(ink(look.browInk),skin,.09))
    if(!hidden)clay.of('skin',()=>ear(side))
  })
  function ear(side:number){
    const n=near?14:5,at=skullSide(.104),lobe=(k:number,out:number,colour:Ink)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,c=Math.cos(a),q=Math.sin(a)
      return clay.vertex(put([side*(at+out+(c<0?0:.002)),.104+k*.033*c,.006+k*(.018+.003*c)*q+.006*c]),colour,onHead)
    })
    const rings=[lobe(.86,-.008,shade(skin,.8)),lobe(1,.007,blend(skin,flush,.35)),lobe(.72,.0145,blend(skin,flush,.3))]
    if(near)rings.push(lobe(.6,.008,shade(flush,.51)),lobe(.42,.01,flush))
    if(side<0)rings.forEach(ring=>ring.reverse())
    clay.sheet(rings,true)
    clay.lid(rings[rings.length-1],put([side*(at+.0045),.101,.009]),shade(skin,.62),onHead)
  }
  function skullSide(y:number){return Math.abs(surface(look,1,y,false)[0])}

  // Mouth.
  if(detail){
    const w=.0225*face.mouth*(1+.07*face.smile),n=near?9:3,full=face.lips*(1-.3*old)
    // Lips are a little redder than light skin and a little browner than dark skin.
    const red=blend(blend(shade(skin,.74),ink(0x8a5248),.25),blend(skin,ink(look.form>.5?0xb0504a:0xa05a50),look.form>.5?.5:.36),light)
    const row=(y:number,lift:number,colour:Ink)=>Array.from({length:n},(_,i)=>{
      const u=2*i/(n-1)-1,open=Math.sqrt(Math.max(0,1-u*u)),dip=near?.0011*bump(u,0,.16):0
      const h=(y-.0545)*open*full*(y>.055?face.upper:1)+(y>.056?-dip:0)
      return clay.vertex(put(on(u*w,.0545+h+(.0004+.0034*face.smile)*u*u,.0008+lift*open)),colour,onHead)
    })
    clay.sheet([row(.0607,.0005,shade(red,1.02)),row(.0578,.0034,red),row(lerp(.0552,.0546,face.parted),lerp(.0029,.0008,face.parted),shade(red,lerp(.43,.23,face.parted))),
      row(.0502-.001*face.parted,.0048,shade(red,1.19)),row(.0463,.0006,red)],false)
  }
  // Lines of age: beside the mouth and across the forehead.
  if(near&&old>.12){
    const line=shade(skin,1-.3*old)
    for(const side of [-1,1])fold([[side*.0195,.0775,.0757],[side*.026,.068,.0662],[side*.0305,.055,.0538]].map(([x,t,b]):[number,number,number]=>[x,t,b]).sort((a,b)=>a[0]-b[0]),.0009,.0009,line)
    if(old>.4)for(const y of [.151,.1615])fold([-.03,-.012,.012,.03].map((x):[number,number,number]=>[x,y+.0006-x*x*2,y-.0006-x*x*2]),.0008,.0008,line)
  }
  if(look.beard!=='none'&&look.beard!=='stubble'&&detail)clay.of(look.beard==='short'?'stubble':'hair',beard)
  function beard(){
    const full=look.beard==='full',colour=ink(look.browInk),n=near?13:7
    const lip=Array.from({length:near?7:3},(_,i):[number,number,number]=>{
      const u=2*i/((near?7:3)-1)-1
      return [u*.027,.0715-.008*u*u,.0618-.011*u*u]
    })
    strip(lip,t=>.0022+.0035*Math.sin(Math.PI*t),colour)
    if(look.beard==='moustache')return
    // Side to side under the mouth, up to the ears.
    const thick=full?.016:.0055,rows=near?[1,.8,.55,.3,0]:[1,.5,0]
    clay.sheet(rows.map(v=>Array.from({length:n},(_,i)=>{
      const u=(2*i/(n-1)-1)*.985,a=Math.abs(u)
      const top=a>.45?lerp(.05,.098,ease((a-.45)/.5)):.0405-.004*bump(u,0,.2)
      const bottom=full?-.028:-.007,y=lerp(bottom,top,v),edge=Math.sin(Math.PI*Math.min(.97,Math.max(.04,1-v)))**.6
      const p=surface(look,u*.99,Math.max(y,-.01),false),t=v===1?.0016:thick*(.35+.65*edge)*(1-.6*a*a)
      const q=outward(p,t),hang=Math.min(0,y+.01)
      return clay.vertex(put([q[0]*(1+hang*4),q[1]+hang,q[2]-t*.4-hang*.15]),v===1?blend(colour,skin,.5):shade(colour,.9+.25*((i*7+Math.round(v*10)*3)%5)/5),onHead)
    })),false)
  }

  // Directions for hair and hats, evenly spread from the front round to the front.
  const many=near?32:detail?16:8,turns=Array.from({length:many},(_,i)=>{const a=i*2*Math.PI/many;return a>Math.PI+1e-6?a-2*Math.PI:a})
  const rim=turns.map(a=>towards(a,face.width))
  clay.of(look.hair==='buzz'?'stubble':'hair',hair)
  clay.of('cloth',hats)
  clay.of('hard',glasses)

  /** A layer over the skull from the crown down to a hem. `lined` closes hair that hangs free, and `gather` draws the front together under the chin. */
  function shell(colour:(i:number,v:number)=>Ink,hem:(a:number,i:number)=>number,thick:(a:number,v:number,y:number,i:number)=>number,rows:number,from=.241,power=1.55,hang=.07,lined=false,sweep=0,gather=0){
    const list:number[][]=[]
    for(let j=1;j<=rows+(lined?2:1);j++){
      const inner=j>rows,v=Math.min(1,j/rows)
      list.push(rim.map((direction,i)=>{
        const a=turns[i],far=Math.abs(a),low=hem(a,i)
        // Strands sweep away from the part at the crown and curl back at the tips.
        const turn=sweep*(.38*Math.sin(Math.PI*v)+.1*Math.sin(7*v+3*a)*v)
        const way=sweep?towards(a+turn,face.width):direction
        const y=j>rows+1?Math.max(low,.06):from-(from-low)*v**power,held=Math.max(y,hang),p=surface(look,way[0],Math.min(.239,held),way[1])
        // The nose is not part of what lies on the skull.
        const q=outward([p[0],held,way[1]?p[2]:Math.max(p[2],-.094)],inner?-.004:thick(a,v,y,i))
        const drop=held-y,behind=ease((far-1.7)/.9),before=ease((1.5-far)/.4)
        return clay.vertex(put([q[0]*(1+drop*.35)*(1-gather*ease((1.75-far)/.8)*Math.min(1,drop/.08)),q[1]-drop,q[2]+(behind*.052-before*.03)*ease(drop/.17)]),
          inner?shade(colour(i,1),.45):colour(i,v),hung(y))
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
      return clay.vertex(put([p[0]+rad*Math.sin(a),p[1],p[2]-rad*Math.cos(a)]),shade(colour,.88+.2*(k%3)/2),hung(p[1]))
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
    /** The same lock at every level of detail. */
    const lock=(i:number,j=0)=>chance(i*32/many,j)
    const before=ink(look.hairBase)
    const wave=(a:number,k:number,p:number)=>Math.sin(a*k+p*7+salt)
    const long=h==='long'||h==='waves',medium=h==='bob'||h==='fringe',tight=h==='ponytail'||h==='bun'||h==='pigtails'||h==='braids'
    const free=h==='curls'||h==='afro',cropped=h==='buzz'||h==='undercut'
    const line=.181+.012*face.brow-(woman?0:ease((look.age-25)/40)*.006)
    // Where the hair divides, and whether it goes behind the ears.
    const part=long||medium||h==='side'||tight?[.34,-.34,.02,.5,-.5][salt%5]:9,tucked=(long||h==='bob')&&salt%5===0
    const parting=(a:number)=>bump(a,part,.17)
    const strand=(i:number,v:number):Ink=>{
      // Grey comes in locks, first at the temples.
      const left=look.hairLeft===1?1:look.hairLeft?ease(look.hairLeft+.16*lock(i,5)+.05*lock(i,Math.round(v*4))-.35*bump(Math.abs(turns[i]),1.3,.5)):0
      // Each lock has a shaded root and a broad highlight over the curve.
      const crest=bump(v,.37+.12*Math.cos(turns[i]),.19)
      const c=shade(blend(grey,before,left),Math.max(.18,.66+.31*lock(i)+.63*crest-.43*parting(turns[i])*Number(!free)))
      // Clippers leave it shorter at the sides and the neck, and the skin shows through where it ends.
      if(h==='buzz')return blend(shade(blend(grey,before,left),.82+.1*lock(i,Math.round(v*6))),skin,.1+.2*ease((Math.abs(turns[i])-.7)/.8)*v+.5*ease((v-.82)/.18))
      return h==='thinning'?blend(skin,c,ease(v*2.2)):cropped&&Math.abs(turns[i])>1?blend(c,skin,.22):c
    }
    const nape=tight?.045:free?.03:cropped?.045:.026
    const temples=h==='receding'?.03:woman?.004:.004+.012*ease((look.age-22)/45)
    const hem=(at:number,i:number)=>{
      const a=Math.abs(at),jag=lock(i,3)
      if(h==='fringe'&&a<.72)return .142+.005*jag+.006*a
      // A hairline has a middle, corners above the temples and a lock before the ear.
      const front=line+temples*bump(a,.5,.24)+.0045*jag+.012*parting(at)-(h==='receding'?.004*bump(a,0,.2):0)
      if(long||medium){
        if(tucked&&a<1.75)return a<.75?front:lerp(front,.118,ease((a-.75)/.55))+.004*jag
        const end=h==='bob'?.004+.012*(a>2?1:0):h==='fringe'?.02:a<1.28?(h==='long'?-.125:-.075):a<2.05?-.045:h==='long'?-.165:-.12
        return lerp(front,end+.023*jag,ease((a-.68)/.34))
      }
      if(a<.98)return lerp(front,.15,ease((a-.6)/.38))
      if(a<1.5)return lerp(.15,cropped||tight?.122:.088,ease((a-.98)/.3))+.003*jag
      return lerp(a<1.95?.127:.1,nape,ease((a-1.95)/.45))+.004*jag
    }
    const thick=(a:number,v:number,y:number,i:number)=>{
      const top=ease((y-.12)/.09),far=Math.abs(a),tuft=lock(i,1)
      let t=h==='buzz'?.0032+.0035*top:h==='undercut'?.0035+.024*top*(1-.25*wave(a,1,0))+.004*tuft*top:
        h==='short'?.008+.011*top+.0035*tuft+.004*top*wave(a,2,0):h==='receding'?.007+.005*top+.002*tuft:
        h==='side'?.008+.016*top*(1+.5*Math.sin(a*Math.sign(part)+.9))+.003*tuft:
        h==='curls'?.021+.008*top+.009*lock(i,Math.round(v*9)):
        h==='afro'?.046+.012*top+.0055*lock(i,Math.round(v*9)):
        h==='thinning'?.0015+.006*ease(v*2):long||medium?.013+.008*top+(h==='waves'?.008*wave(v*9,1,far*.4):0)+.003*tuft:.006+.003*top+.0015*tuft
      if(h==='fringe'&&far<.8&&v>.6)t+=.007
      if(long||medium){
        // Fuller beside the jaw, and turned in at the ends.
        t+=(.018+.009*tuft+.006*Math.sin(9*v+4*a))*ease((.13-y)/.1)*ease((far-.75)/.4)
        if(v>.86)t-=.015*(v-.86)/.14
        if(tucked&&far>1.05&&far<1.75)t*=.45
      }
      t-=(long||medium?.009:.005)*parting(a)*ease((y-.13)/.05)
      if(look.hat==='hood')t=Math.min(t,.008)
      if(covered&&y>.1)t=Math.min(t,long||medium?y<.15?.014:.007:.004)
      // Thin towards the hairline, so that it grows out of the skin.
      return Math.max(.0012,t*(far<1||!long&&!medium&&!free?1-.72*ease((v-.78)/.22):1))
    }
    const sweep=covered||cropped||tight?0:part===9?.56:part<0?1.26:-1.26
    const rows=near?long||free?12:9:detail?6:3
    if(h==='thinning')shell(strand,(a,i)=>Math.abs(a)<1.15?.158:hem(a,i),(a,v,y,i)=>Math.abs(a)<1.1?-.006:thick(a,v,y,i),near?6:3,.172,1,.02)
    // Long hair stays inside a hood.
    else shell(strand,look.hat==='hood'?(a,i)=>Math.max(.05,hem(a,i)):hem,thick,rows,.241,1.55,long||medium?.07:.02,long||medium,sweep)
    const steps=near?7:4,path=(f:(t:number)=>XYZ,n=steps)=>Array.from({length:n},(_,i)=>f(i/(n-1)))
    if(near&&!covered&&h!=='buzz'&&h!=='thinning'){
      // Overlap the roots, then separate the tips along the same sweep as the hair underneath.
      for(let i=0;i<many;i++){
        const a=turns[i],front=Math.abs(a)<.8,low=hem(a,i)
        if(cropped&&!front||Math.abs(a)>1.65&&i%2)continue
        const reach=(front?.014:.023)*(1+.68*lock(i,6)),curl=.19*lock(i,7)
        const tint=shade(strand(i,.62),.82+.26*lock(i,8))
        const layer=[.06,.22,.41,.61,.73,.82,.89,.95,.98,1].map(v=>{
          const y=lerp(.24,low,v**1.55)-reach*ease((v-.81)/.19)
          const held=Math.max(y,long||medium?.07:.02)
          const turn=sweep*(.38*Math.sin(Math.PI*v)+.1*Math.sin(7*v+3*a)*v)
          const centre=a+turn+curl*v*v-.22*(a-part)*parting(a)*(1-v)
          const width=(.15+.04*lock(i,5))*Math.sqrt(1-.992*ease((v-.65)/.35))
          return [-1,-.38,.26,1].map(u=>{
            const [side,back]=towards(centre+u*width,face.width)
            const p=surface(look,side,held,back)
            const arch=(1-u*u)*(.0037+.0026*lock(i,9))*(1-.87*ease((v-.9)/.1))
            const lift=thick(a,v,y,i)+arch-.003*u*u*(1-ease((v-.85)/.15))
            const q=outward([p[0],held,back?p[2]:Math.max(p[2],-.094)],lift)
            const drop=held-y,fall=(ease((Math.abs(a)-1.7)/.9)*.052-ease((1.5-Math.abs(a))/.4)*.03)*ease(drop/.17)
            const light=.8+.24*(1-u*u)+.34*bump(v,.39+.09*lock(i,5),.18)
            return clay.vertex(put([q[0]*(1+drop*.35),q[1]-drop,q[2]+fall]),shade(tint,light),hung(y))
          })
        })
        clay.sheet(layer,false)
      }
    }
    // The rest of the hair is inside the hood.
    if(look.hat==='hood')return
    if(h==='bun')knot(0,covered?.075:.185,covered?.115:.105,.036,shade(locks,.95))
    if(h==='ponytail'){
      const high=covered?.08:.165
      tube(path(t=>[.004*Math.sin(t*5),high-.02*t-.19*t*t,.098+.05*Math.sin(t*2.2)]),t=>.014+.02*Math.sin(Math.PI*(.12+.8*t)),locks)
    }
    if(h==='pigtails')for(const side of [-1,1])
      tube(path(t=>[side*(.07+.035*Math.sin(t*2.4)),.105-.16*t*t-.02*t,.05]),t=>.011+.014*Math.sin(Math.PI*(.1+.8*t)),locks)
    if(h==='braids'){
      // Two in front of the shoulders, or one down the back.
      const n=near?13:5,plait=(t:number)=>(.0135-.004*t)*(near?1+.22*Math.cos(t*n*Math.PI):1)
      if(salt%2)tube(path(t=>[.006*Math.sin(t*14),.06-.25*t,.092+.04*Math.sin(t*2.4)],n),t=>plait(t)*1.35,locks)
      else for(const side of [-1,1])tube(path(t=>[side*(.066+.03*Math.sin(t*2)),.075-.235*t,.035-.1*ease(t*1.2)],n),plait,locks)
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
      const hem=slope(.166,.118,.092)
      shell(ribbed,hem,(_,v)=>.0085+.011*Math.sin(Math.PI*Math.min(1,v*.75)),rows)
      band(a=>hem(a)+.032,.036,.0125,trim)
      if(hat==='pompom')knot(0,.279,.01,.04,ink(0xf0ebe2))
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
        (a,v)=>.021+.012*Math.sin(Math.PI*Math.min(1,v))+peak(a,v)+.018*ease((Math.abs(a)-1.7)/.9)*bump(v,.55,.3)+.003*Math.sin(5*a+6*v),rows+2,.241,1.35,.05,true,0,.92)
    }else if(hat==='towel'){
      shell((i)=>shade(ink(0xf3efe6),i%2?.93:1),slope(.17,.12,.075),(a,v)=>.022+.02*Math.sin(Math.PI*v*.8)+.006*Math.sin(a*2+v*5),rows)
      knot(.01,.29,.02,.04,ink(0xe4ddcf))
    }else if(hat==='helmet'){
      shell(i=>i%4===0?ink(0x2a2d31):main,slope(.168,.142,.105),(a,v)=>.03-.008*v+.006*Math.abs(Math.cos(a)),rows)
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

  function glasses(){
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
}
