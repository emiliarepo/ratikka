import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from 'three'

// Periodic height field. Grazing light picks out both the broad fractures
// and the small aggregate without baking a shadow into a repeating photo.
export function rockFinish(){
  const w=1024,h=512,field=new Float32Array(w*h)
  let seed=1707
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296-.5
  }
  for(let n=4;n<=512;n*=2){
    const grid=Float32Array.from({length:2*n*n},noise)
    const at=(x:number,y:number)=>grid[(y&(n-1))*2*n+(x&(2*n-1))]
    const scale=h/n
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/scale+.34*y/scale,v=y/scale
      const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
      const value=(at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
      field[y*w+x]+=Math.pow(scale,.78)*(n<64?Math.abs(value)*1.6:value)
    }
  }
  const pixels=new Uint8ClampedArray(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x
    const dx=field[y*w+((x+1)%w)]-field[i],dy=field[((y+1)%h)*w+x]-field[i]
    const lit=(.5+.24*dx-.95*dy)/Math.hypot(1,dx,dy)
    const shade=112+field[i]*.42+lit*32+noise()*24
    pixels.set([shade,shade*.93,shade*.86,255],4*i)
  }
  const map=new DataTexture(new Uint8Array(pixels.buffer),w,h)
  map.wrapS=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}
