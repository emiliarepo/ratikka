"""Find where every millisecond of a frame goes, in fixed scenes of the real game.

Run .venv/bin/python -m qa.frame_budget STAGE [scenes...] [--web WEB] [--phone] [--out FILE.json].
A frame is the whole page: the journey, the street, the picture and the HUD. The
page clock advances 1/60 s a frame, so two builds draw the same journey however
busy the computer is. Each scene is loaded once and gives:

  pace     frame gap, script and graphics time, and the slowest frames with what they built
  passes   draws, triangles, state changes and uploads for each picture drawn in a frame
  graphics graphics time of the frame with one part left out at a time (--graphics)
  script   CPU samples by system, as a share of the script and in milliseconds
  garbage  kilobytes made in a frame, by system and by function

Counts, shares and garbage hold on a busy computer. Times do not: use --against
OLD_WEB on a quiet one. It takes turns between both builds. "whole" is one frame
from its first line of script to its last pixel, "slow" the same for one in twenty.
"""
import argparse
import json
import statistics
from collections import defaultdict
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

SCENES = {
    'cab': dict(start=dict(mode='drive', key='12-0', s=700, time=16 * 3600, view='cab'), weather='clear', season='summer'),
    'rush': dict(start=dict(mode='drive', key='12-0', s=245, time=16 * 3600, view='exterior'), weather='clear', season='summer'),
    'rain': dict(start=dict(mode='drive', key='12-0', s=245, time=22.8 * 3600, view='exterior'), weather='rain', season='autumn'),
    'metro': dict(metro=dict(mode='drive', index=5, direction=1, line='M1', time=12 * 3600), weather='clear', season='summer'),
    'train': dict(start=dict(mode='drive', key='I-0', index=6, time=16 * 3600, view='cab'), weather='clear', season='summer'),
}

LOAD = """async ([v,phone,quality])=>{
  const a=window.player,s=a.stage
  a.frame=()=>{}
  Object.assign(a.settings,{quality:phone?0:Math.min(quality,2),ultra:!phone&&quality===3,season:v.season,weather:v.weather,resolution:1,live:false,
    shadows:true,optics:!phone,reflections:!phone,reduced:false,muted:true})
  s.resize()
  const until=async(test,what)=>{for(let i=0;i<3000;i++){if(test())return;await new Promise(requestAnimationFrame)}throw Error('No '+what)}
  if(v.metro){
    if(a.hasMetro)await a.connectMetro()
    a.subway.launch(v.metro)
    await until(()=>a.playing&&!a.loading&&a.metro,'Metro journey')
    const j=a.metro.journey,from=j.train.s
    if(j.train.doors===1)j.toggleDoors()
    for(let i=0;i<2000&&j.train.s-from<20;i++)j.advance(.1,{power:1})
  }else{
    await a.start(v.start)
    await until(()=>a.playing&&!a.loading,'journey')
  }
  let clock=1e7
  a.last=clock
  a.nextSave=Infinity
  const drive={power:.6,forward:1}
  a.input.sample=()=>drive
  window.stepFrame=()=>a.step(clock+=1000/60)
  // The street arrives in the background. The clock waits for it, so that all runs show the same moment.
  for(let i=0;i<60||i<900&&(s.city.pending.size||s.city.loadQueue.length||s.city.renderQueue.length);i++){
    await new Promise(requestAnimationFrame)
    a.step(clock)
  }
  for(let i=0;i<120;i++){
    await new Promise(requestAnimationFrame)
    stepFrame()
  }
}"""

PACE = """async count=>{
  const s=player.stage,gl=s.display.getContext(),{info}=s.display
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const tick=()=>new Promise(requestAnimationFrame),rows=[],queries=[]
  const facts=()=>[info.programs.length,info.memory.textures,info.memory.geometries,s.city.budget.tiles]
  let last=await tick()
  for(let i=0;i<count;i++){
    const before=facts(),q=ext&&gl.createQuery(),t=performance.now()
    if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
    stepFrame()
    if(q)gl.endQuery(ext.TIME_ELAPSED_EXT)
    const script=performance.now()-t,now=await tick()
    rows.push({script,gap:now-last,made:facts().map((n,j)=>n-before[j])})
    queries.push(q)
    last=now
  }
  for(let i=0;i<count;i++)if(queries[i]){
    for(let n=0;n<200&&!gl.getQueryParameter(queries[i],gl.QUERY_RESULT_AVAILABLE);n++)await tick()
    rows[i].gpu=gl.getQueryParameter(queries[i],gl.QUERY_RESULT)/1e6
  }
  const {geometries,textures}=info.memory
  return {rows,geometries,textures,heap:performance.memory.usedJSHeapSize/1e6,disjoint:!!ext&&gl.getParameter(ext.GPU_DISJOINT_EXT),
    size:[gl.drawingBufferWidth,gl.drawingBufferHeight],failed:s.city.failed.size,error:gl.getError()}
}"""

# Every pass has its own target. Three asks for it through the renderer, also for shadows.
PASSES = """async count=>{
  const s=player.stage,d=s.display,gl=d.getContext(),passes={}
  const size=[gl.drawingBufferWidth,gl.drawingBufferHeight]
  const name=t=>!t?'screen':t.texture.name||(t.samples?'city ':t.width===size[0]?'full ':'')+t.width+'x'+t.height
  let row
  const enter=t=>{
    const label=name(t)
    row=passes[label]??={draws:0,triangles:0,instanced:0,programs:0,uniforms:0,textures:0,arrays:0,states:0,uploads:0,uploaded:0}
  }
  const setTarget=d.setRenderTarget
  d.setRenderTarget=function(t,...rest){enter(t);return setTarget.call(this,t,...rest)}
  const undo=[()=>{d.setRenderTarget=setTarget}]
  const watch=(names,note)=>{
    for(const key of names){
      const own=gl[key]
      gl[key]=function(...args){note(args);return own.apply(gl,args)}
      undo.push(()=>{delete gl[key]})
    }
  }
  const drawn=(mode,n,times=1)=>{row.draws++;if(times>1)row.instanced++;if(mode===gl.TRIANGLES)row.triangles+=n/3*times}
  watch(['drawArrays'],([m,,n])=>drawn(m,n))
  watch(['drawElements'],([m,n])=>drawn(m,n))
  watch(['drawArraysInstanced'],([m,,n,c])=>drawn(m,n,c))
  watch(['drawElementsInstanced'],([m,n,,,c])=>drawn(m,n,c))
  const multi=gl.getExtension('WEBGL_multi_draw')
  if(multi){
    const own=multi.multiDrawElementsWEBGL
    multi.multiDrawElementsWEBGL=function(m,n,at,...rest){drawn(m,n.slice(at,at+rest[rest.length-1]).reduce((a,b)=>a+b,0));return own.call(multi,m,n,at,...rest)}
    undo.push(()=>{delete multi.multiDrawElementsWEBGL})
  }
  watch(['useProgram'],()=>row.programs++)
  watch(['bindTexture'],()=>row.textures++)
  watch(['bindVertexArray'],()=>row.arrays++)
  watch(['enable','disable','depthMask','depthFunc','blendFunc','blendFuncSeparate','cullFace','frontFace','polygonOffset'],()=>row.states++)
  watch(['uniform1f','uniform1i','uniform2f','uniform3f','uniform4f','uniform1fv','uniform1iv','uniform2fv','uniform3fv','uniform4fv','uniformMatrix3fv','uniformMatrix4fv'],()=>row.uniforms++)
  const bytes=a=>{const view=a.find(v=>ArrayBuffer.isView(v));if(!view)return 0
    const n=typeof a.at(-1)==='number'&&a.length>4?a.at(-1)*view.BYTES_PER_ELEMENT:0;return n||view.byteLength}
  watch(['bufferData','bufferSubData'],a=>{row.uploads++;row.uploaded+=bytes(a)})
  watch(['texImage2D','texSubImage2D','texSubImage3D'],a=>{row.uploads++;row.uploaded+=a.find(v=>ArrayBuffer.isView(v))?.byteLength??0})
  try{
    for(let i=0;i<count;i++){
      await new Promise(requestAnimationFrame)
      enter(null)
      stepFrame()
    }
  }finally{for(const back of undo)back()}
  for(const own of Object.values(passes))for(const key in own)own[key]/=count
  return passes
}"""

# Timers of single passes overlap on Apple chips. Leave one part out instead and
# time the whole frame. Others use the graphics card too, and they only ever add,
# so the lower quartile is closest to the truth.
WITHOUT = """async count=>{
  const s=player.stage,gl=s.display.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),{relief,layers}=s
  const time=async()=>{
    const queries=[],spent=[]
    for(let i=0;i<count+4;i++){
      await new Promise(requestAnimationFrame)
      const q=gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
      stepFrame()
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      if(i>3)queries.push(q)
    }
    for(const q of queries){
      while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await new Promise(requestAnimationFrame)
      spent.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
    }
    return spent.sort((a,b)=>a-b)[count>>2]
  }
  const out={everything:await time()}
  for(const cut of ['shadows','light','reflections']){
    relief.out.add(cut)
    out['without '+cut]=await time()
    relief.out.delete(cut)
  }
  for(const [name,layer] of Object.entries(layers)){
    const mask=[]
    layer.traverse(o=>{mask.push([o,o.layers.mask]);o.layers.mask=0})
    out['without '+name]=await time()
    for(const [o,m] of mask)o.layers.mask=m
  }
  out['everything again']=await time()
  for(const key in out)out[key]=+out[key].toFixed(2)
  return out
}"""

RUN = """async count=>{
  let spent=0
  for(let i=0;i<count;i++){
    await new Promise(requestAnimationFrame)
    const t=performance.now()
    stepFrame()
    spent+=performance.now()-t
  }
  return spent/count
}"""


FRAMES = ('stage:frame', 'main:step', 'main:frame', 'metro-world:render', 'metro/world:render', 'metro-client:frame', 'metro/index:frame', ':stationsNear',
          'nearby:draw', 'stage:drawSealed', ':(root)', ':stepFrame', 'browser:anonymous', 'stage:anonymous')


def where(frame):
    path = frame['url'].split('?')[0]
    path = path.split('/', 3)[3] if path.count('/') > 2 else path
    return f"{path.removesuffix('.js') or 'browser'}:{frame['functionName'] or 'anonymous'}"


# Frames back to back, each waited for. A display rate cannot hide a saving, and the graphics card cannot slow
# down between frames to save power. The lower quartile leaves out frames shared with other programs.
WHOLE = """async count=>{
  const s=player.stage,gl=s.display.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const whole=[],script=[],graphics=[],queries=[],pixel=new Uint8Array(4)
  await new Promise(requestAnimationFrame)
  for(let i=0;i<count;i++){
    const q=ext&&gl.createQuery(),t=performance.now()
    if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
    stepFrame()
    if(q)gl.endQuery(ext.TIME_ELAPSED_EXT)
    script.push(performance.now()-t)
    s.display.setRenderTarget(null)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    whole.push(performance.now()-t)
    if(q)queries.push(q)
  }
  for(const q of queries){
    for(let i=0;i<200&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++)await new Promise(requestAnimationFrame)
    graphics.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
    gl.deleteQuery(q)
  }
  const low=(a,share=.25)=>a.sort((x,y)=>x-y)[Math.floor(a.length*share)]??0
  return {whole:low(whole),slow:low(whole,.95),script:low(script),graphics:low(graphics)}
}"""


def split(nodes, weigh):
    """Share one tree of calls out over the systems that stage.frame and the page call."""
    systems, functions, pictures = defaultdict(float), defaultdict(float), defaultdict(float)

    def walk(node, system, passing, drawing):
        frame, name = node['callFrame'], where(node['callFrame'])
        in_three = 'three.' in frame['url']
        # The first call below a frame function names the system. A few closures only pass it on.
        if name.endswith(FRAMES):
            system, passing = name, True
        elif passing:
            system, passing = name, False
        if in_three and frame['functionName'] in ('renderObjects', 'projectObject', 'updateMatrixWorld', 'getProgram', 'sort'):
            drawing = frame['functionName']
        elif name.endswith((':updateMatrixWorld', 'nearby:update')):
            drawing = 'updateMatrixWorld'
        own = weigh(node)
        systems[system or 'other'] += own
        functions[name + (f":{frame['lineNumber'] + 1}" if name.endswith(':anonymous') else '')] += own
        if drawing:
            pictures[drawing] += own
        for child in node.get('children', []):
            walk(child, system, passing, drawing)
    for node in nodes:
        walk(node, None, True, None)
    return systems, functions, pictures


def profile(session, page, frames):
    session.send('Profiler.enable')
    session.send('Profiler.setSamplingInterval', {'interval': 200})
    session.send('Profiler.start')
    spent = page.evaluate(RUN, frames)
    data = session.send('Profiler.stop')['profile']
    nodes = {n['id']: n for n in data['nodes']}
    times = defaultdict(float)
    for node, dt in zip(data['samples'], data['timeDeltas']):
        times[node] += dt / 1000 / frames
    children = {c for n in nodes.values() for c in n.get('children', [])}
    for n in nodes.values():
        n['children'] = [nodes[c] for c in n.get('children', [])]
    roots = [n for i, n in nodes.items() if i not in children]
    parts = split(roots, lambda n: 0 if n['callFrame']['functionName'] in ('(idle)', '(root)', '(program)') else times[n['id']])
    return spent, *parts


def garbage(session, page, frames):
    session.send('HeapProfiler.enable')
    session.send('HeapProfiler.collectGarbage')
    session.send('HeapProfiler.startSampling', {'samplingInterval': 2048, 'includeObjectsCollectedByMajorGC': True, 'includeObjectsCollectedByMinorGC': True})
    page.evaluate(RUN, frames)
    head = session.send('HeapProfiler.stopSampling')['profile']['head']
    return split([head], lambda n: n['selfSize'] / 1024 / frames)


def top(parts, n):
    return {k: round(v, 3) for k, v in sorted(parts.items(), key=lambda i: -i[1])[:n]}


def middle(values):
    return round(statistics.median(values), 2)


def pace(data):
    rows, out = data.pop('rows'), {}
    for key in ('gap', 'script', 'gpu'):
        values = sorted(r[key] for r in rows if key in r)
        if values:
            out[key] = middle(values)
            out[key + '25'] = round(values[len(values) // 4], 2)
            out[key + '95'] = round(values[int(len(values) * .95)], 2)
            out[key + 'Max'] = round(values[-1], 2)
    worst = sorted(range(len(rows)), key=lambda i: -rows[i]['script'])[:6]
    out['slowest'] = [dict(frame=i, script=round(rows[i]['script'], 1), gap=round(rows[i]['gap'], 1),
                           made=dict(zip(('shaders', 'textures', 'shapes', 'tiles'), rows[i]['made']))) for i in worst]
    assert not data['failed'] and not data['error'], data
    return out | data


def opened(browser, url, phone, errors):
    shape = (dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True) if phone
             else dict(viewport=dict(width=1440, height=900), device_scale_factor=2))
    page = browser.new_page(**shape)
    page.set_default_timeout(180000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    expose_player(page)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    return page


def scene(browser, url, name, args):
    errors = []
    page = opened(browser, url, args.phone, errors)
    page.evaluate(LOAD, [SCENES[name], args.phone, args.quality])
    session = page.context.new_cdp_session(page)
    if args.phone:
        session.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    out = {'pace': pace(page.evaluate(PACE, args.frames))}
    out['passes'] = page.evaluate(PASSES, 60)
    if args.graphics:
        out['graphics'] = page.evaluate(WITHOUT, 40)
    spent, systems, functions, pictures = profile(session, page, 180)
    out['script'] = dict(ms=round(spent, 2), systems=top(systems, 40), functions=top(functions, 45), pictures=top(pictures, 9))
    systems, functions, _ = garbage(session, page, 180)
    out['garbage'] = dict(kb=round(sum(systems.values()), 1), systems=top(systems, 25), functions=top(functions, 40))
    page.close()
    assert not errors, errors[:5]
    return out


def duel(browser, urls, name, args):
    """Keep both builds open and let them take turns."""
    errors, pages, rows = [], {}, {k: [] for k in urls}
    for label, url in urls.items():
        page = pages[label] = opened(browser, url, args.phone, errors)
        page.evaluate(LOAD, [SCENES[name], args.phone, args.quality])
        if args.phone:
            page.context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate', {'rate': 4})
    for i in range(args.rounds):
        for label in list(urls)[::1 if i % 2 else -1]:
            pages[label].bring_to_front()
            rows[label].append(pages[label].evaluate(WHOLE, 40))
    for page in pages.values():
        page.close()
    assert not errors, errors[:5]
    for key in rows['old'][0]:
        old, new = ([r[key] for r in rows[k]] for k in ('old', 'new'))
        a, b = statistics.median(old), statistics.median(new)
        print(f"{name:6} {key:9} old {a:8.2f} ({min(old):.2f}–{max(old):.2f})  new {b:8.2f} ({min(new):.2f}–{max(new):.2f})  "
              f"{a / b if b else 0:.2f} times as fast", flush=True)
    return rows


def table(name, out):
    print(f'\n=== {name}\n', json.dumps(out['pace']))
    keys = ('draws', 'triangles', 'programs', 'uniforms', 'textures', 'arrays', 'states', 'uploads', 'uploaded')
    print(f"{'pass':26}", *(f'{k:>10}' for k in keys))
    for label, row in out['passes'].items():
        print(f'{label:26}', *(f'{row[k]:10.0f}' for k in keys))
    print(f"{'all':26}", *(f"{sum(r[k] for r in out['passes'].values()):10.0f}" for k in keys))
    if 'graphics' in out:
        print('graphics ms', json.dumps(out['graphics']))
    for part in ('script', 'garbage'):
        data = out[part]
        print(f"{part}: {data.get('ms') or data['kb']}", json.dumps(data.get('pictures', {})))
        for a, b in zip(list(data['systems'].items()), list(data['functions'].items())):
            print(f'  {a[1]:8.3f} {a[0]:62} {b[1]:8.3f} {b[0]}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('scenes', nargs='*', help=', '.join(SCENES))
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--against', type=Path, help='Older built web directory to take turns with')
    parser.add_argument('--rounds', type=int, default=6, help='Turns of 40 frames for each build with --against')
    parser.add_argument('--phone', action='store_true', help='Portrait touch page at quality 0 with the processor slowed four times')
    parser.add_argument('--quality', type=int, default=2)
    parser.add_argument('--frames', type=int, default=240)
    parser.add_argument('--graphics', action='store_true', help='Also time the graphics card with one part left out at a time')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    results = {}
    for name in args.scenes or SCENES:
        if args.against:
            with pinned_city(args.stage, args.against) as a, pinned_city(args.stage, args.web) as b, chromium() as browser:
                results[name] = duel(browser, {'old': a, 'new': b}, name, args)
        else:
            with pinned_city(args.stage, args.web) as url, chromium() as browser:
                results[name] = scene(browser, url, name, args)
            table(name, results[name])
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(results, indent=1, ensure_ascii=False))
