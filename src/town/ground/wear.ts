import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RGFormat,RepeatWrapping} from 'three'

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
      data[i]=Math.max(data[i],Math.max(0,1-Math.abs(d)/1.5)*175)
    }
  }
  for(let i=0;i<8;i++)crack(rand()*SIDE,rand()*SIDE,rand()*TURN,150+rand()*260,.55,4)
  for(let i=0;i<3;i++)net(rand()*SIDE,rand()*SIDE,34+Math.floor(rand()*26))
  for(let i=0;i<8;i++)mend(rand()*SIDE,rand()*SIDE,13+rand()*27,9+rand()*15,rand()*TURN,(rand()<.65?-1:.7)*(38+rand()*42))
  return data
}

export function wearTexture(){
  const map=new DataTexture(wearPicture(),SIDE,SIDE,RGFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  // Smaller copies hold the average, so that a crack fades before it gets thinner than a pixel.
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.needsUpdate=true
  return map
}
