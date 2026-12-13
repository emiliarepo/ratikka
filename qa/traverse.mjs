// Evaluated as an async function by Playwright in the live ?qa page.
async ({speed, views, distance}) => {
  const {cellKey} = await import('/core/spatial.js')
  const a = window.ratikka, s = a.stage, c = s.city, g = a.game, route = g.route
  const first = route.first, last = Math.min(route.last, first + (distance || Infinity))
  if (!a.playing || g.mode !== 'drive' || !(last > first)) throw Error('Invalid departure')
  const frames = [], tasks = [], probes = [], reads = [], hooks = [], now = () => performance.now()
  const collect = list => {
    for (const t of list) tasks.push([t.startTime,t.duration])
  }
  const observer = new PerformanceObserver(entries => collect(entries.getEntries()))
  observer.observe({type:'longtask'})
  let row, start, prior, nextProbe = first
  function time(obj, key, label) {
    const fn = obj?.[key]
    if (typeof fn !== 'function') return
    hooks.push(label)
    obj[key] = function(...args) {
      if (!row) return fn.apply(this,args)
      const r = row, t = now()
      const old = key === 'make' ? c.active.get(args[0].key)?.level : undefined
      try { return fn.apply(this,args) }
      finally {
        const ms = now()-t
        r.ms[label] = (r.ms[label] || 0)+ms
        if (key === 'make') r.tiles.push([args[0].key,old ?? null,args[1],ms])
        if (key === 'render') r.passes++
        if (key === 'compileShader' || key === 'linkProgram') r.shaderOps++
      }
    }
  }
  if (typeof c.reader?.read === 'function') {
    const read = c.reader.read
    hooks.push('reader.read')
    c.reader.read = function(key) {
      const t = now(), result = read.call(this,key)
      const done = () => reads.push({key,t,ms:now()-t})
      result.then(done,done)
      return result
    }
  }
  for (const key of ['getProgramInfoLog','getShaderInfoLog','getProgramParameter'])
    time(s.gl,key,key)
  for (const name of ['update','select','process','make','grow','customTile','evict','ensureZoo'])
    time(c,name,'city.'+name)
  for (const [obj,name,key='update'] of [
    [c.terrain,'terrain','create'],[c.buildings,'buildings','build'],[s,'stage','frame'],
    [s.sky,'reflect','reflect'],[s.sky,'sky'],[s.track,'track'],[s.life,'life'],[s.fleet,'fleet'],
    [s.display,'render','render'],[s.gl,'compile','compileShader'],[s.gl,'link','linkProgram'],
    [a.hud,'hud'],[g,'advance','advance']
  ]) time(obj,key,name)
  function inspect(r) {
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
    const samples = []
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
  const frame = a.frame
  const train = g.train
  train.step = () => {}
  return new Promise((resolve,reject) => {
    a.frame = function(stamp) {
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
        Object.assign(row,{calls:info.render.calls,triangles:info.render.triangles,
          geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs?.length,
          active:c.active.size,pending:c.pending?.size,queue:c.renderQueue?.length,
          heap:performance.memory?.usedJSHeapSize})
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
