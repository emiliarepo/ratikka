import {transform,type Part} from '../life/kit.js'
import type {Ground} from '../core/spatial.js'
import type {Anchor} from './figures.js'

export const luxSites=[
  {name:'tide',x:1555.41,z:-934.86,y:3.65,yaw:-3.11,depth:4,colors:[0x42ffcb,0x569bff]},
  {name:'bloom',x:-901.19,z:-939.64,y:6.18,yaw:-1.32,depth:2,colors:[0xff6997,0xffdb76]},
  {name:'sails',x:-1648.75,z:2117.72,y:2.37,yaw:-2.06,depth:4,colors:[0x27dbff,0xff9971]},
  {name:'loom',x:1819.64,z:-2553.1,y:2.4,yaw:-1.29,depth:2.3,colors:[0xdf8eff,0x8cfff3]},
  {name:'orbit',x:372.34,z:261.87,y:1.85,yaw:-1.46,depth:4,colors:[0xffbc41,0xff6285]}
] as const

const plaza=new Set(['granite','setts','ground','gravel','meadow','pavement'])
export function audience(origin:Pick<Anchor,'x'|'y'|'z'|'yaw'>,depth:number,ground:Pick<Ground,'surface'>,
    watch:(a:Anchor)=>void,turn:number){
  const {x,y,z,yaw}=origin,c=Math.cos(yaw),s=Math.sin(yaw)
  for(const [i,along] of [-1.26,-.46,1.32].entries()){
    const d=depth-(i===1?.43:0),px=x+c*along+s*d,pz=z-s*along+c*d
    const hit=ground.surface(px,pz,y)
    if(hit.blocked||!plaza.has(hit.kind)||!Number.isFinite(hit.y)||Math.abs(hit.y-y)>.7)continue
    watch({x:px,y:hit.y,z:pz,i,role:i===1?'child':'watcher',yaw:yaw+Math.atan2(along,d)+turn})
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
    for(const site of luxSites){
      const {x,y,z,yaw,name,depth,colors}=site
      if(Math.abs(eye.y-y)>22||(eye.x-x)**2+(eye.z-z)**2>96**2)continue
      const hit=ground.surface(x,z,y)
      if(hit.blocked||!plaza.has(hit.kind)||!Number.isFinite(hit.y)||Math.abs(hit.y-y)>.5)continue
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
