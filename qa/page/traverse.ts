// Evaluated as an async function by Playwright in the live ?qa page.
type TraverseInput={speed:number;views:readonly string[];distance?:number|null}
type TraversePosition={x:number;y:number;z:number}
type TraverseRoute={
  first:number;last:number
  pose(s:number):TraversePosition & {tx:number;tz:number}
  stops:{name?:string;s:number}[]
}
type TraverseCity={
  active:Map<string,{tile:unknown;level:number;field?:{
    visible:boolean;parent:unknown;material?:{visible:boolean}
    geometry?:{attributes:{position?:{count:number}}}
  }}>
  ground:{tiles:Map<string,unknown>;keys:Set<string>;surface(x:number,z:number,y:number):{kind:string;y:number;missing?:boolean}}
  terrain:object;buildings:object;failed:Set<string>
  pending?:Map<string,unknown>;renderQueue?:unknown[]
  reader?:{read(key:string):Promise<unknown>}
}
type TraverseStage={
  city:TraverseCity;gl:{getError():number;isContextLost():boolean;drawingBufferWidth:number;drawingBufferHeight:number};sky:object;track:object;life:object;fleet:object
  display:{backend:{gl?:object;device?:object};info:{render:{drawCalls:number;triangles:number};memory:{geometries:number;textures:number;programs:number}}}
  lens:{reset():void};layers:{terrain:{visible:boolean}}
  camera:{position:{toArray():number[]};matrixWorld:{elements:readonly number[]}}
}
type TraverseApp={
  stage:TraverseStage
  playing:boolean
  game:{route:TraverseRoute;mode:string;view:string;train:{step():void;s:number;speed:number}}
  hud?:object;settings:unknown
  frame(stamp:number):void
}
type TraverseFrame={
  t:number;stamp:number;s:number;view:string;cut:boolean;ms:Record<string,number>
  tiles:[key:string,old:number|null,level:number|undefined,ms:number][]
  passes:number;shaderOps:number;gap?:number;raf?:number;main?:number
  calls?:number;triangles?:number;probeMs?:number
}

async ({speed,views,distance}:TraverseInput) => {
  const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null
  function isApp(value:unknown):value is TraverseApp{
    if(!record(value)||typeof value.frame!=='function'||typeof value.playing!=='boolean'||!record(value.stage)||!record(value.game))return false
    const {stage,game}=value
    if(!record(game.route)||typeof game.route.pose!=='function'||!record(game.train)||!record(stage.city)||!record(stage.gl))return false
    return stage.city.active instanceof Map&&record(stage.city.ground)&&record(stage.camera)&&record(stage.display)
  }
  function isSpatial(value:unknown):value is {cellKey(x:number,z:number):string}{
    return record(value)&&typeof value.cellKey==='function'
  }
  const spatialPath='/town/ground/spatial.js'
  const spatial:unknown=await import(spatialPath)
  if(!isSpatial(spatial))throw Error('Missing spatial cell key')
  const {cellKey}=spatial
  const app:unknown=Reflect.get(window,'ratikka')
  if(!isApp(app))throw Error('Missing RATIKKA QA runtime')
  const a=app,s=a.stage,c=s.city,g=a.game,route=g.route
  const first = route.first, last = Math.min(route.last, first + (distance || Infinity))
  if (!a.playing || g.mode !== 'drive' || !(last > first)) throw Error('Invalid departure')
  const frames:TraverseFrame[]=[],tasks:[number,number][]=[],hooks:string[]=[]
  const probes:{s:number;view:string;camera:number[];issues:string[];samples:[string,string,number,number][]}[]=[]
  const reads:{key:string;t:number;ms:number}[]=[],now=()=>performance.now()
  const collect = (list:readonly PerformanceEntry[]) => {
    for (const t of list) tasks.push([t.startTime,t.duration])
  }
  const observer = new PerformanceObserver(entries => collect(entries.getEntries()))
  observer.observe({type:'longtask'})
  const shaderCalls=new Set(['compileShader','linkProgram','createShaderModule','createRenderPipeline','createRenderPipelineAsync'])
  let row:TraverseFrame|null=null,start:number|undefined,prior:TraverseFrame|undefined,nextProbe=first
  function time(obj:unknown,key:string,label:string) {
    if(!record(obj))return
    const fn:unknown=obj[key]
    if(typeof fn!=='function')return
    hooks.push(label)
    obj[key]=function(this:unknown,...args:unknown[]) {
      if(!row)return Reflect.apply(fn,this,args)
      const r=row,t=now()
      let tileKey:string|undefined,old:number|undefined,level:number|undefined
      if(key==='make'){
        const tile=args[0]
        if(!record(tile)||typeof tile.key!=='string')throw Error('Missing QA tile key')
        tileKey=tile.key
        old=c.active.get(tileKey)?.level
        level=typeof args[1]==='number'?args[1]:undefined
      }
      try{return Reflect.apply(fn,this,args)}
      finally{
        const ms=now()-t
        r.ms[label]=(r.ms[label]||0)+ms
        if(tileKey!==undefined)r.tiles.push([tileKey,old??null,level,ms])
        if(key==='render')r.passes++
        if(shaderCalls.has(key))r.shaderOps++
      }
    }
  }
  if (typeof c.reader?.read === 'function') {
    const read = c.reader.read
    hooks.push('reader.read')
    c.reader.read = function(key:string) {
      const t = now(), result = read.call(this,key)
      const done = () => reads.push({key,t,ms:now()-t})
      result.then(done,done)
      return result
    }
  }
  const card=s.display.backend.gl??s.display.backend.device
  for (const key of ['getProgramInfoLog','getShaderInfoLog','getProgramParameter','createRenderPipeline','createRenderPipelineAsync'])
    time(card,key,key)
  for (const name of ['update','select','process','make','grow','customTile','evict','ensureZoo'])
    time(c,name,'city.'+name)
  const timed:[obj:unknown,name:string,key?:string][]=[
    [c.terrain,'terrain','create'],[c.buildings,'buildings','build'],[s,'stage','frame'],
    [s.sky,'reflect','reflect'],[s.sky,'sky'],[s.track,'track'],[s.life,'life'],[s.fleet,'fleet'],
    [s.display,'render','render'],[card,'compile','compileShader'],[card,'compile','createShaderModule'],[card,'link','linkProgram'],
    [a.hud,'hud'],[g,'advance','advance']
  ]
  for(const [obj,name,key='update'] of timed)time(obj,key,name)
  function inspect(r:TraverseFrame) {
    const issues = []
    for (const [key,entry] of c.active) {
      const field = entry.field
      if (c.ground.tiles.get(key) !== entry.tile) issues.push('ground:'+key)
      if (!field?.visible || field.parent !== s.layers.terrain ||
          !field.geometry?.attributes.position?.count || !field.material?.visible)
        issues.push('field:'+key)
    }
    const p = s.camera.position
    if (!s.layers.terrain.visible || !s.camera.matrixWorld.elements.every(Number.isFinite) ||
        !r.calls || !r.triangles) issues.push('stage')
    const samples:[string,string,number,number][]=[]
    for (const d of [0,40,120]) {
      const q = route.pose(Math.min(last,r.s+d))
      for (const offset of [0,-15,15]) {
        const x = q.x-offset*q.tz, z = q.z+offset*q.tx
        const k = cellKey(x,z), v = c.ground.surface(x,z,q.y)
        if (c.ground.keys.has(k) && !c.active.has(k)) issues.push('inactive:'+k)
        if (v.missing || !Number.isFinite(v.y)) issues.push('surface:'+k)
        samples.push([k,v.kind,v.y,q.y])
      }
    }
    probes.push({s:r.s,view:r.view,camera:p.toArray(),issues:[...new Set(issues)],samples})
  }
  // The actual Player.frame schedules its successor by looking up this.frame.
  function heapSize(){
    const memory:unknown=Reflect.get(performance,'memory')
    return record(memory)&&typeof memory.usedJSHeapSize==='number'?memory.usedJSHeapSize:undefined
  }
  const frame = a.frame
  const train = g.train
  train.step = () => {}
  return new Promise((resolve,reject) => {
    a.frame = function(stamp:number) {
      try {
        const t = now()
        if (prior) {
          prior.gap = t-prior.t
          prior.raf = stamp-prior.stamp
          if (prior.s >= last) {
            collect(observer.takeRecords())
            observer.disconnect()
            resolve({first,last,stops:route.stops.map(({name,s})=>[name,s]),hooks,frames,tasks,probes,reads,
              failed:[...c.failed],gl:s.gl.getError(),settings:a.settings,
              buffer:[s.gl.drawingBufferWidth,s.gl.drawingBufferHeight]})
            return
          }
        }
        start ??= t
        const target = Math.min(last,first+(t-start)*speed/1000)
        const view = views[Math.min(views.length-1,Math.floor((target-first)/(last-first)*views.length))]
        const cut = g.view !== view
        if (cut) {g.view = view; s.lens.reset()}
        train.s = target
        train.speed = speed
        row = {t,stamp,s:target,view,cut,ms:{},tiles:[],passes:0,shaderOps:0}
        const before = now()
        frame.call(a,stamp)
        row.main = now()-before
        if (!a.playing || g.train !== train || Math.abs(train.s-target)>.01 || s.gl.isContextLost())
          throw Error('Replay interrupted at '+target)
        const info = s.display.info
        Object.assign(row,{calls:info.render.drawCalls,triangles:info.render.triangles,
          geometries:info.memory.geometries,textures:info.memory.textures,programs:info.memory.programs,
          active:c.active.size,pending:c.pending?.size,queue:c.renderQueue?.length,
          heap:heapSize()})
        if (target>=nextProbe || target===last) {
          const check = now()
          inspect(row)
          row.probeMs = now()-check
          nextProbe = target+5
        }
        frames.push(row)
        prior = row
        row = null
      } catch (error) { reject(error) }
    }
  })
}
