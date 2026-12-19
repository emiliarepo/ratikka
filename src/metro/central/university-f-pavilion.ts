import {Mesh,type Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {universityF as f,universityFBearing as bearing} from './university-public-fit.js'

// Low glazed barrel confirmed by OSM and the 2025 municipal ortho.
// Glazing is drawn separately: the stone/stair mesh owns walk contact.
export function universityFPavilion(group:Group,high:boolean){
  const frame=new Batch(p=>p),glass=new Batch(p=>p)
  const length=12.84,eave=1.89,rise=.81,half=1.426
  const sin=Math.sin(bearing),cos=Math.cos(bearing),steel=0x515b5b,base=0x89837a
  const at=(s:number,d:number,h:number):Point=>
    [f.door[0]-s*sin+d*cos,f.door[1]+h,f.door[2]+s*cos+d*sin]
  const arch=(s:number,t:number,r=0):Point=>
    at(s,(half+r)*Math.cos(t),eave+(rise+r)*Math.sin(t))
  const sections=high?16:8,bays=9
  for(let i=0;i<bays;i++){
    const a=i*length/bays,b=(i+1)*length/bays
    for(let j=0;j<sections;j++){
      const l=j*Math.PI/sections,h=(j+1)*Math.PI/sections
      const shade=.81+.22*Math.sin((l+h)*.5)
      glass.quad(arch(a,l),arch(b,l),arch(b,h),arch(a,h),0x8aabb0,[shade,shade,shade,shade])
      frame.quad(arch(a,l,.018),arch(a+.035,l,.018),arch(a+.035,h,.018),arch(a,h,.018),steel)
      if(i===bays-1)frame.quad(arch(b-.039,l,.018),arch(b,l,.018),arch(b,h,.018),arch(b-.039,h,.018),steel)
    }
    for(const k of [-1,1]){
      const d=half*k,dh=(half+.026)*k
      glass.quad(at(a,d,.32),at(b,d,.32),at(b,d,eave),at(a,d,eave),0xafc1c0,[.75,.77,1.18,1.19])
      frame.quad(at(a,dh,.32),at(b,dh,.32),at(b,dh,.39),at(a,dh,.39),steel)
      frame.quad(at(a,dh,eave-.052),at(b,dh,eave-.052),at(b,dh,eave),at(a,dh,eave),steel)
      frame.quad(at(a+.017,dh,.34),at(a+.049,dh,.34),at(a+.049,dh,eave),at(a+.017,dh,eave),steel)
      const inside=1.38*k
      frame.quad(at(a,inside,.39),at(b,inside,.39),at(b,inside,.45),at(a,inside,.45),steel)
      frame.quad(at(a,inside,1.78),at(b,inside,1.78),at(b,inside,1.87),at(a,inside,1.87),steel)
      frame.quad(at(a,inside,.36),at(a+.046,inside,.36),at(a+.046,inside,1.84),at(a,inside,1.84),steel)
      frame.quad(at(a,inside,.33),at(b,inside,.33),at(b,dh,.33),at(a,dh,.33),0xbab5a8)
      if(i%2===0){
        const lamp=(s:number,h:number)=>at(s,k*1.35,h)
        frame.quad(lamp(a+.14,1.779),lamp(b-.14,1.779),lamp(b-.14,1.837),lamp(a+.14,1.837),0xfff8d7)
      }
      frame.quad(at(a,dh,-.016),at(b,dh,-.016),at(b,dh,.32),at(a,dh,.32),base,[.73,.77,1.02,.97])
    }
  }
  for(let i=0;i<sections;i++){
    const a=arch(length,i*Math.PI/sections),b=arch(length,(i+1)*Math.PI/sections)
    glass.quad(a,b,at(length,0,eave),at(length,0,eave),0x92b0bc)
  }
  glass.quad(at(length,-half,.32),at(length,half,.32),at(length,half,eave),at(length,-half,eave),0x8eabb3)
  for(const w of [-.47,.47])frame.quad(at(length-.021,w,.32),at(length-.021,w+.051,.32),
    at(length-.021,w+.051,2.64),at(length-.021,w,2.64),steel)
  frame.quad(at(-.056,-1.34,1.961),at(-.056,1.34,1.961),at(-.056,1.34,2.49),at(-.056,-1.34,2.49),0x353838)
  frame.quad(at(.097,-1.34,1.961),at(.097,1.34,1.961),at(.097,1.34,2.49),at(.097,-1.34,2.49),steel)
  for(const s of [.033,length-.028]){
    frame.quad(at(s,-half,eave-.043),at(s,half,eave-.043),at(s,half,eave+.04),at(s,-half,eave+.04),steel)
    for(const w of [-half,half]){
      const lo=w-Math.sign(w)*.083
      frame.quad(at(s,w,.03),at(s,lo,.03),at(s,lo,eave),at(s,w,eave),steel)
    }
  }
  const shell=frame.finish(group),panes=glass.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh){
    mesh.name='Vuorikatu F · curved glass canopy'
    mesh.material.transparent=true
    mesh.material.opacity=.31
    mesh.material.depthWrite=false
    mesh.renderOrder=2
  }
  return ()=>{shell();panes()}
}
