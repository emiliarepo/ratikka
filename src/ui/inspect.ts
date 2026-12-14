// Optional scene survey. This code and its geometry load only after F2.
import * as T from 'three'
import {requireNode,write,button,fields} from './art.js'
import {tell} from './title.js'
import {clamp,type Routes} from '../core/route.js'
import {finite,list,record} from '../core/rc.js'
import type {Ground} from '../core/spatial.js'
import type {FreeCamera,Lens} from '../view/lens.js'

type Position=Pick<T.Vector3,'x'|'y'|'z'>
interface InspectStage {
  scene:T.Scene
  lens:Pick<Lens,'free'|'fly'>
  camera:T.PerspectiveCamera
  game:{paused:boolean,key:string}
  sound:{suspend():Promise<unknown>|undefined;resume():Promise<unknown>|undefined}
  layers:Record<string,T.Object3D>
  meta:{bounds:readonly [number,number,number,number]}
  city:{ground:Ground,changed:number,active:{size:number},pending:{size:number},failed:{size:number}}
  routes:Routes
  frame(dt:number,input:object):void
  forward:T.Vector3
  display:{info:{render:{calls:number}}}
}
interface InspectPlayer {
  stage:InspectStage
  hidden:boolean
  input:{clear():void}
}

function bookmarks(raw:string|null):FreeCamera[]{
  if(raw===null)return []
  const rows:unknown=JSON.parse(raw)
  if(!list(rows))return []
  const shots:FreeCamera[]=[]
  for(const row of rows){
    if(!record(row))continue
    const {x,y,z,yaw,pitch,fov}=row
    if(finite(x)&&finite(y)&&finite(z)&&finite(yaw)&&finite(pitch)&&(fov===undefined||finite(fov))){
      shots.push({x,y,z,yaw,pitch,fov})
    }
  }
  return shots
}

const fixed=(n:unknown,k=2)=>finite(n)?Number(n.toFixed(k)):'—'
const radius=26
const names:Readonly<Record<string,string>>={fleet:'Trams',people:'Street life',wires:'Overhead',stops:'Platforms',rails:'Track',objects:'Details'}
const checkbox=(k:string,label:string,on:boolean)=>`<label><input data-layer="${k}" type="checkbox" ${on?'checked':''}>${label}</label>`
const path=(a:Position,b:Position)=>[a.x,a.y,a.z,b.x,b.y,b.z]
const storeKey='ratikka.survey.v1'
const root=[25497000,6673000] as const
export class Inspector{
  private readonly stage:InspectStage
  private readonly node:HTMLElement
  private readonly times:number[]=[]
  private timer=0
  private readonly ray=new T.Raycaster()
  private readonly ink=new T.Group()
  private readonly lines:T.LineSegments<T.BufferGeometry,T.LineBasicMaterial>[]=[]
  private flags={collision:false,clearance:false,contour:false}
  private center:(Position & {generation:number})|null=null
  private original:Record<string,boolean>={}
  private shots:FreeCamera[]=[]
  constructor(private readonly app:InspectPlayer){
    this.stage=app.stage
    this.node=requireNode('inspection')
    this.ray.far=350
    this.stage.scene.add(this.ink)
    this.node.innerHTML=`<i id="crosshair"></i><aside>
      <header><b>Helsinki · Inspect</b>${button('inspect','Exit inspection','close')}</header>
      <p>WASD · R / F altitude · Shift fast · Alt slow<br>Drag to look · H hide · F2 exit</p>
      <output id="survey-where"></output><output id="survey-hit"></output>
      <div class="layers">${Object.entries(this.stage.layers).map(([id,v])=>checkbox(id,names[id]??id,v.visible)).join('')}
        ${checkbox('collision','Collision',false)}${checkbox('clearance','Rail gauge',false)}${checkbox('contour','Heights',false)}</div>
      <form><label>E <input type="number" step="any" id="survey-x" required></label>
        <label>N <input type="number" step="any" id="survey-z" required></label>
        <label>H <input type="number" step="any" id="survey-y" required></label>
        <button>Go</button></form>
      <div class="camera-list"><select aria-label="Saved camera" id="bookmarks"></select>
      <button id="keep">Save</button><button id="capture">PNG</button></div>
      <output id="survey-perf"></output></aside>`
    const form=this.node.querySelector('form')
    if(!form)throw new Error('Missing inspection position form')
    form.onsubmit=e=>{
      e.preventDefault()
      const [x,y,z]=['x','y','z'].map(k=>requireNode('survey-'+k,HTMLInputElement).valueAsNumber)
      const camera=this.stage.lens.free
      if(!camera||![x,y,z].every(Number.isFinite))return
      this.go({...camera,x:x-root[0],z:root[1]-z,y})
    }
    this.node.onchange=e=>{
      if(!(e.target instanceof HTMLInputElement))return
      const {checked,dataset:{layer:key}}=e.target
      if(!key)return
      if(key==='collision'||key==='clearance'||key==='contour')this.flags[key]=checked
      else if(this.stage.layers[key])this.stage.layers[key].visible=checked
      this.center=null
    }
    try{this.shots=bookmarks(localStorage.getItem(storeKey))}catch{this.shots=[]}
    this.list()
    requireNode('keep').onclick=()=>{
      if(!this.stage.lens.free)return
      const snapshot={...this.stage.lens.free,fov:this.stage.camera.fov}
      this.shots.push(snapshot)
      if(this.shots.length>36)this.shots.shift()
      try{localStorage.setItem(storeKey,JSON.stringify(this.shots))}catch{tell('Camera saved in memory.')}
      this.list()
    }
    requireNode('bookmarks',HTMLSelectElement).onchange=e=>{
      if(!(e.target instanceof HTMLSelectElement))return
      const i=Number(e.target.value)
      if(i>=0)this.go(this.shots[i])
    }
    requireNode('capture').onclick=()=>{
      this.stage.frame(0,{})
      const link=document.createElement('a')
      link.download='ratikka-'+Date.now()+'.png'
      requireNode('world',HTMLCanvasElement).toBlob(blob=>{
        if(!blob)return
        link.href=URL.createObjectURL(blob)
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),3000)
      })
    }
  }
  list(){
    requireNode('bookmarks').innerHTML=fields([[-1,'Recall camera'],...this.shots.map<[number,string]>(({x,z},i)=>[i,(i+1)+' · '+fixed(x,0)+', '+fixed(z,0)])],-1)
  }
  fill(){
    const p=this.stage.lens.free
    if(!p)return
    requireNode('survey-x',HTMLInputElement).value=String(fixed(p.x+root[0]))
    requireNode('survey-z',HTMLInputElement).value=String(fixed(root[1]-p.z))
    requireNode('survey-y',HTMLInputElement).value=String(fixed(p.y))
  }
  show(){
    const s=this.stage
    s.lens.fly()
    s.game.paused=true
    this.original=Object.fromEntries(Object.entries(s.layers).map(([key,v])=>[key,v.visible]))
    this.node.hidden=false
    this.ink.visible=true
    this.center=null
    this.fill()
    s.sound.suspend()?.catch(()=>{})
  }
  hide(){
    const s=this.stage
    this.node.hidden=true
    this.ink.visible=false
    this.erase()
    for(const [k,v] of Object.entries(this.original)){
      s.layers[k].visible=v
      const control=this.node.querySelector('[data-layer="'+k+'"]')
      if(control instanceof HTMLInputElement)control.checked=v
    }
    s.game.paused=false
    this.app.hidden=false
    s.sound.resume()?.catch(()=>{})
    this.app.input.clear()
    requireNode('world').focus({preventScroll:true})
  }
  toggle(){
    if(!this.stage.lens.free)return
    this.ink.visible=!this.app.hidden
    this.node.hidden=this.app.hidden
  }
  go(p:FreeCamera|undefined){
    const s=this.stage,[x0,z0,x1,z1]=s.meta.bounds
    if(!p||p.x<x0||p.z<z0||p.x>x1||p.z>z1||p.y< -10||p.y>3000){
      tell('Outside the compiled area or height range.')
      return
    }
    s.lens.fly(p)
    this.fill()
    this.center=null
    requireNode('world').focus({preventScroll:true})
  }
  erase(){
    for(const obj of this.lines){obj.geometry.dispose();obj.material.dispose()}
    this.lines.length=0
    this.ink.clear()
  }
  overlay(p:Position){
    const {city,routes}=this.stage
    const db=city.ground
    this.erase()
    this.center={x:p.x,y:p.y,z:p.z,generation:city.changed}
    const line=(positions:number[],color:number,opacity=.83)=>{
      if(!positions.length)return
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      const m=new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:false,toneMapped:false})
      const obj=new T.LineSegments(g,m)
      obj.renderOrder=115
      this.lines.push(obj)
      this.ink.add(obj)
    }
    if(this.flags.collision||this.flags.contour){
      const a:number[]=[],b:number[]=[],c:number[]=[],d:number[]=[]
      const x0=Math.floor(p.x),z0=Math.floor(p.z)
      const sample=(x:number,z:number)=>db.surface(x,z)
      for(let x=x0-radius;x<=x0+radius;x++)for(let z=z0-radius;z<=z0+radius;z++){
        const point=sample(x,z)
        if(point.missing)continue
        if(this.flags.collision){
          const y=Math.max(point.y,.2)+.07
          if(point.blocked||point.kind==='water'){
            const set=point.kind==='water'?c:a
            set.push(x-.25,y,z-.25,x+.25,y,z+.25,x+.25,y,z-.25,x-.25,y,z+.25)
          }else b.push(x-.09,y,z,x+.09,y,z)
        }
        if(this.flags.contour){
          for(const [u,v] of [[x+1,z],[x,z+1]]){
            const r=sample(u,v)
            if(r.missing||r.kind==='water'||point.kind==='water')continue
            d.push(x,point.y+.05,z,u,r.y+.05,v)
          }
        }
      }
      line(a,0xff5564);line(b,0x68ffa6);line(c,0x32b2ff);line(d,0xf5c751,.44)
    }
    if(this.flags.clearance){
      const env=[],inside=[]
      for(const r of Object.values(routes)){
        const at=r.nearest(p.x,p.z)
        if(at.distance>120)continue
        const safe=(s:number,lateral:number,height:number)=>{
          const a=r.pose(s,lateral)
          return {...a,y:a.y+height}
        }
        for(let i=0;i<100;i++){
          const s=clamp(at.s+i-49,1,r.length)
          for(const edge of [-1.4,1.4]){
            for(const h of [.07,4.2])env.push(...path(safe(s-1,edge,h),safe(s,edge,h)))
            if(i%4===0)env.push(...path(safe(s,edge,.07),safe(s,edge,4.2)))
          }
          if(i%4===0)env.push(...path(safe(s,-1.4,4.2),safe(s,1.4,4.2)))
          inside.push(...path(r.pose(s-1),r.pose(s)))
        }
      }
      line(env,0x4ff8e4,.75);line(inside,0xff8a82)
    }
  }
  update(dt:number){
    if(this.node.hidden)return
    const {camera,city,layers,display,game,forward}=this.stage
    if(dt>0)this.times.push(dt*1000)
    if(this.times.length>240)this.times.shift()
    this.timer-=dt
    if(this.timer>0)return
    this.timer=.24
    const p=camera.position
    if(!this.center||this.center.generation!==city.changed||Math.hypot(p.x-this.center.x,p.z-this.center.z)>7)this.overlay(p)
    const here=city.ground.identify(p.x,p.z)
    write('survey-where',`E ${fixed(root[0]+p.x)}  N ${fixed(root[1]-p.z)}\nN2000 ${fixed(p.y)} m · below ${fixed(here.y)} m\n${here.tile} · ${here.kind} · ${here.blocked?'blocked':'open'}`)
    this.ray.set(p,forward)
    const candidates=[layers.terrain,layers.buildings,layers.landmarks,layers.bridges,layers.rails,layers.stops].filter(o=>o.visible)
    const hit=this.ray.intersectObjects(candidates,true).find(v=>{
      for(let q:T.Object3D|null=v.object;q;q=q.parent)if(!q.visible)return false
      return true
    })
    let label='Sky or water'
    if(hit){
      const q=hit.point
      // Move just inside the selected wall to resolve footprint ownership.
      const owner=city.ground.identify(q.x+forward.x*.2,q.z+forward.z*.2)
      const raw=owner.feature??owner.object
      const item=record(raw)?raw:undefined
      const key=item?.id??item?.way??item?.code??owner.source??owner.tile
      label=`${item?.address||item?.name||item?.kind||owner.kind} · ${key}\n${fixed(q.x,1)}, ${fixed(q.z,1)} · ${fixed(q.y)} m · ${fixed(hit.distance,1)} m away`
      if(item?.ratu)label+='\nRATU '+item.ratu+' · '+(item.year||'unknown year')+' · '+fixed(finite(item.top)&&finite(item.base)?item.top-item.base:null,1)+' m'
    }
    write('survey-hit',label)
    const ms=[...this.times].sort((a,b)=>a-b)
    const stat=(q:number)=>fixed(ms[Math.floor((ms.length-1)*q)],1)
    write('survey-perf',`${city.active.size} tiles · ${city.pending.size} pending · ${display.info.render.calls} draws\np50 ${stat(.5)} / p95 ${stat(.95)} / p99 ${stat(.99)} ms\n${game.key} · ${city.failed.size} failed`)
  }
}
