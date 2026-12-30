import {random} from '../../core/random.js'
import {crushedPicture} from '../../render/crushed.js'
import {initialLevel} from '../../render/levels.js'
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RGBAFormat,RepeatWrapping} from 'three'

/** Texels along the picture, and the metres that it covers before it repeats. */
const SIDE=512
export const WEAR_METRES=19
const TURN=Math.PI*2

/**
 * What years do to asphalt, drawn from a fixed seed. The first byte of a texel is
 * how dark a crack or a seam of tar is. The second is the tone of a mended place,
 * where 128 is the old road.
 */
export function wearPicture(){
  const data=new Uint8Array(SIDE*SIDE*2)
  for(let i=1;i<data.length;i+=2)data[i]=128
  let state=20317
  const rand=()=>{
    let t=state=state+0x6d2b79f5|0
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return ((t^t>>>14)>>>0)/4294967296
  }
  const at=(x:number,y:number)=>((y&SIDE-1)*SIDE+(x&SIDE-1))*2
  // The picture goes on over its own edges, so that it repeats without a seam.
  function dab(x:number,y:number,r:number,ink:number){
    for(let v=Math.floor(y-r-1);v<=y+r+1;v++)for(let u=Math.floor(x-r-1);u<=x+r+1;u++){
      const share=Math.min(1,Math.max(0,r+.5-Math.hypot(u-x,v-y))),i=at(u,v)
      data[i]=Math.max(data[i],ink*share)
    }
  }
  /** Runs one way on the whole, in short straight breaks. */
  function crack(x:number,y:number,heading:number,length:number,width:number,forks:number){
    let turn=heading,next=0
    for(let s=0;s<length;s+=.7){
      if(s>=next){
        next=s+3+9*rand()
        turn=heading+(rand()+rand()+rand()-1.5)*1.1
        if(forks&&s>12&&rand()<.16){
          forks--
          crack(x,y,heading+(rand()<.5?-1:1)*(.6+.7*rand()),length*(.15+.25*rand()),width*.75,0)
        }
      }
      x+=Math.cos(turn)*.7
      y+=Math.sin(turn)*.7
      const thin=Math.min(1,s/14,(length-s)/30)
      dab(x,y,width*(.4+.6*thin),(150+70*rand())*(.35+.65*thin))
    }
  }
  /** Where a road gives way, cracks close into a net. */
  function net(x:number,y:number,reach:number){
    const seeds=Array.from({length:Math.round(reach*1.5)},()=>[(rand()*2-1)*reach,(rand()*2-1)*reach])
    for(let v=-reach;v<=reach;v++)for(let u=-reach;u<=reach;u++){
      const away=Math.hypot(u,v*1.5)/reach
      if(away>1)continue
      let own=seeds[0],edge=1e9
      for(const seed of seeds)if((seed[0]-u)**2+(seed[1]-v)**2<(own[0]-u)**2+(own[1]-v)**2)own=seed
      // How far it is to the nearest edge. The plain difference of two distances would fan out.
      for(const [a,b] of seeds)if(a!==own[0]||b!==own[1])
        edge=Math.min(edge,((a-u)**2+(b-v)**2-(own[0]-u)**2-(own[1]-v)**2)/(2*Math.hypot(a-own[0],b-own[1])))
      const i=at(Math.round(x)+u,Math.round(y)+v)
      data[i]=Math.max(data[i],Math.max(0,1-edge/1.05)*200*(1-away**3))
    }
  }
  /** A mended place, with worn corners and a seam of tar around it. */
  function mend(x:number,y:number,w:number,h:number,turn:number,tone:number){
    const c=Math.cos(turn),s=Math.sin(turn),reach=Math.ceil(Math.hypot(w,h))+4,shape=[rand()*TURN,rand()*TURN]
    for(let v=-reach;v<=reach;v++)for(let u=-reach;u<=reach;u++){
      const a=u*c+v*s,b=v*c-u*s,angle=Math.atan2(b,a)
      const wobble=.7*Math.sin(angle*3+shape[0])+.4*Math.sin(angle*9+shape[1]),corner=3
      const dx=Math.abs(a)-w+corner,dy=Math.abs(b)-h+corner
      const d=Math.hypot(Math.max(dx,0),Math.max(dy,0))+Math.min(Math.max(dx,dy),0)-corner+wobble
      if(d>3)continue
      const i=at(Math.round(x)+u,Math.round(y)+v)
      if(d<.5){
        data[i+1]=128+tone
        data[i]*=.15
      }
      data[i]=Math.max(data[i],Math.max(0,1-Math.abs(d)/1.1)*200)
    }
  }
  for(let i=0;i<8;i++)crack(rand()*SIDE,rand()*SIDE,rand()*TURN,150+rand()*260,.55,4)
  for(let i=0;i<3;i++)net(rand()*SIDE,rand()*SIDE,34+Math.floor(rand()*26))
  // Long utility cuts alternate with short patches. Use the same two
  // channels as the smaller cracks, including at the texture boundary.
  for(let i=0;i<8;i++){
    const width=i%2?17+rand()*19:49+rand()*31
    mend(rand()*SIDE,rand()*SIDE,width,9+rand()*13,rand()*TURN,(rand()<.65?-1:.7)*(26+rand()*20))
  }
  return data
}

/** The materials of paths that people walk on, and twelve places on two rings around whoever asks, in metres.
 * The first four lie on opposite sides. */
export const PATHS:readonly number[]=[6,8,9,10,11,23,24]
export const RING:readonly (readonly [x:number,z:number])[]=[0,3,6,9,1,2,4,5,7,8,10,11].map(i=>{
  const turn=i*TURN/12,reach=i%2?2.9:2.2
  return [Math.cos(turn)*reach,Math.sin(turn)*reach]
})
export const SIDES=4
/** The share of the ring that lies on a path. Beside a straight path it is half at most, and more only inside a
 * corner, where people cut it. Two of the first four are paved there, so elsewhere nobody asks the rest.
 * The ground shader asks the same places, so blades and soil agree. */
export function trodden(id:(x:number,z:number)=>number|null|undefined,x:number,z:number){
  const paved=(places:typeof RING)=>places.filter(([dx,dz])=>PATHS.includes(id(x+dx,z+dz)??-1)).length
  const sides=paved(RING.slice(0,SIDES))
  return sides<2?0:(sides+paved(RING.slice(SIDES)))/RING.length
}

/** A 3 m square of cut grass. Blue holds blade light and alpha holds clover.
 * Share the asphalt texture so compact devices need no new texture binding. On Ultra ground/road.ts draws all asphalt, and crushed snow takes
 * the place of the cracks, as the shader of the ground holds no more textures. */
export const LAWN_METRES=3
function groundPicture(){
  const road=initialLevel.passes===3?crushedPicture(SIDE):wearPicture(),data=new Uint8Array(SIDE*SIDE*4)
  const rand=random(4752)
  for(let i=0;i<SIDE*SIDE;i++){
    data[4*i]=road[2*i]
    data[4*i+1]=road[2*i+1]
    data[4*i+2]=72+rand()*65
  }
  const at=(x:number,y:number)=>((y&SIDE-1)*SIDE+(x&SIDE-1))*4
  // Each tuft shades the roots of the next. The cut leaves most tips
  // pointing the same way, with a little fan around the centre blade.
  for(let i=0;i<9800;i++){
    const x=rand()*SIDE,y=rand()*SIDE,lean=rand()-.5,light=rand()*48
    for(let j=-2;j<=2;j++){
      const n=5+Math.floor(rand()*10),dx=lean+j*.32
      for(let k=0;k<n;k++){
        const f=k/n,u=Math.floor(x+dx*k),v=Math.floor(y-k)
        data[at(u+1,v)+2]=43+light
        data[at(u,v)+2]=58+light+f*148
      }
    }
  }
  // Twenty to sixty centimetres across, with three round leaves per stem.
  for(let i=0;i<11;i++){
    const x=rand()*SIDE,y=rand()*SIDE,r=17+rand()*34
    for(let j=0;j<r*1.6;j++){
      const a=rand()*TURN,d=rand()*r,u=x+Math.sin(a)*d,v=y+Math.cos(a)*d
      for(let k=0;k<3;k++){
        const angle=a+k*TURN/3,cx=u+Math.sin(angle)*2.5,cy=v+Math.cos(angle)*2.5
        for(let l=-2;l<=2;l++)for(let m=-2;m<=2;m++){
          if(l*l+m*m>5)continue
          data[at(Math.floor(cx)+l,Math.floor(cy)+m)+3]=194+24*m
        }
      }
    }
  }
  return data
}

let shared:DataTexture|undefined
export function wearTexture(){
  if(shared)return shared
  const map=shared=new DataTexture(groundPicture(),SIDE,SIDE,RGBAFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  // Smaller copies hold the average, so that a crack fades before it gets thinner than a pixel.
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.needsUpdate=true
  return map
}
