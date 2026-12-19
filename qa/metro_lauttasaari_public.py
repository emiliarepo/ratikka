from datetime import datetime,timezone
from pathlib import Path
from argparse import ArgumentParser
import json,sys
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL,route_walk
parse=ArgumentParser();parse.add_argument('url');parse.add_argument('door',choices=('A','B'));parse.add_argument('--quality',type=int,default=0);parse.add_argument('--width',type=int,default=1320);parse.add_argument('--cross',action='store_true')
parse.add_argument('--combined',action='store_true')
args=parse.parse_args(); code={'A':'n4169114696','B':'n4709018766'}[args.door]
output=Path('.local/captures')/(args.door+f'-{args.width}-{args.quality}'+('-cross' if args.cross else '-final'));output.mkdir(parents=True,exist_ok=True)
with chromium() as c:
  p=c.new_page(viewport=dict(width=args.width,height=820));p.set_default_timeout(45000)
  p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
  p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
  errors=[];console=[];req=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:console.append(m.text) if m.type in ('warning','error') else None)
  p.on('response',lambda r:req.append((r.status,r.url)) if r.status>=400 else None)
  pilot='&central-street&central-kaivotalo&central-tram-island&central-sokos&koivusaari-street&hakaniemi-north&lauttis-upper-qa' if args.combined else ''
  p.goto(args.url+'/?qa&lauttasaari-street'+pilot,wait_until='domcontentloaded')
  try:
    ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
    p.get_by_role('button',name='Explore on foot').click();p.locator('#station').select_option(code)
    p.get_by_role('button',name='Start walking').click();p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.locator('#world').focus();p.locator('#load').wait_for(state='hidden')
    install=INSTALL.replace('const e=a.subway.points.find(e=>e.entrance===key)', 'const {point,outward}=s.streetAccess.portals.doors.find(d=>d.entrance===key).threshold; const e={x:point[0],y:point[1],z:point[2],bearing:outward}')
    launch=p.evaluate(install,code);print('start',launch,flush=True)
    assert not launch['metro'] and launch['offset']>1.3
    route='''async door=>{
      const D=await import('/metro/west/lauttasaari-street.js'),a=door==='A',
        {gyldenUpper:U,gyldenLower:L,otavantieMain:B}=D,
        st=ratikka.subway.data.stations.find(s=>s.id===D.lauttasaariStation),
        {stationFrame}=await import('/metro/stations/frame.js'),f=stationFrame(st),
        {threshold:th,streetStart:street}=ratikka.stage.streetAccess.portals.doors.find(o=>o.entrance===(a?D.gyldenDoor:D.otavantieDoor)),
        {point:[x,y,z],outward:o}=th, t=(r)=>[x+r*Math.sin(o),y,z-r*Math.cos(o)],
        mid=[-3850.62,L.high[1],1190.07],hall=[-3845.52,L.high[1],1190.44],lower=[-3840.93,L.high[1],1191.35],
        bOuter=[-3644.21,4.69,1112.12],bMid=[-3644.04,4.69,1116.15],bInner=[-3643.09,4.69,1121.15],
        west0=[-3849.35,3.53,1225.45],west1=[-3852.65,3.53,1224.2],
        join=f.world([a?.96:f.length-.96,0,0]),island=f.world([a?5:f.length-5,0,0]),
        g=a?L:B,foot=a?[-3808.8,-25,1180.9]:[-3695.884,-25,1146.106],p=g.xyz(a?-10.95:-10.3,0);
      const waypoint=(name,point,capture=false,radius=.27)=>({name,point,capture,radius,heightTolerance:.24})
      function flight(label,u,down){
        const d=u.lanesC[down?2:0]
        return (down?[u.run+1.27,u.run-1.24,u.run*.50,2.0,-1.2]:[-1.2,2.0,u.run*.50,u.run-2,u.run+1.27]).map((s,i)=>
          waypoint(label+'-'+i,u.xyz(s,d),i===2,.23))
      }
      const into=a?[
        waypoint('pavilion-mouth',west0,true),waypoint('timber-roof',west1,true),
        ...flight('A-upper-down',U,true),waypoint('hall-turn',mid),waypoint('level-minus-one',hall,true),waypoint('lower-align',lower),
        ...flight('A-lower-down',L,true),
      ]:[waypoint('glass-roundhouse',bOuter,true),waypoint('mushroom-canopy',bMid,true),waypoint('B-hall-turn',bInner),
        waypoint('B-lane-align',B.xyz(B.run+4.9,B.lanesC[2])),...flight('B-main-down',B,true)]
      const out=a?[
        ...flight('A-lower-up',L,false),waypoint('hall-return',lower),waypoint('hall-from-lower',hall,true),waypoint('upper-align',mid),
        ...flight('A-upper-up',U,false),waypoint('timber-return',west1),waypoint('pavilion-return',west0),
      ]:[...flight('B-main-up',B,false),waypoint('B-hall-return',bInner),waypoint('B-rotunda-return',bMid),waypoint('B-door-align',bOuter)]
      return [waypoint('pavement-approach',t(.9),true),waypoint('live-door-open',t(-.52),true),...into,waypoint('packed-foot',foot),
        waypoint('apron-align',p),waypoint('deck-seam',join,true),waypoint('stock-island',island,true),
        waypoint('leave-island',join),waypoint('apron-return',p),waypoint('shaft-return',foot),...out,
        waypoint('inside-exit',t(-.5)),waypoint('pavement-again',t(1.68),true)]
    }'''
    data=p.evaluate(route,args.door)
    if args.cross:
      other='B' if args.door=='A' else 'A';other_path=p.evaluate(route,other)
      crossing=p.evaluate('''async east=>{
        const {stationFrame}=await import('/metro/stations/frame.js'),s=ratikka.subway.data.stations.find(s=>s.id==='1000118'),f=stationFrame(s);
        const range=[6,11,20,29,38,47,56,65,74,83,f.length-6]
        if(!east)range.reverse()
        return range.map((u,i)=>({name:'island-cross-'+i,point:f.world([u,0,4.2]),radius:.31,capture:i===5,heightTolerance:.13}))
      }''',args.door=='A')
      data=data[:next(i+1 for i,row in enumerate(data) if row['name']=='stock-island')]+crossing+other_path[next(i for i,row in enumerate(other_path) if row['name']=='stock-island'):]
    print('data',json.dumps(data),flush=True)
    shot=lambda n:p.screenshot(path=output/f'{n}.png',timeout=20000)
    reached=route_walk(p,data,shot)
    info=p.evaluate('''()=>({end:streetQA.snapshot(),seams:streetQA.seam,depth:streetQA.clears,render:streetQA.renderStates.length,retain:streetQA.retained()})''')
    print('result',json.dumps(dict(info=info,reached=len(reached),errors=errors,console=console,req=req)),flush=True)
    assert not errors and not info['end']['metro'] and len(info['seams'])==2 and not info['depth'],info
    assert all(s['metres']<.2 and s['angle']<.035 and s['pitch']<.03 for s in info['seams']),info
    if args.cross:
      final=p.evaluate("({x:ratikka.game.walker.x,z:ratikka.game.walker.z})")
      expected=other_path[-1]['point'];assert (final['x']-expected[0])**2+(final['z']-expected[2])**2<1,final
    assert info['retain']['separation'] and not [m for m in console if 'THREE.WebGLProgram: Shader Error' in m],console
  except Exception:
    print('failure',dict(state=p.evaluate('window.streetQA?.snapshot()'),errors=errors,console=console,requests=req),flush=True)
    p.screenshot(path=output/'failure.png',timeout=20000)
    raise
