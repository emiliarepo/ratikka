import {ease,lerp} from './clay.js'
import {dice,draw,pick} from './dice.js'
import type {Dress,StreetPerson} from '../index.js'
import type {Suit} from './suit.js'
import {mannerOf,type Manner} from './manner.js'

/** Who a person is and what they wear. The same id gives the same person everywhere.
 * The season changes the clothes and never the person. */
export type Hair='bald'|'buzz'|'short'|'side'|'curls'|'afro'|'bob'|'fringe'|'long'|'waves'|'ponytail'|'bun'|'pigtails'|'thinning'|'undercut'|'receding'|'braids'
export type Hat='none'|'beanie'|'pompom'|'cap'|'headscarf'|'beret'|'sunhat'|'helmet'|'hardhat'|'towel'|'earflaps'|'hood'
export type Top='tee'|'shirt'|'sweater'|'hoodie'|'jacket'|'puffer'|'coat'|'parka'|'raincoat'|'dress'|'work'|'robe'|'towel'|'uniform'|'suit'|'blazer'
export type Bottom='jeans'|'wide'|'slim'|'shorts'|'skirt'|'midi'|'gown'|'work'
export type Shoes='sneakers'|'boots'|'shoes'|'slippers'|'sandals'
export type Bag='none'|'backpack'|'tote'|'crossbody'|'school'
export interface Look {
  eyesClosed?:boolean
  /** A takeaway cup in a seated passenger’s right hand. */
  cup?:boolean
  /** Years. */
  age:number
  /** 0 to 1 between two average body shapes. */
  form:number
  /** Height as a share of 1.76 m. */
  height:number
  /** Thigh and shin length relative to the standard rig, and the extra
   * distance from the neck to either shoulder, in metres. */
  legs?:number
  shoulders?:number
  girth:number
  belly:number
  /** How much larger the head is than that of an adult of this height. */
  head:number
  skin:number
  face:{width:number;jaw:number;nose:number;bridge:number;cheek:number;brow:number;lips:number;eyes:number;chin:number;round:number;wings:number;lids:number;mouth:number
    /** Corners up, how far the lips part, and how full the upper lip is next to the lower. */
    smile:number;parted:number;upper:number}
  iris:number
  hair:Hair
  hairInk:number
  /** The colour from before the grey, and how much of it is left. */
  hairBase:number
  hairLeft:number
  browInk:number
  beard:'none'|'stubble'|'short'|'full'|'moustache'
  glasses:'none'|'round'|'square'|'sun'
  hat:Hat
  hatInk:number
  top:Top
  topInk:number
  /** Trim, stripes, zip or shirt under a jacket. */
  second:number
  pattern:'plain'|'stripes'|'block'
  trim?:'yoke'|'bands'|'check'
  wash?:number
  bottom:Bottom
  bottomInk:number
  shoes:Shoes
  shoeInk:number
  scarf:number|undefined
  gloves:number|undefined
  bag:Bag
  bagInk:number
  suit?:Suit
  /** A hi-vis vest over the clothes. */
  vest?:boolean
  /** Whether the forearms are bare. */
  bare:boolean
  manner:Manner
}
/** What a scene asks of the person. */
export interface Role {driving?:boolean;proportions?:boolean;rain?:boolean;officer?:boolean;robe?:boolean;towel?:boolean;cycling?:boolean;wears?:StreetPerson['wears'];suit?:Suit;tall?:number;dress?:Dress;stage?:'child'|'old'}

// From light to dark. Hair and eyes follow in plausible steps, never clothes or manner.
const skins=[0xdcbba8,0xd6b19c,0xcfa790,0xc79b83,0xbc8e75,0xae8068,0x9c6f59,0x89604d,0x765344,0x65483b,0x553d33,0x47342c]
const lightHair=[0xcdb384,0xb99a68,0xc2a878,0xa98455,0x94724c,0x9d8560,0x7b5c40,0x6a4c36,0x594030,0x4b362a,0x3d2b22,0x7f6248,0x8a5236]
const darkHair=[0x2a201c,0x1d1817,0x3a2a22,0x48352a,0x171314]
const grey=[0xcfcac2,0xb0aca6,0xd3cec5,0x928e89,0xc0b7a8]
const dyed=[0x8a3f4a,0x3d596e,0xb58795,0x54445f,0xb6a366]
const muted=[0x232b38,0x46503f,0x5b4a3e,0x6d6f72,0x1f2124,0x9a8a72,0x47505e,0x26282b,0x2c3b4a,0x584048,0x565c48,0x1d2530]
// The same swatches as muted, dyed for summer T-shirts.
const jersey=[0x243b59,0x446051,0x78483d,0x737475,0x285b65,0xac8254,0x546d90,0x382b3e,0x30516c,0x863e52,0x58683f,0x372e4b]
const bright=[0x853d37,0xb8863f,0x3a6f74,0x48648c,0x704052,0x4f7357,0xa4664a,0x755a7a,0xb59a55,0x33547c,0xa8737d,0x668a8c]
// Washed cotton and wool. In the sun, anything lighter burns out to plain white.
const pale=[0xc4beb1,0xaeb5bb,0xb9a88f,0x9eaaa0,0xb5a2aa,0xcac7bf]
const denims=[0x34465e,0x23303f,0x59718c,0x2a2c31,0x7e94aa,0x1f2125]
const cloths=[0x33353a,0x59524a,0x8b7c66,0x27303c,0x4f5a48,0x6a6a6c,0xb6a78c]
const leathers=[0x2b2522,0x5b3f2c,0x1f1f21,0x7a5334]
const trainers=[0xc2beb4,0x26282b,0xc3c3be,0x7f8a93,0x3c4c63,0x2f3133]

type Stage='child'|'teen'|'young'|'middle'|'old'
const stageOf=(d:()=>number):[Stage,number]=>[draw(d,[[9,'child'],[11,'teen'],[36,'young'],[26,'middle'],[18,'old']] as const),d()]
const years=(stage:Stage,share:number)=>stage==='child'?6+share*6:stage==='teen'?12+share*6:stage==='young'?18+share*20:stage==='middle'?38+share*26:64+share*24
/** The age of somebody whom no scene has changed. */
export const ageOf=(id:number)=>years(...stageOf(dice(id,1)))

export function lookOf(id:number,season:string,role:Role={}):Look{
  const d=dice(id,1),grown=role.driving||role.towel||role.stage!=='child'&&(role.officer||role.robe||role.cycling||role.tall!==undefined)
  const [drawn,share]=stageOf(d),stage=role.stage??drawn
  const age=grown&&(stage==='child'||stage==='teen')?24+share*20:years(stage,share)
  const form=d()<.5?d()*.25:.75+d()*.25
  const woman=form>.5,spread=(d()+d()+d())/1.5-1
  // Average heights in Finland by age, in metres.
  const adult=(woman?1.665:1.80)+spread*.105-Math.max(0,age-62)*.0012
  const small=age<18?age<12?1.16+(age-6)*.055:lerp(1.49,woman?1.66:1.78,(age-12)/5.5):0
  const height=(age<17.5?small+spread*.055:adult)/1.76
  const heavy=d(),girth=age<12?.86+heavy*.14:age<18?.86+heavy*.2:.89+heavy**1.45*.36
  const belly=Math.max(0,(girth-.98)*2.4+(age>45&&!woman?.18:0)*d())
  const head=age<17?1+(17-age)*.0205:1
  const tone=draw(d,[[62,d()*3.9],[20,3.5+d()*2.6],[12,6+d()*2.9],[9,8.5+d()*3.4]] as const)
  const skin=skins[Math.min(11,Math.floor(tone))]
  // Later additions have their own dice and leave everybody as they were.
  const m=dice(id,3)
  const n=(from:number,to:number)=>lerp(from,to,d())
  const child=age<13?1:ease((19-age)/6)
  const face={width:n(.9,1.1)*(1+.04*child),jaw:lerp(n(.86,1.13)*(woman?.95:1.04),1,child*.7),nose:n(.68,1.38)*(1-.38*child),bridge:n(0,1),
    cheek:n(0,1)*(1-.6*child),brow:n(0,1)*(woman||age<16?.4:1),lips:n(.65,1.4),eyes:n(.88,1.1)*(1+.24*child),chin:n(0,1)*(1-.7*child),
    round:Math.min(1.6,Math.max(child*1.15,n(0,.6)+Math.max(0,girth-1.02)*2.6)),wings:n(.82,1.25),lids:lerp(n(0,1),1,child*.7),mouth:n(.86,1.16)*(1-.1*child),
    smile:lerp(lerp(-.9,.8,m()),.5,child*.5),parted:m()<.22?.5+.5*m():0,upper:lerp(.7,1.15,m())}
  // One draw in either case keeps the rest of the outfit identical.
  const iris=tone>=3.4?pick(d,[0x4a3220,0x3a2619,0x5b3d24]):role.proportions?
    pick(d,[0x526475,0x576a75,0x666d6b,0x54604e,0x706145,0x6f5239,0x535f66]):
    pick(d,[0x5d86a5,0x6f8f9c,0x6d7f5c,0x7a5a38,0x54707f])
  const aged=d()<(age-38)/34,colour=d()
  const natural=tone<4?pick(d,tone<2.5?lightHair:lightHair.slice(2)):pick(d,darkHair)
  const hairInk=aged?pick(d,grey):age>13&&age<45&&colour<.045?pick(d,dyed):natural
  const browInk=aged?0x8d857b:tone<4?mixHex(natural,0x3a2a20,.45):0x1c1614
  const hairLeft=aged?m()**1.6*.7:age>40?1-.45*m():1
  const short=[[5,'buzz'],[14,'short'],[12,'side'],[tone>8?9:4,'curls'],[tone>8?5:.6,'afro'],[5,'undercut'],[2.5,'ponytail'],[2,'waves'],[1.5,'bun'],[tone>8?4:.5,'braids']] as const
  const long=[[11,'long'],[11,'waves'],[9,'bob'],[7,'fringe'],[11,'ponytail'],[8,'bun'],[tone>8?7:3,'curls'],[tone>8?6:.5,'afro'],[5,'side'],[tone>8?9:4,'braids']] as const
  let hair:Hair=draw<Hair>(d,woman?long:short)
  if(!woman&&age>34&&d()<(age-30)/75)hair=draw(d,[[5,'receding'],[3,'thinning'],[3,'bald'],[2,'buzz']] as const)
  if(woman&&age<12&&d()<.5)hair=d()<.5?'pigtails':'braids'
  if(woman&&age>66&&d()<.6)hair=draw(d,[[3,'side'],[3,'curls'],[2,'bob']] as const)
  const beard=woman||age<20?'none':draw(d,[[52,'none'],[16,'stubble'],[15,'short'],[10,'full'],[4,'moustache']] as const)
  const veiled=woman&&age>13&&!grown&&d()<.055&&!role.wears&&role.dress?.kind!=='gown'
  const sight=d()<(age<18?.16:age<45?.24:.5)
  const lens=pick(d,['round','square'] as const),shades=d()<.16&&age>13

  // The wardrobe has its own dice, so that new clothes never change a face.
  const w=dice(id,2),cold=season==='winter',warm=season==='summer',mild=!cold&&!warm
  const loud=w()<(age<14?.5:cold?.12:age<30?.22:.15),taste=loud?bright:muted
  const top:Top=draw<Top>(w,cold?[[34,'puffer'],[24,'parka'],[age<16?0:25,'coat'],[age<16?26:7,'jacket'],[age>20&&age<64?4:0,'work']]:
    warm?[[35,'tee'],[14,'shirt'],[6,'sweater'],[10,'hoodie'],[woman?22:0,'dress'],[12,'jacket'],[age>20&&age<64?4:0,'work']]:
    [[20,'jacket'],[age<16?2:16,'coat'],[14,'hoodie'],[13,'sweater'],[11,'raincoat'],[10,'puffer'],[7,'shirt'],[woman?6:0,'dress'],[age>20&&age<64?4:0,'work']])
  const outer=top!=='tee'&&top!=='shirt'&&top!=='dress'
  const topInk=top==='work'?pick(w,[0xe8772a,0xd9dc35]):top==='raincoat'?pick(w,[0xc9a23a,0x2f5a66,0x3f6b4c,0x7a3a36,0x27313f,0x4a5347,0x39434f]):
    pick(w,w()<(outer?.07:.17)&&!cold?pale:taste)
  const second=pick(w,w()<.6?pale:bright)
  const pattern=top==='tee'||top==='sweater'||top==='dress'?draw(w,[[6,'plain'],[3,'stripes'],[2,'block']] as const):
    top==='jacket'||top==='puffer'?draw(w,[[6,'plain'],[2,'block']] as const):'plain'
  const bottom:Bottom=top==='work'?'work':draw<Bottom>(w,warm?[[24,'jeans'],[14,'slim'],[12,'wide'],[24,'shorts'],[woman?16:0,'skirt'],[woman?10:0,'midi']]:
    [[40,'jeans'],[26,'slim'],[20,'wide'],[woman&&!cold?9:0,'midi'],[woman&&!cold?6:0,'skirt']])
  const bottomInk=top==='work'?0x2b3340:bottom==='jeans'||w()<.35?pick(w,denims):pick(w,bottom==='skirt'||bottom==='midi'?[...cloths,...bright]:cloths)
  const shoes:Shoes=cold?w()<.86?'boots':'sneakers':w()<(age>50?.45:.2)?'shoes':w()<(mild?.25:.05)?'boots':'sneakers'
  const shoeInk=pick(w,shoes==='sneakers'?trainers:leathers)
  const chill=w(),hatInk=pick(w,w()<.32?bright:muted)
  const hat:Hat=role.robe?'towel':role.cycling?'helmet':role.officer?cold?'beanie':'none':veiled?'headscarf':
    cold?draw(w,[[50,'beanie'],[age<16?45:20,'pompom'],[8,'earflaps'],[24,'none'],[woman?6:0,'beret']] as const):
    warm?draw(w,[[76,'none'],[13,'cap'],[woman?8:3,'sunhat']] as const):draw(w,[[70,'none'],[11,'beanie'],[8,'cap'],[woman?6:0,'beret']] as const)
  const bag:Bag=grown&&!role.cycling?'none':age<17?w()<.72?'school':'none':
    role.cycling?w()<.6?'backpack':'none':draw(w,[[38,'none'],[26,'backpack'],[woman?20:9,'tote'],[woman?17:12,'crossbody']] as const)
  const look:Look={age,form,height,girth,belly,head,skin,face,iris,hair,hairInk:aged||hairLeft===1?hairInk:pick(m,grey),hairBase:aged?natural:hairInk,hairLeft,browInk,beard,
    glasses:warm&&shades&&!grown?'sun':sight?lens:'none',hat,hatInk,top,topInk,second,pattern,bottom,bottomInk,shoes,shoeInk,
    scarf:(cold&&chill<.62||mild&&outer&&chill<.2)&&top!=='work'?pick(w,w()<.42?bright:w()<.5?pale:muted):undefined,
    gloves:cold&&w()<.9?pick(w,muted):undefined,bag,bagInk:pick(w,w()<(age<17?.45:.2)?bright:[...muted,...leathers]),
    bare:top==='tee'||top==='dress'&&warm||top==='shirt'&&warm&&w()<.5,manner:mannerOf(id,age,girth,cold)}
  if(role.rain&&!cold&&!grown&&!role.dress&&!role.suit&&top!=='work'){
    const r=dice(id,4)
    if(r()<.36)Object.assign(look,{top:'raincoat',pattern:'plain',bare:false,scarf:undefined})
    // Whoever has a hood puts it up, but not over an umbrella hand or a scarf.
    if(look.hat==='none'&&(look.top==='raincoat'||look.top==='hoodie')&&r()<.75)Object.assign(look,{hat:'hood',hatInk:look.topInk})
  }
  if(role.driving)Object.assign(look,{hat:'none',hairInk:aged?look.hairInk:natural,hairBase:natural,top:'jacket',topInk:0x233349,
    pattern:'plain',bottom:'slim',bottomInk:0x1d2634,shoes:'shoes',shoeInk:0x222326,gloves:undefined,scarf:undefined,bag:'none',bare:false})
  // The simpler jacket shows its lining where the close one zips up.
  if(role.driving&&role.proportions)look.second=look.topInk
  if(role.officer)Object.assign(look,{top:'uniform',topInk:0x1f2937,second:0x1f2937,pattern:'plain',bottom:'jeans',bottomInk:0x20242c,
    shoes:'boots',shoeInk:0x1f1f21,scarf:undefined,hatInk:0x18202c,bare:false})
  if(role.robe)Object.assign(look,{top:'robe',topInk:0xe6aebb,second:0xf3d3da,pattern:'plain',bottom:'shorts',bottomInk:0xe6aebb,
    shoes:'slippers',shoeInk:0xf0a5b8,scarf:undefined,gloves:undefined,glasses:'none',bare:false})
  if(role.towel){
    // The upper part of the wrap is skin, and the towel takes the second colour.
    const own=dice(id,3)
    Object.assign(look,{top:'towel',topInk:skin,second:pick(own,[0xf4f1e8,0xf4f1e8,0x9fc3d6,0xe7b7a6,0xb9cfa8,0xe9d28a]),pattern:'plain',bottom:'shorts',
      shoes:'slippers',shoeInk:skin,hat:draw(own,[[9,'towel'],[6,'beanie'],[8,'none']] as const),hatInk:0xbdb4a1,
      scarf:undefined,gloves:undefined,glasses:'none',bag:'none',bare:true})
  }
  if(role.cycling)Object.assign(look,{top:cold?'jacket':warm?'tee':'jacket',bare:warm,bottom:look.bottom==='skirt'||look.bottom==='midi'?'slim':look.bottom})
  // The cut has its own draw. Changing it must leave the face,
  // the outfit and the same passenger in another season intact.
  if(role.proportions){
    // Keep the draw for when each person greys, but let the first
    // grey strands come in gradually, with the brows following later.
    if(hairLeft<1){
      look.hairLeft=lerp(1,hairLeft,ease((age-43)/29))
      if(look.hairLeft===1)look.hairInk=look.hairBase
      if(aged)look.browInk=mixHex(browInk,mixHex(natural,0x3a2a20,.45),look.hairLeft)
    }
    const cut=dice(id,7)
    if(!woman&&age>=40){
      const temples=ease((age-39)/31)+.75*(1-face.width)
      if(age>=64||cut()<temples*.67){
        look.hair=draw(cut,[[20,'receding'],[28,'thinning'],[12+30*temples,'bald'],[10,'buzz']] as const)
      }
    }else if(woman&&age>=55&&cut()<.17+.5*(face.width-1)){
      look.hair=cut()<.55?'waves':'long'
    }
    if(age>=13&&(look.hair==='waves'||look.hair==='long'||look.hair==='braids')){
      look.hair=draw(dice(id,8),[[13,'bun'],[19,'ponytail'],[68,look.hair]] as const)
    }
  }
  if(role.proportions&&!grown&&!role.suit&&!role.wears&&!role.dress){
    // Use the same build at every distance. The coat can change mesh,
    // but the height of the shoulders and the length of a step must agree.
    // Dye the finished garment separately so a pattern never changes
    // who wears it, the cut of the coat or the bag on the shoulder.
    const fabric=dice(id,17)
    if(look.bottom==='jeans')look.wash=.025+.165*fabric()
    if(look.pattern==='plain'&&fabric()<.43){
      if(look.top==='shirt'||look.top==='coat')look.trim='check'
      else if(look.top==='tee'||look.top==='hoodie'||look.top==='sweater')look.trim='bands'
      else if(look.top==='parka'||look.top==='puffer'||look.top==='raincoat'||look.top==='jacket')look.trim='yoke'
    }
    const build=dice(id,5),wide=build()-.5,length=build()-.5
    // Keep the original wardrobe draw intact. A dry day needs low shoes
    // even for somebody who picked boots in the street wardrobe.
    if(!cold&&!role.rain){
      const shoe=dice(id,6)
      if(look.shoes==='boots'){
        look.shoes=shoe()<.42?'shoes':'sneakers'
        look.shoeInk=pick(shoe,look.shoes==='shoes'?leathers:trainers)
      }
      if(warm&&top!=='work'&&(bottom==='shorts'||bottom==='skirt'||bottom==='midi'||top==='dress')&&shoe()<.38){
        look.shoes='sandals'
        look.shoeInk=pick(shoe,leathers)
      }
    }
    if(!aged&&dyed.includes(hairInk)){
      look.hairBase=natural
      look.hairInk=colour>.01?natural:mixHex(hairInk,natural,.46)
    }
    if(age>=18){
      look.height+=(spread*.092-.0015*Math.max(0,age-65))/1.76
      look.girth+=.125*heavy**3
      look.belly+=.21*heavy**3
      look.shoulders=.036*wide+.021*heavy**2-.010
      look.legs=1+.088*length+.046*spread
      // Account for the new hip height before scaling the whole rig.
      const stature=1.76+.88*(look.legs-1)
      // The skull rises 229 mm above the pivot. Longer legs and a short
      // chin can make a head too small for 7½ heads from crown to sole.
      const jaw=.105*(face.chin-.5)-.14*(face.round-.54)-.45*(face.width-1)
      const chin=.003-.094*jaw
      look.head=Math.max(1,Math.min(1.09,(stature-.277)/(6.5*.229-7.5*chin)))
      const senior=ease((age-60)/16)
      look.height=Math.max((1.51+.035*senior)/stature,Math.min(1.93/stature,look.height))
      if(look.manner.stoop>.08)look.manner.stoop+=.082*build()+.049*senior
    }else{
      // The youngest have a relatively long trunk and narrower shoulders.
      const young=ease((17-age)/11)
      look.legs=1-.177*young+.038*length
      look.head+=.16*young-.067*ease((10-age)/4)
      // The child's height already sets the intended crown. Shortening
      // both legs must not also take those centimetres off the top.
      const stature=1.483-.035+.88*(look.legs-1)+.229*look.head
      look.height*=lerp(1,1.76/stature,ease((18-age)/5))
      look.manner.elbows+=.13*young
      look.shoulders=.018*wide-.006
    }
    look.manner.step*=look.legs
  }
  if(role.tall)look.height=role.tall
  if(role.dress){
    const {top:coat,bottom:legs,scarf,cap,kind}=role.dress
    if(kind==='work')Object.assign(look,{top:'work',bottom:'work',bare:false})
    if(kind==='jersey')Object.assign(look,{top:'sweater',pattern:'stripes',second:0xcfc9bc,scarf:undefined,bare:false})
    if(kind==='backpack')look.bag='backpack'
    if(kind==='gown')Object.assign(look,{top:'sweater',bottom:'gown',pattern:'plain',bare:false,hat:'none',scarf:undefined,gloves:undefined,shoes:'shoes',beard:'none'})
    if(kind==='formal')Object.assign(look,{top:'blazer',bottom:'slim',second:0xdcdad2,pattern:'plain',bare:false,hat:'none',scarf:undefined,gloves:undefined,shoes:'shoes'})
    if(kind==='overall')Object.assign(look,{top:'jacket',bottom:'jeans',pattern:'plain',bare:false,scarf:undefined})
    // Runners wear a jacket and tights in the cold, and keep their hat and gloves.
    if(kind==='kit')Object.assign(look,{pattern:'plain',scarf:undefined,glasses:'none',shoes:'sneakers'},
      cold?{top:'jacket',bottom:'slim',bare:false}:{top:'tee',bottom:'shorts',bare:true})
    if(kind==='vest')Object.assign(look,{top:cold?'puffer':'jacket',pattern:'plain',bare:false,vest:true})
    if(kind==='gown'||kind==='formal'||kind==='kit')look.bag='none'
    if(role.dress.second!==undefined)look.second=role.dress.second
    if(role.dress.paint!==undefined)look.skin=role.dress.paint
    if(coat!==undefined)Object.assign(look,{topInk:coat},look.top==='work'&&!kind?{top:'jacket',bottom:'jeans'}:{})
    if(legs!==undefined)Object.assign(look,{bottomInk:legs},look.bottom==='skirt'||look.bottom==='midi'||look.bottom==='shorts'&&kind!=='kit'?{bottom:'jeans'}:{})
    if(scarf!==undefined&&!warm)look.scarf=scarf
    if(cap!==undefined&&!veiled&&!role.wears)Object.assign(look,{hat:cold?'beanie':'cap',hatInk:cap})
  }
  if(role.wears==='cap'||role.wears==='nothing')look.hat='none'
  if(role.wears==='helmet'||role.wears==='hardhat')Object.assign(look,{hat:role.wears,hatInk:role.dress?.cap??0xf2c230})
  if(role.suit){
    const {full,fur,belly}=role.suit
    Object.assign(look,{suit:role.suit,skin:fur,gloves:undefined,hat:'none',glasses:'none',beard:'none',hair:'bald',bare:false,
      ...(full&&!role.officer&&!role.robe?{top:'suit',topInk:fur,second:belly,pattern:'plain',bottom:'slim',bottomInk:fur,scarf:w()<.3?pick(w,bright):undefined,
        bag:w()<.45?bag:'none'}:look.top==='tee'||look.top==='dress'?{top:'hoodie',pattern:'plain'}:{}),
      ...(look.bottom==='shorts'||look.bottom==='skirt'?{bottom:'jeans'}:{})})
  }
  // The heavier coats come with gloves. Draw them separately so that
  // a passenger keeps the same clothes and bag in the other seasons.
  if(cold&&!role.suit&&(look.top==='puffer'||look.top==='parka'||look.top==='coat'))
    look.gloves??=pick(dice(id,9),muted)
  // Choose the dye once the final garment is known. A raincoat can
  // replace a T-shirt, and prescribed colours take precedence.
  if(warm&&role.proportions&&look.top==='tee'&&!role.dress){
    const swatch=muted.indexOf(look.topInk)
    if(swatch>=0)look.topInk=jersey[swatch]
  }
  if(role.rain&&role.proportions&&!role.dress&&!role.robe&&!role.towel&&!role.driving)
    look.shoeInk=mixHex(look.shoeInk,0x10151b,.38)
  return look
}
function mixHex(a:number,b:number,t:number){
  const at=(s:number)=>Math.round(lerp(a>>s&255,b>>s&255,t))<<s
  return at(16)|at(8)|at(0)
}
