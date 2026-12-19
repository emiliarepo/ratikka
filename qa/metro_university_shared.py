"""Walk the private, single University station component with ordinary game input."""
from argparse import ArgumentParser
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import COMBINED_QUERY, EXTENDED_QUERY, JOINED_QUERY, FENNIA_QUERY, verify_combined_registry, watch_exit, require_packaged_revision
from metro_street_threshold import INSTALL,route_walk,phase_receipt,require_world_phases
from metro_native_stage_witness import WORLD_DRAW, native_checkpoint, require_native_stage

parser=ArgumentParser(description=__doc__)
parser.add_argument('--fennia-joined',action='store_true',help='Mount the exact 36-door joined pilot including Fennia and Kamppi')
parser.add_argument('--joined-pilots',action='store_true',help='Test the complete combined set, including University D and E')
parser.add_argument('--extended-pilots',action='store_true',help='Mount the exact 25-door combined pilot, including University F')
parser.add_argument('--combined',action='store_true',help='Mount and verify the combined private pilot registry')
parser.add_argument('base')
parser.add_argument('--route',choices=['a-b','a-a','b-a','f-b','b-f','f-a','a-f','d-b','d-a','b-d','a-d','d-f','f-d','d-d','e-a','e-b','a-e','b-e','e-d','d-e','e-f','f-e','e-e','c-g','g-c','c-c','g-g','f-f'],default='a-b')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--quality',type=int,default=0)
parser.add_argument('--all-verified',action='store_true',help='Mount A/B/D/E/F simultaneously during this exact-archive probe')
parser.add_argument('--e-upper-check',action='store_true',help='Verify the E upper two flights and the street opening in both directions')
parser.add_argument('--d-upper-check',action='store_true',help='Verify the D pavilion, rock throat and street sightline without a second bank walk')
parser.add_argument('--fennia-sill-check',action='store_true',help='Walk one exact Fennia onset in both directions and capture its real street view')
parser.add_argument('--cgf-native-depth',action='store_true',help='Qualify C/G/F shared renderer on the pinned five-door archive')
parser.add_argument('--cgf-stair-fit-check',action='store_true',help='Repeat only the exact C stair screenshots in both directions')
parser.add_argument('--cgf-mouth-only',action='store_true',help='Qualify just the actual public threshold both ways')
parser.add_argument('--out',type=Path,default=Path('.local/university-shared'))
args=parser.parse_args()
if args.cgf_native_depth and (args.quality<1 or args.combined or args.extended_pilots or args.joined_pilots or args.fennia_joined or args.all_verified or any(d in args.route for d in 'de')):
    parser.error('Native C/G/F is the exact High archive with only A, B, C, F and G.')
if args.cgf_stair_fit_check and (not args.cgf_native_depth or args.route!='c-c'):
    parser.error('Use --cgf-native-depth --route c-c for the exact C stair review.')
if args.cgf_mouth_only and (not args.cgf_native_depth or args.route not in ('c-c','g-g','f-f')):
    parser.error('Use --cgf-native-depth and one exact same-door C, G or F control.')
if urlparse(args.base).hostname not in ('localhost','127.0.0.1','::1'):
    parser.error('Private exact-pack checkout only.')
args.out.mkdir(parents=True,exist_ok=True)
first,last=args.route.split('-')
doors={'a':'n4435014124','b':'n2246154380','f':'n3083184147','d':'n189427137','e':'n1110723793','c':'n176233847','g':'n317565814'}
vuori = args.cgf_native_depth or args.fennia_joined or args.joined_pilots or args.extended_pilots or args.all_verified or 'f' in [first,last]
if args.combined and vuori and not (args.extended_pilots or args.joined_pilots or args.fennia_joined):
    parser.error('Use --extended-pilots for F in the combined archive.')
opintoputki = args.fennia_joined or args.joined_pilots or args.all_verified or 'd' in [first,last]
if opintoputki and (args.combined or args.extended_pilots) and not (args.joined_pilots or args.fennia_joined):
    parser.error('Use --joined-pilots for D in a combined archive.')
east = args.fennia_joined or args.joined_pilots or args.all_verified or 'e' in [first,last]
if east and (args.combined or args.extended_pilots) and not (args.joined_pilots or args.fennia_joined):
    parser.error('Use --joined-pilots for E in a combined archive.')
fennia = args.cgf_native_depth or args.fennia_joined or 'c' in [first,last] or 'g' in [first,last]
if fennia and (args.combined or args.extended_pilots or args.joined_pilots) and not args.fennia_joined:
    parser.error('Use --fennia-joined for C/G in a combined archive.')
if args.d_upper_check and args.route!='d-d':
    parser.error('--d-upper-check requires --route d-d')
if args.e_upper_check and args.route!='e-e':
    parser.error('--e-upper-check requires --route e-e')
if args.fennia_sill_check and args.route not in ['c-c','g-g']:
    parser.error('--fennia-sill-check requires --route c-c or g-g')
with chromium() as c:
    page=c.new_page(viewport=dict(width=args.width,height=844 if args.width<500 else 820))
    page.set_default_timeout(50000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'street shell' in m.text.lower() else None)
    local='/?qa&university-street&university-kaisa'+('&university-vuori' if vuori else '')+('&university-opintoputki' if opintoputki else '')+('&university-kaisaniemenkatu-east' if east else '')+('&university-fennia' if fennia else '')
    flags=FENNIA_QUERY if args.fennia_joined else JOINED_QUERY if args.joined_pilots else EXTENDED_QUERY if args.extended_pilots else COMBINED_QUERY if args.combined else local
    page.goto(args.base.rstrip('/')+flags+('&university-cgf-native-depth' if args.cgf_native_depth else ''),wait_until='domcontentloaded')
    require_packaged_revision(page)
    ready(page)
    page.wait_for_function('ratikka.subway?.data.stations.length===16')
    if args.combined or args.extended_pilots or args.joined_pilots or args.fennia_joined:
        verify_combined_registry(page,args.extended_pilots,args.joined_pilots,fennia=args.fennia_joined)
    ownership=page.evaluate("""()=>{
      const r=ratikka.stage.streetAccess.portals,d=r.atStation('1000104'),one=r.componentsAt('1000104')
      return {labels:d.map(x=>x.label).sort(),components:one.length,sameGroup:d.every(q=>q.group===d[0].group),
        sameContact:d.every(q=>q.contact===d[0].contact),owners:d.map(x=>r.ownsArtwork('1000104',x.entrance))}
    }""")
    expected=['A','B']+(['D'] if opintoputki else [])+(['E'] if east else [])+(['F'] if vuori else [])+(['C','G'] if fennia else [])
    expected.sort()
    assert ownership==dict(labels=expected,components=1,sameGroup=True,sameContact=True,owners=[True]*len(expected)),ownership
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(doors[first])
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    print('start',page.evaluate(INSTALL,doors[first]),'ownership',ownership,flush=True)
    street_world=phase_receipt(page)
    if args.cgf_native_depth:
        page.evaluate(WORLD_DRAW,dict(station='1000104',level=-22,lowHall=-.36,
            host='University native city depth: original split island and live Metro actors'))
        page.evaluate("""()=>{
          const a=ratikka,s=a.stage,d=s.display,render=d.render
          const sea=s.scene.getObjectByName('Itämeri'),p=s.universityDepthOwner
          const actors=[s.fleet.group,s.life.group,s.signals.group]
          if(!p||p.group.parent!==s.scene||!sea.material.fragmentShader.includes(p.seaCut()))throw Error('Missing exact University water mask')
          const stats={mirror:0,mirrorRestored:0,wrongReflector:0,eligibleFrames:0,maskLinked:false},seen=new Set()
          let needsRestore=false
          d.render=function(scene,camera){
            const gl=d.getContext(),reflection=s.sky.u.reflection.value,target=d.getRenderTarget()
            if(a.playing&&!a.loading&&camera.isPerspectiveCamera&&scene===s.scene){
              if(camera!==s.camera){
                stats.mirror++
                if(target?.texture!==reflection||sea.visible||camera.position.y>=.20)stats.wrongReflector++
                needsRestore=true
              }else{
                if(s.sky.u.showMirror.value>.5)stats.eligibleFrames++
                if(needsRestore){
                  if(target?.depthTexture&&sea.visible&&actors.every(o=>o.visible))stats.mirrorRestored++
                  needsRestore=false
                }
              }
            }
            const result=render.call(this,scene,camera)
            const program=d.properties.get(sea.material)?.currentProgram?.program
            if(program&&!seen.has(program)){seen.add(program);stats.maskLinked=gl.getProgramParameter(program,gl.LINK_STATUS)}
            return result
          }
          window.universityRenderQA=()=>({...stats,unfinishedReflection:needsRestore})
        }""")
    page.evaluate("""([first,last])=>{
      const {stage}=ratikka, old=stage.display.clearDepth
      const end=stage.streetAccess.portals.atStation('1000104').find(door=>door.entrance===last)
      const {point:[a,b,c],halfWidth,outward}=end.threshold
      const root={endDepthClears:0,loadingFrames:0}
      window.universityQA=root
      function observe(){
        if(streetQA.snapshot().loading)root.loadingFrames++
        requestAnimationFrame(observe)
      }
      requestAnimationFrame(observe)
      if(first===last)return
      stage.display.clearDepth=function(...args){
        const {pose:p,loading,play}=streetQA.snapshot()
        if(p&&play&&!loading&&!this.getRenderTarget()){
          const x=p.x-a,z=p.z-c,s=Math.sin(outward),n=Math.cos(outward)
          if(Math.abs(x*s-z*n)<4.6&&Math.abs(x*n+z*s)<halfWidth&&Math.abs(p.y-b)<1.2)root.endDepthClears++
        }
        return old.apply(this,args)
      }
    }""",[doors[first],doors[last]])
    page.locator('#world').focus()
    def shot(name):
        page.screenshot(path=args.out/f'{args.route}-{args.width}-q{args.quality}-{name}.png')
        if args.cgf_stair_fit_check and name=='c-escalator-mid':
            hits=page.evaluate("""async ()=>{
              const {Raycaster,Vector2}=await import('three'),s=ratikka.stage
              const shell=s.scene.getObjectByName('talot 0_-2'),room=s.universityDepthOwner.group
              if(!shell||!room||!s.camera.isPerspectiveCamera)throw Error('Missing original camera or audited C drawable')
              const terrain=s.scene.getObjectByName('maa 0_-1'),neighbor=s.scene.getObjectByName('maa 0_-2')
              const gl=s.display.getContext(),program=s.display.properties.get(terrain?.material)?.currentProgram?.program
              const terrainScope={local:terrain?.material.customProgramCacheKey().includes('uniSkirtN'),
                linked:!!program&&gl.getProgramParameter(program,gl.LINK_STATUS),
                neighbor:neighbor?.material.customProgramCacheKey().includes('uniSkirtN')}
              const record=r=>r&&{at:r.point.toArray(),dist:r.distance,face:r.faceIndex,name:r.object.name}
              return {eye:s.camera.position.toArray(),rotation:s.camera.rotation.toArray(),terrainScope,rows:[[360,550],[660,570],[920,570],[660,660],[810,492]].map(([x,y])=>{
                const cast=new Raycaster();cast.far=25;cast.setFromCamera(new Vector2(2*x/1320-1,1-2*y/820),s.camera)
                return {x,y,shell:record(cast.intersectObject(shell,true)[0]),room:record(cast.intersectObject(room,true)[0])}
              })}
            }""")
            print('matched-stair-rays',json.dumps(hits),flush=True)
            assert hits['terrainScope']==dict(local=True,linked=True,neighbor=False),hits
            assert all(r.get('room') and (not r.get('shell') or r['shell']['dist']>2.7 or r['room']['dist']<r['shell']['dist']) for r in hits['rows']),hits
    shot('outside')
    data=page.evaluate("""async ()=>{
      const {universityAWalk:a,universityBWalk:b,universityFWalk:f,universityDWalk:d,universityEWalk:e,universityCWalk:c,universityGWalk:g}=await import('/metro/central/university-public-geometry.js')
      const {opintoputkiPoint}=await import('/metro/central/university-opintoputki.js')
      const route=(id,path,labels)=>{
        return path.slice(1).map((point,i)=>({
          name:id+'-'+labels[i],point,
          radius:i<4?.16:.19,heightTolerance:id==='a'?i===4?.28:.16:id==='f'?.25:.22,
          capture:[0,2,3,5,7].includes(i),steerEvery:3.8,
        }))
      }
      const aLabels=['door','inside','intermediate','comb','short-middle','short-foot','lower-junction','hall-south','hall-bend','hall-retail','hall-mid','bank-approach','bank-head','bank-foot','island']
      const bLabels=['door','vestibule','turn','lift-corridor','return','stair-head','stair-middle','stair-foot',
        'landing','bend','hall-toe','retail','bank-turn','bank-approach','bank-head','bank-foot','island']
      const midway=(id,path)=>{
        const p=path.at(-3),q=path.at(-2)
        return {name:id+'-main-bank',point:p.map((x,i)=>(x+q[i])/2),radius:.2,heightTolerance:.3,capture:true,steerEvery:3.8}
      }
      const fLabels=['door','inside','pavilion-middle','intermediate','west-return','short-middle','short-foot','lower-junction','hall-south','hall-bend','hall-retail','hall-mid','bank-approach','bank-head','bank-foot','island']
      const dLabels=['door','glaze-head','glaze-mid','glaze-end','stone-bend','tunnel-south','tunnel-middle','tunnel-north','tunnel-turn',
        'first-dogleg','tunnel-last','last-dogleg','joint-approach','lower-junction','hall-south','hall-bend','hall-retail','hall-mid','bank-approach','bank-head','bank-foot','island']
      const eLabels=['door','stair-head','first-flight','middle-landing','second-flight','lower-return','east-corridor',
        'east-fork','b-return','opening','old-hall','old-hall-bend','retail','bank-turn','bank-approach','bank-head','bank-foot','island']
      const cLabels=['door','vestibule','escalator-head','escalator-mid','escalator-foot','court-junction',
        'food-court','underpass-head','underpass-mid','hall-seam','hall-mid','metro-hall-bend','bank-approach','bank-head','bank-foot','island']
      const gLabels=['door','vestibule','arcade-head','atrium-edge','western-gallery','cinema-junction','gallery-east',
        'food-court-west','court-junction','food-court','underpass-head','underpass-mid','hall-seam','hall-mid',
        'metro-hall-bend','bank-approach','bank-head','bank-foot','island']
      const cWalk=route('c',c,cLabels),gWalk=route('g',g,gLabels)
      cWalk.splice(cWalk.length-2,0,midway('c',c));gWalk.splice(gWalk.length-2,0,midway('g',g))
      for(const m of [...cWalk,...gWalk])if(m.name.includes('escalator')||m.name.includes('court')||m.name.includes('underpass'))Object.assign(m,{capture:true,steerEvery:3.1})
      const u=route('e',e,eLabels)
      for(const m of u)if(m.name.includes('flight')||m.name.includes('opening')||m.name.includes('fork'))Object.assign(m,{capture:true,steerEvery:2.8})
      u.splice(u.length-2,0,midway('e',e))
      const v=route('d',d,dLabels)
      for(const m of v)if(m.name.includes('glaze')||m.name.includes('tunnel')||m.name.includes('dogleg'))Object.assign(m,{capture:true,steerEvery:3.1})
      v.splice(v.length-2,0,midway('d',d))
      const x=route('a',a,aLabels),y=route('b',b,bLabels),z=route('f',f,fLabels)
      x.splice(x.length-2,0,midway('a',a));y.splice(y.length-2,0,midway('b',b));z.splice(z.length-2,0,midway('f',f))
      // Cross the plane as part of movement, not by stopping on the sill.
      const portals=ratikka.stage.streetAccess.portals.atStation('1000104')
      const rect=(label,d)=>{
        const {point:[x,y,z],outward}=portals.find(p=>p.label===label).threshold
        return [x+Math.sin(outward)*d,y,z-Math.cos(outward)*d]
      }
      x[0].point=rect('A',-.38);y[0].point=rect('B',-.33)
      if(portals.some(p=>p.label==='F'))z[0].point=rect('F',-.38)
      if(portals.some(p=>p.label==='D'))v[0].point=rect('D',-.38)
      if(portals.some(p=>p.label==='E'))u[0].point=rect('E',-.38)
      if(portals.some(p=>p.label==='C'))cWalk[0].point=rect('C',-.39)
      if(portals.some(p=>p.label==='G'))gWalk[0].point=rect('G',-.39)
      const out=(id,p)=>({name:id+'-street',point:p[0],radius:.25,heightTolerance:.18,capture:true})
      return {a:x,b:y,f:z,d:v,e:u,c:cWalk,g:gWalk,afterGlaze:{name:'d-after-glaze',point:opintoputkiPoint(33.57),radius:.2,heightTolerance:.2,capture:true},street:{a:out('a',a),b:out('b',b),f:out('f',f),d:out('d',d),e:out('e',e),c:out('c',c),g:out('g',g)}}
    }""")
    try:
        if args.fennia_sill_check or args.cgf_mouth_only or args.cgf_stair_fit_check:
            approach=data[first][:5 if args.cgf_stair_fit_check else 3 if first in ('c','f') else 4]
            traversed=route_walk(page,approach,shot)
            at=page.evaluate('streetQA.snapshot()')
            assert at['station']=='1000104' and at['metro']
            outward=approach[-2::-1]
        elif args.d_upper_check:
            approach=data['d'][:5]
            traversed=route_walk(page,approach+[data['afterGlaze']],shot)
            at=page.evaluate('streetQA.snapshot()')
            assert at['station']=='1000104' and 2<at['pose']['y']<3.4
            outward=approach[::-1]
        elif args.e_upper_check:
            approach=data['e'][:6]
            traversed=route_walk(page,approach,shot)
            at=page.evaluate('streetQA.snapshot()')
            assert at['station']=='1000104' and abs(at['pose']['y']+.36)<.14
            outward=approach[-2::-1]
        else:
            data[first][-1]['observeWorld']=True
            middle=next(row for row in data[first] if row['name']=={
                'a':'a-hall-mid','b':'b-retail','c':'c-food-court','d':'d-tunnel-middle','e':'e-east-corridor','f':'f-hall-mid','g':'g-food-court'}[first])
            middle['observeWorld']=True
            traversed=route_walk(page,data[first],shot)
            at=page.evaluate('streetQA.snapshot()')
            assert at['station']=='1000104' and abs(at['pose']['y']+22)<.12
            shot('island')
            if args.cgf_native_depth:native_checkpoint(page,'original-divided-island')
            outward=data[last][-2::-1]
        watch_exit(page,doors[last])
        shots=['a-inside','a-intermediate','a-short-middle','a-door','b-door','f-door','f-pavilion-middle','f-short-middle',
               'd-door','d-glaze-mid','d-tunnel-middle','e-door','e-middle-landing','e-first-flight','e-opening',
               'g-door','g-atrium-edge','g-vestibule','c-door','c-escalator-mid','g-underpass-mid','g-food-court']
        # Record outbound world phases only when explicitly marked; their
        # positions are not a substitute for the inbound landing witness.
        rows=[dict(m,name='return-'+m['name'],capture=m['name'] in shots,observeWorld=False) for m in outward]
        traversed+=route_walk(page,rows+[data['street'][last]],shot)
    except Exception:
        print('failure',page.evaluate('streetQA.snapshot()'),errors,flush=True)
        shot('failure')
        raise
    metrics=page.evaluate("""()=>({last:streetQA.snapshot(),seams:streetQA.seam,
        depthClears:streetQA.clears.length,exitDepthClears:universityQA.endDepthClears,
        loadingFrames:universityQA.loadingFrames,streetPreserved:streetQA.retained().separation,
        streetFrames:streetQA.renderStates.length,
        suppressed:streetQA.renderStates.filter(f=>f.metro&&f.actors.every(v=>!v)).length})""")
    if not (args.e_upper_check or args.d_upper_check or args.fennia_sill_check or args.cgf_mouth_only or args.cgf_stair_fit_check):
        phases={row['label']:row['world'] for row in traversed if 'world' in row}
        world=require_world_phases(street_world,phases[middle['name']],phases[data[first][-1]['name']],phase_receipt(page))
        metrics.update(platform=at,waypoints=len(traversed),worldPhases=world)
    if args.cgf_native_depth:
        trace=native_checkpoint(page,'back-on-the-original-city-paving')
        if not (args.cgf_mouth_only or args.cgf_stair_fit_check):require_native_stage(trace)
        render=page.evaluate('universityRenderQA()')
        assert 'Metal' in trace['renderer'] and render['maskLinked'],(trace,render)
        assert (render['mirror']>0 or render['eligibleFrames']==0) and render['mirrorRestored']==render['mirror'] and not render['wrongReflector'] and not render['unfinishedReflection'],render
        assert trace['phases']['in-upper']['room']>0 and not metrics['loadingFrames'],trace
        metrics.update(native=trace,render=render)
    assert metrics['streetFrames']>5 and not metrics['suppressed'],metrics
    print('metrics',json.dumps(metrics),'errors',errors,flush=True)
    (args.out/f'{args.route}-{args.width}-q{args.quality}.json').write_text(json.dumps(metrics,indent=2))
    assert len(metrics['seams'])==2 and not metrics['last']['metro'] and metrics['streetPreserved'] and metrics['depthClears']==0
    assert metrics['exitDepthClears']==0 and metrics['loadingFrames']==0,metrics
    assert [s['inward'] for s in metrics['seams']]==[True,False]
    assert all(s['metres']<.19 and s['angle']<.08 and s['pitch']<.04 for s in metrics['seams']),metrics
    assert not errors,errors
