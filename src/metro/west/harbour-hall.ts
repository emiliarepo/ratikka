import type {MeshBasicMaterial,Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {fitPanel} from './panels.js'
import {floorView} from './harbour-ceramic.js'

const ink=0x20242a,steel=0xa9aba8,blue=0x0085c8
const lamps=[-14.8,-12.16,-9.51,-6.9,-4.27,-1.66,1.05,3.54,5.86]

export function lightHall(floor:MeshBasicMaterial,axis:number[]){
  floor.onBeforeCompile=shader=>{
    shader.uniforms.deckAxis={value:axis}
    shader.uniforms.strips={value:lamps}
    shader.vertexShader=floorView(shader.vertexShader)
    shader.fragmentShader='uniform float strips['+lamps.length+']; varying vec3 eyeRay;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec2 floorPos = vMapUv*2.1;
      float grain = texture2D(map,vMapUv).g;
      vec2 hit = floorPos + eyeRay.xz*3.55/max(.1,-eyeRay.y);
      float pool = 0., reflected = 0.;
      for(int j=0;j<${lamps.length};j++){
        pool += 1.-smoothstep(.2,1.95,abs(strips[j]-floorPos.x));
        reflected += 1.-smoothstep(.05,.59,abs(strips[j]-hit.x+.67*(grain-.71)));
      }
      float edge = smoothstep(2.1,4.2,abs(floorPos.y))*(1.-smoothstep(-15.,-13.,floorPos.x));
      float side = smoothstep(1.7,4.2,abs(floorPos.y));
      float column = min(min(abs(floorPos.x+8.3),abs(floorPos.x+5.06)),abs(floorPos.x+2.03));
      float clearance = length(vec2(column,abs(floorPos.y+.86)-4.08));
      outgoingLight *= (.55+.22*pool-.27*side+.16*edge)*mix(.25,1.,smoothstep(.17,.61,clearance));
      outgoingLight += vec3(.90,.95,1.)*reflected*grain*.076*(1.-smoothstep(2.,3.59,abs(hit.y)));
      #include <opaque_fragment>
      `)
  }
}

function labels(){
  return paint(768,512,c=>{
    c.fillStyle='#007bb7';c.fillRect(0,0,768,512)
    c.fillStyle='#fff';c.textBaseline='middle'
    c.font='bold 34px Arial';c.fillText('Matkalippualue',23,30)
    c.font='28px Arial';c.fillText('Biljettområde    Ticket area',23,72)
    c.fillRect(0,96,768,32)
    c.fillStyle='#16232d';c.fillRect(0,128,160,256)
    c.fillStyle='#007abf';c.fillRect(12,140,136,208)
    c.fillStyle='#f2f7fc';c.fillRect(19,181,122,128)
    c.fillStyle='#075a8b';c.fillRect(24,222,112,30)
    c.fillStyle='#d8edf8';c.font='bold 16px Arial'
    c.fillText('HSL   HRT',26,159);c.fillText('Lähimaksu',29,238)
    c.fillStyle='#ffae12';c.fillRect(160,128,384,112)
    c.fillStyle='#fff';c.font='bold 74px Arial';c.fillText('Otto.',239,190)
    c.fillStyle='#007abd';c.fillRect(544,128,224,112)
    c.fillStyle='#fff';c.font='bold 63px Arial';c.fillText('WC',598,190)
    c.font='bold 33px Arial';c.fillText('Liput     Biljetter     Tickets',226,300)
  })
}

export function ticketHall(group:Group,world:(p:Point)=>Point,inHall:(p:[number,number])=>boolean,bank:(p:Point)=>Point){
  const fittings=new Batch(world),box=fittings.box.bind(fittings)
  const sheet=typeof document==='undefined'?undefined:labels()
  const uv=new WeakMap<Point,[number,number]>()
  const prints=new Batch(world,sheet,undefined,p=>uv.get(p)!)
  const page=(a:Point,b:Point,h:number,y:number,height:number,x=0,width=768)=>{
    if(!sheet)return
    const topAt=([x,t,z]:Point):Point=>[x,t+h,z]
    const [l,r,tr,tl]=fitPanel([a,b,topAt(b),topAt(a)],(width-2)/(height-2))
    const u=(x+1)/768,v=(x+width-1)/768,top=1-(y+1)/512,bottom=1-(y+height-1)/512
    uv.set(l,[u,bottom]).set(r,[v,bottom]).set(tr,[v,top]).set(tl,[u,top])
    prints.quad(l,r,tr,tl,0xffffff)
  }
  for(const s of lamps)for(const d of [-4.26,-2.89,-1.52,-.15,1.22,2.59]){
    if(!inHall([s,d-.64])||!inHall([s,d+.64]))continue
    box(s,3.563,d,.21,.057,1.37,ink)
    for(const side of [-1,1]){
      const x=s+side*.043,y=3.556
      fittings.quad([x-.035,y,d-.643],[x+.035,y,d-.643],[x+.035,y,d+.643],[x-.035,y,d+.643],0xfffcf6)
    }
  }
  const readers=new Batch(p=>world(bank(p)))
  const label=(a:Point,b:Point,h:number,y:number,height:number,x=0,width=768)=>page(bank(a),bank(b),h,y,height,x,width)
  for(const d of [-3.57,-1.81,-.02,1.78]){
    readers.box(-2.51,.85,d,.13,.324,.194,blue)
    readers.box(-2.583,.934,d,.025,.222,.173,ink)
    label([-2.599,.946,d-.065],[-2.599,.946,d+.065],.192,128,256,0,156)
    for(const [x,r,c] of [[-2.58,.037,steel],[-2.584,.031,0x354752],[-2.588,.027,0xe5ebed]]){
      const p=(j:number):Point=>[x,.896+r*Math.cos(j*Math.PI/8),d+r*Math.sin(j*Math.PI/8)]
      for(let j=0;j<16;j++)readers.quad(p(j),p(j+1),[x,.896,d],[x,.896,d],c)
    }
    if(d===-1.81||d===-.02){
      readers.box(-1.37,.575,d,1.86,.309,.021,blue)
      label([-.45,.59,d-.013],[-2.29,.59,d-.013],.282,0,119)
      label([-2.29,.59,d+.013],[-.45,.59,d+.013],.282,0,119)
    }
    readers.box(-2.51,.008,d,.16,.029,.16,steel)
    if(d<1.78)readers.box(-2.51,.002,d+.89,.17,.012,1.79,0xd7b56e)
  }
  for(const [x,z,len] of [[-6.04,4.39,5.71],[-10.6,3.60,3.73]]){
    const slope=z>4?0:.446
    for(const [h,c] of [[2.34,0xf5f2ea],[2.566,0xd92220]]){
      const l=x-len/2,r=x+len/2,a=z-len/2*slope,b=z+len/2*slope
      fittings.quad([l,h,a],[r,h,b],[r,h+.226,b],[l,h+.226,a],c,[.78,.86,1.03,.86])
    }
  }
  for(const [a,b,z,t] of [[-3.19,-1.13,4.39,4.04],[-1.13,.66,4.04,3.622]]){
    for(const [h,c] of [[2.34,0xf5f2ea],[2.566,0xd92220]])
      fittings.quad([a,h,z],[b,h,t],[b,h+.226,t],[a,h+.226,z],c,[.78,.86,1.03,.86])
  }
  page([-3.64,2.34,4.384],[-4.09,2.34,4.384],.224,128,112,544,224)
  page([-9.91,3.027,3.899],[-10.55,3.027,3.614],.196,128,112,161,382)
  box(-10.23,.035,3.59,.732,1.94,.39,0x8e9296)
  box(-10.23,.75,3.38,.67,1.14,.043,0xe28d18)
  box(-10.23,1.08,3.345,.53,.56,.052,0x43464a)
  box(-10.23,1.26,3.311,.36,.29,.032,0x8bb4c9)
  box(-10.23,.99,3.296,.31,.033,.24,steel)
  box(-10.23,.86,3.343,.36,.061,.041,ink)
  page([-9.91,1.68,3.355],[-10.55,1.68,3.355],.186,128,112,161,382)
  for(const [x,z] of [[-11.25,3.14],[-9.21,4.05]]){
    box(x,.04,z,.746,1.75,.45,blue)
    box(x,.69,z-.231,.615,.79,.055,0x1e4860)
    box(x,1.039,z-.271,.442,.31,.036,0x97c3d6)
    box(x,.79,z-.28,.335,.043,.045,ink)
    page([x+.36,1.499,z-.229],[x-.36,1.499,z-.229],.146,245,114,200,568)
  }
  const free=fittings.finish(group),gates=readers.finish(group),release=prints.finish(group)
  return ()=>{free();gates();release();sheet?.dispose()}
}
