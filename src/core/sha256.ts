// WebCrypto can only hash a complete buffer. The skyline pack is larger than
// everything else at startup, so hash it as it arrives and never hold it whole.
const K=new Uint32Array(64),START=new Uint32Array(8)
for(let n=2,i=0;i<64;n++){
  let prime=true
  for(let d=2;d*d<=n;d++)if(n%d===0){prime=false;break}
  if(!prime)continue
  const fraction=(v:number)=>(v-Math.floor(v))*2**32
  if(i<8)START[i]=fraction(Math.sqrt(n))
  K[i++]=fraction(Math.cbrt(n))
}

export function sha256(){
  const state=START.slice(),w=new Uint32Array(64),tail=new Uint8Array(64)
  let held=0,length=0
  function block(s:Uint32Array,b:Uint8Array,at:number){
    for(let i=0;i<16;i++,at+=4)w[i]=b[at]<<24|b[at+1]<<16|b[at+2]<<8|b[at+3]
    for(let i=16;i<64;i++){
      const x=w[i-15],y=w[i-2]
      w[i]=w[i-16]+w[i-7]+((x>>>7|x<<25)^(x>>>18|x<<14)^x>>>3)+((y>>>17|y<<15)^(y>>>19|y<<13)^y>>>10)
    }
    let a=s[0]|0,b1=s[1]|0,c=s[2]|0,d=s[3]|0,e=s[4]|0,f=s[5]|0,g=s[6]|0,h=s[7]|0
    for(let i=0;i<64;i++){
      const t=h+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+(e&f^~e&g)+K[i]+w[i]|0
      const u=((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+(a&b1^a&c^b1&c)|0
      h=g;g=f;f=e;e=d+t|0;d=c;c=b1;b1=a;a=t+u|0
    }
    s[0]+=a;s[1]+=b1;s[2]+=c;s[3]+=d;s[4]+=e;s[5]+=f;s[6]+=g;s[7]+=h
  }
  return {
    update(data:Uint8Array){
      let at=0
      length+=data.length
      if(held){
        at=Math.min(64-held,data.length)
        tail.set(data.subarray(0,at),held)
        held+=at
        if(held<64)return
        block(state,tail,0)
      }
      for(;at+64<=data.length;at+=64)block(state,data,at)
      tail.set(data.subarray(at))
      held=data.length-at
    },
    /** The digest so far. More data may follow. */
    digest(){
      const s=state.slice(),end=new Uint8Array(held<56?64:128)
      end.set(tail.subarray(0,held))
      end[held]=128
      const view=new DataView(end.buffer)
      view.setUint32(end.length-8,Math.floor(length/2**29))
      view.setUint32(end.length-4,length*8)
      for(let i=0;i<end.length;i+=64)block(s,end,i)
      return Array.from(s,v=>v.toString(16).padStart(8,'0')).join('')
    },
  }
}
