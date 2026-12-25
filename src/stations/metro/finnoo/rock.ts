import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from 'three'
import type {Batch,Point} from '../../parts/platforms/frame.js'

const fade=(t:number)=>t*t*(3-2*t)
function hash(x:number,y:number){
  let n=Math.imul(x,374761393)+Math.imul(y,668265263)
  n=Math.imul(n^n>>>13,1274126177)
  return ((n^n>>>16)>>>0)/4294967296
}
const wrap=(n:number,p:number)=>p?(n%p+p)%p:n
/** Smooth value noise in 0–1. A positive period makes x wrap. */
export function noise(x:number,y:number,px=0,py=0){
  const i=Math.floor(x),j=Math.floor(y),a=fade(x-i),b=fade(y-j)
  const l=wrap(i,px),r=wrap(i+1,px),t=wrap(j,py),u=wrap(j+1,py)
  return (hash(l,t)*(1-a)+hash(r,t)*a)*(1-b)+(hash(l,u)*(1-a)+hash(r,u)*a)*b
}

/** Metres of wall covered by one repeat of the finish. */
const cover=[4.2,2.1] as const

// Sprayed concrete over blasted rock (Kari Palsila for ARK 1/2023, frame 077,
// and Länsimetro 52516055141). Rounded aggregate of one to three centimetres
// sits on a mottled dark ground. The lamps light the folds, so only the grain
// is shaded here.
export function* rockFinish(){
  const w=1024,h=512,field=new Float32Array(w*h),tone=new Float32Array(w*h)
  // Half a million pixels. Anything allocated for one of them adds up to hundreds of megabytes.
  const at=(x:number,y:number,n:number)=>noise(x*n/w,y*n/(2*h),n,n/2)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!x&&y%8===0)yield
    const pebble=at(x,y,200),coarse=at(x,y,104),fine=at(x,y,420)
    field[y*w+x]=2.6*pebble**1.6+2.1*coarse*coarse+.8*fine
    tone[y*w+x]=.86+.16*at(x,y,8)+.12*at(x,y,26)-.35*Math.max(0,.3-at(x,y,150))
  }
  const pixels=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!x&&y%8===0)yield
    const i=y*w+x
    const dx=field[y*w+(x+1)%w]-field[i],dy=field[(y+1)%h*w+x]-field[i]
    const shade=Math.min(255,tone[i]*Math.max(24,132+44*dy-24*dx))
    pixels[4*i]=shade
    pixels[4*i+1]=shade*.955
    pixels[4*i+2]=shade*.905
    pixels[4*i+3]=255
  }
  const map=new DataTexture(pixels,w,h)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}

type Plan=readonly [number,number]
type Vec=readonly [along:number,inward:number,up:number]

/**
 * Draw the blasted wall from a to b with the hall on its right. Folds hang down
 * the face, wander sideways and lean into the shoulder under the soffit. The
 * relief falls behind the line, so the walking edge stays clear.
 */
export function* rockWall(batch:Batch,[x,z]:Plan,[u,v]:Plan,floor:number,roof:number,lamps:readonly number[]){
  const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
  const columns=Math.ceil(length/.19),rows=26
  function surface(d:number,t:number):Vec{
    const h=t*roof,shoulder=Math.max(0,(t-.5)/.5)
    // Clefts are narrow and the faces between them full, like hanging cloth.
    const sway=.9*noise(d/3.7+9,h/2.6)+.22*noise(d/1.1,h/.9+4)+.35*shoulder*shoulder
    const fold=1-Math.abs(2*noise((d+sway)/1.45,h/9+2)-1)
    const cleft=1-Math.abs(2*noise((d+sway)/.62+31,h/6)-1)
    const relief=.1+.75*noise(d/6.3+5,h/8)+.62*fold**2.4+.2*cleft**2.2+
      .1*noise(d/.5,h/.62+7)+.045*noise(d/.24,h/.24)-.2*Math.exp(-h/.4)
    const ends=Math.min(1,d/1.2,(length-d)/1.2)
    const roll=1.38*(1-Math.sqrt(1-shoulder*shoulder))
    return [d,roll-Math.max(0,ends*relief)*(1-.3*shoulder),h]
  }
  // Uplights in the dark paving, and narrow lamps along the soffit edge.
  const sources=lamps.flatMap((d,i):{at:Vec;power:number}[]=>[
    {at:[d,.85,.02],power:.4},{at:[d+(lamps[i+1]===undefined?0:(lamps[i+1]-d)/2),2.35,roof-.45],power:1.7}])
  function light(d:number,t:number,p:Vec){
    const a=surface(d+.09,t),b=surface(d-.09,t),c=surface(d,Math.min(1,t+.02)),e=surface(d,Math.max(0,t-.02))
    const along=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],up=[c[0]-e[0],c[1]-e[1],c[2]-e[2]]
    const n=[along[2]*up[1]-along[1]*up[2],along[0]*up[2]-along[2]*up[0],along[1]*up[0]-along[0]*up[1]]
    const size=Math.hypot(...n)||1
    // Neighbouring folds shade the clefts between them.
    const hollow=(surface(d-.34,t)[1]+surface(d+.34,t)[1])/2-p[1]
    const open=Math.max(.3,Math.min(1.15,1-2.1*hollow))
    let sum=.06
    for(const {at,power} of sources){
      const s=[at[0]-p[0],at[1]-p[1],at[2]-p[2]],far=Math.hypot(...s)
      if(far>6)continue
      const facing=(n[0]*s[0]+n[1]*s[1]+n[2]*s[2])/(size*far)
      sum+=power*Math.max(0,.08+.92*facing)/(.35+.42*far*far)
    }
    return Math.min(1.5,1.12*(sum*open)**1.45)
  }
  const grid:{point:Point;light:number}[][]=[]
  for(let j=0;j<=columns;j++){
    if(j%4===0)yield
    grid.push(Array.from({length:rows+1},(_,k)=>{
      const d=length*j/columns,p=surface(d,k/rows)
      const point:Point=[x+dx*p[0]+dz*p[1],floor+p[2],z+dz*p[0]-dx*p[1]]
      return {point,light:light(d,k/rows,p)}
    }))
  }
  const s=length/columns/cover[0],r=roof*1.12/rows/cover[1]
  for(let j=0;j<columns;j++)for(let k=0;k<rows;k++){
    if(!k)yield
    const a=grid[j][k],b=grid[j+1][k],c=grid[j+1][k+1],e=grid[j][k+1]
    batch.quad(a.point,b.point,c.point,e.point,0xffffff,[a.light,b.light,c.light,e.light],s*(j+1),r,r*k,s*j)
  }
}
