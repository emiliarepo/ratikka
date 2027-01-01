import test from 'node:test'
import assert from 'node:assert/strict'
import {buildFigure,type Detail} from '../web/life/people/body/figure.js'
import {lookOf} from '../web/life/people/body/look.js'
import {float,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {develop} from '../web/render/film.js'
import {aboveFloor,ceilingLight,clothRoll,darkHair,legCloth,eyeRoll,hairRoll,lampSpread,riderLight,skinLight,skinRed,skinTint,skyFill,skyPlane,sunDivisor,sunSpread,warmShade,workwear} from '../web/life/people/flesh.js'
import {complexion,ink,stuffs,UNIT,type Form} from '../web/life/people/body/clay.js'
import {shadeOf} from '../web/life/people/body/shade.js'
import {rooms} from '../web/life/people/skin.js'

const GRAIN=.075
/** Lowest and highest place along each axis of the corners that are named. */
const reach=({position}:Form,list:ArrayLike<number>)=>[0,1,2].flatMap(axis=>{
  let low=Infinity,high=-Infinity
  for(let i=0;i<list.length;i++){
    const v=position[list[i]*4+axis]/UNIT
    low=Math.min(low,v);high=Math.max(high,v)
  }
  return [low,high]
})

test('a body throws its shadow with a fifth of its triangles and is as large',()=>{
  for(const level of [0,1,2] as Detail[]){
    const most=Math.ceil(rooms[level].faces/5),counts:number[]=[]
    for(let i=0;i<40;i++){
      const form=buildFigure(lookOf(1000+i*37,i%2?'winter':'summer'),level),shade=shadeOf(form,GRAIN,most)
      counts.push(shade.length/3)
      assert.ok(shade.length<=most*3&&shade.length>90,`${shade.length/3}`)
      assert.ok(shade.every(v=>v<form.vertices))
      const a=reach(form,form.index),b=reach(form,shade)
      a.forEach((v,k)=>assert.ok(Math.abs(v-b[k])<GRAIN*2,`${level} ${i} ${k}: ${v} ${b[k]}`))
    }
    console.log(level,'most',most,'made',Math.min(...counts),Math.max(...counts))
  }
})

test('all twelve skin tones keep their hue and saturation under blue sky and warm lamps',()=>{
  const tones=new Set([34,14,44,50,184,219,88,109,28,2073,649,207].map(id=>lookOf(id,'summer').skin))
  assert.equal(tones.size,12)
  const srgb=(x:number)=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055
  // Light incident on a cheek in sun, open shade and under a lamp.
  const scenes=[
    [vec3(.55,.65,.79),.027,.7],
    [vec3(.56,.64,.76),.022,0],
    [vec3(.12,.106,.1),.001,.13],
  ] as const
  for(const deep of [false,true])for(const hex of tones){
    const base=deep?complexion(hex):ink(hex),pigment=vec3(...base).mul(skinTint(float(1)))
    const {sky,sheen,sun}=skinLight(float(1),pigment.r,deep)
    for(const [fill,reflection,key] of scenes){
      const light=pigment.mul(fill.mul(sky).add(key)).add(sheen.mul(reflection)).add(sun.mul(key*.017))
      const [r,g,b]=valueOf(develop(light)).map(srgb)
      const hue=60*(g-b)/(r-b),saturation=(r-b)/r
      const note=hex.toString(16)+' hue '+hue+' saturation '+saturation
      assert.ok(r>g&&g>b&&hue>10&&hue<25,note)
      assert.ok(saturation>(base[0]<.2?.38:.1),note)
    }
  }
})

test('ceiling strips light the cheek above the jaw while daytime fill stays even',()=>{
  const receive=(level:number,up:number)=>valueOf(ceilingLight(float(level),float(up),float(1),float(1.55)))[0]
  for(const up of [-1,0,1])assert.equal(receive(.19,up),1)
  const jaw=receive(.74,-.55),cheek=receive(.74,0),brow=receive(.74,.55)
  assert.ok(jaw>.2&&jaw<cheek*.6&&cheek<1&&brow>1&&brow<1.4)
  assert.ok(receive(.45,-.55)>jaw&&receive(.45,.55)<brow)
})

test('night light falls across a rider’s face without whitening the window side',()=>{
  const receive=(red:number,strip:number,level=.74,skin=1,height=1.56)=>{
    const light=riderLight(float(level),float(0),float(skin),float(height),float(strip),float(red))
    return [valueOf(light.ceiling)[0],valueOf(light.window)[0]]
  }
  for(const red of [.065,.36,.72]){
    for(const side of [-.4,.4])assert.deepEqual(receive(red,side,.19),[1,1])
    const [aisle,fill]=receive(red,.4),[glass,other]=receive(red,-.4)
    assert.ok(aisle>glass&&fill===other&&fill>0&&fill<1)
    // The scarf and hands keep their own lighting.
    for(const [skin,height] of [[0,1.56],[1,1.08]]){
      const plain=valueOf(ceilingLight(float(.74),float(0),float(skin),float(height)))[0]
      assert.deepEqual(receive(red,.4,.74,skin,height),[plain,1])
    }
  }
  assert.ok(receive(.065,0)[1]>receive(.72,0)[1])
  assert.ok(receive(.065,0)[0]>1&&receive(.72,0)[0]<1)
})

test('the lower edge of a sole mirrors the floor it stands on and not the sky',()=>{
  const sky=(contact:number,up:number)=>valueOf(aboveFloor(float(contact),float(up)))[0]
  assert.equal(sky(1,-.8),0)
  // The top of the shoe, a chin and a raised foot keep all of it.
  for(const [contact,up] of [[1,.6],[0,-.8],[0,0],[0,1]])assert.equal(sky(contact,up),1)
  assert.ok(sky(.5,-.8)>.4)
})

test('skin lighting leaves the reflections of eyes and clothing alone',()=>{
  const {sky,sheen,sun}=skinLight(float(0),float(.055),true)
  assert.deepEqual(valueOf(sky),[1,1,1])
  assert.deepEqual(valueOf(sheen),[1])
  assert.deepEqual(valueOf(sun),[1])
})

test('full sun leaves more headroom on pale skin without dimming clothes or shade',()=>{
  const sun=(skin:number,red:number,green:number,close=true)=>green/valueOf(sunDivisor(float(skin),float(red),float(green),close))[0]
  assert.equal(sun(0,.7,4),4)
  assert.equal(sun(1,.7,.8),.8)
  assert.equal(sun(1,.2,4),sun(1,.2,4,false))
  assert.ok(sun(1,.7,4)<.9*sun(1,.7,4,false))
  assert.ok(sun(1,.7,4)>sun(1,.7,2))
})

test('the crown of dark hair reflects less white light than blond hair',()=>{
  const shade=(ink:number,hair=1)=>valueOf(darkHair(float(Math.sqrt(ink)),float(hair)))[0]
  assert.equal(shade(.015),1)
  assert.ok(shade(.03)>shade(.12)&&shade(.12)>shade(.2))
  assert.equal(shade(.45),0)
  assert.equal(shade(.015,0),0)
})

test('sunlit workwear keeps the folds, reflective stripe and yellow dye distinct',()=>{
  const receive=(sun:number,dye:number,fold=1,worn=1)=>{
    const roll=clothRoll(float(Math.sqrt(dye)),float(worn))
    return sun*dye*fold/valueOf(sunDivisor(float(0),float(0),float(sun),true,undefined,roll))[0]
  }
  const yellow=ink(0xd9dc35)[1],stripe=ink(0xc9cfbc)[1]
  assert.equal(receive(.6,yellow),.6*yellow)
  assert.equal(receive(4,.07),4*.07)
  assert.equal(receive(4,yellow,1,0),4*yellow)
  assert.ok(receive(4,yellow)>receive(4,stripe))
  assert.ok(receive(4,yellow)>receive(2,yellow)&&receive(4,yellow)<2*yellow)
  assert.ok(Math.abs(receive(4,yellow,.7)/receive(4,yellow)-.7)<1e-6)
})

test('a yellow shoulder stays below the bloom knee after adding sky, sun and sheen',()=>{
  const receive=(green:number,blue=.18,worn=1,exposure=1)=>valueOf(workwear(
    vec3(.96*green,green,.14*green),vec3(.83,.85,blue),float(worn),float(exposure)))
  for(const exposure of [.65,1,1.3]){
    let before=0
    for(const level of [.18,.52,1,2,4,8]){
      const [r,g,b]=receive(level,.18,1,exposure)
      assert.ok(g>before&&g*exposure<1.58)
      if(level*exposure>=.9)assert.ok(r/g>.84&&r/g<.9&&b/g<.16)
      if(level*exposure<=.36)assert.ok(Math.abs(r/g-.96)<1e-5&&Math.abs(b/g-.14)<1e-5)
      before=g
    }
  }
  assert.ok(receive(4)[1]>1)
  assert.equal(receive(.25)[1],.25)
  assert.equal(receive(3,.8)[1],3)
  assert.equal(receive(3,.18,0)[1],3)
})

test('sun from the side leaves the white of an eye in the shade of its lid',()=>{
  const receive=(sun:number,height=1.6,wet=1)=>{
    const roll=eyeRoll(float(wet),float(height))
    return sun/valueOf(sunDivisor(float(0),float(.2),float(sun),true,undefined,roll))[0]
  }
  assert.equal(receive(.8),.8)
  assert.equal(receive(4,.6),4) // A dog’s nose shares the wet material.
  assert.equal(receive(4,1.6,0),4)
  assert.ok(receive(2)>1&&receive(4)>receive(2)&&receive(4)<1.4)
})

test('blond strands stay distinct in direct sun and keep their colour in shade',()=>{
  const receive=(sun:number,dye:number,texture=1)=>{
    const roll=sunDivisor(float(0),float(0),float(sun),true,undefined,hairRoll(float(Math.sqrt(dye)),float(1)))
    return sun*dye*texture/valueOf(roll)[0]
  }
  assert.equal(receive(.8,.45),.8*.45)
  const bright=receive(4,.45)
  assert.ok(bright<3*.45&&bright>receive(2,.45))
  assert.ok(Math.abs(receive(4,.45,.75)/bright-.75)<1e-6)
  assert.ok(receive(4,.02)>.95*4*.02)
})

test('bright sky fill leaves room for sunlight on a pale cheek and keeps the response under lamps',()=>{
  const fill=(skin:number,red:number,green:number)=>valueOf(skyFill(float(skin),float(red),float(green)))[0]
  assert.equal(fill(0,.7,.25),1)
  assert.equal(fill(1,.7,.06),1)
  assert.equal(fill(1,.25,.25),1)
  assert.ok(fill(1,.6,.25)<.85&&fill(1,.6,.25)>.8)
  assert.equal(fill(1,.6,.25),fill(1,.44,.12))
  assert.ok(fill(1,.36,.25)>fill(1,.6,.25))
})

test('an open sky preserves the order of light and dark planes on the same cheek',()=>{
  const skin=float(1)
  for(const base of [.075,.32,.41,.69]){
    const reflected=(r:number)=>{
      const red=skinRed(float(base),float(r)),{sky}=skinLight(skin,red,true)
      return valueOf(sky.r.mul(skyFill(skin,red,float(.2))).mul(r))[0]
    }
    // When the two ramps read each pixel, .28 returned more than .4.
    assert.ok(reflected(.28)<.72*reflected(.4))
    assert.ok(reflected(.36)>.89*reflected(.4))
  }
  assert.equal(valueOf(skinRed(undefined,float(.31)))[0],.31)
  assert.equal(valueOf(skinRed(float(0),float(.31)))[0],.31)
})

test('thin skin returns warmer light around the mouth and lets direct sun through',()=>{
  const shade=(warm:number,mouth:number)=>valueOf(warmShade(float(.7),float(warm),float(mouth)))
  assert.deepEqual(shade(0,1),[.7,.7,.7])
  const [r,g,b]=shade(1,0),lip=shade(1,1)
  assert.ok(r>g&&g>b&&lip[0]>r&&lip[1]>g&&lip[2]>b&&lip[0]<1)
  const divisor=(w:number)=>valueOf(sunDivisor(float(1),float(.62),float(3),true,float(w)))[0]
  assert.ok(divisor(0)>divisor(1)&&divisor(1)>1)
})

test('the edge of a beard keeps the pigment between beard and cheek',()=>{
  for(const [beard,cheek] of [[.08,.61],[.71,.32]]){
    for(let i=0;i<=10;i++){
      const bare=i/10
      const red=valueOf(skinRed(float(cheek),float(beard),float(bare)))[0]
      assert.ok(Math.abs(red-(beard*(1-bare)+cheek*.88*bare))<1e-6)
    }
  }
})

test('the underside of a nose sees less of an open sky, with no change under lamps or on clothing',()=>{
  const plane=(up:number,fill:number,skin=1)=>valueOf(skyPlane(float(skin),float(up),float(fill),float(.62)))[0]
  const bounced=valueOf(skyPlane(float(1),float(0),float(.65),float(.28)))[0]
  assert.ok(bounced>1&&bounced>plane(0,.65))
  assert.equal(plane(-1,.19),1)
  assert.equal(plane(-1,.65,0),1)
  assert.ok(plane(-.4,.65)<plane(0,.65)&&plane(0,.65)<plane(.4,.65))
  assert.ok(plane(.4,.65)-plane(-.4,.65)>.2)
})

test('sunlight fades smoothly across the edge of a cheek without washing out either side',()=>{
  const light=(cosine:number)=>Math.max(cosine,0)+valueOf(sunSpread(float(cosine)))[0]
  assert.equal(light(-.5),0)
  assert.equal(light(.5),.5)
  assert.ok(light(0)>.05&&light(0)<.1)
  for(let i=-49;i<=49;i++){
    const x=i/100,left=light(x)-light(x-.01),right=light(x+.01)-light(x)
    assert.ok(left>=0&&right>=0&&Math.abs(right-left)<.0002)
  }
})

test('a lamp reaches around a cheek without a hard edge beneath the nose',()=>{
  let last=0
  for(let i=-60;i<=100;i++){
    const facing=i/100,lit=Math.max(0,facing)+valueOf(lampSpread(float(facing)))[0]
    assert.ok(lit>=last&&lit-last<.02)
    if(i===-60)assert.equal(lit,0)
    if(i===0)assert.ok(lit>.25)
    if(i===100)assert.equal(lit,1)
    last=lit
  }
})

test('the exposed neck inside a round collar takes the same light as the face',()=>{
  const look={...lookOf(14,'summer',{proportions:true}),top:'tee' as const,scarf:undefined}
  const {color,normal,position,vertices}=buildFigure(look,2,{},false,'portrait')
  // At the inner rim, the neck continues vertically into the shirt.
  let found=0
  for(let i=0;i<vertices*4;i+=4){
    const y=position[i+1]/UNIT
    if(Math.abs(y-1.468)>.0001||Math.abs(position[i])/UNIT>.075)continue
    assert.equal(color[i+3],stuffs.skin)
    assert.ok(Math.abs(normal[i+1])<20)
    found++
  }
  assert.ok(found>=12)
})

test('overhead strips leave detail on a raised hand without dimming a cheek or sleeve',()=>{
  const receive=(up:number,skin:number,y:number,level=.74)=>valueOf(ceilingLight(float(level),float(up),float(skin),float(y)))[0]
  for(const up of [-1,-.5,0,.5,1]){
    const face=receive(up,1,1.55)
    assert.equal(receive(up,0,.86),face)
    assert.equal(receive(up,1,.86,.19),1)
    if(up<=0)assert.equal(receive(up,1,.86),face)
  }
  const hand=receive(1,1,.86)
  assert.ok(hand>receive(0,1,.86)&&hand<1,`upward hand takes ${hand} times the light`)
  assert.ok(receive(.6,1,1.09)<hand)
})

test('the matte finish on long folds leaves shoes, upper clothing and bare legs alone',()=>{
  const matte=(y:number,cloth=1)=>valueOf(legCloth(float(cloth),float(y)))[0]
  assert.equal(matte(.09),0)
  assert.equal(matte(.54),1)
  assert.equal(matte(.54,0),0)
  assert.equal(matte(1.05),0)
  assert.ok(matte(.87)>0&&matte(.87)<1)
})
