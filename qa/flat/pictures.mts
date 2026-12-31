import {DataUtils,NearestFilter,RepeatWrapping,UnsignedByteType,type Texture} from 'three'

/** Where a look into a picture leaves its four numbers. */
export const scratch=new Float64Array(4)
/** What a texture of Three holds, for a computer without a card. */
export interface Picture {
  data:Float32Array;w:number;h:number;d:number
  flat(u:number,v:number,level:number):void
  deep(u:number,v:number,w:number,level:number):void
  load(x:number,y:number):void
  store(x:number,y:number,z:number,r:number,g:number,b:number,a:number):void
  /** Smaller copies for far looks. */
  shrink():void
}
interface Held {width?:number;height?:number;depth?:number;data?:ArrayLike<number>}
const kept=new WeakMap<object,Picture>()

/** The picture of a texture. `size` makes an empty one anew, as a pass does before it draws. */
export function picture(of:object,size?:readonly [number,number]):Picture{
  const had=kept.get(of)
  if(had&&!size)return had
  const map=of as Texture&{wrapR?:number},image=map.image as Held|undefined
  const w=size?.[0]??image?.width??1,h=size?.[1]??image?.height??1,d=size?1:image?.depth??1
  const bytes=map.type===UnsignedByteType,data=new Float32Array(4*w*h*d),from=size?undefined:image?.data
  if(from?.length){
    const channels=from.length/(w*h*d),scale=bytes?255:1
    for(let i=0;i<w*h*d;i++)for(let k=0;k<4;k++)data[4*i+k]=k<channels?(from instanceof Uint16Array?DataUtils.fromHalfFloat(from[channels*i+k]):from[channels*i+k]/scale):k===3?1:0
  }
  const levels=[{data,w,h}],near=map.magFilter===NearestFilter
  const wrap=(i:number,n:number,mode:number|undefined)=>mode===RepeatWrapping?((i%n)+n)%n:i<0?0:i>=n?n-1:i
  const plain=(level:number,u:number,v:number,share:number)=>{
    const {data,w,h}=levels[level]
    if(near){
      const i=4*(wrap(Math.floor(v*h),h,map.wrapT)*w+wrap(Math.floor(u*w),w,map.wrapS))
      for(let k=0;k<4;k++)scratch[k]+=data[i+k]*share
      return
    }
    const x=u*w-.5,y=v*h-.5,x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0
    const a=wrap(x0,w,map.wrapS),b=wrap(x0+1,w,map.wrapS),c=wrap(y0,h,map.wrapT)*w,e=wrap(y0+1,h,map.wrapT)*w
    for(let k=0;k<4;k++)scratch[k]+=share*((data[4*(c+a)+k]*(1-fx)+data[4*(c+b)+k]*fx)*(1-fy)+(data[4*(e+a)+k]*(1-fx)+data[4*(e+b)+k]*fx)*fy)
  }
  const made:Picture={data,w,h,d,
    flat(u,v,level){
      scratch.fill(0)
      const l=Math.min(Math.max(level,0),levels.length-1),i=Math.floor(l),f=l-i
      plain(i,u,v,1-f)
      if(f)plain(i+1,u,v,f)
    },
    deep(u,v,s){
      const x=u*w-.5,y=v*h-.5,z=s*d-.5,x0=Math.floor(x),y0=Math.floor(y),z0=Math.floor(z),fx=x-x0,fy=y-y0,fz=z-z0
      const a=wrap(x0,w,map.wrapS),b=wrap(x0+1,w,map.wrapS),c=wrap(y0,h,map.wrapT)*w,e=wrap(y0+1,h,map.wrapT)*w,low=wrap(z0,d,map.wrapR)*w*h,top=wrap(z0+1,d,map.wrapR)*w*h
      for(let k=0;k<4;k++){
        const one=(data[4*(low+c+a)+k]*(1-fx)+data[4*(low+c+b)+k]*fx)*(1-fy)+(data[4*(low+e+a)+k]*(1-fx)+data[4*(low+e+b)+k]*fx)*fy
        scratch[k]=fz?one*(1-fz)+((data[4*(top+c+a)+k]*(1-fx)+data[4*(top+c+b)+k]*fx)*(1-fy)+(data[4*(top+e+a)+k]*(1-fx)+data[4*(top+e+b)+k]*fx)*fy)*fz:one
      }
    },
    load(x,y){const i=4*(y*w+x);for(let k=0;k<4;k++)scratch[k]=data[i+k]},
    store(x,y,z,r,g,b,a){
      if(x>=w||y>=h||z>=d)return
      const i=4*((z*h+y)*w+x),cut=(v:number)=>bytes?Math.round(Math.min(Math.max(v||0,0),1)*255)/255:v
      data[i]=cut(r);data[i+1]=cut(g);data[i+2]=cut(b);data[i+3]=cut(a)
    },
    shrink(){
      levels.length=1
      for(let {data,w,h}=levels[0];w>1&&h>1;){
        const x=w>>1,y=h>>1,next=new Float32Array(4*x*y)
        for(let j=0;j<y;j++)for(let i=0;i<x;i++)for(let k=0;k<4;k++)next[4*(j*x+i)+k]=(data[4*(2*j*w+2*i)+k]+data[4*(2*j*w+2*i+1)+k]+data[4*((2*j+1)*w+2*i)+k]+data[4*((2*j+1)*w+2*i+1)+k])/4
        levels.push({data:next,w:x,h:y})
        data=next;w=x;h=y
      }
    },
  }
  kept.set(of,made)
  return made
}
