import {DataTexture,LinearFilter,NoColorSpace,RedFormat,type Color} from 'three'
import type {Node} from 'three/webgpu'
import {float,floor,fract,fwidth,max,mix,mod,select,smoothstep,step,texture,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
/** Consonants that spell nothing. No plate starts its number with a zero either, so none of these belongs to anybody. */
const letters='BFGJKLMRTVXZ',DASH=22,WIDE=8,HIGH=9
// Five by seven points each, a row to a number.
const glyphs:readonly (readonly number[])[]=[
  [30,17,17,30,17,17,30],[31,16,16,30,16,16,16],[14,17,16,23,17,17,15],[7,2,2,2,2,18,12],[17,18,20,24,20,18,17],[16,16,16,16,16,16,31],
  [17,27,21,21,17,17,17],[30,17,17,30,20,18,17],[31,4,4,4,4,4,4],[17,17,17,17,17,10,4],[17,17,10,4,10,17,17],[31,1,2,4,8,16,31],
  [14,17,17,17,17,17,14],[4,12,4,4,4,4,14],[14,17,1,2,4,8,31],[31,2,4,2,1,17,14],[2,6,10,18,31,2,2],[31,16,30,1,1,17,14],
  [6,8,16,30,17,17,14],[31,1,2,4,8,8,8],[14,17,17,14,17,17,14],[14,17,17,15,1,2,12],[0,0,0,14,0,0,0]]

function draw(){
  const width=WIDE*glyphs.length,data=new Uint8Array(width*HIGH)
  glyphs.forEach((rows,g)=>rows.forEach((row,y)=>{
    for(let x=0;x<5;x++)if(row>>4-x&1)data[(HIGH-2-y)*width+g*WIDE+1+x]=255
  }))
  const map=new DataTexture(data,width,HIGH,RedFormat)
  map.minFilter=map.magFilter=LinearFilter
  map.colorSpace=NoColorSpace
  map.needsUpdate=true
  return map
}

/** An axle as a whole number, to 12 cm. */
const eighths=(z:number)=>Math.round((z+10)*8)
/** Every car takes a plate, so much dirt from 1 to 7 and the places of its first and last axle along with its colour. */
export function register(ink:Color,seed:number,axles:readonly number[]){
  ink.r+=2*(1+(seed>>>2)%letters.length**3)
  ink.g+=2*((seed>>>13)%100+100*eighths(axles[0]))
  ink.b+=2*(1+(seed>>>21)%7+8*eighths(axles[axles.length-1]))
  return ink
}
/** Takes apart what `register` put together. Wheels are drawn apart and have a colour alone, so nothing of theirs is `known`. */
export const registered=(marks:Node<'vec3'>)=>{
  const axle=(code:F)=>floor(code).div(8).sub(10)
  return {known:step(.5,marks.x),first:marks.x,second:mod(marks.y,100),dirt:mod(marks.z,8),front:axle(marks.y.div(100)),rear:axle(marks.z.div(8))}
}

let shared:DataTexture|undefined
/** The colour of a plate at `at`, from its lower left corner, for the numbers that `register` gave. `bold` ones have strokes as wide as stamped ones. */
export function plateInk(at:Node<'vec2'>,first:F,second:F,bold=false){
  const map=shared??=draw(),n=letters.length
  const place=at.x.sub(.125).mul(7/.845),cell=floor(place),code=first.sub(1)
  const pick=(k:number,value:F,rest:F)=>select(cell.lessThan(k+.5),value,rest)
  const glyph=pick(0,floor(code.div(n*n)),pick(1,mod(floor(code.div(n)),n),pick(2,mod(code,n),
    pick(3,float(DASH),pick(4,float(n),pick(5,floor(second.div(10)).add(n),mod(second,10).add(n)))))))
  const inside=step(0,place).mul(step(place,7)),up=at.y.sub(.13).div(.74)
  const u=glyph.add(fract(place).mul(.86).add(.03)).div(glyphs.length)
  // The stamped edge is as sharp as the picture allows, and from far away a grey line is left.
  const soft=fwidth(at.y).mul(5).clamp(.12,1)
  const read=(aside:number)=>texture(map,vec2(u.add(aside/WIDE/glyphs.length),up)).level(float(0)).r,middle=bold?.42:.5
  const shape=smoothstep(float(middle).sub(soft.mul(.5)),float(middle).add(soft.mul(.5)),bold?max(read(-.3),read(.3)):read(0))
  const dark=shape.mul(inside).mul(step(0,up)).mul(step(up,1))
  const strip=step(at.x,.082)
  return mix(mix(vec3(.8,.81,.78),vec3(.02,.022,.026),dark),vec3(.02,.06,.24),strip)
}
