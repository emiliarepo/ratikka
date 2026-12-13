import {createHalli} from '../landmarks/halli/index.js'
import {kaisaMesh} from '../landmarks/kaisa/index.js'
import {createPiers} from '../piers/index.js'
import {createAteneum} from '../landmarks/ateneum/index.js'
import {createTori} from '../landmarks/tori/index.js'
import {createYliopisto} from '../landmarks/yliopisto/index.js'
import * as T from 'three'
import {GLTFLoader} from '../vendor/examples/jsm/loaders/GLTFLoader.js'
import {SIZE,Ground,cellDistance,cellKey,localSurface} from '../core/spatial.js'
import {TileReader,asset} from '../core/files.js'
import {terrainKit} from './terrain.js'
import {buildingKit,makeHorizon} from './buildings.js'
import {otherBridges} from '../decks/index.js'
import {createBridges,section} from '../bridges/index.js'
import {createSkyline} from '../landmarks/skyline/index.js'
import {createFlora} from '../flora/index.js'
import {createYmpyra} from '../landmarks/ympyra/index.js'
import {createZoo} from '../landmarks/zoo/index.js'
export function layer(scene,name){
  const g=new T.Group()
  g.name=name
  scene.add(g)
  return g
}

const LODS=[
  {radius:322,coarse:1450,high:46,mid:170},
  {radius:485,coarse:2100,high:91,mid:232},
  {radius:636,coarse:3160,high:134,mid:318}
]
function remove(obj){
  if(!obj)return
  obj.removeFromParent()
  obj.userData.dispose?.()
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))

// Each generation takes a snapshot of the desired tile set. Old worker replies
// are retained only if their key is still wanted after fast travel.
export class CityView {
  constructor(scene,meta,paths,horizon,weather,quality=1){
    this.scene=scene
    this.meta=meta
    if(paths.piers){
      this.piers=createPiers(paths.piers)
      paths={...paths,crossings:paths.crossings.filter(d=>d.way!=='w1032714874')}
    }
    this.paths=paths
    this.ground=new Ground(meta,paths,section)
    this.ground.piers=this.piers
    this.terrain=terrainKit(meta,horizon,weather)
    this.buildings=buildingKit(weather)
    this.flora=createFlora()
    this.horizon=makeHorizon(horizon,weather,this.flora)
    this.bridges=createBridges(paths.bridges,weather)
    this.crossings=otherBridges(paths,weather)
    this.skyline=createSkyline()
    this.ring=createYmpyra()
    this.halli=createHalli()
    this.ground.halli=this.halli
    this.university=createYliopisto()
    if(paths.kaisa)this.university.group.add(kaisaMesh(paths.kaisa))
    this.square=[createAteneum(),createTori()]
    this.layers={}
    for(const key of ['terrain','buildings','landmarks','trees','bridges','objects'])this.layers[key]=layer(scene,key)
    this.layers.terrain.add(this.terrain.distant)
    this.layers.buildings.add(this.horizon.root)
    this.layers.trees.add(this.horizon.trees)
    this.layers.landmarks.add(this.skyline.group,this.ring.group,this.halli.group,this.university.group,...this.square.map(s=>s.group))
    this.layers.bridges.add(this.bridges.group,this.crossings.root)
    if(this.piers)this.layers.bridges.add(this.piers.group)
    this.quality=quality
    this.reader=new TileReader()
    this.active=new Map()
    this.pending=new Map()
    this.loaded=new Map()
    this.desired=new Map()
    this.failed=new Set()
    this.suppressed=new Set()
    if(this.piers)this.suppressed.add('b831889')
    this.raw=new Map()
    this.origin={x:1e7,z:1e7}
    this.surveys=[]
    this.changed=0
    this.generation=0
    this.budget={tiles:0,texture:0,peak:0}
    this.loader=new GLTFLoader()
    this.glb=null
    this.zoom=1
    this.force=false
    this.stepCount=0
    this.renderQueue=[]
    this.customTile=null
  }

  loadMonuments(){
    if(this.glb)return this.glb
    return this.glb=Promise.all(Object.entries(this.meta.models).map(async([ratu,[x,z]])=>{
      if(ratu==='401')return
      try{
        const {scene}=await this.loader.loadAsync(asset('landmarks/'+ratu+'.glb').href)
        scene.position.set(x,0,z)
        scene.name='Helsinki 3D • '+ratu
        scene.traverse(o=>{
          if(!o.isMesh)return
          const a=o.material
          const photo=!!a.map
          const m=new T.MeshLambertMaterial({map:a.map,color:photo?0xffffff:0x888987,side:T.DoubleSide})
          if(photo){
            m.map.anisotropy=4
            m.customProgramCacheKey=()=> 'survey-1'
            m.onBeforeCompile=shader=>{
              shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
                #include <map_fragment>
                // Soften the shadow cast into the municipal photograph while
                // preserving cornices, granite joints and copper roof detail.
                vec3 rgb=max(vec3(.002),diffuseColor.rgb);
                rgb=pow(rgb,vec3(.76))*.92;
                float lum=dot(rgb,vec3(.30,.57,.13));
                diffuseColor.rgb=mix(vec3(lum),rgb,.85)*vec3(1.05,1.,.945);
              `)
            }
          }
          a.dispose()
          o.material=m
          o.castShadow=o.receiveShadow=true
        })
        this.suppressed.add(Number(ratu))
        scene.userData.ratu=Number(ratu)
        this.surveys.push(scene)
        this.layers.landmarks.add(scene)
        for(const row of this.active.values()){
          if(row.tile.buildings.some(b=>b.ratu===Number(ratu))){
            remove(row.house)
            row.house=this.buildings.build(row.tile,this.suppressed)
            if(row.house)this.layers.buildings.add(row.house)
          }
        }
        this.changed++
      }catch(error){
        console.warn('Using municipal massing for '+ratu,error)
      }
    }))
  }
  select(x,z,tx=0,tz=0){
    this.origin={x,z}
    this.generation++
    const {radius,high,mid}=LODS[this.quality]
    const wanted=[]
    const ahead=93
    const ix=Math.floor(x/SIZE),kz=Math.floor(z/SIZE),n=Math.ceil((radius+ahead)/SIZE)+1
    for(let i=ix-n;i<=ix+n;i++)for(let k=kz-n;k<=kz+n;k++){
      const key=i+'_'+k
      if(!this.ground.keys.has(key))continue
      const distance=cellDistance(x,z,i,k)
      const look=cellDistance(x+tx*ahead,z+tz*ahead,i,k)
      const active=this.active.get(key)
      const d=Math.min(distance,look+43)
      const keep=active&&distance<radius+93
      if(d>radius&&!keep)continue
      const level=distance<high+(active?.level===0?36:0)?0:distance<mid+(active?.level===1?52:0)?1:2
      wanted.push({key,distance,level,score:d+Math.hypot((i+.5)*SIZE-x,(k+.5)*SIZE-z)*.08})
    }
    wanted.sort((a,b)=>a.score-b.score)
    this.desired=new Map(wanted.map(r=>[r.key,r]))
    for(const [key,row] of this.active)if(!this.desired.has(key))this.evict(key,row)
    for(const [key] of this.loaded)if(!this.desired.has(key))this.loaded.delete(key)
    this.renderQueue=wanted.filter(r=>!this.active.has(r.key)||this.active.get(r.key).level!==r.level)
    this.loadQueue=wanted.filter(r=>!this.active.has(r.key)&&!this.loaded.has(r.key)&&!this.pending.has(r.key)&&!this.failed.has(r.key))
    this.pump()
    if(Math.hypot(x+144,z+172)<680)this.loadMonuments()
    this.horizon.update(x,z,this.active,LODS[this.quality].coarse)
    this.terrain.cull(x,z,LODS[this.quality].coarse)
  }
  pump(){
    while(this.pending.size<6&&this.loadQueue.length){
      const {key}=this.loadQueue.shift()
      const task=this.reader.read(key).then(tile=>{
        if(this.desired.has(key))this.loaded.set(key,tile)
      }).catch(e=>{this.failed.add(key);console.error(key,e)}).finally(()=>{
        this.pending.delete(key)
        this.pump()
      })
      this.pending.set(key,task)
    }
  }
  evict(key,row){
    for(const obj of [row.house,row.field,row.props,...row.trees])remove(obj)
    this.terrain.mark(row.tile,false)
    this.ground.tiles.delete(key)
    this.active.delete(key)
    this.changed++
  }
  make(tile,level){
    const row=this.active.get(tile.key)
    const field=this.terrain.create(tile,level)
    const house=row?row.house:this.buildings.build(tile,this.suppressed)
    if(house){
      if(!row)this.layers.buildings.add(house)
      house.castShadow=house.receiveShadow=level<2
    }
    const trees=this.grow(tile,level)
    const props=this.customTile?.(tile,level)
    if(props)this.layers.objects.add(props)
    if(row){
      for(const obj of [row.field,row.props,...row.trees])remove(obj)
    }
    this.layers.terrain.add(field)
    for(const obj of trees)this.layers.trees.add(obj)
    this.active.set(tile.key,{tile,level,field,trees,house,props})
    this.ground.tiles.set(tile.key,tile)
    this.terrain.mark(tile,true)
    this.loaded.delete(tile.key)
    this.changed++
    this.horizon.hide(tile.key)
    this.budget.tiles++
  }
  grow(tile,level){
    const {x,z}=this.origin
    const sets=[[],[],[]]
    const radius=LODS[this.quality].high
    for(const item of tile.plants){
      const small=item[3]<2.2
      if(small&&level===2)continue
      const d2=(x-item[0])**2+(z-item[2])**2
      if(small&&d2>135*135)continue
      const n=level>0?level:d2<radius*radius?0:1
      sets[n].push(item)
    }
    return sets.flatMap((list,level)=>list.length?[this.flora.makeTile(list,level)]:[])
  }
  process(timeBudget=2.7){
    const start=performance.now()
    const previous=this.changed
    for(let i=0;i<this.renderQueue.length;){
      const {key,level}=this.renderQueue[i]
      const tile=this.loaded.get(key)||this.active.get(key)?.tile
      if(!tile){
        if(!this.failed.has(key)){i++;continue}
      }else{
        this.make(tile,level)
      }
      this.renderQueue.splice(i,1)
      if(performance.now()-start>timeBudget)break
    }
    if(this.changed!==previous)this.budget.peak=Math.max(this.budget.peak,performance.now()-start)
    this.ensureZoo()
  }
  ensureZoo(){
    if(this.zoo||Math.hypot(this.origin.x-2043,this.origin.z+772)>650)return
    if(!this.ground.tiles.has(cellKey(2043,-772)))return
    const ground=(x,z)=>{
      const tile=this.ground.tiles.get(cellKey(x,z))
      return tile?localSurface(tile,x,z).y:4.88
    }
    this.zoo=createZoo({ground})
    this.layers.landmarks.add(this.zoo.group)
  }
  async prepare(p,progress=()=>{},all=false){
    this.select(p.x,p.z,p.tx,p.tz)
    const important=[...this.desired.values()].filter(r=>all||r.distance<255)
    const generation=this.generation
    for(;;){
      if(this.generation!==generation)return
      this.process(7)
      const complete=important.filter(v=>this.active.has(v.key)||this.failed.has(v.key)).length
      progress(complete/Math.max(1,important.length))
      if(complete===important.length)break
      await pause()
    }
    if(Math.hypot(p.x+144,p.z+172)<450)await this.loadMonuments()
    if(this.failed.size)throw Error('Missing city tiles '+[...this.failed].join(', '))
  }
  update(camera,forward,ctx){
    const p=camera.position
    if(this.force||Math.hypot(this.origin.x-p.x,this.origin.z-p.z)>34){
      this.select(p.x,p.z,forward.x,forward.z)
      this.force=false
    }
    this.process()
    this.flora.update(ctx)
    this.bridges.update(ctx)
    this.crossings.update(p)
    this.skyline.update(ctx)
    this.piers?.update(ctx)
    const fromSquare=Math.hypot(p.x+100,p.z+116)
    for(const [index,model] of this.square.entries()){
      model.group.visible=fromSquare<(index?820:2400)
      if(model.group.visible)model.update(ctx)
    }
    this.university.group.visible=Math.hypot(p.x-87,p.z+160)<1650
    if(this.university.group.visible)this.university.update(ctx)
    this.ring.group.visible=Math.hypot(p.x-236,p.z+1166)<2200
    if(this.ring.group.visible)this.ring.update(ctx)
    this.halli.group.visible=Math.hypot(p.x-289,p.z+1110)<1600
    this.halli.update(ctx)
    this.terrain.shared.autumn.value=ctx.season==='autumn'?1:0
    if(this.zoo){
      this.zoo.group.visible=Math.hypot(p.x-2043,p.z+772)<900
      if(this.zoo.group.visible)this.zoo.update(ctx)
    }
    for(const scene of this.surveys)scene.visible=Math.hypot(p.x+144,p.z+172)<1900
    this.horizon.syncModels(this)
    this.stepCount++
  }
}
