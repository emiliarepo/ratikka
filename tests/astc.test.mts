import assert from 'node:assert/strict'
import test from 'node:test'
import {halve,levels,pack,packAll,packNothing,turnOver} from '../web/render/astc.js'

/** Reads a block as the format describes it, written apart from the packer. */
function unpack(block:Uint8Array){
  const all=block.reduceRight((n,b)=>n<<8n|BigInt(b),0n),get=(at:number,n:number)=>Number(all>>BigInt(at)&(1n<<BigInt(n))-1n)
  const back=(at:number,n:number)=>{let v=0;for(let i=0;i<n;i++)v|=get(at-i,1)<<i;return v}
  if(get(0,9)===0x1fc)return {kind:'empty',px:new Array<number[]>(16).fill([0,0,0,0])}
  const two=get(0,11)===0x442,ends:number[]=[]
  assert.equal(get(13,4),two?12:8)
  assert.ok(two||get(0,11)===0x53)
  if(!two)for(let c=0;c<6;c++)ends.push(get(17+c*8,8))
  else for(let at=17,g=0;g<8;g+=5){
    const low:number[]=[];let T=0,shift=0
    for(let k=g;k<Math.min(8,g+5);k++){
      low.push(get(at,4))
      const bits=[2,2,1,2,1][k-g]
      T|=get(at+4,bits)<<shift
      shift+=bits
      at+=4+bits
    }
    // Table C.2.14 of the specification.
    let c:number,t3:number,t4:number
    if((T>>2&7)===7){c=(T>>5)<<2|T&3;t4=t3=2}else{c=T&31;if((T>>5&3)===3){t4=2;t3=T>>7}else{t4=T>>7;t3=T>>5&3}}
    const [t0,t1,t2]=(c&3)===3?[(c>>3&1)<<1|(c>>2&1)&~(c>>3&1),c>>4,2]:(c>>2&3)===3?[c&3,2,2]:[(c>>1&1)<<1|(c&1)&~(c>>1&1),c>>2&3,c>>4]
    low.forEach((bits,i)=>{ends.push(levels[[t0,t1,t2,t3,t4][i]*16+bits])})
  }
  assert.ok(ends[1]+ends[3]+ends[5]>=ends[0]+ends[2]+ends[4],'the brighter end comes second')
  if(two)assert.equal(get(62,2),3)
  const mix=(c:number,t:number)=>Math.round((ends[c*2]*(64-t)+ends[c*2+1]*t)/64)
  return {kind:two?'edge':'solid',px:Array.from({length:16},(_,i)=>{
    const t=two?[0,21,43,64][back(127-i*4,2)]:[0,9,18,27,37,46,55,64][back(127-i*3,3)]
    return [mix(0,t),mix(1,t),mix(2,t),two?mix(3,[0,21,43,64][back(125-i*4,2)]):255]
  })}
}
const picture=(at:(x:number,y:number)=>number[])=>new Uint8Array(Array.from({length:16},(_,i)=>at(i%4,i>>2)).flat())
const worst=(px:Uint8Array,got:number[][])=>Math.max(...got.flatMap((p,i)=>p.map((v,c)=>Math.abs(v-px[i*4+c]))))

test('solid blocks keep their two colours whichever is brighter',()=>{
  for(const [a,b] of [[[40,90,20],[180,220,90]],[[200,30,10],[20,160,230]],[[90,90,90],[90,90,90]]]){
    const px=picture(x=>[...(x<2?a:b),255]),got=unpack(pack(px,4,4))
    assert.equal(got.kind,'solid')
    assert.ok(worst(px,got.px)<=1)
  }
})
test('an edge keeps its cover apart from its colours',()=>{
  const px=picture((x,y)=>[y<2?60:140,y<2?110:190,40,x<2?0:255]),got=unpack(pack(px,4,4))
  assert.equal(got.kind,'edge')
  assert.ok(worst(px,got.px)<=4)
})
test('nothing stays nothing',()=>{
  assert.equal(unpack(pack(new Uint8Array(64),4,4)).kind,'empty')
})
test('a smaller copy is the mean of the light, not of the bytes',()=>{
  assert.deepEqual([...halve(new Uint8Array([0,0,0,0, 255,255,255,255, 0,0,0,0, 255,255,255,255]),2,2)],[188,188,188,128])
})
test('a picture comes with its smaller copies at a byte a pixel',()=>{
  const sizes=packAll(new Uint8Array(64*32*4).fill(200),64,32)
  assert.deepEqual(sizes.map(({width,height,data})=>[width,height,data.length]),[[64,32,2048],[32,16,512],[16,8,128],[8,4,32]])
})
test('an empty picture has the sizes of a full one, and nothing in any of them',()=>{
  const full=packAll(new Uint8Array(16*8*4),16,8)
  assert.deepEqual(packNothing(16,8),full)
})
test('the rows of a packed picture run the other way than those of a canvas',()=>{
  const px=new Uint8Array(4*3*4).map((_,i)=>Math.floor(i/16))
  assert.deepEqual([...turnOver(px,4,3)].filter((_,i)=>i%16===0),[2,1,0])
})
