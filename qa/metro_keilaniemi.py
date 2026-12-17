"""Replay all four Keilaniemi streets and both terminal and through-service previews."""
from argparse import ArgumentParser
import math
from pathlib import Path
from browser import ROOT, chromium, serve
from fleet_menu import ready

ENTRY = """async ([letter,dist])=>{
  const a=ratikka,c=a.subway,e=c.points.find(p=>p.station==='2000101'&&p.label===letter)
  await a.start({mode:'walk',key:e.key,time:11.5*3600,point:{
    ...e,x:e.x+dist*Math.sin(e.bearing),z:e.z-dist*Math.cos(e.bearing),
    bearing:e.bearing+Math.PI,pitch:.052}})
  return e
}"""

HARNESS = """hz=>{
  const a=ratikka,c=a.subway
  const frame=c.frame.bind(c)
  c.frame=()=>{}
  const emerge=a.stage.emerge.bind(a.stage)
  a.stage.emerge=start=>{window.emerged=start;return emerge(start)}
  window.draw=()=>frame(performance.now()+10000,0)
  window.follow=(goal)=>{
    const j=a.metro.journey,k=j.access,l=k.route.keila.link,dt=1/hz
    const get=()=>k.inSideCorridor?l.side(k.s,k.offset):k.route.sample(k.s,k.offset)
    const start=[j.person.x,j.person.y,j.person.z], log=[]
    let maxHop=0
    const steer=(turn)=>{
      const p=j.person, before=[p.x,p.y,p.z]
      const delta=Math.atan2(Math.sin(turn-p.bearing),Math.cos(turn-p.bearing))
      j.advance(dt,{forward:1,turn:delta/dt})
      c.stepAccess(before[0],before[2])
      maxHop=Math.max(maxHop,Math.hypot(p.x-before[0],p.y-before[1],p.z-before[2]))
    }
    const follow=(until,inward,side=0)=>{
      for(let ticks=0;ticks<175*hz&&!until();ticks++){
        const yaw=get().bearing+(side?side*l.sign*Math.PI/2:inward?0:Math.PI)
        steer(yaw)
        if(k.reached&&!until())throw Error('wrong endpoint '+k.reached)
      }
      if(!until())throw Error('blocked '+JSON.stringify([goal,k.entrance,k.s,k.offset,k.inSideCorridor,k.reached]))
      log.push([k.s,k.offset,k.inSideCorridor])
    }
    if(goal==='platform'){
      if(k.inSideCorridor){
        follow(()=>!k.inSideCorridor,true)
        follow(()=>Math.abs(k.offset)<1.8,true,-1)
      }
      follow(()=>k.reached==='platform',true)
    }else if(goal==='sibling'){
      if(k.inSideCorridor){
        follow(()=>!k.inSideCorridor,true)
        follow(()=>Math.abs(k.offset)<1.8,true,-1)
      }else{
        follow(()=>k.s>=l.gateS,true)
        follow(()=>k.inSideCorridor,true,1)
      }
      follow(()=>k.reached==='street',false)
    }else if(goal==='street'){
      if(k.entrance===l.b){
        follow(()=>k.s<=l.gateS,false)
        follow(()=>k.inSideCorridor,true,1)
      }
      follow(()=>k.reached==='street',false)
    }
    if(a.metro)draw()
    return {start,maxHop,label:k.exitLabel,reached:k.reached,log,point:[j.person.x,j.person.y,j.person.z]}
  }
  window.leave=letter=>{
    const j=a.metro.journey,p=c.points.find(q=>q.station==='2000101'&&q.label===letter)
    const [x,y,z]=j.station.entrances.find(e=>e.id===p.entrance).landing
    Object.assign(j.person,{x,y,z})
    c.passageAt(p,false)
  }
  window.boardEast=()=>{
    const j=a.metro.journey
    const waited=j.wait(0)
    const direction=j.direction
    const can=j.canBoard()
    const board=can&&j.board()
    draw()
    return [direction,waited,can,!!board,j.mode,j.train?.doors]
  }
  window.arriveWest=()=>{
    const service=c.service,route=service.routes[1]
    const end=route.stations.findIndex(s=>s.id==='2000101')
    if(route.stations[end-1]?.id!=='1000119')throw Error('missing Keilaniemi approach')
    const last=end===route.stations.length-1
    c.begin({mode:'ride',time:11.5*3600,direction:1,index:end-1})
    const j=a.metro.journey,origin=j.station.id
    let stopped=false
    for(let i=0;i<300*hz&&!j.walking;i++){
      j.advance(1/hz,{})
      if(j.station.id==='2000101'&&j.train?.stop===end){
        stopped ||= j.train.speed<.0001&&j.train.doors>.94
        if(!last&&stopped){
          const train=j.train.run.id
          if(!j.alight()||j.nearerTrack()!==1)throw Error('wrong westbound platform')
          window.throughRun=train
        }
      }
    }
    draw()
    return [origin,j.station.id,j.walking,j.person.y,stopped,j.direction]
  }
  window.continueWest=()=>{
    const j=a.metro.journey
    if(!j.board()||j.train.run.id!==window.throughRun||j.direction!==1)
      throw Error('cannot reboard the same westbound service at Keilaniemi')
    const end=j.route.stations.length-1
    if(j.route.stations[end].id!=='2000102')throw Error('wrong preview terminus')
    let open=false
    for(let i=0;i<300*hz&&!j.walking;i++){
      j.advance(1/hz,{})
      if(j.station.id==='2000102'&&j.train?.stop===end)
        open ||= j.train.speed===0&&j.train.doors>.94
    }
    draw()
    return [j.station.id,j.walking,j.arrived,open,j.direction,j.nearerTrack(),j.canBoard()]
  }
}"""

RAYS = """async ()=>{
  const T=await import('three')
  const {createPassage}=await import('/metro/passage/index.js')
  const c=ratikka.subway
  const stats=[]
  for(const name of ['A','B']){
    const e=c.points.find(p=>p.station==='2000101'&&p.label===name)
    const layout=c.layout(e,0),link=layout.keila.link
    for(const tier of ['light','high']){
      const kit=createPassage(layout,tier);kit.group.updateMatrixWorld(true)
      const ray=new T.Raycaster(),lo=.31,hi=2.24
      const clearance={min:Infinity,count:0,occlusion:[]}
      function threshold(p,door){
        const sin=Math.sin(p.bearing),cos=Math.cos(p.bearing)
        ray.ray.direction.set(sin,0,-cos)
        ray.far=1.27
        for(const lateral of [-.79,0,.79])for(const h of [lo,1.52,hi]){
          ray.ray.origin.set(p.x-.63*sin+lateral*cos,p.y+h,p.z+.63*cos+lateral*sin)
          const block=ray.intersectObject(kit.group,true)[0]
          if(block)clearance.occlusion.push([door,'threshold',lateral,h,+block.distance.toFixed(3)])
        }
      }
      threshold(layout.sample(0),name);threshold(link.side(0),name==='A'?'F':'G')
      for(const [sample,L,side] of [[layout.sample,layout.length,false],[link.side,link.sideLength,true]]){
        for(let s=.28;s<L-.23;s+=.57){
          const q=sample(s)
          if(!side&&q.carry&&q.half<1)throw Error('too narrow on belt')
          for(const d of !side&&q.carry?[-2.7,-.9,.9]:[-.7,0,.7]){
            const p=sample(s,d)
            ray.ray.direction.set(0,-1,0);ray.far=15
            ray.ray.origin.set(p.x,p.y+6.6,p.z)
            const a=ray.intersectObject(kit.group,true).map(x=>x.point.y-p.y)
            const floor=a.filter(x=>Math.abs(x)<.185),roof=a.filter(x=>x>.18)
            clearance.count++
            if(roof.length)clearance.min=Math.min(clearance.min,...roof)
            if(!floor.length||!roof.length||Math.min(...roof)<2.21)
              clearance.occlusion.push([side?'side':'main',+s.toFixed(2),d,a.map(x=>+x.toFixed(3))])
          }
        }
      }
      stats.push({name,tier,count:clearance.count,minimum:clearance.min,issues:clearance.occlusion.length,
        first:clearance.occlusion.slice(0,20)})
      kit.dispose()
    }
  }
  return stats
}"""

def run(browser, url, hz, quality, out):
    touch=quality==0
    page=browser.new_page(viewport=dict(width=390 if touch else 1280,height=844 if touch else 800),
                          is_mobile=touch,has_touch=touch)
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway?.points.find(e=>e.station==="2000101")')
    page.evaluate(HARNESS,hz)
    page.evaluate("""q=>Object.assign(ratikka.settings,{quality:q,season:'summer',weather:'clear',
        optics:!!q,shadows:!!q,reflections:!!q})""",quality)
    def snap(name):
        page.screenshot(path=out/f'{hz}-{name}.png',animations='disabled')
    def entered(letter):
        e=page.evaluate(ENTRY,[letter,2.4])
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_function("document.getElementById('load').hidden")
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access')
        page.keyboard.up('w')
        assert page.evaluate('ratikka.metro.journey.access.entrance')==e['entrance']
        return e
    for letter,sibling in [('A','F'),('B','G'),('F','A'),('G','B')]:
        e=entered(letter)
        snap(letter+'-walk-in')
        p=page.evaluate("follow('platform')")
        assert p['reached']=='platform' and p['maxHop']<.25,p
        assert p['point'][1]==-20,p
        snap(letter+'-platform')
        if letter=='A':
            b=page.evaluate('boardEast()')
            assert b[:5]==[0,True,True,True,'ride'],b
            snap('train-boarded-east')
            e=entered(letter)
            page.evaluate("follow('platform')")
        page.evaluate('leave',letter)
        p=page.evaluate("follow('street')")
        assert p['reached']=='street' and p['label']==letter and p['maxHop']<.25,p
        page.wait_for_function("""()=>{if(ratikka.metro)draw();return !ratikka.metro&&ratikka.playing&&ratikka.game.walking}""")
        pos=page.evaluate('window.emerged.point')
        assert math.dist([pos[k] for k in ('x','y','z')],[e[k] for k in ('x','y','z')])<.001,pos
        entered(letter)
        p=page.evaluate("follow('sibling')")
        assert p['reached']=='street' and p['label']==sibling and p['maxHop']<.25,p
        page.wait_for_function("""()=>{if(ratikka.metro)draw();return !ratikka.metro&&ratikka.playing&&ratikka.game.walking}""")
        assert page.evaluate('window.emerged.point.label')==sibling
        print(hz,letter,'street/deck/return/shared hall PASS',flush=True)
    west=page.evaluate('arriveWest()')
    assert west==['1000119','2000101',True,-20,True,1],west
    snap('train-arrived-west')
    print(hz,'westbound from Koivusaari: berth, doors and disembark PASS',flush=True)
    if page.evaluate('ratikka.subway.data.stations.length')>11:
        onward=page.evaluate('continueWest()')
        assert onward==['2000102',True,True,True,1,1,False],onward
        snap('same-train-aalto-terminus')
        print(hz,'westbound reboard: same train and Aalto terminal alighting PASS',flush=True)
    assert not errors,errors[:5]
    page.close()

if __name__=='__main__':
    args=ArgumentParser()
    args.add_argument('--rays',action='store_true')
    args.add_argument('--out',type=Path,default=ROOT/'.local'/'keila-qa')
    options=args.parse_args();options.out.mkdir(exist_ok=True,parents=True)
    with serve(ROOT/'web') as url,chromium() as browser:
        if options.rays:
            page=browser.new_page()
            page.goto(url+'/?qa')
            ready(page)
            checks=page.evaluate(RAYS)
            for x in checks:print(x,flush=True)
            assert all(not x['issues'] for x in checks),checks
        else:
            run(browser,url,15,2,options.out)
            run(browser,url,60,0,options.out)
