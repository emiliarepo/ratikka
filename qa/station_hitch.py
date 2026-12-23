"""Ride the Metro and the airport trains, and list the longest frame near each station.

Every frame is drawn as fast as the machine allows, with the game clock moved by hand. The work
that belongs to a station is split into building shapes, uploads, painting and shader compiles.
"""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import re

from qa.browser import ROOT, chromium
from qa.graphics import install
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

# Time the graphics calls that can stall, without counting a nested call twice.
OBSERVE = """
{
window.hitch={frame:{},depth:0,log:[]}
window.timed=(kind,call,name)=>{
  if(hitch.depth++)try{return call()}finally{hitch.depth--}
  const from=performance.now()
  try{return call()}finally{
    const ms=performance.now()-from
    hitch.depth--
    hitch.frame[kind]=(hitch.frame[kind]??0)+ms
    if(ms>(hitch.note??250))hitch.log.push([name??kind,Math.round(ms),Error().stack.split('\\n').slice(3,13).map(l=>l.trim().replace(/http.*?\\d\\//,'')).join(' < ')])
  }
}
const {GPUDevice:device,GPUQueue:queue,WebGL2RenderingContext:gl}=globalThis
for(const [kind,owner,names] of [
  ['upload',queue,['writeBuffer','writeTexture','copyExternalImageToTexture']],
  ['upload',device,['createTexture','createBuffer']],
  ['shader',device,['createShaderModule','createRenderPipeline','createRenderPipelineAsync']],
  ['upload',gl,['bufferData','bufferSubData','texImage2D','texSubImage2D','texStorage2D','generateMipmap']],
  ['shader',gl,['compileShader','linkProgram','getProgramParameter','getProgramInfoLog','getShaderInfoLog','getShaderParameter','getActiveUniform','getActiveAttrib','getUniformLocation']],
])for(const name of owner?names:[]){
  const own=owner.prototype[name]
  owner.prototype[name]=function(...args){return timed(kind,()=>own.apply(this,args),name)}
}
// Builds report their own name, so a frame can say which rooms it paid for.
window.built=(name,call)=>{
  if(hitch.depth)return call()
  const other=()=>['upload','shader','paint'].reduce((sum,k)=>sum+(hitch.frame[k]??0),0)
  const from=performance.now(),before=other(),start=window.pause
  try{return call()}finally{
    const ms=performance.now()-from-other()+before
    hitch.longest=Math.max(hitch.longest??0,ms)
    hitch.frame.geometry=(hitch.frame.geometry??0)+ms
    if(ms>3||name!=='step')(hitch.frame.rooms??=[]).push(name+' '+ms.toFixed(1))
    if(ms>8||ms>hitch.note/2)hitch.log.push([name,Math.round(ms),start??'',window.pause??''])
  }
}
}
"""

# Regular expressions over the compiled client, so an older build can be measured too.
HOOKS = {
    '**/core/works.js*': [
        (r'const step = job\.steps\.next\(\);', "const step = built('step', () => job.steps.next());"),
        (r'\n    finish\(\) \{\n        if \(this\.ready\)',
         "\n    finish() { return built('whole ' + this.group.name, () => this.finishNow()); }\n    finishNow() {\n        if (this.ready)"),
        (r'this\.built\?\.dispose\(\);', "if (this.built) built('free ' + this.group.name, () => this.built.dispose());"),
    ],
    '**/stations/parts/platforms/index.js*': [
        (r'live = draw\(fixtures\);', "live = built('platform ' + station.fi, () => draw(fixtures));"),
        (r'live\?\.dispose\(\);', "built('free ' + station.fi, () => live?.dispose());"),
    ],
    '**/stations/parts/access/street-portal.js*': [
        (r'live = build\(group\);', "live = built('room ' + [x, z].map(Math.round), () => build(group));"),
        (r'live\?\.dispose\(\);', "built('free room ' + [x, z].map(Math.round), () => live?.dispose());"),
    ],
    '**/stations/rail/index.js*': [
        (r'const step = (\(site\.job \?\?= buildStation\(.*?\)\)\.next\(\));', "const step = built('train step', () => (site.job ??= buildStation(site.data, mat, lit, sky)).next());"),
        (r'site.live = buildStation\(site\.data, mat, sky\)', "site.live = built('train station ' + [site.x0, site.z0].map(Math.round), () => buildStation(site.data, mat, sky))"),
    ],
    '**/life/metro-crowd/index.js*': [
        (r'platforms\.push\(\.\.\.populate\(station, \[\.\.\.obstacles, \.\.\.fixtures\]\)\);',
         "platforms.push(...built('people ' + station.fi, () => populate(station, [...obstacles, ...fixtures])));"),
    ],
    '**/render/drawn.js*': [
        (r'complete\(rest\);', "timed('paint', () => complete(rest));"),
        (r'return canvas;\n( +)paint\(\);', "return canvas;\n timed('paint', paint);"),
    ],
}

# Draw frames without waiting for the screen, but let the graphics chip finish each one. Otherwise the next
# call that needs an answer waits for a queue that no player has.
LOOP = """
window.rideFrames=async (step,station,limit)=>{
  const {gl,display}=player.stage,rows=[],link=new MessageChannel(),wall=performance.now()
  const pause=()=>new Promise(done=>{link.port1.onmessage=done;link.port2.postMessage(0)})
  hitch.log.length=0
  while(performance.now()-wall<limit*1000){
    hitch.frame={}
    const from=performance.now()
    if(step()===false)break
    const total=performance.now()-from,{geometry=0,upload=0,shader=0,paint=0,rooms}=hitch.frame
    rows.push({station:station(),total,geometry,upload,shader,paint,rooms})
    await graphics.done(display)
    do await pause()
    while(player.loading&&!player.held)
  }
  return {rows,slow:hitch.log.splice(0),error:gl.getError(),failed:player.stage.city.failed.size}
}
"""

RIDE = """async ({line,direction,index,rate,dt,limit})=>{
  const a=player,j=a.subway.cityJourney
  a.subway.launch({mode:'ride',direction,index,time:36000,line})
  while(a.loading||!j.train)await new Promise(done=>setTimeout(done,20))
  // Hold the game's own frames, and hurry through dwells and the bore between stations.
  let still=false
  const own=a.frame
  a.frame=()=>{}
  const result=await rideFrames(()=>{
    if(!j.train||j.walking)return false
    j.rate=rate
    const t=j.train,quiet=t.stop!==undefined&&still||(j.route.stops[t.next]?.s??Infinity)-t.s>850
    a.subway.frame(performance.now(),quiet?.3:dt,{})
    still=j.train?.stop!==undefined
  },()=>j.route.stations[j.train?.stop??j.train?.next??j.index()]?.fi,limit)
  a.frame=own
  return {...result,done:!j.train||j.walking,at:j.station.fi}
}"""

TRAIN = """async ({line,direction,index,rate,dt,limit})=>{
  const a=player,g=a.game,s=a.stage,key=line+'-'+direction
  const first=g.table.next(key,0,36000)[0].run,stops=g.routes?.[key].stops
  const from=index||stops.findIndex(v=>/Aviapolis|Lentoasema/.test(v.name))-1
  await a.start({key,mode:'ride',index:from,time:first.depart?.[from]??36000})
  const own=a.frame
  a.frame=()=>{}
  let end=0
  const next=()=>stops.findIndex(v=>v.s>g.train.s-60)
  const result=await rideFrames(()=>{
    if(next()>from+4||next()<0)return false
    g.rate=rate
    s.frame(dt,{})
  },()=>stops[Math.max(0,next())]?.name,limit)
  a.frame=own
  return {...result,at:g.train.s}
}"""


WALK = """async ({name,dt,limit})=>{
  const a=player,s=a.stage,b=a.subway,j=b.cityJourney,portals=s.streetAccess.portals
  const st=s.metro.stations.find(v=>v.fi===name),d=portals.doors.find(d=>d.station===st?.id&&portals.canEnter(d.entrance))
  if(!d)throw Error('No street door at '+name)
  const {point:[x,y,z],outward:t}=d.threshold
  const at=(k,r=0)=>[x+k*Math.sin(t)+r*Math.cos(t),y,z-k*Math.cos(t)+r*Math.sin(t)]
  a.loading=true
  await s.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})
  const from=at(150)
  a.game.startOnFoot(36000,{x:from[0],y,z:from[2],bearing:t+Math.PI,pitch:0})
  a.playing=true
  a.loading=false
  const own=a.frame
  a.frame=()=>{}
  const middle=[0,1,2].map(i=>st.platform.reduce((sum,v)=>sum+v[i],0)/st.platform.length)
  // Run to the door, cross it, then go down to the platform as fast as a hurried rider.
  let k=150,step=0,part='street',hall,refused=0
  const result=await rideFrames(()=>{
    if(!b.world){
      k-=6*dt
      if(k>.3){
        const [u,,w]=at(k)
        Object.assign(a.game.walker,{x:u,z:w})
        s.frame(dt,{})
        return
      }
      part='door'
      const r=[0,.15,-.15,.35,-.35,.55,-.55,.8,-.8,1,-1,1.3,-1.3][refused++]
      if(r===undefined)throw Error('The door did not open')
      const out=at(.08,r),[u,,w]=at(-.08,r)
      Object.assign(a.game.walker,{x:u,y,z:w})
      b.streetApproach=out
      b.surface()
      if(!b.world)return
      hall=[j.person.x,j.person.y,j.person.z]
      b.frame(performance.now(),dt,{})
      return
    }
    part='down'
    step=Math.min(1,step+dt/20)
    const [u,v,w]=hall.map((h,i)=>h+(middle[i]-h)*step)
    Object.assign(j.person,{x:u,y:v,z:w})
    b.frame(performance.now(),dt,{})
    if(step===1)return false
  },()=>name+' '+part,limit)
  a.frame=own
  return {...result,at:j.station.fi}
}"""


def hooked(page, trace=False):

    def change(edits):
        def handle(route):
            response = route.fetch()
            body = response.text()
            if trace:
                name = route.request.url.split('/', 3)[3].split('?')[0]
                body = '\n'.join(re.sub(r'\byield;', f"yield void (window.pause='{name}:{i}');", line)
                                 for i, line in enumerate(body.split('\n'), 1))
            for pattern, text in edits:
                body = re.sub(pattern, lambda _: text, body)
            route.fulfill(response=response, body=body)
        return handle
    if trace:
        page.route(re.compile(r'/(metro|rata|view)/.*\.js'), change([]))
    for glob, edits in HOOKS.items():
        page.route(glob, change(edits))


def open_city(browser, url, slow, trace=False):
    phone = slow > 1
    page = browser.new_page(viewport={'width': 844, 'height': 390} if phone else {'width': 720, 'height': 450},
                            has_touch=phone, is_mobile=phone)
    page.set_default_timeout(240000)
    page.add_init_script(OBSERVE + LOOP)
    hooked(page, trace)
    expose_player(page)
    install(page)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    page.locator('#load').wait_for(state='hidden')
    if slow > 1:
        page.context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate', {'rate': slow})
    return page


def table(rows):
    """Per station, the longest frame its own work caused and the most each kind of work took in one frame."""
    best = {}
    for row in rows:
        own = row['geometry'] + row['upload'] + row['shader'] + row['paint']
        kept = best.setdefault(row['station'], dict(total=0, own=0, geometry=0, upload=0, shader=0, paint=0, rooms=[]))
        if own > kept['own']:
            kept.update(own=own, total=row['total'])
        if row['geometry'] > kept['geometry']:
            kept['rooms'] = row['rooms']
        for kind in ('geometry', 'upload', 'shader', 'paint'):
            kept[kind] = max(kept[kind], row[kind])
    return best


def show(title, best):
    print(f'\n{title}  (load {os.getloadavg()[0]:.0f})')
    print(f"{'Station':<24}{'frame':>8}{'station':>8}{'shapes':>8}{'upload':>8}{'shader':>8}{'paint':>8}")
    for name, r in best.items():
        print(f"{str(name):<24}" + ''.join(f'{r[k]:8.1f}' for k in ('total', 'own', 'geometry', 'upload', 'shader', 'paint')),
              '', '; '.join(r['rooms'] or [])[:110])


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--line', default='M1')
    parser.add_argument('--walk', help='Walk in from the street at this station instead, by its Finnish name')
    parser.add_argument('--direction', type=int, default=0)
    parser.add_argument('--index', type=int, default=0, help='First stop')
    parser.add_argument('--rate', type=float, default=8)
    parser.add_argument('--step', type=float, default=1 / 30)
    parser.add_argument('--slow', type=float, default=1, help='Slow the CPU this many times and emulate touch')
    parser.add_argument('--limit', type=float, default=100, help='Seconds before the ride is cut short')
    parser.add_argument('--note', type=float, default=250, help='Say where a graphics call that takes this many milliseconds comes from')
    parser.add_argument('--trace', action='store_true', help='Name the two pauses around a long step')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        page = open_city(browser, url, args.slow, args.trace)
        page.evaluate('ms=>{hitch.note=ms}', args.note)
        if args.walk:
            ride = page.evaluate(WALK, dict(name=args.walk, dt=args.step, limit=args.limit))
        else:
            ride = page.evaluate(RIDE if args.line.startswith('M') else TRAIN,
                                 dict(line=args.line, direction=args.direction, index=args.index, rate=args.rate, dt=args.step, limit=args.limit))
        for line in ride.pop('slow'):
            print(*line)
        print({k: v for k, v in ride.items() if k != 'rows'}, len(ride['rows']), 'frames')
        show(f'Walking in, CPU slowed {args.slow:g}x' if args.walk else f'{args.line} direction {args.direction}, {args.rate:g}x time, CPU slowed {args.slow:g}x', table(ride['rows']))
        if args.out:
            args.out.write_text(json.dumps(ride))
