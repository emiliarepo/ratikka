import {transform,type Part} from '../people/kit.js'
import type {Ground} from '../../town/ground/spatial.js'
import type {Anchor} from './figures.js'
import {castId} from './company.js'
import {landKinds} from './setpieces.js'

// The audience stands `depth` metres in front of the mast. Its ground is in tests/fixtures/scene-places.json.
export const luxSites=[
  {name:'tide',x:1555.41,z:-934.86,y:3.65,yaw:-3.11,depth:4,colors:[0x42ffcb,0x569bff]},
  {name:'bloom',x:-903.9,z:-938.95,y:6.8,yaw:-1.32,depth:4.1,colors:[0xff6997,0xffdb76]},
  {name:'sails',x:-1656.96,z:2113.35,y:4.07,yaw:-2.06,depth:2.6,colors:[0x27dbff,0xff9971]},
  {name:'loom',x:1819.64,z:-2553.1,y:2.4,yaw:-1.29,depth:2.3,colors:[0xdf8eff,0x8cfff3]},
  {name:'orbit',x:372.34,z:261.87,y:1.85,yaw:-1.46,depth:4,colors:[0xffbc41,0xff6285]}
] as const

// Regional winter installations on grass clear of station circulation.
export const regionalLights=[
  {name:'aurora',x:5387,z:-13714,y:19.86,yaw:1.55,depth:3,colors:[0x47ffd8,0x927aff]},
  {name:'star',x:-8101,z:-591,y:9.45,yaw:1.21,depth:3.2,colors:[0xffaf39,0xfff4b0]},
  {name:'frost',x:7375,z:-4612,y:6.21,yaw:.79,depth:3.4,colors:[0x60ceff,0xeaffff]}
] as const

export function audience(origin:Pick<Anchor,'x'|'y'|'z'|'yaw'>,depth:number,ground:Pick<Ground,'surface'>,
    watch:(a:Anchor)=>void,turn:number){
  const {x,y,z,yaw}=origin,c=Math.cos(yaw),s=Math.sin(yaw)
  for(const [i,along] of [-1.26,-.46,1.32].entries()){
    const d=depth-(i===1?.43:0),px=x+c*along+s*d,pz=z-s*along+c*d
    const hit=ground.surface(px,pz,y)
    if(hit.blocked||!landKinds.has(hit.kind)||!Number.isFinite(hit.y)||Math.abs(hit.y-y)>1.2)continue
    watch({x:px,y:hit.y,z:pz,i,id:castId('lux',Math.round(x+z)*4+i),role:i===1?'child':'watcher',yaw:yaw+Math.atan2(along,d)+turn})
  }
}

export function sculptures(part:Part){
  const mast=part(1,({box,loft})=>{
    loft(0x20324f,[[-.18,.55,.55],[.29,.55,.55],[.41,.32,.32]])
    box(0x20324f,0,2.4,0,.115,4.1,.115)
  })
  const beam=part(48,({box})=>box(0xffffff,0,0,0,1,1,1),'lamp')
  const core=part(1,({ball})=>ball(0xfff8d7,0,0,0,.29,.29,.29),'lamp')
  return (eye:Pick<Anchor,'x'|'y'|'z'>,ground:Pick<Ground,'surface'>,t:number,watch:(a:Anchor)=>void)=>{
    let visible=false
    for(const site of regionalLights){
      const {x,y,z,yaw,name,depth,colors}=site,far=(eye.x-x)**2+(eye.z-z)**2
      if(Math.abs(eye.y-y)>30||far>175**2)continue
      const hit=ground.surface(x,z,y)
      if(hit.blocked||hit.kind!=='meadow'||!Number.isFinite(hit.y)||Math.abs(hit.y-y)>.5)continue
      visible=true
      const base=transform(null,x,hit.y,z,0,yaw)
      mast(base)
      core(base,0xffffff,0,4.4,0)
      if(far<96**2)audience(site,depth,ground,watch,.1*Math.sin(t))
      for(let j=0;j<24;j++)for(const side of [-1,1]){
        const u=(j+.5)/24,a=2*Math.PI*u,c=colors[side<0?0:1]
        if(name==='aurora'){
          const wave=Math.sin(a*1.5+t*.57+side*.68)
          beam(base,c,9*u-4.5,4.6+wave,side*.55+.32*Math.cos(a*2),0,0,.13*wave,.19,3.8+1.6*wave,.17)
        }else if(name==='star'){
          const r=2.14+.92*Math.cos(a*8)+.11*Math.sin(t*.7)
          beam(base,c,r*Math.sin(a),4.4+r*Math.cos(a),side*.24,0,0,-a,.14,side>0?1.82:2.6,.15)
        }else{
          const ray=Math.floor(j/4)*Math.PI/3+.12*Math.sin(t*.4),k=j%4
          const length=1.26+k*.62,spread=side*.39
          beam(base,c,Math.sin(ray)*length+spread*Math.cos(ray),4.4+Math.cos(ray)*length-spread*Math.sin(ray),
            side*.13,0,0,-ray-side*.82,.14,1.14,.14)
        }
      }
    }
    for(const site of luxSites){
      const {x,y,z,yaw,name,depth,colors}=site
      if(Math.abs(eye.y-y)>22||(eye.x-x)**2+(eye.z-z)**2>96**2)continue
      const hit=ground.surface(x,z,y)
      // A mast can stand in bare soil. Its spectators need a paved or grass spot.
      if(hit.blocked||!landKinds.has(hit.kind)&&hit.kind!=='soil'||!Number.isFinite(hit.y)||Math.abs(hit.y-y)>.5)continue
      visible=true
      const base=transform(null,x,hit.y,z,0,yaw)
      mast(base)
      core(base,0xffffff,0,4.4,.15)
      audience(site,depth,ground,watch,.1*Math.sin(t))
      for(let j=0;j<24;j++)for(const side of [-1,1]){
        const u=(j+.5)/24,a=2*Math.PI*u,phase=t*.72+a,c=colors[side<0?0:1]
        const light=(dx:number,dy:number,dz:number,angle:number,h:number,w=.115)=>
          beam(base,c,dx,4.4+dy,dz,0,0,angle,w,h,.098)
        switch(name){
          case 'bloom':{
            const r=1.44+side*.52+.32*Math.cos(6*a-t)
            light(r*Math.sin(a),r*Math.cos(a),side*.26,-a+.47*Math.sin(phase),.83,.17)
            break
          }
          case 'tide':
            light(6*u-3,side*.73+Math.sin(phase*2),side*.32,.4*Math.cos(phase*2),1+.58*Math.sin(phase))
            break
          case 'sails':
            light(side*(.21+u*2.52),-.94+1.26*(1-u),.5*Math.sin(phase),side*.19,
              .21+4.42*(1-u)**1.4*(.92+.08*Math.sin(t+side)))
            break
          case 'loom':
            light(u*5-2.5,side*Math.sin(phase*2)*1.48,side*.34*Math.cos(phase*2),side*.68,2.08,.084)
            break
          case 'orbit':{
            const b=a+t*.27*side
            light(2.62*Math.cos(b),1.2*Math.sin(b)+side*1.14*Math.cos(b),side*.52*Math.sin(b),b,.46,.17)
          }
        }
      }
    }
    return visible
  }
}
