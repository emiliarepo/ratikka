/** Packs pictures for a phone's graphics chip into ASTC, a byte for every pixel instead of four. A block of
 * 4 × 4 pixels keeps two colours and says for each pixel how far it lies between them. Solid blocks take eight steps
 * and full colours. Blocks with an edge take four steps for the colour and four for the cover, with 48 values each. */
export interface Size {readonly width:number;readonly height:number;readonly data:Uint8Array<ArrayBuffer>}

/** Five digits of 0, 1 and 2 in the eight bits that the format gives them. */
const trits=new Uint8Array(243)
for(let T=255;T>=0;T--){
  let low:number,d3:number,d4:number
  if((T>>2&7)===7){low=(T>>5)<<2|T&3;d3=d4=2}
  else{
    low=T&31
    if((T>>5&3)===3){d4=2;d3=T>>7}
    else{d4=T>>7;d3=T>>5&3}
  }
  let d0:number,d1:number,d2:number
  if((low&3)===3){d2=2;d1=low>>4;d0=(low>>3&1)<<1|(low>>2&1)&~(low>>3&1)}
  else if((low>>2&3)===3){d2=d1=2;d0=low&3}
  else{d2=low>>4;d1=low>>2&3;d0=(low>>1&1)<<1|(low&1)&~(low>>1&1)}
  trits[d0+3*d1+9*d2+27*d3+81*d4]=T
}
/** What the chip makes of each of the 48 values, and the nearest of them for a byte. */
export const levels=Uint8Array.from({length:48},(_,q)=>{
  const flip=q&1?511:0,high=q>>1&7,v=(q>>4)*22+(high<<6|high)^flip
  return flip&128|v>>2
})
const nearest=Uint8Array.from({length:256},(_,v)=>levels.reduce((best,level,q)=>Math.abs(level-v)<Math.abs(levels[best]-v)?q:best,0))
const eighths=[0,4,2,6,1,5,3,7],quarters=[0,2,1,3]
/** A block of one colour, and that is nothing. */
const NOTHING=[0xfffffdfc,0xffffffff]
const byte=(x:number)=>x<0?0:x>255?255:Math.round(x)

export function pack(px:Uint8Array|Uint8ClampedArray,w:number,h:number):Uint8Array<ArrayBuffer>{
  const out=new Uint32Array(Math.ceil(w/4)*Math.ceil(h/4)*4),along=new Float64Array(16)
  let o=0
  const put=(at:number,bits:number,v:number)=>{
    const i=o+(at>>5),shift=at&31
    out[i]|=v<<shift
    if(shift+bits>32)out[i+1]|=v>>>32-shift
  }
  for(let by=0;by<h;by+=4)for(let bx=0;bx<w;bx+=4,o+=4){
    const start=(by*w+bx)*4
    let low=255,high=0,n=0,mr=0,mg=0,mb=0
    for(let y=0;y<4;y++)for(let x=0,p=start+y*w*4;x<4;x++,p+=4){
      const a=px[p+3]
      if(a<low)low=a
      if(a>high)high=a
      n+=a
      mr+=px[p]*a
      mg+=px[p+1]*a
      mb+=px[p+2]*a
    }
    if(!n){out[o]=NOTHING[0];out[o+1]=NOTHING[1];continue}
    mr/=n;mg/=n;mb/=n
    let rr=0,rg=0,rb=0,gg=0,gb=0,bb=0
    for(let y=0;y<4;y++)for(let x=0,p=start+y*w*4;x<4;x++,p+=4){
      const a=px[p+3],r=px[p]-mr,g=px[p+1]-mg,b=px[p+2]-mb
      rr+=r*r*a;rg+=r*g*a;rb+=r*b*a;gg+=g*g*a;gb+=g*b*a;bb+=b*b*a
    }
    // The line on which the colours of this block lie best.
    let u=.6,v=.7,q=.4
    for(let k=0;k<4;k++){
      const r=rr*u+rg*v+rb*q,g=rg*u+gg*v+gb*q,b=rb*u+gb*v+bb*q,length=Math.sqrt(r*r+g*g+b*b)
      if(!length)break
      u=r/length;v=g/length;q=b/length
    }
    if(u+v+q<0){u=-u;v=-v;q=-q}
    let from=Infinity,to=-Infinity
    for(let y=0,i=0;y<4;y++)for(let x=0,p=start+y*w*4;x<4;x++,p+=4,i++){
      const t=along[i]=(px[p]-mr)*u+(px[p+1]-mg)*v+(px[p+2]-mb)*q
      if(px[p+3]>7){
        if(t<from)from=t
        if(t>to)to=t
      }
    }
    if(to<from)from=to=0
    const ends=[mr+u*from,mr+u*to,mg+v*from,mg+v*to,mb+q*from,mb+q*to].map(byte),solid=low===255
    const kept=solid?ends:ends.map(v=>nearest[v]),seen=solid?ends:kept.map(q=>levels[q])
    // The brighter end comes second, or the chip reads the colours in another way.
    const turned=seen[1]+seen[3]+seen[5]<seen[0]+seen[2]+seen[4]
    if(turned)for(let c=0;c<6;c+=2){const one=kept[c];kept[c]=kept[c+1];kept[c+1]=one}
    if(solid){
      const pace=to>from?7/(to-from):0
      out[o]=0x53|8<<13
      kept.forEach((v,c)=>{put(17+c*8,8,v)})
      for(let i=0;i<16;i++){
        const t=Math.min(7,Math.max(0,Math.round((along[i]-from)*pace)))
        put(125-i*3,3,eighths[turned?7-t:t])
      }
      continue
    }
    const a0=nearest[low],a1=nearest[high],bottom=levels[a0],pace=to>from?3/(to-from):0,cover=levels[a1]>bottom?3/(levels[a1]-bottom):0
    out[o]=0x442|12<<13
    kept.push(a0,a1)
    let at=17
    for(let g=0;g<8;g+=5){
      let digits=0
      for(let k=Math.min(8,g+5)-1;k>=g;k--)digits=digits*3+(kept[k]>>4)
      let T=trits[digits]
      for(let k=g;k<Math.min(8,g+5);k++){
        const bits=(k-g)%5===2||k-g===4?1:2
        put(at,4+bits,kept[k]&15|(T&(1<<bits)-1)<<4)
        T>>=bits
        at+=4+bits
      }
    }
    // The second set of steps is for the cover.
    put(62,2,3)
    for(let y=0,i=0;y<4;y++)for(let x=0,p=start+y*w*4;x<4;x++,p+=4,i++){
      const t=Math.min(3,Math.max(0,Math.round((along[i]-from)*pace))),a=Math.min(3,Math.max(0,Math.round((px[p+3]-bottom)*cover)))
      put(126-i*4,2,quarters[turned?3-t:t])
      put(124-i*4,2,quarters[a])
    }
  }
  return new Uint8Array(out.buffer)
}

const light=Float32Array.from({length:256},(_,v)=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4)
/** Bytes for light in 4096 steps. Dark colours need more, so the table goes by the square root. */
const dark=Uint8Array.from({length:4096},(_,i)=>{const v=(i/4095)**2;return byte(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))})
/** Half the width and height. Four pixels become the mean of their light, as the graphics chip does it. */
export function halve(px:Uint8Array|Uint8ClampedArray,w:number,h:number){
  const width=w>>1,height=h>>1,out=new Uint8Array(width*height*4),row=w*4
  for(let y=0,o=0;y<height;y++)for(let x=0,p=y*2*row;x<width;x++,p+=8,o+=4){
    for(let c=0;c<3;c++)out[o+c]=dark[Math.round(Math.sqrt((light[px[p+c]]+light[px[p+4+c]]+light[px[p+row+c]]+light[px[p+row+4+c]])/4)*4095)]
    out[o+3]=px[p+3]+px[p+7]+px[p+row+3]+px[p+row+7]+2>>2
  }
  return out
}
/** The picture and its smaller copies, down to a single block. Both sides are powers of two. */
export function packAll(px:Uint8Array|Uint8ClampedArray,width:number,height:number):Size[]{
  const sizes:Size[]=[]
  for(;;){
    sizes.push({width,height,data:pack(px,width,height)})
    if(Math.min(width,height)<=4)return sizes
    px=halve(px,width,height)
    width>>=1
    height>>=1
  }
}
/** A picture of nothing with its smaller copies, until the real one comes. */
export function packNothing(width:number,height:number):Size[]{
  const sizes:Size[]=[]
  for(;;width>>=1,height>>=1){
    const blocks=new Uint32Array(width*height/4)
    for(let o=0;o<blocks.length;o+=4)blocks.set(NOTHING,o)
    sizes.push({width,height,data:new Uint8Array(blocks.buffer)})
    if(Math.min(width,height)<=4)return sizes
  }
}
/** The last row first, as the graphics chip counts them. A browser does this for a canvas, and not for packed pictures. */
export function turnOver(px:Uint8Array|Uint8ClampedArray,width:number,height:number){
  const row=width*4
  for(let y=0;y<height>>1;y++){
    const top=px.slice(y*row,(y+1)*row),low=(height-1-y)*row
    px.copyWithin(y*row,low,low+row)
    px.set(top,low)
  }
  return px
}
