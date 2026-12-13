// Optional scene survey. This code and its geometry load only after F2.
import * as T from 'three'
import {el,write,button,fields} from './art.js'
import {tell} from './title.js'
import {clamp} from '../core/route.js'
const fixed=(n,k=2)=>Number.isFinite(n)?Number(n.toFixed(k)):'—'
const radius=26
const names={fleet:'Trams',people:'Street life',wires:'Overhead',stops:'Platforms',rails:'Track',objects:'Details'}
const checkbox=(k,label,on)=>`<label><input data-layer="${k}" type="checkbox" ${on?'checked':''}>${label}</label>`
const path=(a,b)=>[a.x,a.y,a.z,b.x,b.y,b.z]
const storeKey='ratikka.survey.v1'
const root=[25497000,6673000]
export class Inspector{
  constructor(player){
    this.app=player
    this.stage=player.stage
    this.node=el('inspection')
    this.times=[]
    this.timer=0
    this.ray=new T.Raycaster()
    this.ray.far=350
    this.target=new T.Vector2()
    this.ink=new T.Group()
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
    this.node.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const [x,y,z]=['x','y','z'].map(k=>el('survey-'+k).valueAsNumber)
      if(![x,y,z].every(Number.isFinite))return
      this.go({...this.stage.lens.free,x:x-root[0],z:root[1]-z,y})
    }
    this.flags={collision:false,clearance:false,contour:false}
    this.node.onchange=e=>{
      const key=e.target.dataset.layer
      if(!key)return
      if(key in this.flags)this.flags[key]=e.target.checked
      else this.stage.layers[key].visible=e.target.checked
      this.center=null
    }
    try{this.shots=JSON.parse(localStorage.getItem(storeKey))||[]}catch{this.shots=[]}
    this.list()
    el('keep').onclick=()=>{
      const snapshot={...this.stage.lens.free,fov:this.stage.camera.fov}
      this.shots.push(snapshot)
      if(this.shots.length>36)this.shots.shift()
      try{localStorage.setItem(storeKey,JSON.stringify(this.shots))}catch{tell('Camera saved in memory.')}
      this.list()
    }
    el('bookmarks').onchange=e=>{
      const i=Number(e.target.value)
      if(i>=0)this.go(this.shots[i])
    }
    el('capture').onclick=()=>{
      this.stage.frame(0,{})
      const link=document.createElement('a')
      link.download='ratikka-'+Date.now()+'.png'
      el('world').toBlob(blob=>{
        if(!blob)return
        link.href=URL.createObjectURL(blob)
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),3000)
      })
    }
  }
  list(){
    el('bookmarks').innerHTML=fields([[-1,'Recall camera'],...this.shots.map(({x,z},i)=>[i,(i+1)+' · '+fixed(x,0)+', '+fixed(z,0)])],-1)
  }
  fill(){
    const p=this.stage.lens.free
    el('survey-x').value=fixed(p.x+root[0]);el('survey-z').value=fixed(root[1]-p.z);el('survey-y').value=fixed(p.y)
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
      this.node.querySelector('[data-layer="'+k+'"]').checked=v
    }
    s.game.paused=false
    this.app.hidden=false
    s.sound.resume()?.catch(()=>{})
    this.app.input.clear()
    el('world').focus({preventScroll:true})
  }
  toggle(){
    if(!this.stage.lens.free)return
    this.ink.visible=!this.app.hidden
    this.node.hidden=this.app.hidden
  }
  go(p){
    const s=this.stage,[x0,z0,x1,z1]=s.meta.bounds
    if(!p||p.x<x0||p.z<z0||p.x>x1||p.z>z1||p.y< -10||p.y>3000){
      tell('Outside the compiled area or height range.')
      return
    }
    s.lens.fly(p)
    this.fill()
    this.center=null
    el('world').focus({preventScroll:true})
  }
  erase(){
    for(const obj of this.ink.children){obj.geometry.dispose();obj.material.dispose()}
    this.ink.clear()
  }
  overlay(p){
    const {city,routes}=this.stage
    const db=city.ground
    this.erase()
    this.center={x:p.x,y:p.y,z:p.z,generation:city.changed}
    const line=(positions,color,opacity=.83)=>{
      if(!positions.length)return
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      const m=new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:false,toneMapped:false})
      const obj=new T.LineSegments(g,m)
      obj.renderOrder=115
      this.ink.add(obj)
    }
    if(this.flags.collision||this.flags.contour){
      const a=[],b=[],c=[],d=[]
      const x0=Math.floor(p.x),z0=Math.floor(p.z)
      const sample=(x,z)=>db.surface(x,z)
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
        const safe=(s,lateral,height)=>{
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
  update(dt){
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
      for(let q=v.object;q;q=q.parent)if(!q.visible)return false
      return true
    })
    let label='Sky or water'
    if(hit){
      const q=hit.point
      // Move just inside the selected wall to resolve footprint ownership.
      const owner=city.ground.identify(q.x+forward.x*.2,q.z+forward.z*.2)
      const item=owner.feature??owner.object
      const key=item?.id??item?.way??item?.code??owner.source??owner.tile
      label=`${item?.address||item?.name||item?.kind||owner.kind} · ${key}\n${fixed(q.x,1)}, ${fixed(q.z,1)} · ${fixed(q.y)} m · ${fixed(hit.distance,1)} m away`
      if(item?.ratu)label+='\nRATU '+item.ratu+' · '+(item.year||'unknown year')+' · '+fixed(item.top-item.base,1)+' m'
    }
    write('survey-hit',label)
    const ms=[...this.times].sort((a,b)=>a-b)
    const stat=q=>fixed(ms[Math.floor((ms.length-1)*q)],1)
    write('survey-perf',`${city.active.size} tiles · ${city.pending.size} pending · ${display.info.render.calls} draws\np50 ${stat(.5)} / p95 ${stat(.95)} / p99 ${stat(.99)} ms\n${game.key} · ${city.failed.size} failed`)
  }
}
