import {blend,bones,bump,Clay,complexion,curve,drape,ease,ink,inShoe,joint,lerp,limb,shade,type Form,type Ink,type Skin,type Stuff,type XYZ} from './clay.js'
import {buildHead} from './head.js'
import type {Look} from './look.js'
import {bigFoot,bodyTone,buildCoat,buildCuff,buildRuff,buildSuitHead,buildTail,limbTone,paw,suitSocks,type Suit} from './suit.js'

/** 0 for far away, 1 for across the saloon, 2 for the next seat. */
export type Detail=0|1|2
/** Joints of a person who stands straight, in shares of an adult of 1.76 m. */
export const hip:XYZ=[.092,.961,0],THIGH=.44,SHIN=.44,UPPER=.31,FORE=.267,ANKLE=.09
/** How far the arms stand out while the body is modelled. */
export const SPREAD=.3
/** From the wrist to the knuckles and to the middle joints of the fingers, and the root of the thumb: out of the palm, down and back. */
export const KNUCKLE=.08,TIPS=.112,THUMB:XYZ=[-.005,.016,-.022]
export const handSize=({age,form}:Look)=>age<12?.9:lerp(1.02,.91,form)
export const shoulderOf=({form,age,girth,shoulders=0}:Look)=>(age<12?.137:lerp(.153,.132,form))+Math.max(0,girth-1)*.03+shoulders
const TORSO=hip[1]
export const SHOULDER=.401

// Two muscles descend from the skull and spread into the shoulders.
// Both the fitted shirts and the sculpted coats expose this same slope.
export function neckVertex(clay:Clay,p:XYZ,skin:Ink,tone:number,bone:Skin){
  const [x,y,z]=p
  // The attachment under the ear is narrower than the muscle
  // fanning out towards the clavicle. Leave the collar seam fixed.
  const flare=ease((y-1.433)/.034)*ease((1.53-y)/.062)
  let side=x*(1+.12*flare),depth=z+(z+.031)*.085*flare
  if(z>-.018&&y>1.44){
    const back=ease((z+.018)/.035),rise=ease((y-1.44)/.034),high=ease((y-1.485)/.042)
    const spread=back*rise*(1-high)
    const ridge=bump(Math.abs(x),.019+.013*ease((1.5-y)/.05),.014)-bump(x,0,.017)
    side*=1+.09*spread*ease((1.5-y)/.04)
    depth+=.0034*spread*ridge
    tone+=.095*spread*ridge-.23*back*high
  }
  return clay.vertex([side,y,depth],shade(skin,tone),bone)
}

// Height above the hips, half width, front and back.
const broad=curve([[.505,.062,.052,.064],[.478,.108,.06,.076],[.448,.155,.075,.092],[.4,.166,.099,.107],[.34,.164,.117,.112],[.28,.153,.115,.108],
  [.2,.137,.107,.099],[.1,.131,.102,.091],[.02,.15,.106,.104],[-.05,.165,.105,.118],[-.11,.165,.102,.12]])
const slender=curve([[.505,.055,.047,.057],[.478,.091,.056,.069],[.448,.131,.068,.083],[.4,.144,.088,.093],[.34,.144,.109,.1],[.28,.135,.104,.093],
  [.2,.116,.09,.087],[.1,.113,.087,.085],[.02,.152,.098,.106],[-.05,.169,.102,.123],[-.11,.171,.101,.124]])
const legWidth=curve([[-.08,.088,.092,.1],[-.16,.083,.088,.092],[-.26,.073,.079,.081],[-.36,.062,.066,.066],[-.44,.056,.061,.057],[-.52,.053,.052,.064],
  [-.6,.052,.048,.068],[-.7,.043,.041,.053],[-.8,.036,.037,.042],[-.88,.037,.039,.043]])
const armWidth=curve([[0,.049,.055],[-.08,.05,.054],[-.17,.045,.049],[-.27,.039,.042],[-.31,.038,.041],[-.37,.04,.044],[-.44,.037,.041],[-.52,.029,.035],[-.577,.024,.031]])

const angles=[[0,62,90,118,180],[0,32,62,90,118,148,180],[0,14,28,42,56,70,90,110,124,138,152,166,180]]
const full=(half:readonly number[])=>[...half,...half.slice(1,-1).reverse().map(a=>360-a)].map(a=>a*Math.PI/180)
const heights=[[.5,.448,.385,.3,.14,.02],[.503,.478,.448,.385,.3,.22,.12,.05,-.01],[.507,.494,.478,.463,.448,.432,.412,.385,.36,.345,.33,.3,.25,.19,.13,.08,.035,-.005,-.04]]
const holes=[[.448,.3],[.448,.3],[.448,.3]] as const
const legRows=[[.44,.82],[.17,.33,.44,.55,.7,.82],[.14,.2,.27,.34,.385,.42,.455,.49,.535,.6,.68,.76,.81]]
/** Where the arm has its full shape, and the rings that lead there. */
const ARM=.13,domes=[[.055],[.035,.085],[.018,.036,.055,.075,.095,.114]]
const armRows=[[.31,.56],[.14,.25,.31,.37,.47,.56],[.14,.17,.22,.265,.289,.302,.317,.333,.355,.41,.46,.48,.5,.518,.536,.565]]

/** The outside of the clothes round the trunk. */
export function trunk({form,girth,belly,age}:Look,a:number,y:number,ease_:number,quilt=0):[number,number,number]{
  const s=broad(y),q=slender(y)
  const wide=lerp(1,girth,ease((.47-y)/.1)),c=Math.cos(a),n=Math.sin(a)
  const at=(i:number)=>lerp(s[i],q[i],age<12?.35:form)*wide*(age<12?.9:1)
  const round=1-ease((y-.44)/.05),room=ease_*(.35+.65*round)+quilt
  const chest=age>13?ease((form-.5)*3)*.024*bump(y,.315,.062)*bump(Math.abs(n),.48,.36)*Math.max(0,c)*girth:0
  const front=belly*.085*bump(y,.1,.13)*Math.max(0,c)**1.4
  // The rib cage is rounder than the hips.
  const hips=1-ease((y-.015)/.13),x=Math.sign(n)*Math.abs(n)**(1-.12*hips),z=Math.abs(c)**(1-.1*hips)
  return [x*(at(0)+room),TORSO+y,c>0?-z*(at(1)+room)-chest-front:z*(at(2)+room*.8)]
}
/** Cloth round the hips follows both thighs. `z` tells the front of a skirt or a long coat from its back. */
function skinAt(x:number,y:number,z=0):Skin{
  if(y>.47)return [bones.torso,bones.neck,Math.min(1,(y-.47)/.05)*.5]
  if(y>-.03)return joint(y,.11,bones.pelvis,bones.waist,bones.torso)
  if(z&&y<=-.13){
    // It hangs from the leg that is out furthest, so that no leg comes through between the two.
    const low=y<-.46
    return [z<0?low?drape.frontLow:drape.front:low?drape.backLow:drape.back,limb(Math.sign(x)||1,low?'shin':'thigh'),ease((Math.abs(x)-.06)/.09)]
  }
  // The sides go with their own leg, and the cloth between them with both.
  if(Math.abs(x)>.05&&y>-.6)return legSkin(Math.sign(x),-y)
  const w=ease(.5+x/.1)
  if(y>-.13)return [limb(-1,'hip'),limb(1,'hip'),w]
  if(y>-.46)return [limb(-1,'thigh'),limb(1,'thigh'),w]
  return [limb(-1,'shin'),limb(1,'shin'),w]
}
const legSkin=(side:number,t:number):Skin=>t<.3?joint(t-.05,.1,bones.pelvis,limb(side,'hip'),limb(side,'thigh')):
  joint(t-THIGH,.075,limb(side,'thigh'),limb(side,'knee'),limb(side,'shin'))
export const armSkin=(side:number,t:number,reach=.055):Skin=>t<.18?joint(t-.045,.085,bones.torso,limb(side,'shoulder'),limb(side,'upper')):
  t<.5?joint(t-UPPER,reach,limb(side,'upper'),limb(side,'elbow'),limb(side,'fore')):[limb(side,'fore'),limb(side,'hand'),ease((t-.53)/.06)*.7]

interface Cut {ease:number;hem:number;sleeve:number;cuff:number;quilt:number;collar:'none'|'shirt'|'high'|'hood'|'lapel'|'round';front:'none'|'zip'|'buttons'}
const cuts:Record<Look['top'],Cut>={
  tee:{ease:.011,hem:-.07,sleeve:.17,cuff:.018,quilt:0,collar:'round',front:'none'},
  shirt:{ease:.012,hem:-.085,sleeve:.565,cuff:.008,quilt:0,collar:'shirt',front:'buttons'},
  sweater:{ease:.018,hem:-.06,sleeve:.565,cuff:.008,quilt:0,collar:'round',front:'none'},
  hoodie:{ease:.023,hem:-.055,sleeve:.565,cuff:.009,quilt:0,collar:'hood',front:'none'},
  jacket:{ease:.026,hem:-.07,sleeve:.57,cuff:.013,quilt:0,collar:'high',front:'zip'},
  puffer:{ease:.035,hem:-.085,sleeve:.57,cuff:.016,quilt:.012,collar:'high',front:'zip'},
  coat:{ease:.03,hem:-.42,sleeve:.57,cuff:.018,quilt:0,collar:'lapel',front:'buttons'},
  parka:{ease:.038,hem:-.25,sleeve:.57,cuff:.017,quilt:0,collar:'hood',front:'zip'},
  raincoat:{ease:.036,hem:-.32,sleeve:.57,cuff:.022,quilt:0,collar:'hood',front:'zip'},
  dress:{ease:.008,hem:-.47,sleeve:.17,cuff:.014,quilt:0,collar:'round',front:'none'},
  work:{ease:.033,hem:-.09,sleeve:.57,cuff:.015,quilt:0,collar:'high',front:'zip'},
  blazer:{ease:.022,hem:-.115,sleeve:.565,cuff:.01,quilt:0,collar:'lapel',front:'buttons'},
  robe:{ease:.026,hem:-.55,sleeve:.5,cuff:.03,quilt:0,collar:'lapel',front:'none'},
  towel:{ease:.016,hem:-.46,sleeve:.03,cuff:.002,quilt:0,collar:'none',front:'none'},
  uniform:{ease:.028,hem:-.08,sleeve:.57,cuff:.013,quilt:0,collar:'high',front:'zip'},
  suit:{ease:.036,hem:-.06,sleeve:.565,cuff:.004,quilt:0,collar:'none',front:'none'},
}
export interface Omit {head?:boolean;hands?:boolean;feet?:boolean;bag?:boolean}

/** How much cloth is crumpled along a sleeve, a leg and the trunk: where it bends, where it gathers and where it is pulled. */
export const sleeveFolds=(t:number)=>.12+.95*bump(t,UPPER,.075)+.75*bump(t,.53,.045)+.55*bump(t,.08,.06)
/** Shape the cloth in the straight leg's frame, before the knee bends.
 * Positive z faces the cushion. The front stretches across the kneecap
 * while the back gathers between calf and thigh. */
export function seatedTrouser(clay:Clay,side:number,[x,y,z]:XYZ,tone:Ink,bone:Skin,slack:number,boots:boolean){
  const down=hip[1]-y,dx=x-side*hip[0]
  const across=side*dx/.09,back=ease((z+.025)/.07)
  const seat=ease((down-.08)/.095)*ease((.39-down)/.09)
  const lap=bump(down+.026*across,.146,.034)*(1-back)
  const knee=bump(down,THIGH,.094)
  const crease=bump(down+.018*across,THIGH,.033)*back
  const hem=boots?0:ease((down-.73)/.11)
  const breakAtShoe=hem*bump(down-.013*across,.81,.021)
  const fold=.07*lap+.13*crease+.086*breakAtShoe
  const radius=1-.12*seat-.16*knee-.085*bump(down,.61,.12)-fold
  // Wide trousers can cross the centreline in the standing mesh.
  // Keep the two inner seams separate below the fork of the trousers.
  const inside=ease(-across)*ease((down-.08)/.095)
  const w=hip[0]*side+dx*radius*(1-.21*inside)
  const depth=z*(1-fold-.16*seat*back-.22*knee*back+.047*bump(down,THIGH,.05)*(1-back))
  const drop=hem*(.019*back+.011*across*side+.012)
  return clay.vertex([w,y-drop,depth],shade(tone,1-2.25*fold-.13*inside+.1*knee*(1-back)-.12*back*seat),bone,slack)
}

const legFolds=(t:number)=>.07+.6*bump(t,.12,.06)+.75*bump(t,THIGH+.01,.07)+1.1*bump(t,.8,.065)
export const trunkFolds=(a:number,y:number)=>.05+.8*bump(y,.08,.07)*(.45+.55*Math.abs(Math.sin(a)))+.75*bump(y,.31,.09)*Math.abs(Math.sin(a))**3+.25*bump(y,-.05,.05)

/** Metres of cloth gathering above the waistband. A strap pulls up one
 * side. When seated the front bunches up and the back stretches flat.
 * The pocket, facing and outer layer all follow the same fold. */
export function gathers(look:Look,seated:boolean){
  const hip=Math.max(-.05,Math.min(.05,(look.legs??1)-1))
  const slope=look.bag==='tote'?.054:look.bag==='crossbody'?(look.bagInk%2?-.054:.054):hip*.7
  const waist=.073+hip*.45+(seated?.032:0),slack=1-.55*ease((look.girth-.93)/.32)
  return (a:number,y:number)=>{
    const side=Math.sin(a),front=Math.cos(a),u=y-waist-slope*side-.043*side*side
    const fold=.014*bump(u,0,.043)-.008*bump(u,.047,.028)+.006*bump(u,.091,.036)
    return slack*fold*(seated?1+front:.52+.48*Math.abs(side))*ease((.32-y)/.08)
  }
}
const stuffOf:Partial<Record<Look['top'],Stuff>>={sweater:'knit',hoodie:'knit',robe:'knit',towel:'knit',jacket:'shell',puffer:'shell',parka:'shell',raincoat:'shell',uniform:'shell',coat:'wool',blazer:'wool'}

// Sample at garment height above the hips in both meshes. Keep the
// repeats broad enough to read on the sparse rings across the street.
const inBand=(y:number)=>y>.21&&y<.32||y<.005
export function fabricDye(look:Look,main:Ink,second:Ink,a:number,y:number):Ink{
  if(look.trim==='check'){
    const warp=Math.cos(8*a)>0,weft=Math.cos(44*y)>0
    return blend(main,second,(Number(warp)+Number(weft))*(look.top==='coat'?.065:.19))
  }
  if(look.trim==='bands')return inBand(y)?blend(main,second,.65):main
  return y>.29?blend(main,second,.45):main
}

export function wornDenim(dye:Ink,wear:number,down:number,z:number){
  const front=ease(-z/.08)
  return blend(dye,ink(0xa6b2b8),wear*front*(.57*bump(down,.26,.14)+bump(down,.46,.085)))
}

// Keep the same weave when a passenger crosses the five metre boundary.
// Coated rainwear still catches the sky along its folds.
export function topFabric(look:Look):Stuff{
  const {top}=look
  if(look.legs&&(top==='jacket'||top==='parka'||top==='puffer'))return 'cloth'
  return stuffOf[top]??'cloth'
}

/** The whole person as one mesh, standing straight with the arms a little out. A `spare` one leaves out what nobody sees on the screen of a phone. */
export function buildFigure(look:Look,detail:Detail,omit:Omit={},seated=false,quality:'spare'|'normal'|'portrait'='normal'):Form{
  const clay=new Clay()
  appendFigure(clay,look,detail,omit,seated,quality)
  return clay.form()
}

/** Light clothing needs open sleeves, bare legs or a skirt. Use the same
 * cuts and hanging folds over the close rig as on the rest of the street. */
export function dressFigure(clay:Clay,look:Look,seated:boolean,part:'clothes'|'shoes',wrist:(side:number)=>number){
  appendFigure(clay,look,2,{head:true,hands:true,bag:true},seated,'portrait',part,wrist)
}

function appendFigure(clay:Clay,look:Look,detail:Detail,omit:Omit,seated:boolean,quality:'spare'|'normal'|'portrait',part?:'clothes'|'shoes',wrist?:(side:number)=>number){
  const {suit}=look,furry=suit&&look.top==='suit'?suit:undefined
  const near=detail===2,spare=quality==='spare',fine=near&&!spare
  const {girth}=look,main=ink(look.topInk),second=ink(look.second),skin=part?complexion(look.skin):ink(look.skin)
  const closed=near&&quality==='portrait'&&!part
  const rolled=quality==='portrait'&&look.legs&&look.top==='shirt'&&look.bare
  const plain=rolled?{...cuts.shirt,sleeve:.245}:cuts[look.top],young=look.age<12,skirt=look.bottom==='skirt'||look.bottom==='midi'||look.bottom==='gown'
  // A short top goes inside a skirt. A long one hides its upper part.
  const tucked=skirt&&plain.hem>-.12,open=!skirt&&look.top!=='dress'&&look.top!=='robe'&&look.top!=='towel'
  // A long coat opens over the thighs of somebody who sits, so its front ends at the hips.
  const cut=seated&&!skirt&&look.top==='tee'?{...plain,ease:.016}:tucked?{...plain,hem:.03}:seated&&plain.hem<-.12&&open?{...plain,hem:-.1}:plain
  // Match the tucked trousers of the close winter mesh. Other figures
  // wear boots over tights and slim trousers, and under wide ones.
  const winterBoots=look.legs!==undefined&&look.shoes==='boots'&&!furry&&!skirt
  const tall=winterBoots||!furry&&look.shoes==='boots'&&look.bottom!=='jeans'&&look.bottom!=='wide'&&look.bottom!=='work'
  const cols=full(angles[detail]),n=cols.length
  // Down stands off the body, and what is tight has nothing to fold.
  const limp=furry||look.top==='towel'?0:look.top==='puffer'?.035:look.top==='shirt'||look.top==='raincoat'?.12:look.top==='blazer'?.06:look.top==='sweater'?.08:.1
  const lean=look.age<18?.88:1,joints=shoulderOf(look)
  const gather=part==='clothes'?gathers(look,seated):undefined
  // The throat slopes forwards inside a buttoned collar. Fit the
  // stand, folded points and shirt front over the same opening.
  const stand=gather&&cut.collar==='shirt'
  const fitCollar=(p:[number,number,number],a:number,y:number)=>{
    const rim=ease((y-.438)/.069)
    p[0]*=1+rim*(.07+.28*Math.max(0,girth-1))
    p[2]-=rim*(.015+.009*Math.max(0,Math.cos(a))+.028*Math.max(0,girth-1))
  }
  // Slack collects under one sleeve, where the shirt meets the waist
  // and above the hem. Taper each fold out before it reaches a seam.
  const adultTee=!!gather&&look.age>=18&&look.top==='tee'
  const jersey=!!gather&&look.top==='tee'&&!tucked
  const drapeAt=(a:number,y:number,shadow=false)=>{
    if(y<=cut.hem||y>=.326)return 0
    const side=Math.sin(a),s=Math.abs(side),reach=ease((y-cut.hem)/.049)*ease((.326-y)/.07)
    const high=y-.146-.136*side*side+.025*side
    const waist=y-.087-.066*side-.017*Math.cos(2*a+.64)
    const low=y-.004+.044*side-.021*Math.sin(2*a)
    // Light falls off across the whole hollow. Where the folds cross,
    // the same patch of cloth shields both from the sky.
    const roll=(u:number,w:number)=>shadow?bump(u,-1.34*w,1.06*w):bump(u,0,w)-.83*bump(u,-1.34*w,.83*w)
    const arm=roll(high,.041)*s,belt=roll(waist,.032)*(.78+.18*side),hip=roll(low,.026)*(.6-.34*side)
    const folds=shadow?Math.max(arm,belt,hip):Math.max(-1,Math.min(1,arm+belt+hip))
    return reach*(1-.64*s**6)*folds
  }
  // Creases die out before the zip and fan out from the side seam.
  const tuck=(a:number,y:number)=>{
    const side=Math.sin(a),slope=.052*side+.024*Math.sin(2*a+girth)
    const u=y-slope
    return (.8*bump(u,.103,.022)-bump(u,.075,.016)+.66*bump(u,.036,.021))*Math.abs(side)
  }
  const surface=(a:number,y:number,lift=0)=>{
    const wave=cut.quilt&&y<.45?cut.quilt*(1-1.6*(2*Math.abs((y/.075%1+1)%1-.5))**2)*ease(Math.abs(Math.sin(a))/.21):0
    const p=trunk(look,a,y,(furry?lerp(-.012,cut.ease,ease((y+.05)/.13)):cut.ease)+lift,wave)
    if(stand&&y>.438)fitCollar(p,a,y)
    if(cut.collar==='round'&&y>.385){
      const dip=.021+.046*Math.max(0,Math.cos(a))
      if(gather){
        // Keep the ribbing outside the neck on the broadest builds.
        const rim=ease((y-.439)/.068)
        p[0]*=1+rim*(.065+.36*Math.max(0,girth-1))
        p[2]-=rim*(.005+.013*Math.max(0,Math.cos(a)))
      }
      p[1]-=dip*ease((y-.385)/.122)
    }
    if(gather&&y>.28){
      // A sloping clavicle carries the sleeve. The side seam narrows
      // towards the shoulder even on a broad torso.
      const rise=ease((y-.28)/.14),side=ease((Math.abs(p[0])-.051)/.105)
      // Keep a small rise where the clavicle ends above the armhole.
      const adult=look.age>=18
      p[1]+=((adult?.006:-.012)*side+.006*bump(Math.abs(p[0]),.143,.029))*rise
      p[0]*=1-((adult?.024:.075)+.22*Math.max(0,girth-1))*side*rise
    }
    if(adultTee&&y>.19&&y<.413){
      // Two shallow folds fan out from the front of the armhole.
      // Let them fade into the chest before the centre of the shirt.
      const x=Math.abs(p[0]),front=Math.max(0,Math.cos(a))
      const pull=bump(x,.104,.062)*bump(y,.301,.091)*front
      const u=y-.32-.47*(x-.122)
      p[2]-=pull*(.008*bump(u,0,.022)-.006*bump(u,-.033,.021)+.005*bump(u,-.061,.016))
    }
    // What is tucked in lies flat under the waistband, and a jacket lies flat under a vest.
    const flat=tucked?ease((y-.05)/.1):look.vest||look.top==='uniform'?.35:1
    if(!furry&&y>-.09&&y<.39){
      const fold=flat*((near?.006*Math.sin(6*a+girth)*bump(y,cut.hem,.05):0)+.009*bump(y,.075,.14)*Math.sin(7*a+8*y)+.006*bump(y,.23,.09)*Math.cos(5*a-17*y))
      p[0]+=Math.sin(a)*fold
      p[2]-=Math.cos(a)*fold
    }
    // Cloth gathers diagonally where the torso bends over the waistband.
    if(near&&!furry&&!cut.quilt&&(gather?y>-.09&&y<.32:y>.03&&y<.25)){
      const pleat=flat*(gather?gather(a,y):.012*bump(y,.095,.082)*Math.sin(72*y+2.6*Math.sin(a)+girth)+.013*Math.max(0,tuck(a,y)))
      p[0]+=Math.sin(a)*pleat
      p[2]-=Math.cos(a)*pleat
    }
    if(jersey){
      const fold=.0095*drapeAt(a,y)
      p[0]+=Math.sin(a)*fold
      p[2]-=Math.cos(a)*fold
    }
    const edge=near&&!furry&&!tucked?(.004*Math.cos(2*a+.4)+.003*Math.sin(5*a+girth*4))*bump(y,cut.hem,.066):0
    p[1]+=edge
    if(y>-.09)return p
    // A skirt or a coat below the hips.
    const drop=-.09-y,flare=look.top==='dress'||skirt?.3:.13
    // The hanging panels of a dress start at the hips and widen towards the hem.
    const fluting=gather&&look.top==='dress'?.016*ease(drop/.35)*Math.sin(8*a+drop*3+look.girth*5):0
    const b=trunk(look,a,-.09,cut.ease+lift+fluting)
    return [b[0]*(1+drop*flare),TORSO+y+edge,b[2]*(1+drop*flare)+(b[2]>0?-.01:0)] as XYZ
  }
  const striped=(y:number)=>look.pattern==='stripes'&&y<.41&&y>-.05&&Math.floor((y+1)/.045)%2===0
  const cloth=(a:number,y:number,dyeAt=y):Ink=>{
    if(furry)return bodyTone(furry,Math.cos(a),y,a)
    if(look.top==='towel')return y>.35?main:shade(second,(y>.3||y<-.36&&y>-.41?.78:1)-.12*bump(Math.sin(a*5),1,.5))
    if(look.top==='work'&&(y<.07&&y>.01||y<.27&&y>.21))return ink(0xdfe3e2)
    const dye=striped(y)||look.pattern==='block'&&y>.26?second:look.trim?fabricDye(look,main,second,a,dyeAt):main
    // Shade the seams. The cloth surface itself follows the body normals.
    const underarm=bump(y,.3,.12)*bump(Math.abs(Math.sin(a)),1,.31)
    const hem=bump(y,cut.hem,.032),neck=bump(y,.46,.05)
    const seam=Math.abs(Math.sin(a)),turn=near?.19*seam**4:0
    const wrinkle=gather?gather(a,y)*17:near&&!cut.quilt&&y>.03&&y<.25?.36*tuck(a,y):0
    // In the hollow a roll blocks part of the sky even when the sun
    // is in front of it. The ridge keeps its original dye.
    const fold=1-.43*underarm-.21*hem-.27*neck-turn+wrinkle
    if(adultTee&&y>.38){
      const x=Math.abs(Math.sin(a)),front=Math.max(0,Math.cos(a))
      return shade(dye,fold-front*x*(.22*bump(y,.414+.031*x,.013)+.19*bump(y,.47,.018)))
    }
    if(jersey){
      const hollow=drapeAt(a,y,true),pale=ease((dye[1]-.23)/.25)
      return shade(dye,fold*(1-hollow*(.6+.2*pale)))
    }
    return cut.quilt&&detail?shade(dye,fold*(Math.abs((y/.075%1+1)%1-.5)>.4?.43:1.12)):shade(dye,fold)
  }

  // Trunk and sleeves share their points round the armholes.
  function top(){
    const extra:number[]=fine&&!cut.quilt&&!furry&&look.top!=='towel'&&look.pattern==='plain'?[.22,.16,.105,.058,.014]:[]
    const last=cut.hem,step=fine?.055:near?.07:detail?.1:.2
    for(let y=-.09;y>last+.05;y-=step)extra.push(y)
    // The cloth and its inside bend alike at the hem.
    if(last<-.12)extra.push(last+.03)
    // Quilt seams and the crowns between them need their own rows even
    // when the passenger is across the aisle.
    const quilting=cut.quilt&&detail?[.2625,.225,.1875,.15,.1125,.075,.0375,0,-.0375,-.075]:[]
    const ys=[...heights[detail].filter(y=>!quilting.length||y>=.3),...quilting,...extra].filter(y=>y>last+.009).sort((a,b)=>b-a)
    ys.push(last)
    const [high,low]=holes[detail],from=ys.indexOf(high),to=ys.indexOf(low)
    const banded=look.pattern!=='plain'||look.top==='work'||look.top==='towel'
    const tones=banded?ys.slice(1).map((y,r)=>cols.map(a=>cloth(a,(ys[r]+y)/2))):undefined
    const knit=look.trim==='bands'
    const middle=(r:number)=>(ys[r]+ys[r+1])/2
    const rows=ys.map((y,r)=>cols.map((a,k)=>{
      const p=surface(a,y),armpit=y<=high&&y>=low&&Math.abs(Math.abs(Math.sin(a))-1)<.13
      const dye=tones?tones[Math.max(0,r-1)][k]:cloth(a,y,knit&&r?middle(r-1):y)
      return clay.vertex(p,dye,armpit?[bones.torso,limb(Math.sign(p[0]),'shoulder'),.3]:skinAt(p[0],y,p[2]),limp*trunkFolds(a,y),ease((-.06-y)/.12))
    }))
    const right=cols.findIndex(a=>Math.abs(a-Math.PI/2)<.01),left=n-right
    // Reuse the lower edge of each band. Only its other colour needs a second ring.
    for(let r=0;r<rows.length-1;r++){
      const upper=knit&&r&&inBand(middle(r-1))!==inBand(middle(r))?
        rows[r].map((i,k)=>clay.dye(i,cloth(cols[k],ys[r],middle(r)))):
        tones&&r&&tones[r].some((c,k)=>c[0]!==tones[r-1][k][0])?rows[r].map((i,k)=>clay.dye(i,tones[r][k])):rows[r]
      clay.sheet([upper,rows[r+1]],true,(_,c)=>r>=from&&r<to&&(c===right||c===right-1||c===left||c===left-1))
    }
    // Inside of the hem, so that nobody sees through.
    const inner=cols.map(a=>{const p=surface(a,last+.03,-.014);return clay.vertex(p,shade(main,.4),skinAt(p[0],last+.03,p[2]))})
    clay.sheet([rows[rows.length-1].map(i=>clay.copy(i,shade(main,.62))),inner],true)
    clay.lid(inner,[0,TORSO+last+.04,0],shade(main,.3),skinAt(0,last))
    for(const side of [-1,1]){
      const mid=side>0?right:left,ring=[rows[from][mid],rows[from][mid+1]]
      for(let r=from+1;r<=to;r++)ring.push(rows[r][mid+1])
      ring.push(rows[to][mid],rows[to][mid-1])
      for(let r=to-1;r>=from;r--)ring.push(rows[r][mid-1])
      sleeve(side,ring)
    }
    trims(rows[0],ys)
  }
  /** A point of an arm at distance t below the shoulder. */
  function arm(side:number,k:number,count:number,t:number,extra:number):XYZ{
    const a=side*Math.PI/2+k*2*Math.PI/count,out=side*Math.sin(a)
    const cloth=extra>0&&!furry
    const edge=cloth?(.01*Math.sin(2*a+.5)-.013*out)*bump(t,cut.sleeve,.047):0
    // The hem falls away from the upper arm. A rolled shirt sleeve
    // has a thicker turned edge than the stitching on a T-shirt.
    const short=gather&&cloth&&cut.sleeve<.3
    const slant=t+(short?.24*edge+ease(t/cut.sleeve)*(.003+.011*out):edge),s=armWidth(-t)
    const bulk=lerp(1,girth,.7)*lean*(1+.07*bump(t,.18,.1)+.05*bump(t,.39,.07)),r=s[0]*bulk+extra,d=s[1]*bulk+extra
    // The sleeve bunches a little on the inside of the elbow and above the wrist.
    const crease=cloth?(.005*bump(t,.32,.05)*Math.max(0,-Math.cos(a))+.005*bump(t,.49,.048))*Math.sin(139*t+2*Math.cos(a))
      +.004*Math.sin(4*a+11*t)*bump(t,cut.sleeve,.08):0
    const rim=short?ease(t/cut.sleeve)*((rolled?.006:.001)*bump(t,cut.sleeve-.013,.012)):0
    let x=Math.sin(a)*(r+crease+rim),z=-Math.cos(a)*(d+crease+rim)+(t>UPPER?-.006*ease((t-UPPER)/.1):0)
    if(adultTee&&!cloth){
      // The upper arm thickens front to back. At the elbow the
      // tendon narrows in front while the tip projects behind.
      const front=Math.cos(a),tip=bump(t,UPPER,.018)
      const muscle=bump(t,.212,.04),forearm=bump(t,.374,.061)
      x+=Math.sin(a)*(.005*muscle-.004*bump(t,.275,.032)+.003*tip+.006*forearm-.002*bump(t,.485,.053))
      z-=front*(.008*muscle+.006*forearm)+.003*muscle
      z+=tip*(front>0?.002*front:-.008*front)
      x+=side*.003*forearm
    }
    const c=Math.cos(SPREAD),q=Math.sin(SPREAD)*side
    return [side*joints+c*x+q*slant,TORSO+SHOULDER+q*x-c*slant,z]
  }
  /** The shoulder: from the armhole, which stands upright, in one bend into the arm that hangs. */
  function dome(side:number,k:number,count:number,u:number,from:XYZ,extra:number):XYZ{
    const to=arm(side,k,count,ARM,extra),out=side*Math.sin(side*Math.PI/2+k*2*Math.PI/count),over=.5+.5*out
    const c=Math.cos(SPREAD),q=Math.sin(SPREAD)*side,v=1-u
    const a=v*v*(1+2*u),b=u*v*v,d=u*u*(1+2*v),e=-u*u*v
    const lead=(gather?.092:.13)*over+.02,fall=(gather?.117:.15)*over+.05
    const p:[number,number,number]=[
      a*from[0]+b*side*lead+d*to[0]+e*q*fall,
      a*from[1]-b*lead*(.32+.7*(1-over))+d*to[1]-e*c*fall,
      a*from[2]+d*to[2],
    ]
    if(gather&&look.age>=18){
      // Round the sleeve over the joint before it falls to the elbow.
      p[0]+=side*.005*over*Math.sin(Math.PI*u)
      p[1]+=.005*over*Math.sin(Math.PI*u)
    }
    if(adultTee){
      // Carry the cap of the deltoid round the front and back of
      // the shoulder, fading to the arm before the sleeve ends.
      const arc=Math.sin(u*Math.PI)
      p[1]+=.002*arc*over
      p[2]+=.009*arc*Math.sin(2*Math.PI*k/count)*side
    }
    return p
  }
  function sleeve(side:number,ring:readonly number[]){
    const count=ring.length,list=[...domes[detail],...armRows[detail]].filter(t=>t<cut.sleeve-.02)
    if(near&&cut.sleeve>.05)list.push(cut.sleeve-.013,cut.sleeve-.005)
    list.push(cut.sleeve)
    const rings:number[][]=[[...ring]],holes=ring.map(i=>clay.place(i))
    const short=gather&&cut.sleeve<.3
    for(const t of list){
      const quilt=cut.quilt?cut.quilt*(near?.6*Math.sin(t*70):0):0
      const hem=near?(short?.0009:.004)*bump(t,cut.sleeve-.009,.011):0
      const loose=cut.ease*(short?.39:.56)+(t>.5?-cut.ease*.56+cut.cuff:0)+quilt+hem
      const colour=look.pattern==='stripes'&&t<.5&&Math.floor(t/.045)%2===0||look.pattern==='block'&&t<.1?second:
        furry?limbTone(furry,t/.57):look.top==='work'&&t>.36&&t<.46?ink(0xdfe3e2):t>.53&&look.top!=='shirt'?shade(main,.84):
        look.trim==='yoke'&&t<.11?blend(main,second,.45):main
      const next=ring.map((_,k)=>{
        const bend=2*Math.PI*k/count
        const pinch=near&&!furry?.5*bump(t,.32,.073)*(.5+.5*Math.sin(139*t-2*side*Math.sin(bend))):0
        const cuff=near&&!furry?bump(t,cut.sleeve-.013,.006):0
        const under=near&&!furry?(.5-.5*Math.cos(bend))*bump(t,.15,.23):0
        const puff=near&&cut.quilt?.145*Math.sin(t*70):0
        const seam=adultTee?.075*bump(t,.019,.018)+.1*bump(t,.132,.03)*Math.cos(bend)**2:0
        return clay.vertex(t<ARM?dome(side,k,count,t/ARM,holes[k],loose):arm(side,k,count,t,loose),shade(colour,1-.3*pinch-.32*cuff-.32*under+puff-seam),armSkin(side,t),limp*sleeveFolds(t))
      }),last=rings[rings.length-1]
      if(look.pattern!=='plain'||look.top==='work')clay.sheet([last.map(i=>clay.dye(i,colour)),next],true)
      else clay.sheet([last,next],true)
      rings.push(next)
    }
    if(adultTee){
      // The torso and sleeve share the armhole, but the large panels
      // pull its normals towards the chest. Let the same rounded arc
      // carry the light through the first few rings of the sleeve.
      for(let j=0;j<4;j++)rings[j].forEach((v,k)=>{
        const a=k*2*Math.PI/count,y=Math.cos(a),front=side*Math.sin(a)
        const up=Math.max(0,y),dome=up*up
        const share=(1-ease(j/4))*ease((y+.86)/.45)
        clay.comb(v,[side*(.35+.09*j),dome*.91+.08,front],.82*share)
      })
    }
    const hem=rings[rings.length-1]
    if(!short){
      const end=hem.map(i=>clay.copy(i,furry?limbTone(furry,1):shade(main,.5))),t=cut.sleeve-.02
      clay.lid(end,arm(side,0,2,t,-.045),shade(main,.28),armSkin(side,t))
    }
    // The arm under a short sleeve.
    if(cut.sleeve<.53){
      // Bare arms need the bend of the elbow but no rows for fabric folds.
      const contour=near?[.075,.12,.17,.22,.265,.302,.317,.355,.41,.46,.518]:armRows[detail]
      const list=contour.filter(t=>t>cut.sleeve+.02),bare=[cut.sleeve-.03,...list,.577]
      // A bare elbow has fewer rows than a sleeve. Spread its bend as
      // far as the next full rows on the upper arm and forearm.
      const bend=near?.122:.055
      clay.of('skin',()=>{
        const first=wrist?.(side)
        const rows=bare.map((t,row)=>ring.map((_,k)=>{
          // The bare arm starts at the same seam, with the same weights.
          // Otherwise it pokes through when the hands go behind the back.
          if(short&&!row)return clay.vertex(clay.place(hem[k]),shade(skin,.81),armSkin(side,cut.sleeve))
          // Stitch the forearm to the eight points around the same wrist.
          // Repeated indices make triangles where two edges meet one.
          if(first!==undefined&&t===.577)return first+(10+side*Math.round(8*k/count))%8
          let tone=skin
          if(part){
            // The outside of the elbow is darker. The inside of the
            // forearm sees less sun, fading back to the wrist.
            const a=k*2*Math.PI/count,out=Math.cos(a),back=side*Math.sin(a)
            const elbow=bump(t,UPPER,.034)*(.57+.27*back+.16*out)
            const inner=bump(t,.405,.078)*Math.max(0,-out)
            const crease=bump(t,UPPER,.015)*Math.max(0,-back)
            tone=shade(skin,1-.23*elbow-.1*crease+.13*inner-.08*bump(t,.22,.044))
          }
          return clay.vertex(arm(side,k,count,t,-.004*ease((t-.5)/.07)),tone,armSkin(side,t,bend))
        }))
        clay.sheet(rows,true)
      })
    }
  }

  /** A band on the clothes between two directions. */
  function tape(from:number,to:number,ys:readonly number[],lift:number,colour:(k:number)=>Ink,wide:(k:number)=>number=()=>1){
    const m=(from+to)/2,across=near?[0,.5,1]:[0,1]
    clay.sheet(ys.map((y,k)=>across.map(u=>{
      const p=surface(m+(lerp(from,to,u)-m)*wide(k),y,lift)
      return clay.vertex(p,colour(k),skinAt(p[0],y,p[2]))
    })),false)
  }
  /** All the way round. */
  const belt=(ys:readonly number[],lift:number,colour:Ink)=>clay.sheet(ys.map(y=>cols.map(a=>{
    const p=surface(a,y,lift)
    return clay.vertex(p,colour,skinAt(p[0],y))
  })),true)
  function trims(neckline:readonly number[],levels:readonly number[]){
    // What lies on the cloth bends where the cloth bends, or the cloth shows through it.
    const along=(high:number,low:number)=>[...levels.filter(y=>y<high-.004&&y>low+.004),low]
    const dark=shade(main,.74),low=Math.max(cut.hem+.01,-.42)
    // Collar or ribbing, from the neckline up.
    const ring=(y:number,out:number,colour:Ink,z=0)=>cols.map(a=>{
      const p=trunk(look,a,Math.min(y,.505),.01)
      if(stand)fitCollar(p,a,y)
      return clay.vertex([p[0]*out,TORSO+y,p[2]*out+z],colour,skinAt(0,y))
    })
    // Named from the neckline up and into the neck. The sheet runs the other way, so that the outside faces out.
    const collar=(rows:(readonly number[])[])=>clay.sheet(rows.reverse(),true)
    const start=neckline.map(i=>clay.copy(i,cut.collar==='round'?dark:main))
    if(cut.collar==='round'){
      // Bind the curved opening, then fill the exposed slope to the neck.
      const bind=(scale:number,up:number,c:Ink)=>start.map(i=>{
        const [x,y,z]=clay.place(i)
        return clay.vertex([x*scale,y+up,z*scale],c,skinAt(x,y-TORSO))
      })
      collar([start,bind(gather?1.035:1.02,.009,main),bind(.94,.014,dark)])
      // The strip above the binding belongs to the neck. Its slope
      // towards the opening must not catch overhead light like a shelf.
      if(!near||quality!=='portrait')collar([bind(.94,.014,skin),ring(.507,.61,shade(skin,.82),-.011)])
      else if(adultTee)clay.of('skin',()=>{
        // Join the collar to the throat in a single surface. The two
        // muscles run down from behind the ears to the notch at the front.
        const width=lerp(.054,.044,look.form)*lerp(1,girth,.6)
        const edge=bind(.94,.014,shade(skin,.77))
        // The throat has half as many points around it as the binding.
        const angles=cols.filter((_,i)=>i%2===0)
        const rows=[.477,.492,.511,.535,.566,.619].map(h=>{
          const row=angles.map((a,i)=>{
            const side=Math.sin(a),front=Math.cos(a),nose=Math.max(0,front)
            const [x0,y0,z0]=clay.place(edge[2*i])
            const y=h<.535?lerp(y0-TORSO,.535,(h-.465)/.07):h
            const back=ease((.563-y)/.066)*(1-.54*front)
            const tendon=bump(Math.abs(side),.31+.64*ease((y-.491)/.065),.22)*nose
            const pit=bump(side,0,.24)*nose*bump(y,.479,.017)
            const r=width*(1-.07*bump(y,.519,.03)-.22*ease((y-.54)/.08))
            const t=Math.min(1,(h-.465)/.07)**.7
            const x=lerp(x0,r*side*(1+.058*back),t)
            const z=lerp(z0,-r*front-.031+.008*back*Math.max(0,-front),t)
            const p:XYZ=[x,TORSO+y,z-.004*tendon-.002*front+.004*pit]
            const tone=.87-.14*ease((y-.51)/.058)+.11*tendon-.36*pit
            // The higher back edge stays with the shirt. Blend towards
            // the head by row so lowering the head cannot fold the first
            // strip of skin down through the binding.
            const at=lerp(y,h,ease(-front))
            const v=neckVertex(clay,p,skin,tone,joint(at-.505,.045,bones.torso,bones.neck,bones.head))
            return clay.comb(v,[side,0,-front],ease((.54-y)/.026)*ease(front))
          })
          return cols.map((_,i)=>row[Math.floor(i/2)])
        })
        edge.forEach((v,i)=>clay.comb(v,[Math.sin(cols[i]),0,-Math.cos(cols[i])],ease(Math.cos(cols[i]))))
        collar([edge,...rows])
      })
      else clay.of('skin',()=>{
        const rows=[bind(.94,.014,shade(skin,gather?.81:.9)),ring(.507,.61,shade(skin,.86),-.011)]
        for(const row of rows)row.forEach((v,i)=>clay.comb(v,[Math.sin(cols[i]),gather?0:.06,-Math.cos(cols[i])]))
        collar(rows)
      })
    }
    else if(cut.collar==='shirt')collar([start,ring(.524,.98,main,-.004),ring(.505,.84,shade(main,.6))])
    else if(cut.collar==='high'){
      const tall=look.top==='puffer'?.555:.54,puff=look.top==='puffer'?1.32:1.18
      collar([start,ring(.52,puff,main),ring(tall,puff*.98,look.pattern==='block'?second:main,-.006),ring(tall-.004,puff*.84,shade(look.trim?second:main,.7),-.006),ring(.505,.84,shade(look.trim?second:main,.4))])
    }else if(cut.collar==='hood'&&look.hat==='hood')collar([start,ring(.52,1.02,main),ring(.54,1.02,main),ring(.505,.84,shade(main,.4))])
    else if(cut.collar==='hood'){
      // A hood that lies on the back: a thick rolled edge round the neck that opens at the throat, and a pouch that sags behind.
      const m=near?17:detail?9:6
      const roll=([y,out,lift,sag,tone]:readonly number[])=>spread(.75,2*Math.PI-.75,m).map((a,i)=>{
        const back=ease((.3-Math.cos(a))/1.3),tip=ease((Math.min(a,2*Math.PI-a)-.75)/.7),fold=near?.005*Math.sin(5*a+girth*9)*back:0
        const level=y+(sag-.012*bump(Math.abs(a-Math.PI),0,.7)*Number(sag>0))*back
        const [x,,z]=trunk(look,a,.478,.012),k=lerp(1,out,tip)
        const p:XYZ=out?[x*k,TORSO+lerp(.474,level,tip)+fold,z*k]:surface(a,Math.min(level,.47),lerp(-.014,lift*(.5+.5*back)+fold,tip))
        return clay.vertex(p,shade(main,tone*(1+(i%2?.05:-.05)*Number(near))),[bones.torso,bones.neck,.2])
      })
      clay.sheet([[.49,.8,0,0,.4],[.512,.9,0,.006,.55],[.525,1.05,0,.014,1.08],[.513,1.17,0,.012,1.06],[.482,0,.02,-.045,1],[.47,0,.024,-.105,.96],[.462,0,.016,-.142,.8],[.455,0,-.006,-.155,.45]].map(roll),false)
      collar([start,ring(.512,.95,dark),ring(.5,.84,shade(main,.45))])
      if(near&&look.top==='hoodie')for(const side of [-1,1]){
        if(part){
          // The cord comes out of the collar and hangs a little lower on one side.
          const end=side<0?.342:.323,cord=blend(main,second,.12)
          const line=[.482,.461,.436,.415,.39,.362,end+.009,end]
          clay.sheet(line.map((y,i)=>[-1,0,1].map(u=>{
            const angle=side*(.21-.071*ease((.48-y)/.15))+.014*u
            const p=surface(angle,y,(i?.008:-.003)+(u?0:.002))
            return clay.vertex(p,shade(cord,(u?.76:1.13)*(i>=6?.55:1)),skinAt(p[0],y,p[2]))
          })),false)
        }else tape(side*.2-.022,side*.2+.022,along(.43,look.hatInk%2?.3:.33),.009,()=>blend(main,second,.6))
      }
    }else if(cut.collar==='lapel'){
      collar([start,ring(.527,1.03,main,.004),ring(.505,.84,shade(main,.5))])
    }else collar([start,ring(.505,.84,shade(main,.6))])
    if(look.bottom==='gown')belt([.105,.075,.045],.02,second)
    if(look.top==='robe')belt([.055,.02],.011,shade(main,.86))
    if(!detail)return
    if(cut.collar==='shirt'||cut.collar==='lapel'){
      // The collar folds over and lies on the shoulders, open at the front.
      const open=cut.collar==='shirt'?.12:.42,m=near?11:7
      const fold=(y:number,out:number,colour:Ink)=>spread(open,2*Math.PI-open,m).map(a=>{
        const p=trunk(look,a,y,.01)
        if(stand)fitCollar(p,a,y)
        return clay.vertex([p[0]*out,p[1],p[2]*out],colour,skinAt(0,y))
      })
      clay.sheet([fold(cut.collar==='shirt'?.523:.526,1,main),fold(.5,1.2,shade(main,1.05)),fold(.478,1.13,shade(main,.96))],false)
    }
    if(near&&cut.collar==='shirt'){
      // Broad at the neck, turned over a ridge, pointed above the chest.
      for(const side of [-1,1]){
        const rows=[[.507,.08,1.39,.015],[.478,.12,1.15,.023],[.449,.29,.88,.017],[.41,.56,.58,.008]].map(([y,lo,hi,lift])=>{
          const level=part?.51-(.51-y)*.77:y
          const row=spread(lo,hi,6).map((a,i)=>{
            const p=surface(side*a,level,lift+.006*Math.sin(i*Math.PI/5))
            return clay.vertex(p,shade(main,[.54,1.21,1.09,1,.85,.56][i]),skinAt(p[0],level))
          })
          return side<0?row.reverse():row
        })
        clay.sheet(rows,false)
      }
    }
    if(cut.collar==='lapel'){
      // What is worn under it shows in the opening.
      const buttoned=closed&&look.top==='coat'
      const deep=look.top==='robe'?.2:buttoned?.4:.31,shirt=look.top==='robe'?skin:buttoned?shade(main,.56):second
      const ys=[.497,...along(.497,deep)],wide=(k:number)=>1-k/(ys.length-1)*.96
      tape(-.52,.52,ys,near?.006:.014,()=>shirt,wide)
      for(const side of [-1,1]){
        const rows=ys.map((y,k)=>[0,1].map(u=>{
          const w=wide(k),a=side*(.5*w+u*(.2+.18*bump(k/(ys.length-1),.45,.4))),p=surface(a,y,(u?.014:.009)+(near?0:.008))
          return clay.vertex(p,shade(main,u?1.1:.8),skinAt(p[0],y))
        }))
        if(side<0)rows.forEach(r=>r.reverse())
        clay.sheet(rows,false)
      }
    }
    const ys=along(cut.collar==='lapel'?closed&&look.top==='coat'?.414:.32:.49,low)
    if(!closed&&look.top==='jacket'&&look.gloves===undefined&&!look.vest&&look.pattern==='plain'){
      // Fold the unzipped edges back over the lining, following the waist and hips.
      const levels=[.49,...ys],width=(y:number)=>.28+.24*ease((y-.26)/.22)+.1*ease((.1-y)/.15)
      tape(-1,1,levels,near?.009:.02,()=>second,k=>width(levels[k]))
      for(const side of [-1,1]){
        const rows=levels.map(y=>{
          const edge=width(y),roll=(near?.018:.026)+.014*bump(y,.38,.1)
          const row=[[edge-.045,.01,.46],[edge,roll,.8],[edge+.075,roll+.004,1.12],[edge+.23,.002,1]].map(([a,lift,tone])=>{
            const p=surface(side*a,y,lift)
            return clay.vertex(p,shade(main,tone),skinAt(p[0],y,p[2]))
          })
          return side<0?row.reverse():row
        })
        clay.sheet(rows,false)
      }
    }else if(cut.front==='zip'){
      tape(-.081,.081,ys,.004,()=>shade(main,.43))
      if(fine){
        // Folded placket either side of the teeth and a flat metal pull.
        for(const s of [-1,1])tape(s*.092-.027,s*.092+.027,ys,.008,()=>shade(main,1.14))
        tape(-.026,.026,[.446,.438,.417,.412],.015,k=>ink(k===1?0xa9a79f:0x6b6c6d))
      }
      if(near||cut.quilt)tape(-.028,.028,ys,.009,()=>shade(blend(second,ink(0x8d8c86),.7),.75))
    }else if(cut.front==='buttons'){
      tape(-.07,.07,ys,.003,()=>shade(main,look.top==='shirt'?1.08:.9))
      if(near)for(let i=0;i<(look.top==='shirt'?6:4);i++){
        const y=(look.top==='shirt'?.44:.26)-i*(look.top==='shirt'?.085:.1),r=look.top==='shirt'?.0055:.011
        const c=surface(0,y,.007),x=look.top==='shirt'?0:-.03
        clay.lid(Array.from({length:7},(_,k)=>clay.vertex([x+r*Math.sin(k*.9),c[1]+r*Math.cos(k*.9),c[2]],shade(main,.5),skinAt(0,y))).reverse(),[x,c[1],c[2]-.003],shade(main,.62),skinAt(0,y),true)
      }
    }
    if(near&&look.top==='hoodie'){
      for(const side of [-1,1])tape(side*.72-.16,side*.72+.16,[.12,.02],.004,()=>shade(main,.9))
    }else if(near&&!look.vest&&['jacket','puffer','parka','raincoat','coat'].includes(look.top)){
      // Slant the welt from the ribs to the hip. The lip rolls over
      // the dark pocket mouth and lies flat at both bartacks.
      for(const side of [-1,1]){
        const rows=[.166,.16,.15,.1125,.075,.0375,.013,.008].map((y,i)=>{
          const a=.48+.51*(.166-y)/.158
          const row=[[-.095,.004,.73],[-.046,.007,.32],[.008,.016,1.26],[.076,.006,.88]].map(([offset,lift,tone])=>{
            const p=surface(side*(a+offset),y,lift*(i===0||i===7?.49:1))
            return clay.vertex(p,shade(main,tone),skinAt(p[0],y,p[2]))
          })
          return side<0?row.reverse():row
        })
        clay.sheet(rows,false)
      }
    }
    if(near&&look.bag==='none'&&!look.vest&&(look.top==='shirt'||look.top==='jacket')){
      // A folded pocket shares the chest contour, with a returned top edge.
      const rows=[.354,.35,.343,.337,.30,.266,.253].map((y,i)=>spread(.20,.92,7).map(a=>{
        const p=surface(a,y,i===1?.013:.007)
        const rise=i===6?.024*Math.abs(a-.56):0
        return clay.vertex([p[0],p[1]+rise,p[2]],shade(main,[.54,1.23,.91,.62,.94,.9,.57][i]),skinAt(p[0],y))
      }))
      clay.sheet(rows,false)
    }
    if(look.top==='uniform'||look.vest)vest()
  }
  /** The hi-vis vest of a ticket inspector. */
  function vest(){
    const yellow=ink(0xe3ee2c),band=ink(0xd9dedf)
    const ys=near?[.455,.42,.36,.3,.262,.26,.21,.208,.15,.112,.11,.06,.058,.01,-.03,-.06]:[.45,.36,.262,.26,.21,.208,.112,.11,.06,.058,-.06]
    const lit=(y:number)=>y<=.26&&y>=.21||y<=.11&&y>=.06
    for(const [from,to] of [[.09,1.12],[2.02,4.263],[5.163,6.193]]){
      const k=near?7:4
      clay.sheet(ys.map(y=>spread(from,to,k).map(a=>{
        const p=surface(a,y,near?.019:.024)
        return clay.vertex(p,lit(y)?band:yellow,skinAt(p[0],y))
      })),false)
    }
    // Under the arms and over the shoulders.
    for(const [from,to] of [[1.12,2.02],[4.263,5.163]])clay.sheet(ys.filter(y=>y<.28).map(y=>spread(from,to,3).map(a=>{
      const p=surface(a,y,near?.019:.024)
      return clay.vertex(p,lit(y)?band:yellow,skinAt(p[0],y))
    })),false)
  }

  function neck(){
    const m=near?12:detail?8:6,w=lerp(.054,.044,look.age<18?.75:look.form)*lerp(1,girth,.6)
    const mature=part==='clothes'?ease((look.age-48)/27):0
    const portrait=part==='clothes'
    const rows=[...portrait?[.623]:[],.59,...near?[.55]:[],.52,.49,.45].map(y=>Array.from({length:m},(_,i)=>{
      const a=i*2*Math.PI/m,t=(y-.45)/.1,r=w*(1+.1*bump(t,.08,.28)-.09*bump(t,.58,.3)+(portrait?-.22*ease((y-.54)/.08):.08*bump(t,.99,.25)))
      const apple=look.form<.5&&look.age>15?.005*bump(y,.515,.012)*bump(Math.sin(a),0,.3)*Math.max(0,Math.cos(a)):0
      const slack=mature*bump(y,.55,.045)*Math.max(0,Math.cos(a))
      const p:XYZ=[r*Math.sin(a),TORSO+y-.006*slack,-(r+apple+.006*slack)*Math.cos(a)*1.04+lerp(.01,portrait?-.032:-.016,Math.min(1,t))]
      const bone=joint(y-.505,.045,bones.torso,bones.neck,bones.head)
      const v=portrait?neckVertex(clay,p,skin,.86-.14*ease((y-.51)/.058),bone):clay.vertex(p,shade(skin,y>.53?.72:.9),bone)
      // Where the two surfaces meet, the exposed chest inside a
      // round collar and the throat need the same outward normals.
      if(portrait&&cut.collar==='round'&&y<.55)clay.comb(v,[Math.sin(a),0,-Math.cos(a)],ease((.55-y)/.04))
      return v
    }))
    clay.sheet(rows,true)
  }
  function scarf(colour:Ink){
    const m=near?14:detail?8:6,ring=(y:number,r:number,c:number)=>Array.from({length:m},(_,i)=>{
      // Two turns round the neck, and neither lies level.
      const a=i*2*Math.PI/m,late=y<.522?-1:1,fold=Math.sin(5*a+y*90)+.6*Math.sin(8*a-y*140),wrap=1+(near?.034:.02)*fold
      return clay.vertex([r*wrap*Math.sin(a),TORSO+y+.012*Math.cos(a+.7)+.007*late*Math.sin(a*2+girth*5),-r*wrap*Math.cos(a)*1.02-.004],shade(colour,c*(1+.09*fold)),[bones.torso,bones.neck,.45])
    })
    const base=cut.ease*.55
    clay.sheet([ring(.535,.06,.6),ring(.556,.074+base*.6,1),ring(.54,.094+base,1.05),...near?[ring(.525,.099+base,.9),ring(.519,.091+base,.55),ring(.512,.103+base,1)]:[],ring(.495,.115+base,1),ring(.468,.112+base,.82),ring(.455,.08,.5)],true)
    if(detail){
      // Gathered under the wrap and wider towards the tip. A second, shorter end lies half under the first.
      const side=look.hatInk%2?1:-1
      const end=(from:number,to:number,out:number,lift:number)=>{
        const rows=spread(from,to,near?8:4).map((y,j)=>{
          const t=(from-y)/(from-to),centre=side*(out+.1*t+.03*Math.sin(5*t)),wide=lerp(.11,.17,ease(t*1.6))
          return [-1,-.5,0,.5,1].map((u,i)=>{
            const drop=y-(t===1?.012*(i%2):0)-.008*u*t,fold=Math.cos(4.4*u+t*1.3+out*9)
            const p=surface(centre+u*wide,drop,lift+.007*fold*(1-.4*t)-.006*Math.abs(u))
            return clay.vertex(p,shade(colour,(.86+.2*fold)*(j?1:.6)),skinAt(p[0],drop))
          })
        })
        clay.sheet(rows,false)
      }
      if(near)end(.47,.27,.3,.015)
      end(.48,.2,.1,.024)
    }
  }

  /** Where a skirt ends, and the longest piece of clothing over the legs. */
  const long=look.bottom==='gown'?-.88:look.bottom==='midi'?-.58:-.36,hung=skirt&&look.top!=='dress'&&look.top!=='robe'&&look.top!=='towel'&&long<cut.hem-.05,hemmed=Math.min(cut.hem,hung?long:0)
  /** The legs above this lie under other clothes. */
  const inside=Math.max(.1,-hemmed-.055)
  const covered=skirt||look.top==='dress'||look.top==='robe'||look.top==='towel'
  /** Bare legs under a skirt or shorts, or dark tights when it is cold. */
  const bare=look.shoes==='sandals'||look.scarf===undefined&&look.top!=='coat'&&look.top!=='parka'&&look.top!=='puffer'&&look.top!=='jacket',tights=ink(0x26262b)
  // Trousers: the hips divide into two legs along shared points under the body.
  function legs(){
    const {bottom}=look,colour=ink(look.bottomInk),half=n/2,ringSize=half+1+(near?3:1)
    const skirted=covered
    const loose=furry?.024:bottom==='slim'?.003:bottom==='wide'?.02:bottom==='shorts'?.02:.01
    const end=bottom==='shorts'?young?.36:.33:tall?.75:furry?.89:.845
    // Trousers stay well inside a coat.
    const under=cut.hem<-.12?.012:0
    const clear=(t:number)=>under?ease((t+cut.hem-.01)/.13):1
    const wide=(t:number)=>(under||t<.1-cut.hem?loose*(.3+.7*clear(t))-under*(1-clear(t)):furry?loose*(1-ease((t-.8)/.07)):loose*(.2+.8*ease((t-.1)/.22)))+(bottom==='wide'?.022*ease((t-.35)/.4):bottom==='jeans'||bottom==='work'?.012*ease((t-.5)/.3):bottom==='slim'?.004*ease((t-.7)/.1):0)
    const at=(side:number,a:number,t:number,extra:number):XYZ=>{
      const s=legWidth(-t)
      if(winterBoots)extra=lerp(extra,-.012,ease((t-.69)/.06))
      const g=lerp(1,girth,.75)*lean,c=Math.cos(a)
      return [side*hip[0]*lerp(1,.94,t)+Math.sin(a)*(s[0]*g+extra),hip[1]-t,-c*((c>0?s[1]:s[2])*g+extra)]
    }
    const ringAngles=(side:number)=>{
      const list:number[]=[]
      for(let k=0;k<=half;k++)list.push(-50+280*k/half)
      for(let k=1;k<ringSize-half;k++)list.push(230+80*k/(ringSize-half))
      return (side>0?list:list.map(a=>-a)).map(a=>a*Math.PI/180)
    }
    const leg=(side:number,ts:readonly number[],extra:(t:number)=>number,paint:(t:number)=>Ink,first?:readonly number[])=>{
      // Both legs run the same way round, so the left one is listed backwards.
      const order=ringAngles(side),turn=side>0?order:[...order].reverse()
      const rings=ts.map((t,i)=>turn.map(a=>{
        const cuff=near&&bottom==='shorts'&&first?bump(t,end,.065):0
        const rise=cuff*(.004*Math.cos(a+.6)+.003*Math.sin(3*a))
        const fold=cuff*(.003*Math.sin(4*a+side)+.004*bump(t,end-.01,.012)-.003*bump(t,end,.005))
        const knee=first&&near&&!furry&&bottom!=='shorts'?bump(t,.46,.085)*Math.sin(84*t+2.3*Math.sin(a)*side)*(.3+.7*Math.max(0,-Math.cos(a))):0
        const dye=bottom==='work'?paint(((ts[i-1]??t)+t)/2):paint(t)
        const draped=seated&&part==='clothes'&&!skirted&&bottom!=='shorts'
        const looseLeg=draped&&bottom==='wide'?ease((t-.155)/.19):0
        const p=at(side,a,t-rise,extra(t)*(1-.5*looseLeg)+fold+.005*knee)
        const washed=look.wash&&bottom==='jeans'?wornDenim(dye,look.wash,t,p[2]):dye
        const colour=shade(washed,1+.16*knee-.32*cuff*bump(t,end-.018,.005))
        const wrinkles=first||under?slack*legFolds(t):0
        if(draped)return seatedTrouser(clay,side,p,colour,legSkin(side,t),wrinkles,tall)
        return clay.vertex(p,colour,legSkin(side,t),wrinkles)
      }))
      const all=first?[side>0?[...first]:[...first].reverse(),...rings]:rings
      if(bottom==='work')for(let i=0;i<all.length-1;i++){
        const tone=paint((ts[Math.max(0,i-1)]+ts[i])/2)
        clay.sheet([all[i].map(v=>clay.dye(v,tone)),all[i+1]],true)
      }else clay.sheet(all,true)
      const last=ts[ts.length-1],hole=rings[rings.length-1].map(i=>clay.copy(i,shade(paint(last),.5)))
      clay.lid(hole,at(side,0,last-.015,-legInset(last)),shade(paint(last),.3),legSkin(side,last))
    }
    const slack=furry?0:bottom==='slim'?.075:bottom==='wide'?.11:.1
    const legInset=(t:number)=>legWidth(-t)[1]
    const paint=(t:number)=>furry?limbTone(furry,t/.85):bottom==='work'&&t>.5&&t<.6?ink(0xdfe3e2):shade(colour,(1-.08*bump(t,.46,.04)-.22*bump(t,.115,.065)+.06*bump(t,.38,.07))*(1-.3*ease((t-.77)/.06)))
    const ts=legRows[detail].filter(t=>t>inside+.03&&t<end-.02)
    if(!skirted&&cut.hem<-.12){
      // Under a long coat the legs start just inside its hem.
      if(inside<end-.02)for(const side of [-1,1])leg(side,[inside,...ts,end],wide,paint)
    }else if(!skirted){
      // Trousers start just inside the hem of the top. Higher up they would come through it when the waist bends.
      const rows=(furry?[.06,0,...near?[-.03]:[],-.055]:[cut.hem+.035,Math.min(-.055,cut.hem+.025)]).map(y=>cols.map(a=>{
        const p=trunk(look,a,y,furry?lerp(.022,-.004,ease((y+.02)/.07)):y>-.05?-.012:-.002)
        return clay.vertex(p,shade(colour,.9),y>-.02?[bones.pelvis,bones.waist,0]:skinAt(p[0],y))
      }))
      clay.sheet(rows,true)
      const belt=rows[rows.length-1],between=ringSize-half-1,front=belt[0],back=belt[half],mid:number[]=[]
      const f=clay.place(front),b=clay.place(back)
      for(let k=1;k<=between;k++){
        const t=k/(between+1)
        mid.push(clay.vertex([0,TORSO-.095-.012*Math.sin(Math.PI*t),lerp(b[2],f[2],t)*.8],shade(colour,.6),[limb(-1,'hip'),limb(1,'hip'),.5]))
      }
      if(near&&bottom==='shorts')ts.push(end-.018,end-.009,end-.003)
      ts.push(end)
      if(near)ts.unshift(.1)
      for(const side of [-1,1]){
        // Listed from the inner front outwards, then along the middle back to the front.
        const outer=Array.from({length:half+1},(_,k)=>belt[side>0?k:(n-k)%n])
        leg(side,ts,wide,paint,[...outer,...mid])
      }
    }
    if(skirted||bottom==='shorts'){
      const tone=bare?skin:tights,socks=bottom==='shorts'&&look.shoes==='sneakers'
      const from=skirted?inside:Math.max(inside,end-.04),ts=[from,...legRows[detail].filter(t=>t>from+.03&&(look.shoes!=='boots'||t<.73)),look.shoes==='slippers'?.885:look.shoes==='boots'?.75:.85]
      for(const side of [-1,1])clay.of(bare?'skin':'cloth',()=>leg(side,ts,()=>-.004,t=>socks&&t>.72?ink(0xc6c2b9):tone))
      if(hung){
        const flare=bottom==='gown'?.62:bottom==='midi'?.32:.42,ys=tucked?[.07,cut.hem,-.04,...spread(-.1,long,near?9:detail?5:3)]:spread(cut.hem+.05,long,near?6:3)
        const rows=ys.map(y=>cols.map((a,i)=>{
          const b=trunk(look,a,Math.max(y,-.08),tucked?cut.ease+.009:Math.max(-.004,cut.ease-.016)),drop=Math.max(0,(tucked?-.08:cut.hem-.012)-y),pleat=1+drop*(flare+(near&&i%2?.1:0))
          return clay.vertex([b[0]*pleat,TORSO+y,b[2]*pleat],shade(colour,1-.3*(i%2)*ease(drop*6)-.22*bump(y,long,.045)),skinAt(b[0],y,b[2]),0,ease(drop*5))
        }))
        clay.sheet(rows,true)
        clay.lid(rows[rows.length-1].map(i=>clay.copy(i,shade(colour,.5))),[0,TORSO+long+.05,0],shade(colour,.3),skinAt(0,long))
      }
    }
  }

  /** Fur over the edge of the socks, or over the paws and feet. */
  function cuffs(suit:Suit,side:number){
    const socks=suitSocks(suit),n=near?10:5,high=socks?.3:.5,low=socks?.445:.8
    buildCuff(clay,limbTone(suit,socks?.3:.9),n,(a,down)=>arm(side,a*n/(2*Math.PI),n,high+down,cut.ease*.72),arm(side,0,2,high,-armWidth(-high)[1]),armSkin(side,high),near?.055:.07)
    buildCuff(clay,limbTone(suit,socks?.3:.9),n,(a,down)=>{
      const s=legWidth(-low-down)
      return [side*hip[0]*lerp(1,.94,low)-Math.sin(a)*(s[0]+.022),hip[1]-low-down,-Math.cos(a)*((Math.cos(a)>0?s[1]:s[2])+.022)]
    },[side*hip[0]*.97,hip[1]-low,0],legSkin(side,low),near?.06:.08)
  }
  function shoe(side:number){
    const x0=side*hip[0]*.94,on:Skin=[limb(side,'foot'),limb(side,'shin'),0],colour=ink(look.shoeInk)
    let edge:number[]=[]
    const sandal=look.shoes==='sandals',toes=sandal&&!!part
    const boots=look.shoes==='boots',slip=look.shoes==='slippers',sporty=look.shoes==='sneakers',sole=ink(sporty?0xd3cfc5:0x1c1a19)
    const k=(young?.92:1)*lerp(1,.93,look.form),m=near?14:detail?8:6
    const rows:[number,number,number,number][]=near?[[.02,.041,.047,.05],[0,.0425,.064,.055],[-.014,.044,.088,.059],[-.024,.0455,.118,.061],[-.033,.047,.145,.0625],[-.046,.049,.166,.064],[-.066,.05,.172,.066]]:
      [[.018,.042,.048,.052],[-.028,.046,.127,.061],[-.066,.05,.17,.066]]
    // Leather creases where the toes bend, and at the ankle.
    const creased=(y:number,z:number)=>sporty||sandal||slip?0:.03+.09*bump(z,-.095,.022)*ease((y+.05)/.02)+.1*bump(y,.045,.035)
    // Two points side by side make the toe round, where one would make it sharp.
    const ring=([y,w,f,b]:readonly number[],c:Ink,skin?:Skin)=>Array.from({length:m},(_,i)=>{
      const a=(i+.5)*2*Math.PI/m,c1=Math.cos(a),n1=Math.sin(a),n2=Math.sign(n1)*Math.abs(n1)**(c1>0?.62:.9),z=-(c1>0?c1**.72*f*k:c1*b*k)
      // A blunt toe that turns a little outwards.
      return clay.vertex([x0+n2*w*k*(1+.1*bump(c1,.62,.3))+side*.008*Math.max(0,c1),ANKLE+y+.012*ease((c1-.65)/.35)*ease((-y-.044)/.046)+(y<-.08&&!sporty?.009*bump(z,-.012,.026):0),z],c,skin??inShoe(side,z),creased(y,z))
    })
    const snug=(tall?1.14:.9)*lerp(1,girth,.75)*lean
    clay.of(sandal?'skin':sporty?'cloth':slip?'wool':'shell',()=>{
      // The tongue sits in shade below the ankle, the toe catches the sky.
      const upper=sandal?skin:colour
      const body=rows.map(([y,w,f,b])=>ring([y,w,toes?Math.min(f,.131):f,b],shade(upper,.6+.52*bump(y,-.039,.021))))
      if(sandal){
        const shin:Skin=[limb(side,'shin'),limb(side,'foot'),.2],g=lerp(1,girth,.75)*lean/k
        body.unshift(ring([.052,.028*g,.029*g,.033*g],skin,shin),ring([.032,.034*g,.035*g,.039*g],skin,shin))
      }else if(boots){
        const shaft:Skin=[limb(side,'shin'),limb(side,'foot'),0]
        body.unshift(...[[.15,.049,.05,.06],[.09,.047,.049,.057],[.045,.045,.049,.054]].map(([y,w,f,b],i)=>ring([y,w*snug,f*snug,b*snug],colour,[shaft[0],shaft[1],i*.3])))
      }else if(slip)body.splice(0,near?2:1)
      else if(detail){
        // A sock, for the gap that opens when the ankle bends.
        const sock=covered&&!bare?tights:ink(look.shoes==='shoes'?0x25272b:0xc6c2b9),shin:Skin=[limb(side,'shin'),limb(side,'foot'),.2]
        const [w,f,b]=legWidth(-.796),g=lerp(1,girth,.75)*lean/k,snug=covered||look.bottom==='shorts'?.002:-.006
        clay.sheet([ring([.075,w*g+snug,f*g+snug,b*g+snug],sock,shin),ring([.005,w*g+.001,f*g+.003,b*g+.003],shade(sock,.8),shin)],true)
      }
      clay.sheet(body,true)
      clay.lid(body[0].map(i=>clay.copy(i,shade(upper,.5))),[x0,ANKLE+(boots?.13:slip?-.02:.005),0],shade(upper,.35),boots?[limb(side,'shin'),limb(side,'foot'),0]:on,true)
      edge=body[body.length-1]
    })
    const a=ring([-.064,.053,.176,.069],sole),b=ring([-.09,.052,.174,.068],shade(sole,.46))
    const rim=toes?edge.map(v=>{
      const p=clay.place(v)
      return clay.vertex(p,sole,inShoe(side,p[2]))
    }):sandal?edge.map(v=>clay.copy(v,sole)):edge
    clay.sheet([rim,a,b],true)
    clay.lid(b,[x0,0,-.05],shade(sole,.6),on)
    if(sandal){
      if(toes)clay.of('skin',()=>{
        // Five toes meet under the leather. The longest is on the inside,
        // and the little toe follows the curve of the sole back to the heel.
        for(const [x,r,tip] of [[-.031,.012,.17],[-.009,.0093,.168],[.008,.0081,.164],[.023,.0073,.157],[.036,.0065,.147]]){
          const centre=x0+side*(.008+x*k),h=.0265+r
          const row=(z:number,size:number,tone:number)=>Array.from({length:6},(_,i)=>{
            const a=i*Math.PI/3
            return clay.vertex([centre+r*k*size*Math.sin(a),h+r*size*Math.cos(a),-z*k],shade(skin,tone),inShoe(side,-z*k))
          })
          const end=row(tip-.004,.8,.99)
          clay.sheet([row(.119,1.31,.64),row(tip-.011,1,1.04),end],true)
          clay.lid(end,[centre,h,-tip*k],shade(skin,.88),inShoe(side,-tip*k))
        }
      })
      // Two leather bands arch over the instep and the ball of the foot.
      const band=(z:number,rise:number,width:number)=>{
        const arc=(v:number,lip=0)=>Array.from({length:near?11:5},(_,i)=>{
          const a=Math.PI*(i/(near?10:4)-.5),d=(z+v)*k
          // The instep sits over the arch, before the foot turns out.
          const instep=toes&&z>-.09,centre=instep?.0025:.006
          const span=width+(instep?0:v*.16)-lip
          return clay.vertex([x0+side*centre+Math.sin(a)*span*k,.021+(rise+v*.39-lip)*Math.cos(a)**(toes?.46:.62),d],lip?shade(colour,.38):colour,inShoe(side,d))
        })
        clay.sheet(toes?[arc(.016,.004),arc(.014),arc(-.014),arc(-.016,.004)]:[arc(.016),arc(-.016)],false)
      }
      band(-.064,toes?.077:.081,toes?.0555:.055)
      if(toes)band(-.112,.055,.052)
      else band(-.126,.051,.049)
      return
    }
    if(!fine||slip||look.shoes==='shoes'&&look.form>.5)return
    // Laces cross over the tongue, from the ankle to where the toes begin.
    const lace=sporty?sole:shade(colour,.45),over=(t:number)=>{
      const [y0,,f0]=rows[Math.floor(t)],[y1,,f1]=rows[Math.floor(t)+1],u=t%1
      return [ANKLE+lerp(y0,y1,u),-lerp(f0,f1,u)*k*.985] as const
    }
    clay.of('knit',()=>{
      for(let i=0;i<5;i++)for(const s of [-1,1])clay.sheet([0,1].map(v=>[-1,0,1].map(u=>{
        const [y,z]=over(.25+i*.56+.3*(u*s+1)+v*.15)
        return clay.vertex([x0+side*.007+u*.0145,y+(u?.0025:.0045),z-(u?.0015:.0035)],lace,inShoe(side,z))
      })),false)
    })
  }

  function hand(side:number){
    const c=Math.cos(SPREAD),q=Math.sin(SPREAD)*side,bare=look.gloves===undefined,colour=bare?skin:ink(look.gloves!),size=handSize(look)
    /** Palm to the body, thumb to the front, fingers down. */
    const put=(x:number,t:number,z:number):XYZ=>{const u=side*x*size,d=UPPER+FORE+t*size;return [side*joints+c*u+q*d,TORSO+SHOULDER+q*u-c*d,z*size-.006]}
    if(suit){paw(clay,suit,side,detail,put);return}
    const on=(from:'fore'|'hand'|'fingers',to:'hand'|'fingers'|'tips'|'thumb',w:number):Skin=>[limb(side,from),limb(side,to),w]
    const palm=on('hand','fingers',0),bent=on('hand','fingers',1),end=on('fingers','tips',1),thumb=on('hand','thumb',1)
    const ring=(t:number,x:number,rx:number,z:number,rz:number,m:number,skin:Skin,tone=1)=>Array.from({length:m},(_,i)=>{
      const a=i*2*Math.PI/m
      return clay.vertex(put(x+side*rx*Math.sin(a),t,z-rz*Math.cos(a)),shade(colour,tone),skin)
    })
    if(!fine){
      const m=detail?6:4,rows=[ring(-.045,0,.021,0,.026,m,on('fore','hand',0)),ring(.03,0,.019,-.002,.04,m,palm),
        ring(.085,-.004,.016,0,.039,m,on('hand','fingers',.5))]
      if(detail){
        clay.sheet(rows,true)
        clay.lid(rows[2],put(-.006,.09,0),shade(colour,.68),bent)
        for(let i=0;i<5;i++){
          const first=i===4,z=first?-.03:-.029+i*.019,t=first?.024:.077,r=first?.011:.0085
          const x=first?-.008:-.003,tip=first?.077:[.143,.152,.146,.131][i],far=first?thumb:end
          const start=ring(t,x,r,z,r,4,first?palm:bent,.82),last=ring(tip-.008,x-.006,r*.87,first?-.057:z,r*.87,4,far)
          clay.sheet([start,last],true)
          clay.lid(last,put(x-.008,tip,first?-.057:z),colour,far)
        }
      }else{
        rows.push(ring(.135,-.008,.012,0,.028,m,end))
        clay.sheet(rows,true)
        clay.lid(rows[3],put(-.012,.15,0),colour,end)
      }
      return
    }
    // Blood shows at the joints, and the palm is lighter than the back of the hand.
    const red=bare?blend(skin,ink(0xb8604e),.3):shade(colour,.88),inner=bare?blend(skin,ink(0xd39a86),.42):colour,nail=blend(skin,ink(0xe6b8aa),.55)
    const rows=([[-.05,0,.0215,0,.0265,on('fore','hand',0)],[-.012,0,.018,0,.0255,on('fore','hand',.5)],[.014,-.001,.0185,-.0035,.031,palm],[.036,-.002,.018,-.004,.0385,palm],
      [.06,-.002,.0152,-.0005,.0405,palm],[.077,-.002,.0125,.0005,.0402,on('hand','fingers',.3)],[.09,-.004,.0085,.001,.0375,on('hand','fingers',.6)]] as const).map(([t,x,rx,z,rz,skin],j)=>Array.from({length:12},(_,i)=>{
      const a=i*2*Math.PI/12,back=side*Math.sin(a),front=Math.cos(a),under=Math.max(0,-back)
      // The ball of the thumb stands out beside a hollow, and the knuckles over the back.
      const ball=.009*bump(t,.032,.02)*under*bump(front,.65,.45),hollow=.005*bump(t,.056,.02)*under*bump(front,-.1,.5),knuckle=j===5&&back>.4?.0022*Math.cos(front*9.4):0
      const u=Math.sign(back)*Math.abs(back)**.82*rx-ball+hollow+knuckle,w=Math.sign(front)*Math.abs(front)**.86*rz
      return clay.vertex(put(x+u,t-(j>4?.14*Math.abs(front+.1)*rz:0),z-w),shade(back>.2?blend(colour,red,j===5?.55:.06):blend(colour,inner,under),j===6?.7:1-.13*hollow/.005),skin)
    }))
    clay.sheet(rows,true)
    clay.lid(rows[6],put(-.004,.091,0),shade(colour,.5),bent)
    /** A finger from its root: `way` is how much it goes down and back, and `bones` what carries each ring. */
    const finger=([x,t,z]:XYZ,[down,over]:readonly [number,number],long:number,r:number,at:readonly number[],thick:readonly number[],bones:readonly Skin[],joint:number,curl:number)=>{
      let last=0
      const m=6,list=at.map((f,j)=>{
        const step=(f-last)*long,bend=curl*(f>at[joint]?2.4:1),k=r*thick[j]
        last=f
        x-=Math.sin(bend)*step;t+=Math.cos(bend)*step*down;z+=Math.cos(bend)*step*over
        const [cx,ct,cz]=[x,t,z]
        const place=(u:number,w:number,on=0)=>put(cx+u*k*.94-Math.sin(bend)*on,ct+over*w*k+Math.cos(bend)*down*on,cz-down*w*k+Math.cos(bend)*over*on)
        if(bare&&j===at.length-1)clay.of('hard',()=>{
          // The nail lies on the last joint and ends at the tip.
          const back=long*(1-f)
          clay.sheet([-.45,.42].map(v=>[-1,0,1].map(w=>clay.vertex(place(v>0?w?.72:.93:w?.86:1.08,-side*w*(v>0?.56:.62),v*back),shade(nail,v>0?1.08:w?.88:1),bones[j]))),false)
        })
        return Array.from({length:m},(_,i)=>{
          const a=i*2*Math.PI/m,back=side*Math.sin(a),front=Math.cos(a)
          // It is dark where fingers touch, and creased over the joints.
          const dark=1-.36*front*front*(1-f)**2-(j?0:.16)-(j===joint?.07:0)
          return clay.vertex(place(back,front),shade(back>.2?blend(colour,red,j===joint?.6:j===at.length-1?.3:.05):blend(colour,inner,back<-.2?1:.3),dark),bones[j])
        })
      })
      clay.sheet(list,true)
      const f=1-last
      // The tip is round.
      const step=long*f*.62,k=r*thick[thick.length-1]*.66,far=bones[bones.length-1],bend=curl*2.4
      x-=Math.sin(bend)*step;t+=down*step;z+=over*step
      const tip=Array.from({length:m},(_,i)=>{const a=i*2*Math.PI/m,w=Math.cos(a)*k;return clay.vertex(put(x+side*Math.sin(a)*k*.9,t+over*w,z-down*w),blend(colour,red,.4),far)})
      clay.sheet([list[list.length-1],tip],true)
      clay.lid(tip,put(x-Math.sin(bend)*step*.5,t+down*step*.55,z+over*step*.55),blend(colour,red,.45),far)
    }
    for(const [i,[z,t,long,r]] of ([[-.0297,.078,.075,.0092],[-.0099,.082,.083,.0096],[.0099,.0785,.077,.0091],[.0285,.071,.062,.0079]] as const).entries()){
      const joint=Math.min(.56,Math.max(.4,(TIPS-t)/long)),after=(k:number)=>joint+(1-joint)*k,fan=(i-1.4)*.045
      finger([-.002,t,z],[Math.sqrt(1-fan*fan),fan],long,r,[0,joint*.7,joint,after(.26),after(.6),after(.83)],[1.03,.96,1.06,.95,.94,.85],
        [on('hand','fingers',.7),bent,on('fingers','tips',.5),end,end,end],2,.07+.035*i)
    }
    finger([-.005,.012,-.02],[.82,-.57],.074,.0122,[0,.3,.56,.64,.74,.9],[1.15,1.06,.98,1.04,.95,.78],[on('hand','thumb',.35),thumb,thumb,thumb,thumb,thumb],3,.12)
  }

  if(part==='shoes'){
    for(const side of [-1,1])clay.of('hard',()=>shoe(side))
    return
  }
  // Cotton twill that was dyed blue is denim, also when it is black by now.
  clay.of(furry?'cloth':look.bottom==='jeans'||look.bottom==='shorts'&&look.bottomInk%2?'denim':skirt&&look.scarf!==undefined?'wool':'cloth',legs)
  clay.of(furry?'cloth':topFabric(look),top)
  if(suit)buildRuff(clay,suit,detail,surface,TORSO,!furry)
  else if(!adultTee)clay.of('skin',neck)
  if(look.scarf!==undefined&&!suit)clay.of('knit',()=>scarf(ink(look.scarf??0)))
  if(suit)buildSuitHead(clay,suit,(seated?1.02:1.12)*look.head*lerp(1,look.height,.35),detail)
  else if(!omit.head)clay.of('skin',()=>buildHead(clay,look,detail,spare,near&&quality==='portrait'))
  if(suit)buildTail(clay,suit,detail,seated)
  if(furry){
    buildCoat(clay,furry,detail,surface,skinAt)
    if(detail)for(const side of [-1,1])cuffs(furry,side)
  }
  for(const side of [-1,1]){
    if(!omit.hands)clay.of(look.gloves===undefined&&!suit?'skin':'knit',()=>hand(side))
    if(furry)bigFoot(clay,furry,side,side*hip[0]*.94,ANKLE,detail)
    else if(!omit.feet)clay.of('hard',()=>shoe(side))
  }
  if(!omit.bag)clay.of('shell',()=>buildBag(clay,look,detail,seated,surface))
}

const spread=(from:number,to:number,k:number)=>Array.from({length:k},(_,i)=>lerp(from,to,i/(k-1)))

/** Half width, half depth and top of the bag above the hip joint. */
const satchel={w:.121,d:.058,y:.173},pack={w:.155,d:.087,y:.215},tote={w:.169,d:.054,y:.238}
export const lapBag=(look:Look)=>look.bag==='crossbody'?satchel:look.bag==='tote'?tote:pack

export function buildBag(clay:Clay,look:Look,detail:Detail,seated:boolean,surface:(a:number,y:number,lift:number)=>XYZ,sculpted=false){
  const near=detail===2,cut=cuts[look.top],furry=look.suit&&look.top==='suit',second=ink(look.second)
  const {bag}=look
  if(bag==='none')return
  const colour=ink(look.bagInk),rigid:Skin=[bones.torso,bones.waist,0],strapInk=shade(colour,.7)
  /** A soft box: rows of height, half width, half depth and centre. */
  const box=(rows:readonly (readonly [y:number,w:number,d:number,x:number,z:number])[],c:Ink,skin=rigid)=>{
    const m=near?16:8
    const rings=rows.map(([y,w,d,x,z])=>Array.from({length:m},(_,i)=>{
      const a=(i+.5)*2*Math.PI/m,u=Math.sin(a),v=Math.cos(a)
      // What is inside pushes some of it out, and it caves in between.
      const dent=near&&d>.03?.0055*Math.sin(y*39+a*2+look.bagInk%5)+.004*Math.sin(y*73-a*3+look.bagInk%7):0
      return clay.vertex([x+Math.sign(u)*Math.abs(u)**.55*(w+dent),TORSO+y,z-Math.sign(v)*Math.abs(v)**.55*(d+dent)],shade(c,(v<0?1.03:.92)*(1+dent*14)),skin,.04,.2)
    }))
    const [first]=rows,last=rows[rows.length-1]
    clay.lid(rings[0],[first[3],TORSO+first[0]+.012,first[4]],c,skin,true)
    clay.sheet(rings,true)
    clay.lid(rings[rings.length-1],[last[3],TORSO+last[0]-.006,last[4]],shade(c,.6),skin)
  }
  if(seated){
    // A bag lies across the thighs, independent of the rider leaning forward.
    const lap:Skin=[bones.pelvis,bones.pelvis,0]
    const {w,d,y}=!sculpted&&bag==='tote'?pack:lapBag(look),z=-.269
    if(sculpted&&bag==='tote'){
      // Canvas flares at the opening. The long handle folds down the front.
      const canvas=blend(colour,ink(0xe4c693),.45),webbing=shade(canvas,.58)
      box([[y,w,d*.56,0,z],[y-.04,w*.99,d*.86,0,z],[.122,w*.89,d*1.12,0,z],[.082,w*.78,d*.88,0,z]],canvas,lap)
      box([[y+.002,w+.002,d*.61,0,z],[y-.017,w+.002,d*.81,0,z]],webbing,lap)
      const loop=Array.from({length:15},(_,i)=>{
        const a=i*Math.PI/14,h=Math.sin(a)
        return [-.011,.011].map(v=>clay.vertex([(.082+v)*Math.cos(a),TORSO+y-.008-(.11+v)*h,z-d*(.71+.52*h)-.009],webbing,lap))
      })
      clay.sheet(loop,false)
      return
    }
    if(sculpted&&bag==='crossbody'){
      // A leather flap closes over a small brass clasp.
      const leather=blend(colour,ink(0x693e27),.53)
      box([[y,w*.83,d*.78,0,z],[y-.023,w,d,0,z],[.105,w,d,0,z],[.082,w*.86,d*.82,0,z]],leather,lap)
      box([[y-.005,w*.89,.018,0,z-d*.76],[y-.033,w*.95,.014,0,z-d],[.118,w*.73,.012,0,z-d]],shade(leather,.72),lap)
      box([[.135,.018,.005,0,z-d-.014],[.111,.018,.005,0,z-d-.014]],ink(0xb59058),lap)
      return
    }
    box([[y,w*.83,d*.78,0,z],[y-.023,w,d,0,z],[.105,w,d,0,z],[.082,w*.86,d*.82,0,z]],colour,lap)
    if(detail){
      box([[y-.022,w*.76,.012,0,z-d],[.118,w*.81,.017,0,z-d],[.104,w*.73,.012,0,z-d]],shade(colour,.82),lap)
      if(sculpted){
        // A piped zip and its short pull along the front pocket.
        box([[y-.027,w*.744,.012,0,z-d-.006],[y-.035,w*.745,.012,0,z-d-.006]],strapInk,lap)
        box([[y-.028,.007,.004,w*.39,z-d-.018],[y-.063,.008,.004,w*.37,z-d-.019]],ink(0xa6a39d),lap)
      }
      const grip=(a:number,v:number)=>clay.vertex([.058*Math.cos(a),TORSO+y-.008+.036*Math.sin(a),z+v],strapInk,lap)
      clay.sheet(Array.from({length:near?11:6},(_,i)=>{
        const a=Math.PI*i/(near?10:5)
        return [grip(a,-.009),grip(a,.009)]
      }),false)
    }
    return
  }
  /** `ends` are where it leaves the cloth for the bag, in front and behind. */
  const strap=(path:readonly (readonly [a:number,y:number])[],wide:number,ends?:readonly [XYZ,XYZ])=>{
    // Close steps along a smooth way over the cloth.
    const steps=near?4:detail?2:1,round=(a:number,b:number,c:number,d:number,t:number)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
    const fine=path.flatMap((p,i)=>i?Array.from({length:steps},(_,k)=>{
      const o=path[i-1],before=path[Math.max(0,i-2)],after=path[Math.min(path.length-1,i+1)],t=(k+1)/steps
      return [round(before[0],o[0],p[0],after[0],t),round(before[1],o[1],p[1],after[1],t)] as const
    }):[p])
    const lift=(near?.009:.016)+(furry?.009:look.vest?.014:0),cloth=fine.map(([a,y])=>surface(a,y,lift)),even=(list:readonly XYZ[])=>list.map((p,i):XYZ=>{
      const a=list[Math.max(0,i-1)],b=list[Math.min(list.length-1,i+1)]
      return [(a[0]+2*p[0]+b[0])/4,(a[1]+2*p[1]+b[1])/4,(a[2]+2*p[2]+b[2])/4]
    })
    // Pulled tight, it follows no fold. Where that takes it into the cloth, it lies further out on both sides.
    const tight=near?even(even(even(cloth))):cloth,deep=tight.map((p,i)=>{
      const c=cloth[i],l=Math.hypot(c[0],c[2])||1
      return Math.max(0,((c[0]-p[0])*c[0]+(c[2]-p[2])*c[2])/l,(c[1]-p[1])*ease((c[1]-TORSO-.415)/.045))
    }),pts=tight.map((p,i):XYZ=>{
      const c=cloth[i],l=Math.hypot(c[0],c[2])||1,up=ease((p[1]-TORSO-.415)/.045)
      const d=Math.max(deep[Math.max(0,i-1)],deep[i],deep[Math.min(deep.length-1,i+1)])
      return [p[0]+c[0]/l*d*(1-up),p[1]+d*up,p[2]+c[2]/l*d*(1-up)]
    })
    // Sew the strap into the same rigid panel as the bag. Otherwise
    // the hip pulls its end away from the torso on a long step.
    const fastened=sculpted&&ends&&bag!=='tote'
    if(fastened){pts[0]=ends[0];pts[pts.length-1]=ends[1]}
    else if(ends){pts.unshift(ends[0]);pts.push(ends[1]);fine.unshift(fine[0]);fine.push(fine[fine.length-1])}
    // The stiff webbing arches over the shoulder in one curve. Following
    // each change in the sleeve width would kink it at the armhole.
    const pack=fastened&&(bag==='backpack'||bag==='school')
    if(pack){
      const last=pts.length-1,front=pts[last-8][0],back=pts[last][0]
      for(let j=1;j<8;j++){
        const i=last-8+j,[,y,z]=pts[i],t=j/8
        pts[i]=[lerp(front,back,t)+Math.sign(front)*.035*Math.sin(t*Math.PI),y,z-.009*ease(1-Math.abs(j-2)/2)]
      }
    }
    const rows=pts.map((p,i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
      // Flat on the cloth, across the way it runs. On the shoulder the cloth faces up.
      const y=p[1]-TORSO,up=ease((y-.415)/.045),out=1-up,nx=Math.sin(fine[i][0])*(out+(pack?.38*up:0)),nz=-Math.cos(fine[i][0])*out
      // A narrow belt runs up from the base of the pack. Only the
      // part bearing on the chest and shoulder is padded.
      const width=pack?wide*(.55+.45*ease((y-.17)/.068)):wide
      const ux=dy*nz-dz*up,uy=dz*nx-dx*nz,uz=dx*up-dy*nx,l=width/(Math.hypot(ux,uy,uz)||1),skin=ends?rigid:skinAt(0,Math.min(y,.4))
      // The edges go down into the cloth.
      return [[-1,-.012],[-1,0],[1,0],[1,-.012]].map(([s,down])=>clay.vertex([p[0]+s*ux*l+nx*down,p[1]+s*uy*l+up*down,p[2]+s*uz*l+nz*down],down?shade(strapInk,.7):y>.214&&y<.244?shade(strapInk,.35):strapInk,skin))
    })
    // The top four spans stand free when the shoulder swings down.
    // Use the row from the flat back pocket to close the underside.
    clay.sheet(rows,!!pack,(r,c)=>c===3&&(r<rows.length-7||r>=rows.length-3))
    if(ends&&!fastened)clay.sheet([...rows].reverse(),false)
  }
  const back=trunk(look,Math.PI,.25,cut.ease)[2]
  if(bag==='backpack'||bag==='school'){
    const k=bag==='school'?1.04:1,d=.072*k,z=back+d-.004,seam=shade(colour,.52),panel=blend(colour,second,bag==='school'?.3:.08)
    // It hangs from the straps: narrow and flat above, full below, with the zip round the lid.
    if(near)box([[.452,.05,.026,0,z-.036],[.436,.088,.042,0,z-.026],[.408,.112*k,d*.72,0,z-.016],[.37,.124*k,d*.85,0,z-.008],[.352,.127*k,d*.9,0,z-.005],[.344,.123*k,d*.87,0,z-.006],[.335,.129*k,d*.93,0,z-.003],
      [.27,.134*k,d,0,z+.001],[.17,.14*k,d*1.06,0,z+.005],[.09,.139*k,d*1.02,0,z+.003],[.052,.128*k,d*.9,0,z],[.036,.108*k,d*.72,0,z-.004]],colour)
    else box([[.445,.075,.036,0,z-.03],[.405,.114*k,d*.74,0,z-.014],[.3,.132*k,d*.97,0,z],[.13,.14*k,d*1.05,0,z+.004],[.045,.12*k,d*.8,0,z]],colour)
    if(detail)box([[.262,.086,.012,0,z+d*.9],[.24,.099,.028,0,z+d*.95],...sculpted?[]:[[.17,.107,.037,0,z+d] as const],[.105,.106,.034,0,z+d],[.078,.093,.022,0,z+d*.96]],panel)
    if(near){
      box([[.2465,.1,.031,0,z+d*.95],[.241,.101,.032,0,z+d*.95]],seam)
      for(const side of [-1,1])box([[.2,.012,d*.5,side*.136*k,z+.012],[.17,.02,d*.62,side*.139*k,z+.012],[.09,.022,d*.62,side*.14*k,z+.01],[.06,.012,d*.5,side*.134*k,z+.01]],shade(colour,.8))
      // A loop to lift it by.
      const loop=(r:number)=>spread(0,Math.PI,7).map(a=>[-.007,.007].map(v=>clay.vertex([Math.cos(a)*r,TORSO+.44+Math.sin(a)*r*1.1,z-.04+v],strapInk,rigid))),hoop=loop(.026)
      clay.sheet(hoop,false)
      clay.sheet([...hoop].reverse(),false)
    }
    if(detail)for(const side of [-1,1]){
      const under=sculpted?[[2.6,.081],[2.12,.106],[1.55,.133],[1.04,.16],[.75,.199]]:[[2.64,.11],[2.12,.085],[1.55,.09],[1,.115],[.68,.16]]
      const path=[...under,[.6,.24],[.6,.32],[.64,.39],[.8,.446],[1.5,.478],[2.3,.455],[2.6,.38]]
      strap(path.map(([a,y])=>[side*a,y]),.019,sculpted?[[side*.099,TORSO+.081,z-.018],[side*.071,TORSO+.384,z-.028]]:undefined)
    }
  }else if(bag==='tote'){
    const x=trunk(look,Math.PI/2,.1,cut.ease)[0]+.06
    box([[.13,.02,.15,x+.03,.05],[.1,.036,.147,x+.033,.05],...near?[[.04,.047,.15,x+.037,.05],[-.02,.053,.156,x+.04,.05]] as const:[],[-.08,.058,.162,x+.042,.05],[-.14,.058,.16,x+.041,.05],[-.17,.045,.148,x+.036,.05]],colour)
    if(detail){
      strap([[1.02,.4],[1.1,.436],[1.3,.463],[1.57,.473],[1.86,.463],[2.05,.436],[2.13,.4]],.011,[[x+.03,TORSO+.12,-.05],[x+.03,TORSO+.12,.13]])
    }
  }else{
    const side=look.bagInk%2?1:-1,hip=surface(.92,0,.033),x=side*hip[0],z=hip[2]
    box([[.05,.058,.045,x,z],[.03,.069,.056,x,z],[-.1,.07,.058,x,z],[-.13,.06,.05,x,z]],colour)
    if(near){
      // A rolled leather flap follows the top and the rounded corners
      // of the bag. Its own shadow sits just below the stitched edge.
      const flap=[[.055,.046,.73],[.041,.057,1.25],[.023,.061,1.08],[-.024,.062,.97],[-.029,.064,1.15],[-.034,.058,.43]]
      const rows=flap.map(([y,d,tone])=>spread(-1,1,11).map(u=>{
        const drop=.009*(1-u*u)*ease((.04-y)/.05)
        return clay.vertex([x+u*.065,TORSO+y-drop,z-d+.021*u**4],shade(colour,tone*(1-.29*u**4)),rigid)
      }))
      clay.sheet(rows,false)
      box([[.021,.011,.004,x,z-.063],[-.058,.01,.004,x,z-.064]],strapInk)
      box([[-.013,.014,.006,x,z-.066],[-.026,.014,.006,x,z-.066]],ink(0xb19465))
    }
    if(detail){
      const front=[[-1.1,.462],[-.8,.425],[-.45,.35],[-.1,.27],[.3,.19],[.63,.11],[.82,.044]] as const
      // Up the front, over the shoulder and down the back.
      strap([...front.map(([a,y])=>[side*a,y] as const).reverse(),[-side*1.57,.48],
        ...front.map(([a,y])=>[-side*(Math.PI+a),y] as const),[-side*(2*Math.PI-1.11),.035]],.014,
        sculpted?[[x-side*.023,TORSO+.028,z-.017],[x+side*.022,TORSO+.028,z+.019]]:undefined)
    }
  }
}
