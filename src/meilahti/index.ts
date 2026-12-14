import {finite, list} from '../core/rc.js'
import type {Tile} from '../core/spatial.js'
import {Batch, lerp3, paint, xyz, type LinePose, type Point} from '../view/mesh.js'

type Detail = [kind:'guard'|'kerb'|'dash'|'line'|'grate', id:string, points:Point[]]

function detail(value:unknown):value is Detail{
  if(!list(value)||value.length!==3)return false
  const [kind,id,points]=value
  if(kind!=='guard'&&kind!=='kerb'&&kind!=='dash'&&kind!=='line'&&kind!=='grate')return false
  if(typeof id!=='string'||!list(points)||points.length<2||points.length>96)return false
  let prev:Point|undefined
  for(const p of points){
    if(!list(p)||p.length!==3)return false
    const [x,y,z]=p
    if(!finite(x)||!finite(y)||!finite(z)||Math.abs(x)>10000||Math.abs(y)>300||Math.abs(z)>10000)return false
    if(prev){
      const d=Math.hypot(x-prev[0],z-prev[2])
      if(d<.001||d>2.16||Math.abs(y-prev[1])>1)return false
    }
    prev=[x,y,z]
  }
  return true
}

function build(m:Batch,[kind,,points]:Detail,near:boolean){
  if(!near&&(kind==='grate'||kind==='dash'||kind==='line'))return
  for(let i=1;i<points.length;i++){
    const [x,y,z]=points[i-1],[u,v,w]=points[i]
    const len=Math.hypot(u-x,w-z)
    const a:LinePose={x,y,z,tx:(u-x)/len,tz:(w-z)/len}
    const b={...a,x:u,y:v,z:w}
    if(kind==='kerb'){
      // Inset granite cap and bevel. Bury the sides into the
      // sloping terrain on both sides of the measured street boundary.
      const tone=i%3===0?0xb5afa6:0xbdb7ad
      m.stripe(a,b,-.086,.086,.079,tone)
      if(near){
        for(const sign of [-1,1]){
          m.stripe(a,b,sign*.086,sign*.108,.079,0xaaa49b,.057)
          m.stripe(a,b,sign*.108,sign*.108,.057,0x797470,-.11)
        }
      }
    }else if(kind==='guard'){
      // The posts start below street level, including behind the raised stops.
      const post=(p:LinePose)=>{
        m.axis(p,0,.53,0,.061,1.35,.061,0x465755)
        if(near)m.axis(p,0,.069,0,.11,.21,.11,0x707973)
      }
      post(a)
      if(i===points.length-1)post(b)
      m.beam(xyz(a,0,1.19),xyz(b,0,1.19),.066,.062,0x788580)
      if(near){
        for(const h of [.43,.96])m.beam(xyz(a,0,h),xyz(b,0,h),.035,.035,0x596a69)
        for(const t of [.25,.5,.75]){
          m.axis(a,0,.695+(v-y)*t,len*t,.021,.52,.021,0x526160)
        }
      }
    }else if(kind==='dash'||kind==='line'){
      m.stripe(a,b,-.057,.057,.022,0xdedbcf)
    }else{
      // Follow each actual tree pit, with short iron slots around the rim.
      m.stripe(a,b,-.047,.047,.03,0x474947)
      if(points.length===5){
        const c=lerp3(points[0],points[2],.5)
        c[1]+=.024
        for(let j=1;j<=5;j++){
          const p=lerp3(points[i-1],points[i],j/6-.02)
          const q=lerp3(points[i-1],points[i],j/6+.02)
          p[1]+=.024
          q[1]+=.024
          m.quad(p,q,lerp3(q,c,.46),lerp3(p,c,.46),0x545450)
        }
      }
    }
  }
}

export function createMeilahti(){
  const material=paint({polygonOffset:true,polygonOffsetFactor:-.6,polygonOffsetUnits:-1})
  function makeTile(tile:Tile,level:number){
    if(level>1||tile.meilahti===undefined)return null
    if(!list(tile.meilahti))throw Error('Invalid Meilahti tile')
    const m=new Batch()
    for(const row of tile.meilahti){
      if(!detail(row))throw Error('Invalid Meilahti feature')
      build(m,row,level===0)
    }
    return m.mesh(material,'Mannerheimintie '+tile.key)
  }
  return {makeTile,update(){},dispose(){material.dispose()}}
}
