"""Walk from the Elielinaukio forecourt to all 19 platform refuges on the actual baked city."""
import json
from browser import ROOT, OUT, chromium, serve
from stage import INIT, PAGE, CAMERAS

WALK="""async()=>{
  const {city,paths}=r,{ground,terminus}=city
  const C=Math.cos(.052),S=Math.sin(.052)
  const point=([x,z])=>[x*C+z*S-200,z*C-x*S-100]
  const at=x=>ground.surface(...point(x))
  const start=[-119,-182]
  const w=361,h=578,N=w*h
  function loc(i){return [-169+(i%w)*.5,-50-Math.floor(i/w)*.5]}
  function index([x,z]){return Math.round((x+169)*2)-Math.round((z+50)*2)*w}
  const source=index(start)
  const parent=new Int32Array(N).fill(-1),height=new Float32Array(N)
  const found=new Uint8Array(N),queue=[source]
  const initial=at(start)
  if(initial.blocked)throw Error('Approach obstructed '+initial.kind)
  height[source]=initial.y
  found[source]=1
  parent[source]=source
  let pending=0
  for(;pending<queue.length;pending++){
    const i=queue[pending],x=i%w,k=(i-x)/w
    for(const j of [k>0?i-w:-1,k+1<h?i+w:-1,x>0?i-1:-1,x+1<w?i+1:-1]){
      if(j<0||found[j])continue
      const p=at(loc(j))
      if(p.blocked){found[j]=2;continue}
      if(Math.abs(p.y-height[i])>.26)continue
      const [a,b]=point(loc(i))
      const q={x:a,z:b,y:height[i]}
      if(!ground.move(q,p.x-a,p.z-b))continue
      height[j]=p.y
      parent[j]=i
      found[j]=1
      queue.push(j)
    }
  }
  const tests=[[...start],[-138,-182.2],[-121,-186],[-97,-192],[-34,-62],
    ...paths.yard.pads.map(p=>[p.x+p.side*3.1,p.z])]
  const failures=[]
  const connected=[]
  let total=0,maxY=0
  for(const [index0,target] of tests.entries()){
    const n=index(target)
    let name=index0-4,goal=n
    const resolution=.5
    if(parent[goal]===-1){
      let d=99
      for(const i of queue){
        const [u,v]=loc(i),gap=Math.hypot(u-target[0],v-target[1])
        if(gap<d){d=gap;goal=i}
      }
      if(d>2){
        const site=at(target)
        failures.push([name,target.map(x=>+x.toFixed(2)),site.kind,site.blocked,loc(goal),+d.toFixed(1)])
        continue
      }
    }
    const route=[]
    for(let i=goal;i!==source;i=parent[i])route.push(i)
    for(const hz of [15,60]){
      const [a,b]=point(start)
      const q={x:a,z:b,y:initial.y}
      const count=Math.ceil(hz*resolution/3.8)
      for(let j=route.length-1;j>=0;j--){
        const [u,v]=point(loc(route[j]))
        const dx=(u-q.x)/count,dz=(v-q.z)/count
        let hit=false
        for(let k=0;k<count;k++){
          const y=q.y
          if(!ground.move(q,dx,dz)){hit=true;break}
          maxY=Math.max(maxY,Math.abs(y-q.y))
        }
        if(hit){
          failures.push([name,hz,'step',loc(route[j])])
          break
        }
      }
    }
    connected.push(name)
    total+=route.length*resolution
  }
  const blocked=paths.yard.pads.filter(p=>at([p.x,p.z]).blocked).length
  const obstructions=terminus.stock.filter(({pad})=>!at([pad.x,pad.z]).blocked).length
  const door=[-166,-160,-144,-141,-138,-136,-133,-129].map(x=>{
    const p=at([x,-181.3]);return [Math.round(p.y*100),p.kind,p.blocked]
  })
  const base=terminus.group.children.map(o=>o.name)
  const flagged=Object.keys(paths).filter(k=>k==='photos')
  return {reachable:queue.length,platforms:connected.filter(x=>x>0).length,
    total,failures,door,maxY,blocked,obstructions,base,flagged}
}"""


def main():
    directory = OUT/'station'
    directory.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport={'width': 1440, 'height': 900})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.route(url+'/kit', lambda r: r.fulfill(body=PAGE,content_type='text/html'))
        p.goto(url+'/kit')
        p.evaluate(INIT)
        p.evaluate('(args)=>capture(args)', CAMERAS['eliel'])
        result = p.evaluate(WALK)
        print(json.dumps(result,ensure_ascii=False))
        (directory/'walk.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
        assert not errors, errors[:2]
        assert result['blocked']==19 and not result['obstructions']
        assert result['platforms']==19 and not result['failures']
        assert min(row[0] for row in result['door'])>=389
        assert all(row[1] in ('granite','pavement','setts') for row in result['door'])


if __name__ == '__main__':
    main()
