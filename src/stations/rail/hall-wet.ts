import type {Group,Mesh} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {initialLevel} from '../../render/levels.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {paint} from '../../render/mesh.js'
import {roomLight} from '../../render/room-light.js'
import {hallFloor as F} from '../../town/landmarks/asema/hall-plan.js'
import {polishedStone} from './hall-light.js'
import {Printed,at,dice} from './hall-kit.js'
import {stationPrint} from './slabs.js'

/** What people carry in on their shoes: dark and closed at the door, then blots, then single steps that dry on the way. */
function trodden(){
  const w=512,h=768
  return stationPrint(drawnPicture(w,h,c=>{
    const {next,between}=dice(91)
    c.clearRect(0,0,w,h)
    const blot=(x:number,y:number,r:number,most:number)=>{
      const g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'rgba(98,89,77,'+most+')');g.addColorStop(.72,'rgba(92,83,71,'+most*.72+')');g.addColorStop(1,'rgba(90,81,70,0)')
      c.fillStyle=g;c.beginPath();c.ellipse(x,y,r,r*between(.5,1),next()*3,0,7);c.fill()
    }
    for(let i=0;i<(initialLevel.compact?170:420);i++){
      // Most of it lies near the door, and the wet way spreads out as people part.
      const far=next()**1.9,half=w*(.24+.22*far)
      blot(w/2+(next()+next()-1)*half,14+far*(h-60),between(8,46)*(1.15-far*.7),between(.14,.46)*(1-far*.72))
    }
    for(let lane=0;lane<9;lane++){
      let x=w*(.3+.4*next()),y=20;const lean=between(-.16,.16),reach=h*between(.55,.97)
      for(let step=0;y<reach;step++){
        const side=step%2?1:-1,dry=1-y/reach
        c.save();c.translate(x+side*11,y);c.rotate(-lean+side*.08);c.fillStyle='rgba(74,66,56,'+(.2+.55*dry)+')'
        c.beginPath();c.ellipse(0,9,6.4,12,0,0,7);c.fill();c.beginPath();c.ellipse(0,-10,5,6.5,0,0,7);c.fill()
        // The tread leaves stripes.
        c.globalCompositeOperation='destination-out';c.fillStyle='rgba(0,0,0,.35)';for(let k=-1;k<4;k++)c.fillRect(-7,k*5,14,1.6)
        c.restore()
        y+=56;x+=lean*56
      }
    }
  }))
}

/** The way of the cleaner's machine: a film of water with the lines of its rubber lip, whole behind the machine and dry in islands where it began. */
function washed(){
  const w=192,h=1024
  return stationPrint(drawnPicture(w,h,c=>{
    const {next,between}=dice(97)
    c.clearRect(0,0,w,h)
    for(let y=0;y<h;y+=4){
      const far=y/h,most=.8*(1-far*.45)*Math.min(1,y/10+.3),g=c.createLinearGradient(0,0,w,0),edge=.04+.05*far*(1+Math.sin(y*.05)*.5)
      g.addColorStop(0,'rgba(58,55,50,0)');g.addColorStop(edge,'rgba(58,55,50,'+most+')');g.addColorStop(1-edge,'rgba(58,55,50,'+most+')');g.addColorStop(1,'rgba(58,55,50,0)')
      c.fillStyle=g;c.fillRect(0,y,w,4)
    }
    for(let i=0;i<26;i++){const x=between(w*.07,w*.93);c.fillStyle='rgba(36,33,29,'+between(.06,.2)+')';c.fillRect(x,8,between(1,3),h*between(.3,.9))}
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<240;i++){
      const y=h*(1-next()**2.2*.72),x=w*next(),r=between(6,34)*(y/h),g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'rgba(0,0,0,'+between(.3,.85)*(y/h)+')');g.addColorStop(.6,'rgba(0,0,0,'+.35*(y/h)+')');g.addColorStop(1,'rgba(0,0,0,0)')
      c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill()
    }
    const end=c.createLinearGradient(0,h*.72,0,h);end.addColorStop(0,'rgba(0,0,0,0)');end.addColorStop(1,'rgba(0,0,0,1)');c.fillStyle=end;c.fillRect(0,h*.72,w,h*.28)
  }))
}
const film=(map:ReturnType<typeof trodden>,smooth=false)=>roomLight(paint({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),40,.6,3,.16,
  initialLevel.stations==='high'?light=>{light.directSpecular.addAssign(polishedStone(map,F,smooth).mul(2.2))}:undefined)
/** Hang the washed strip from `from` to `to` along the long hall. It is wet in any weather. */
export function washedStrip(root:Group,name:string,{from,to,v,wide}:{from:number;to:number;v:number;wide:number},disposables:{dispose():void}[]){
  const strip=new Printed(),map=washed(),material=film(map,true),n=6,place=(t:number,s:number)=>at(from+(to-from)*t,v+s*wide/2,F+.008)
  for(let i=0;i<n;i++)strip.sheet([place(i/n,-1),place(i/n,1),place((i+1)/n,1),place((i+1)/n,-1)],[0,1-i/n,1,1-i/n,1,1-(i+1)/n,0,1-(i+1)/n])
  disposables.push(map,material)
  return strip.hang(root,material,name)??undefined
}

/** Wet and dirty ways in from the outer doors. They show while it rains, and as long as snow lies outside. */
export function wetWays(){
  const ways=new Printed()
  let mesh:Mesh|undefined
  return {
    /** From the middle of a door, `long` metres on into the hall by `du`, `dv`. The floor may slope. */
    add(u:number,v:number,du:number,dv:number,long:number,wide:number,floor:(u:number,v:number)=>number){
      const n=Math.max(1,Math.ceil(long/1.2)),place=(t:number,s:number)=>{const a=u+du*long*t-dv*s*wide/2,b=v+dv*long*t+du*s*wide/2;return at(a,b,floor(u+du*long*t,v+dv*long*t)+.009)}
      for(let i=0;i<n;i++)ways.sheet([place(i/n,-1),place(i/n,1),place((i+1)/n,1),place((i+1)/n,-1)],[0,1-i/n,1,1-i/n,1,1-(i+1)/n,0,1-(i+1)/n])
    },
    hang(root:Group,name:string,disposables:{dispose():void}[]){
      const map=trodden(),material=film(map)
      disposables.push(map,material)
      mesh=ways.hang(root,material,name)??undefined
      return mesh
    },
    update(){
      if(!mesh)return
      const wet=Math.min(1,Math.max(surfaceWater.value,lying.value*.8)),{material}=mesh
      mesh.visible=wet>.03
      if(!Array.isArray(material))material.opacity=wet
    }
  }
}
