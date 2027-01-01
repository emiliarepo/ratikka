import {blend,bones,bump,ease,ink,lerp,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'
import {dice} from './dice.js'
import {headPivot} from './head.js'
import type {Look} from './look.js'

export function scalpNormal(x:number,y:number,z:number,long:boolean):XYZ{
  return [x*12,Math.max(0,y-.15)*14+(long?2*ease((.012-y)/.087):0),z*10]
}

/** Sections through the vault and nape of scripts/people/sculpt.py in
 * millimetres. The crown narrows much faster than the back of the head. */
const vault=[
  [28,56,86,52],[50,66,87,62],[78,72,86,76],[94,75,85,88],[110,75,85,100],
  [135,74,91,106],[149,75,90,106],[166,76,86,101],[182,73,79,94],[197,66,68,82],
  [210,54,53,67],[221,35,34,45],[227,17,15,23],[229,0,0,0]
]
function scalp(h:number,a:number,width:number,lift:number):XYZ{
  const c=Math.cos(a),s=Math.sin(a)
  let i=1
  while(i<vault.length-1&&h>vault[i][0])i++
  const p=vault[i-1],q=vault[i],t=(h-p[0])/(q[0]-p[0])
  const top=ease((h-153)/76),rise=lift*(1-.63*top)
  const nape=ease((96-h)/46)*ease((-c-.1)/.4)
  const w=(lerp(p[1],q[1],t)+width+rise)*(1-.16*nape)
  const depth=c>0?2:3
  const z=-(lerp(p[depth],q[depth],t)+rise-6*nape)*c-(c>0?8*s*s*(1-s**6):0)
  return [s*w*.001,(h+top*lift)*.001,z*.001]
}

/** Bring the lower occiput into the nape, rounding the turn behind the ears. */
export function napeDepth(y:number,z:number,grown:number,cropped:boolean){
  // The child's skull stays round. Fit the hair and the scalp to the same slope.
  const taper=Math.min(1,Math.max(0,(.139-y)/.078))
  // Carry the slope into the crown on short cuts. The hair and the
  // skull beneath it must turn in together above the collar.
  const back=cropped?.011*ease((y-.069)/.067)*ease((.236-y)/.051):0
  return z-grown*ease(z/.074)*(z*(.078+.212*taper)*ease((.226-y)/.063)+back)
}

const crown:Skin=[bones.head,bones.neck,0]
function hairPoint(look:Look,[x,y,z]:XYZ):XYZ{
  return [look.head*x,headPivot[1]+look.head*y,headPivot[2]+look.head*z]
}

// Distance from the crown in rings of the fitted sweep.
const tieRing=(hair:Look['hair'])=>hair==='bun'?3.2:hair==='pigtails'?3.6:5.1
const tieSide=(hair:Look['hair'])=>hair==='pigtails'?3.6:0

/** Keep the top open on a bald head. The band starts at one temple,
 * runs round the nape and ends at the other temple. */
export function crop(clay:Clay,look:Look,colour:Ink,sweep:XYZ[],grown:number,locks=true){
  const {hair,face}=look,bald=hair==='bald',thin=hair==='thinning',high=hair==='receding'
  const tied=hair==='bun'||hair==='ponytail'||hair==='pigtails'
  const coils=hair==='afro',curly=coils||hair==='curls'
  const buzz=hair==='buzz',fade=buzz||hair==='undercut'
  const part=hair==='side',dir=face.bridge>.5?1:-1
  const width=36*(face.width-1)-1.2,salt=face.cheek*8,skin=ink(look.skin)
  const capped=look.hat!=='none'
  const taper=!curly&&!tied&&!bald,receding=thin||high
  const tie=tieRing(hair),offset=tieSide(hair)
  const radius=Math.hypot(offset,tie),direction=Math.atan2(offset,-tie)
  const n=bald?30:40
  const rows=Array.from({length:10},(_,j)=>Array.from({length:n},(_,i)=>{
    const u=i/(n-1),v=Math.min(j,8)/8
    // Bring the two columns beside the centre together to make a narrow parting between the ties.
    const divide=hair==='pigtails'&&i===0?ease((.92-v)/.24):0
    const column=hair==='pigtails'&&Math.min(i,n-i)===1?(i===1?.26:n-.26):i
    const a=bald?(u-.5)*4.06+Math.PI:(column-20)*Math.PI/20
    const r=bald?Math.PI-Math.abs(a-Math.PI):Math.abs(a)
    const back=ease((r-1.51)/.39),front=ease((1.37-r)/.55)
    const temple=bump(r,.67,.33)
    const wave=Math.sin(9*a+salt)+.6*Math.cos(13*a+2*salt)
    const corners=high?23:thin?11:fade?9:tied?5:9
    const line=(thin?199:high?189:tied?180:buzz?174:part?177:curly?159:176)+corners*temple+6*(face.brow-.5)
    // A short sideburn runs down in front of the ear. The hairline
    // turns back above the ear and falls away behind the lobe.
    const ear=tied?103+28*bump(r,1.53,.28):taper?101+(capped?31:36)*bump(r,1.54,.24)-17*bump(r,1.24,.105):93+38*bump(r,1.55,.183)
    const nape=taper?(fade?64:58)+17*bump(r,1.96,.29)+6*bump(r,2.43,.31)+4*face.round:
      (tied?75+11*bump(r,1.94,.39):64)+4*face.round-5*bump(r,2.08,.38)
    const wisps=tied||taper?front*(3*bump(a*dir,-.39,.24)-1.9*Math.sin(a*6+salt))+back*(tied?.42:2.7)*wave:0
    const hem=lerp(lerp(ear,line,front),nape,back)-wisps+wave*(back?.47:taper?1.32:2.35)-6*bump(a,-.21,.43)+4*bump(a,.28,.18)
    const split=bump(a*dir,.49,.14)*front
    const comb=tied?0:((part?.63:.26)*dir*front+Math.sign(a)*.147*bump(r,1.46,.63))*Math.sin(Math.PI*v)
    // Place a ring half way through the taper instead of cutting a
    // single diagonal from the widest part of the skull to the collar.
    const shortBack=!bald&&!curly?back:0
    const level=v+.059*shortBack*bump(v,.839,.175)*ease((1-v)/.125)
    // Only the band below a brim shows. Its upper rim turns into the
    // scalp inside the cap, leaving the full width just above the ear.
    const h=capped?lerp(171,Math.min(hem,166),level):bald?lerp(192-39*ease((2.02-r)/.85),hem,v):lerp(227,hem,level**1.68)
    const top=taper?ease((h-148)/53):ease((h-136)/67),end=ease((v-.7)/.3)
    // A side part and a longer forelock gain height only above the
    // forehead. Behind the part their length falls off towards the ear.
    const forelock=top*ease(.43+.83*Math.cos(a)*(.18+.82*ease((227-h)/34)))
    const cut=bald?6:thin?6:high?7:buzz?3+3.2*bump(r,.87,.36):hair==='undercut'?3+26*forelock:
      tied?7.5:curly?(coils?32:22):part?4+18*forelock:3+10*forelock
    const curl=curly?2.5*Math.sin(i*2.7+j*1.9)+2*Math.cos(i*1.7-j*2.4):0
    const roll=hair==='undercut'?front*15*bump(v,.47,.29)*bump(a*dir,-.38,.83):
      part?front*(9*bump(a*dir,-.24,.89)-7*split)*Math.sin(Math.PI*v):
      hair==='short'?front*(10*bump(a*dir,-.32,.81)-4*split)*bump(v,.53,.34):0
    const behind=tied?3*back:taper?back*1.6:back*2.4+shortBack*5.2*bump(h,87,18)
    // A close cut gets shorter all the way from the ridge of the
    // skull to the ear. Keep the weight at the front of a side part.
    const shortSide=taper&&!capped?ease((r-.64)/.81):0
    const clipped=taper?ease((r-.76)/.55)*ease((176-h)/62):0
    const fadeOut=shortSide*ease((hem+95-h)/90)
    // Clipped hair ends flush against the skin. Draw the final 45 mm
    // inward behind the ear, where the head narrows into the neck.
    const napeFade=tied?back*ease((hem+39-h)/39):taper?back*ease((hem+45-h)/45):0
    // The short hairs above the ear lie against the skin. Gradually
    // flatten the last two rings before they join the nape.
    const earFade=tied?ease((r-.91)/.52)*(1-back)*ease((hem+37-h)/37):0
    const depth=(cut+curl+roll+wave*(fade?.4:.9))*(1-.38*end-.38*clipped)+(tied?2.4:taper?3.2:7.7)*bump(r,1.92,.36)*ease((150-h)/62)+behind-6*napeFade**3
    // The centre of the nape slopes back more steeply than the sides.
    const inset=tied?2+1.6*ease((r-2.46)/.6):0
    // Tuck both rings into the forehead where a ponytail pulls the
    // hair back. In a turned view the far temple is on the skyline.
    const templeFit=tied?bump(r,.91,.32)*ease((v-.59)/.29):0
    const flatten=tied?4.9*templeFit+3.1*earFade+lerp(2.7,inset,napeFade**2)*napeFade:0
    const tuck=bald&&(j===0||!i||i===n-1)||j===9
    // Let the last few millimetres lie flat against the forehead. The
    // turned edge beneath them has the same gaps between the strands.
    const hairline=capped||bald||curly?0:ease((1.57-r)/.41)*(receding?ease((v-.52)/.48):taper?end**1.45:end**3)
    const lift=capped?lerp(Math.min(depth,10),-5,ease((h-148)/21)):depth*(1-(receding?.92:.59)*hairline)-2*divide
    const crop=shortSide*ease((226-h)/64)
    const close=lerp(lift,3.8,crop*.56)-1.2*fadeOut
    const [x,y,z]=scalp(h,a+comb,width,tuck?-6:close-flatten)
    const around=ease((r-1.52)/.36)*ease((.124-y)/.052)
    const insetBack=crop*ease((z-.025)/.048)*ease((y-.058)/.033)
    const p:XYZ=[x*(1+(tied?.009:.061)*around-(tied?.024:.115)*napeFade**3-.038*fadeOut),
      y+(j===9?.006:0),curly||bald?z:napeDepth(y,z,grown,taper)-.004*insetBack]
    if(!bald&&j<9)sweep[j*40+i]=p
    // Skin shows through the clipped sides, especially at the last
    // two rings where the cut fades into the neck.
    const short=fade?.24*(1-top):thin?.32*top:0
    const rootFade=tied?Math.max(napeFade,earFade):0
    const blendAtEdge=Math.min(.94,.13*divide+short+.38*hairline+.46*napeFade+.52*earFade+.21*rootFade+clipped*(.27+.25*end)+end*(back*.22+.15)+.09*bump(r,1.65,.53)*(1-top))
    // Blend in the complexion before strand highlights are added.
    // The short roots at the nape return less light than the crown.
    // Tied hair exposes the fine roots across the forehead. Carry the
    // fade through the penultimate ring so the edge survives filtering.
    const feather=tied||taper?(.72+.13*wave)*end**2*Math.max(front,back):0
    const roots=lerp(blendAtEdge,.92,Math.max(fadeOut,feather,taper?.37*hairline:0))
    const tone=shade(blend(colour,skin,roots),(.91+(tied||fade?.042:.086)*wave)*(1-(part?.45:0)*split)*(1-.24*fadeOut))
    // In the plan of the crown each comb line runs from the perimeter
    // towards the tie. Lines below it climb from the nape.
    // Fold the angular coordinate along a column of the mesh. Folding
    // it across triangles produces zigzags beside a pair of ties.
    const delta=direction-r
    const along=tied?.084*Math.atan2(Math.abs(v*8*Math.sin(delta)),radius-v*8*Math.cos(delta)):
      (fade?.014:.011)*Math.min(i,n-i)+.0023*Math.sin(i*2.15+j*.92)+.0017*wave
    const thinness=(.16+(taper?-.05:.075)*back+.27*clipped*(1-back))*end**3+.1*clipped+.61*napeFade+(receding?.63:taper?.46:.32)*hairline
    const point=clay.vertex(hairPoint(look,p),tone,crown,along,Math.max(feather,tied?lerp(thinness-.19*napeFade,.76,rootFade**3):Math.max(thinness,.69*fadeOut)))
    return clay.comb(point,scalpNormal(x,y,z,false),curly?.76:.97)
  }))
  clay.sheet(rows,!bald)
  if(!bald){
    // Fine, tapered hairs turn onto the forehead between clumps. Use the
    // last ring of the actual cut for their roots and the lay of the comb.
    const rand=dice(look.hairBase,18)
    // Keep space for the crown, straps, bag and beard.
    const hairs=locks&&!curly&&!tied?Math.max(0,Math.floor(Math.min(capped?64:295,
      (clay.freeVertices-bagVertices-360)/5,(clay.freeFaces-bagFaces-310)/3))):0
    for(let i=0;i<hairs;i++){
      const u=40*(i+rand())/hairs,lo=Math.floor(u),f=u-lo
      const sideLock=Math.abs(u-20)>7&&rand()<.55
      const j=sideLock?4+Math.floor(rand()*4):8
      const peak=receding&&!capped&&!sideLock&&Math.abs(u-20)<8
      const row=(peak?7:j+1)*40
      const root=sweep[j*40+lo],next=sweep[j*40+(lo+1)%40]
      const x=lerp(root[0],next[0],f),y=lerp(root[1],next[1],f),z=lerp(root[2],next[2],f)
      const n=Math.hypot(x,z),nx=x/n,nz=z/n,side=Math.sign(x)
      const along=ease((Math.abs(u-20)-4)/3)
      // Neighbours share the fall of the comb, with a different end
      // to each hair. Keep a few longer tips between the short groups.
      const wave=Math.sin(u*3.1+salt)+.6*Math.cos(u*5.2-salt)
      const length=(sideLock?.007+.011*rand():(.006+.0025*wave+.005*rand())*(1-.29*along))*(1-.92*ease((.108-y)/.034))
      const drift=length*(.27+.2*wave+.29*rand())*(along>.5?side:dir)
      const s=sideLock?.00035+.00047*rand():.00016+rand()*.00029
      // Match the root to the fade underneath, especially over the ear.
      const pale=receding&&!sideLock?.92:taper?ease((.195-y)/.083)*along:0
      const tone=shade(blend(colour,skin,Math.min(.72,(sideLock?.043+.16*ease((j-5)/2):.13+.12*along)+.49*pale)),(.81+.4*rand())*(1-.18*pale))
      const tip=rand()*.009
      // At the exposed temple the cut has already faded into skin.
      // Let the last roots end with it, without a second row of tips.
      if(receding&&!capped&&Math.abs(u-20)>5.5&&Math.abs(u-20)<10)continue
      const point=(t:number,d:number)=>{
        // Follow the forehead up onto the scalp. A vertical stroke
        // here only meets a sloping forehead at a single point.
        const travel=drift*t+s*d
        const rise=peak?.00026:sideLock?.0016*Math.sin(Math.PI*t)-.00046:receding?.0004-.001*t:.0003+.001*Math.sin(Math.PI*t)-.0004*t
        const r=peak?1-1.22*t:sideLock?length*t/.025:0
        const follow=(k:number,start:number)=>sideLock||peak?lerp(start,lerp(sweep[row+lo][k],sweep[row+(lo+1)%40][k],f),r):start
        const p:XYZ=[follow(0,x)+rise*nx-travel*nz,sideLock||peak?follow(1,y):y+length*(.37-t),follow(2,z)+rise*nz+travel*nx]
        const v=clay.vertex(hairPoint(look,p),tone,crown,.001+tip+s*d,peak?.37+.45*t:sideLock?.11+.29*t:.15+.54*t)
        return clay.comb(v,scalpNormal(...p,false))
      }
      const a=point(0,-1),b=point(0,1),c=point(.57,-.7),d=point(.57,.7),e=point(1,0)
      clay.face(a,b,c);clay.face(b,d,c);clay.face(c,d,e)
    }
    if(capped)return
    const lift=coils?33:curly?23:part?11:hair==='undercut'?13:buzz?4:tied||thin?6:8
    clay.lid(rows[0],hairPoint(look,[0,.229+lift*.001,.004]),colour,crown,true)
  }
}

/** Braids and some loose cuts sweep behind one ear. */
export function behindEar({hair,face}:Look,x:number){
  return (hair==='braids'||face.cheek>.47)&&(face.bridge<.5?x>0:x<0)
}

/** As the ends meet the shoulder, let them curl out over its slope.
 * The tips stay with the shirt while the crown follows the head. */
function onShoulder(look:Look,p:XYZ):XYZ{
  const down=headPivot[1]-p[1]
  if(down<=0)return p
  const out=ease(down/.074)
  const x=p[0]+Math.sign(p[0])*.014*out*ease(Math.abs(p[0])/.066)
  // Carry longer ends round the back of the collar. Leave the long
  // lock on the chest free to hang in front of the shoulder instead.
  const over=look.hair==='long'&&look.face.cheek<.47
  const back=over?ease((p[2]+.039)/.041):1
  const drape=ease((down-.03)/.12)
  const z=p[2]+back*(.016*out+.068*drape)-Math.max(0,p[2]+.159)*drape*(1-back)
  const radius=Math.hypot(x,z*1.38)
  const floor=1.463-.018*ease((radius-.08)/.015)-.81*Math.max(0,radius-.094)-.054*ease((radius-.146)/.091)
  const shoulder=look.age>=18?.015*ease((Math.abs(x)-.059)/.053):0
  return [x,Math.max(p[1],floor+shoulder),z]
}
const looseSkin=(y:number):Skin=>[bones.head,bones.torso,ease((.046-y)/.101)]

/** Draw the upper face of the parting, then return up the inside of the
 * same locks. Let the ends turn in below the jaw. */
export function looseHair(clay:Clay,look:Look,colour:Ink,sweep:XYZ[]){
  const {hair,face}=look,bob=hair==='bob',wave=hair==='waves',plait=hair==='braids'
  const dir=face.bridge<.5?-1:1,part=parting(look),width=36*(face.width-1)
  const over=!bob&&!wave&&!plait&&face.cheek<.47
  // The packed grain holds just over 30 cm. Unfold from the parting
  // to the back along each side so both halves keep their fine strands.
  const grain=(i:number)=>Math.min(i,40-i)*.0145
  const rows=Array.from({length:9},(_,j)=>Array.from({length:40},(_,i)=>{
    const a=(i-20)*Math.PI/20,r=Math.abs(a),v=j/8
    const front=ease((1.65-r)/.95),side=Math.sin(a)*dir
    const tucked=behindEar(look,a)
    // Tuck the leading edge behind the ear, keeping the rest of the
    // curtain wide enough to fall beside the jaw on both sides.
    const fall=ease((r-(tucked?1.36:.97))/.51)
    const strand=.57*Math.cos(11*a)+.43*Math.sin(17*a+face.chin*4)
    const split=bump(i,part,.82)*front
    const crown=part===20?186:178,temples=bump(r,.86,.484)
    const line=crown-12*ease((17-look.age)/7.5)+7*split-12*temples+(part===20?0:14*dir*Math.sin(a*2.7))+3*strand
    // A straight fringe breaks into small groups on either side of
    // the parting, with more lift at the roots than at the tips.
    const bangs=bob&&part===20?front*(1-split):0
    const wavelet=Math.sin(9*a+face.chin*5)
    const temple=lerp(line-bangs*(6+4*wavelet),tucked?141:125,ease((r-.61)/.76))
    const end=bob?-.036-.022*face.chin:wave?-.081-.042*face.chin:plait?-.107:-.155
    const height=lerp(temple,1000*end+(bob?8:15)*strand+8*Math.cos(a*2)+7*Math.sin(5*a+face.lids*5),fall)
    // Keep enough rings across the crown, even above the longest locks.
    const shoulder=8-4*ease((160-height)/166)
    const cap=lerp(227,Math.max(145,height),Math.min(1,j/shoulder)**1.68)
    const h=height>=145?cap:cap+(height-145)*Math.max(0,(j-shoulder)/(8-shoulder))
    const low=ease((145-h)/146),swing=side>0&&over?bump(r,1.58,.5):0
    const bend=(wave?.016:.006)*Math.sin(48*h*.001+2*a)*low
    const cheek=ease((1.99-r)/.55),jaw=ease((98-h)/72)
    const tuck=tucked?.36-.28*jaw:-.13*cheek
    const theta=a+front*dir*(part===20?.03:.43)*Math.sin(Math.PI*v)+low*Math.sin(a)*(tuck+.05*strand)
    const lift=12+v*(3*strand+4*front-5*split)+7*bump(a,-dir*.63,.58)*(part===20?.35:1)
    // Seat the last few millimetres of the hairline against the brow.
    // The sweep still rises over the parting and flares over the shoulder.
    const edge=ease((v-.58)/.42)*ease((1.57-r)/.55)
    const templeFit=ease((r-.55)/.69)*ease((1.95-r)/.42)
    const sideFit=templeFit*ease((192-h)/49)*ease((h+38)/105)
    const loft=lerp(lift,1.9+1.3*strand,Math.max(edge,.87*sideFit))+bangs*.9*(1+.7*wavelet)*bump(v,.78,.18)
    let [x,y,z]=scalp(Math.max(h,115),theta,width,loft)
    if(h<115){
      const drop=(115-h)*.001,flare=ease(drop/.19)
      x+=Math.sin(a)*((bob?.003:.012)*low+(bob?-.014:plait?-.008:.012)*flare+bend+.003*strand-.002*sideFit)
      z-=Math.cos(a)*((bob?-.009:.018)*low+bend)+swing*(.116+.013*strand)*Math.tanh(drop/.156)
      // Near the collar a long lock falls down the chest. Let the
      // rest fall behind the shoulder instead of bridging the gap.
      if(over){
        z+=ease((drop-.095)/.084)*(.038*bump(r,2.1,.22)-.005*strand)
        x-=Math.sin(a)*.021*swing*ease((drop-.096)/.116)
      }
      // Curving back in below the ear brings the front locks closer
      // to the cheek without moving the hair across the throat.
      if(tucked)z+=.016*low*(1-jaw)
      else if(hair!=='long')z-=.011*cheek*jaw
      if(bob||plait)x+=Math.sin(a)*.009*bump(h*.001,.035,.063)
      if(plait)x*=1-.16*flare
      y=h*.001
    }
    // Give the helix room under a loose lock. A tucked side goes
    // behind it, so no extra volume is needed there.
    if(!tucked&&h<190)x+=Math.sign(x)*.015*bump(z,.003,.045)*bump(y,.087,.05)
    // Taper both the outline and the lining towards each point.
    if(j===8&&h<65){
      const taper=bob?.945+.019*strand:.94+.045*strand
      x*=taper
      z*=taper
    }
    const p:XYZ=[x,y,z]
    sweep[40*j+i]=p
    const tone=shade(colour,(.96+.095*strand)*(1-.38*split))
    const fringe=ease((v-.78)/.22)*front
    const thin=fringe*(.55+.18*strand)*ease((y-.06)/.07)
    const skin=looseSkin(y)
    return clay.comb(clay.vertex(onShoulder(look,hairPoint(look,p)),tone,skin,grain(i),thin),scalpNormal(x,y,z,true),.85)
  }))
  clay.sheet(rows,true)
  clay.lid(rows[0],hairPoint(look,[0,.243,.004]),colour,crown,true)
  // Curl the hem inwards. The same fibres run from the tips all the way
  // back to the scalp, following the wave over either shoulder.
  const inside=[rows[8]]
  for(const j of [8,5]){
    inside.push(rows[j].map((_,i)=>{
      const [x,y,z]=sweep[40*j+i],t=j===8?.935:.828
      const p=hairPoint(look,[x*t,y+.006,z*t])
      const ink=shade(colour,.82+.09*Math.sin(i*3.4))
      const thin=j===8?.7*ease((y-.13)/.039):0
      const v=clay.vertex(onShoulder(look,p),ink,looseSkin(y),grain(i),thin)
      return clay.comb(v,[-x*8,.42,-.57-z*4],.68)
    }))
  }
  clay.sheet(inside,true)
  clay.lid(inside.at(-1)!,hairPoint(look,[0,.137,.004]),shade(colour,.67),crown)
}

function parting({hair,face}:Look){
  const side=hair==='side'||hair==='bob'&&face.bridge<.5||hair==='waves'&&face.bridge<.3||hair==='long'&&face.cheek>.47
  return side?(face.bridge>.5?23:17):20
}

/** A gathered tail has its own outline behind the head. Narrow the
 * base into a tie and turn the ends in above the coat. */
export function knot(clay:Clay,look:Look,colour:Ink){
  const bun=look.hair==='bun',pair=look.hair==='pigtails'
  const rolls=bun?[[235,4,91],[231,20,93],[217,34,96],[196,40,98],[178,34,99],[164,19,99],[160,3,95]]:
    [[175,5,85],[165,17,102],[153,12,119],[139,25,129],[102,29,143],[56,23,149],[14,16,157],[-17,8,162],[-37,1,160]]
  const n=pair?8:12
  for(const side of pair?[-1,1]:[0]){
    const rows=rolls.map(([h,r,d],j)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n+(bun?.68:.14)*j
      const radius=r*(1+.11*Math.cos(5*a+j*.41))
      const x=side*(56+j*5)+(pair?.68:1)*radius*Math.sin(a)+.11*(h-170)*(look.face.bridge-.5)
      const z=(pair?.74:1)*d-radius*Math.cos(a)
      const p=hairPoint(look,[x*.001,(h+2*Math.cos(a*3))*.001,z*.001])
      // A soft bundle turns through the tie and tapers into loose ends.
      // Fold the coordinate round the tail so the last face has the
      // same strand spacing as the first one.
      const narrow=ease((70-h)/107)
      const tone=shade(colour,.89+.064*Math.sin(i*2+j*.2)-.17*bump(h,153,9))
      const v=clay.vertex(p,tone,[bones.head,bones.neck,.38*ease((.04-h*.001)/.09)],Math.min(i,n-i)*.017,.13+.47*narrow)
      return clay.comb(v,[Math.sin(a),-.19*narrow,-Math.cos(a)],bun?.22:.68)
    }))
    clay.sheet(rows,true)
    for(const j of [0,rolls.length-1]){
      const [h,,d]=rolls[j]
      clay.lid(rows[j],hairPoint(look,[side*(56+j*5)*.001,h*.001,(pair?.74:1)*d*.001]),colour,crown,!j)
    }
  }
}

// The largest backpack and both straps are built after the hair.
export const bagVertices=268,bagFaces=424

/** Once the eyes, fingers and both ties fit, share the loose hair
 * allowance between the ends. Each lock takes nine points and seven
 * triangles visible from both sides. */
function tailEnds(clay:Clay,look:Look,colour:Ink){
  const pair=look.hair==='pigtails',tails=pair?2:1,rand=dice(look.hairBase,72)
  const count=Math.floor(Math.min(pair?7:13,(clay.freeVertices-bagVertices)/(9*tails),(clay.freeFaces-bagFaces)/(14*tails)))
  for(const side of pair?[-1,1]:[0]){
    for(let k=0;k<count;k++){
      const a=(k+.5*rand())*2*Math.PI/count
      const reach=.68+.41*rand(),wave=rand()-.5,thin=pair?.64:1
      const tone=shade(colour,.75+.43*rand())
      const rows=Array.from({length:5},(_,j)=>{
        const t=j/4,h=89-reach*137*t
        const d=(pair?.74:1)*(146+17*t),r=(21+5*Math.sin(t*5)+7*wave-6*t*t)*thin
        const turn=a+.42*t+.38*wave
        const width=thin*[1.8,4.2,3.8,1.7,0][j]
        const point=(sign:number)=>{
          const x=side*(78+t*18)+r*Math.sin(turn)+sign*width*Math.cos(turn)+wave*t*19
          const z=d-r*Math.cos(turn)+sign*width*Math.sin(turn)
          const p=hairPoint(look,[x*.001,h*.001,z*.001])
          const v=clay.vertex(p,tone,[bones.head,bones.neck,.38*ease((40-h)/90)],.01*(k+1)+.001*sign*width,.11+.46*t*t)
          return clay.comb(v,[Math.sin(turn),-.12,-Math.cos(turn)])
        }
        const left=point(-1)
        return [left,width?point(1):left]
      })
      clay.sheet(rows,false)
      clay.sheet(rows.reverse(),false)
    }
  }
}

/** Short tufts sit on the shaped jaw, including the edge of the cheek.
 * Keep the root on the same joint as the skin when the mouth moves. */
export interface Whisker {p:XYZ;bone:Skin;paint:Ink;coverage:number;lip:boolean}
export function growBeard(clay:Clay,look:Look,roots:Whisker[],colour:Ink){
  const full=look.beard==='full',shaved=look.beard==='stubble'
  const random=dice(look.hairBase,Math.floor(look.face.chin*991))
  // Retain at least half the loose hair allowance for the scalp.
  const count=Math.floor(Math.min(full?195:shaved?66:127,roots.length,(clay.freeVertices-bagVertices)/6,(clay.freeFaces-bagFaces)/2))
  // Reserve some of the grey tufts for the lower contour, where
  // scattered pale ends break up the continuous edge of the jaw.
  const silver=full?ease((.88-look.hairLeft)/.31):0
  const rim=silver?roots.filter(({p})=>p[1]<headPivot[1]+.014&&p[2]<headPivot[2]-.043):[]
  const ends=Math.min(rim.length,Math.round(count*.28*silver))
  clay.of('hair',()=>{
    for(let i=0;i<count;i++){
      const end=i<ends
      const pool=end?rim:roots
      const slot=end?(i+random())/ends:(i-ends+random())/(count-ends)
      const {p:[x,y,z],bone,paint,coverage,lip}=pool[Math.floor(slot*pool.length)]
      const side=Math.sign(x),across=random()-.5
      const chin=ease((headPivot[1]+.044-y)/.036)
      const length=(end?.0085:lip&&!shaved?.0039:shaved?.0012:full?.005+.0027*chin:.0031)*(.42+.96*random())*(.63+.37*coverage)
      const width=(end?.00118:shaved?.00027:lip?.00042:full?.00076+.00052*chin:.00063)*(.68+.58*random())
      const angle=Math.atan2(x,headPivot[2]-z),nx=Math.sin(angle),nz=-Math.cos(angle)
      const drift=(lip?side*.87:end?-.16*nx:-.32*nx)+across*.47
      // The short hairs catch more direct sun than the skin between them.
      // Keep pale tips close to the jaw colour instead of bright streaks.
      const shadeAtRoot=(.79+.32*random())*(1-.21*ease(paint[0]/.35)),start=.002+.008*random()
      const fibre=blend(paint,colour,shaved?.04:.13+.48*coverage)
      const height=length*(lip?.35:.23+.15*random())
      const vertex=(t:number,s:number)=>{
        const travel=drift*length*t+width*s
        const rise=t*height+.00026
        const point:XYZ=[x+rise*nx-travel*nz,y-t*length,z+rise*nz+travel*nx]
        const v=clay.vertex(point,shade(fibre,shadeAtRoot*(.8+(end?.37:.21)*t)),bone,start+s*width,t?.52:.18)
        return clay.comb(v,[nx-s*.21*nz,-.24+.29*across,nz+s*.21*nx])
      }
      clay.face(vertex(0,-1),vertex(0,1),vertex(1,0))
    }
  })
}

/** The forty columns of the sweep in scripts/people/groom.py run from
 * the nape, over the left temple, across the brow and back to the nape.
 * A loose lock starts inside the fitted sweep. Its neighbours can share
 * the direction of the comb without sharing the same tip. */
export function dressHair(clay:Clay,look:Look,sweep:XYZ[],fringe:number,colour:Ink){
  // Reserve the largest backpack and both straps. Each lock uses nine
  // vertices and ten triangles, up to 1,500 extra triangles per head.
  const limit=Math.floor(Math.min(150,(clay.freeVertices-bagVertices)/9,(clay.freeFaces-bagFaces)/10))
  if(limit<=0)return
  const part=parting(look)
  const {hair,head,hat}=look,covered=hat!=='none'
  const parted=!covered&&(hair==='long'||hair==='waves'||hair==='braids'||hair==='bob')
  const tight=hair==='buzz'||hair==='undercut',curly=hair==='afro'||hair==='curls'
  const base=blend(colour,ink(look.hairBase),look.hairLeft*.6),skin=ink(look.skin)
  const diceRoll=dice(look.hairBase,Math.floor(look.face.bridge*1031))
  const noise=()=>2*diceRoll()-1
  // Sample the shaped head, including the tuck under a hat.
  function point(u:number,v:number):XYZ{
    const j=Math.min(7,Math.floor(v)),i=Math.floor(u),s=u-i,t=v-j
    const a=40*j+(i+40)%40,b=40*j+(i+41)%40
    const axis=(k:number)=>lerp(lerp(sweep[a][k],sweep[b][k],s),lerp(sweep[a+40][k],sweep[b+40][k],s),t)
    return [axis(0),axis(1),axis(2)]
  }

  if(!covered&&(hair==='bun'||hair==='ponytail'||hair==='pigtails')){
    // In plan, the hairline is the eighth ring and the tie sits
    // behind the crown. Sample the fitted surface along each radius.
    const tie=tieRing(hair)
    clay.of('hair',()=>{
      if(hair!=='bun')tailEnds(clay,look,colour)
      const n=Math.floor(Math.min(78,(clay.freeVertices-bagVertices)/17,(clay.freeFaces-bagFaces)/15))
      for(let i=0;i<n;i++){
        const a=(i+.34*noise())*2*Math.PI/n
        const hue=shade(colour,.94+.09*noise()),width=.023+.011*noise()
        const root=7.17+.28*noise(),target=tie+.22*noise()
        const sideTie=Math.sign(Math.sin(a))*tieSide(hair)
        const rows=Array.from({length:9},(_,j)=>{
          const t=j/8,arc=Math.sin(t*Math.PI)
          const edge=(side:number)=>{
            const angle=a+side*width*(.1+.9*arc)
            const x=lerp(root*Math.sin(angle),sideTie,t),z=lerp(root*Math.cos(angle),-target,t)
            const [px,h,pz]=point(20+Math.atan2(x,z)*20/Math.PI,Math.min(8,Math.hypot(x,z)))
            const normal=scalpNormal(px,h,pz,false)
            const lift=(.00032+.0023*arc-.0021*(1-t)**5-.0016*t**8)/Math.hypot(...normal)
            const p=hairPoint(look,[px+normal[0]*lift,h+normal[1]*lift,pz+normal[2]*lift])
            const v=clay.vertex(p,j?hue:blend(hue,skin,.38),crown,i*.007+side*.0025,j?.22:.68)
            return clay.comb(v,normal)
          }
          const left=edge(-1)
          return [left,j===8?left:edge(1)]
        })
        clay.sheet(rows.reverse(),false)
      }
    })
    return
  }

  // Short arcs emerge from the fitted hair and turn back into it.
  // Eight points per curl leave room for a second row at the hairline.
  const adult=look.age>=17&&!covered
  if(curly&&adult){
    const coils=hair==='afro'
    const rings=[9,15,21,26,30,32,35]
    const layers=limit*9/(8*rings.reduce((a,b)=>a+b))
    clay.of('curls',()=>rings.forEach((count,row)=>{
      const n=Math.floor(count*layers)
      for(let i=0;i<n;i++){
        const u=(i+.45*(row%2)+.32*noise())*40/n
        const v=1+(Math.max(0,row+.29*noise())/(rings.length-1))**.81*6.86
        const [x,y,z]=point(u,Math.min(8,v))
        const len=Math.hypot(x,z),sx=x/len,sz=z/len
        const up=Math.max(0,y-.136),norm=Math.hypot(len,up),ny=up/norm,radial=len/norm
        const radius=(coils?.007:.0105)*(1+.25*noise()),turn=noise()*Math.PI
        const tone=shade(base,.97+.16*noise())
        const lift=.006+.003*noise(),width=coils?.003:.004
        const rows=[0,1,2,3].map(j=>{
          const a=turn+j*.93,tip=j===0||j===3
          const h=tip?-.003:lift
          return [-1,1].map(side=>{
            // The ring tangent and the slope towards the brow span
            // the curl. Let the outside edge fray into the silhouette.
            const r=radius+side*width*(tip?.46:1)
            const along=r*Math.cos(a),down=r*Math.sin(a),out=down*ny+h*radial
            const p=hairPoint(look,[x+out*sx-along*sz,y+ny*h-down*radial,z+out*sz+along*sx])
            const vertex=clay.vertex(p,shade(tone,tip?.76:1),crown,r,tip?.14:side<0?.21:.44)
            return clay.comb(vertex,[sx*radial,ny,sz*radial],.72)
          })
        })
        clay.sheet(rows,false)
      }
    }))
    return
  }

  if(adult&&(hair==='buzz'||hair==='thinning'))return
  // The upper part rests against the fitted sweep. Only the last
  // three triangles need a reverse face where the tip comes free.
  function lock(u:number,layer:'edge'|'part'|'crown'){
    const a=noise(),b=noise(),c=noise()
    const edge=layer==='edge',divide=layer==='part',dir=Math.sign(u-part)||1
    const front=ease((8-Math.abs(u-20))/4),at=point(u,8)
    const long=ease((.065-at[1])/.115),fine=edge&&c<.42
    const clipped=adult&&(tight||hair==='short'||hair==='receding')
    const bangs=adult&&edge&&front>0&&(hair==='fringe'||hair==='side'||parted)
    if(adult&&!parted&&at[1]>.024&&at[2]>.01)return
    const fall=clipped?.34:tight?.49+front*.38:curly?1.18:1
    if(clipped&&(!front||tight&&edge))return
    // A long lock needs a column of hair beyond its root for the turn.
    if(adult&&hair==='receding'&&Math.abs(u-20)>4.5)return
    const width=(fine?.0024:edge?.0054:divide?.0034:.0058)*(.98+.36*b)*(clipped?.26:bangs?.41:parted&&front?.55:1)
    const lift=(fine?.002:edge?.0026:.0015)*fall*(.89+.44*a)
    const brow=parted&&hair==='bob'&&part===20&&edge?front:0
    const drop=edge?(.007+.005*a+(parted?.017:.006)*long+front*(fringe+.008+.007*b))*(parted&&front?.46:fall)+brow*(.007+.005*c):0
    const start=divide?3.5+2.35*b:edge?(covered?6.7:5.52+1.38*b):1.29+1.14*b
    const end=divide?Math.min(7.9,start+3.48):edge?8:Math.min(7.9,start+5.25+.95*c)
    const wave=Math.sin(u*Math.PI/5+look.face.bridge*6)
    const flow=divide?dir*(2.45+.84*b):front*dir*(tight?.35:1.04)+(.5+.51*long)*wave+.34*a
    const tone=shade(blend(base,colour,.5+.45*c),.98+(edge?.2:.095)*a)
    const across=.04+.19*(.5+.5*b)
    let left=0,right=0
    for(let j=0;j<=4;j++){
      const t=j/4,arc=Math.sin(Math.PI*t)
      const col=u+flow*(divide?t:t-1)+arc*(curly?.68:.27)*(b+wave)
      const [x,y,z]=point(col,lerp(start,end,t))
      const radial=Math.hypot(x,z)||1,up=Math.max(0,y-.139)*1.13
      const norm=Math.hypot(radial,up),nx=x/norm,ny=up/norm,nz=z/norm
      const out=j===0?-.001:lift*(arc+(edge?t*.78:.06))+(parted&&edge?.0027*arc*(a+.42):0)
      const curl=curly?.003*Math.sin(t*7+a*3):0
      // Follow the slope of the forehead as each fine end leaves the hairline.
      const tip=drop*t*t*t
      const h=y+ny*out-tip
      const wide=width*(j===0?.21:j===1?.8:j===2?1:j===3?.43:0)
      const paint=shade(clipped||bangs?blend(tone,skin,.24*t):tone,edge?.93+.15*arc:1)
      const vertex=(side:number)=>{
        const offset=side*wide+curl
        const px=x+nx*out-z/radial*offset,pz=z+nz*out+x/radial*offset-brow*tip*.22
        const point:XYZ=[head*px,headPivot[1]+head*h,headPivot[2]+head*pz]
        const v=clay.vertex(parted?onShoulder(look,point):point,paint,parted?looseSkin(h):[bones.head,bones.neck,ease(-h/.1)],
          across+side*wide,(1-.75*long)*(j===4?.64:j===3?.34:side<0?.27:.14))
        // The crown reads as one surface. Only the free ends turn
        // away from it and take a highlight of their own.
        return clay.comb(v,edge&&j>=2?[nx-side*.12*z/radial,ny+.09*arc,nz+side*.12*x/radial]:scalpNormal(px,h,pz,long>0))
      }
      const l=vertex(-1),r=j===4?l:vertex(1)
      if(j){
        clay.face(left,right,r)
        if(l!==r)clay.face(left,r,l)
        if(j>=3){
          clay.face(right,left,r)
          if(l!==r)clay.face(r,left,l)
        }
      }
      left=l;right=r
    }
  }
  clay.of(curly?'curls':'hair',()=>{
    // Allocate the silhouette first, even on a coat with every accessory.
    const edge=Math.min(covered?40:parted?96:77,limit)
    for(let i=0;i<edge;i++){
      const u=(i+.5+noise()*.43)/edge
      const col=covered?(u*27+26.5)%40:u*40
      lock(col,'edge')
    }
    if(covered)return
    const split=tight||curly?0:Math.min(16,limit-edge)
    for(let i=0;i<split;i++)lock(part+(i%2?1:-1)*(.14+.24*noise()**2),'part')
    const crown=limit-edge-split
    for(let i=0;i<crown;i++)lock((i+.5+.43*noise())*40/crown,'crown')
  })
}
