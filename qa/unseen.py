"""Find what costs triangles and shows no pixel.

    python3 qa/turn.py browser .venv/bin/python qa/unseen.py CITY [WEB] [--desktop [--step 5]] [--least 4000] [--at 12-0,600,13,winter,cab]

The picture stands still while each part of the scene is left out in turn, and then drawn alone.
The columns are the triangles that the part sends, how many of them lie inside the view (? where a
shader places them), its draws, the pixels that change without it, and the pixels it has when
nothing stands before it. No pixels alone: it is out of view or too small. Many alone and none in the
picture: something hides it. The sun's shadow map is not counted. Memory follows the triangles inside the view.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from qa.immersion import TAKE, open_game
from qa.regional_selector import ROOT, chromium, pinned_city

WEIGH = """async least=>{
  const s=player.stage,d=s.display,c=s.camera
  const run=async(n,dt)=>{for(let i=0;i<n;i++){s.frame(dt,{});await d.drawn();await new Promise(requestAnimationFrame)}}
  await run(120,1/60)
  // Leave shapes out where the renderer sorts what is in view, so that nothing else of the scene changes.
  const state=window.unseen??={out:null,still:false}
  if(!state.ready){
    state.ready=true
    const {culling}=d,map=d.shadowMap
    let kept=culling.keep,mine=null
    Object.defineProperty(culling,'keep',{configurable:true,get:()=>state.out?mine??=o=>!state.out(o)&&(!kept||kept(o)):kept,set:v=>{kept=v===mine?null:v}})
    for(const name of ['autoUpdate','needsUpdate']){
      let own=map[name]
      Object.defineProperty(map,name,{configurable:true,get:()=>!state.still&&own,set:v=>{own=v}})
    }
  }
  const paper=new OffscreenCanvas(1,1),pen=paper.getContext('2d',{willReadFrequently:true})
  const shot=async out=>{
    state.out=out
    let triangles=Infinity,draws=0
    // Some pictures also draw a mirror. The lightest is the plain one.
    for(let i=0;i<4;i++){
      await run(1,0)
      const {render}=d.info
      if(render.triangles<triangles){triangles=render.triangles;draws=render.drawCalls}
    }
    s.frame(0,{})
    const image=await createImageBitmap(await (await fetch(d.domElement.toDataURL('image/png'))).blob())
    paper.width=image.width;paper.height=image.height
    pen.drawImage(image,0,0)
    return {triangles,draws,data:pen.getImageData(0,0,image.width,image.height).data}
  }
  const apart=({data:a},{data:b})=>{
    let n=0
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12)n++
    return n
  }
  const shapes=o=>{const all=new Set();o.traverseVisible(x=>{if((x.isMesh||x.isLine||x.isPoints)&&x.layers.test(c.layers))all.add(x)});return all}
  const clip=c.projectionMatrix.clone().multiply(c.matrixWorldInverse)
  /** Triangles with a corner inside the view, or nothing where the numbers of the shape do not say. */
  const inside=all=>{
    let n=0
    for(const o of all){
      const {geometry:g}=o,p=g.attributes.position,m=clip.clone(),own=clip.clone()
      if(!o.isMesh)continue
      if(g.isInstancedBufferGeometry||o.material.positionNode||!p?.array?.length||g.index&&!g.index.array?.length)return
      const from=g.drawRange.start,end=Math.min(from+g.drawRange.count,g.index?.count??p.count)
      const seen=new Uint8Array(p.count)
      for(let k=0;k<(o.isInstancedMesh?o.count:1);k++){
        m.copy(o.matrixWorld)
        if(o.isInstancedMesh){o.getMatrixAt(k,own);m.multiply(own)}
        const e=m.premultiply(clip).elements
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=e[3]*x+e[7]*y+e[11]*z+e[15]
          seen[i]=Number(w>0&&Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12])<=w&&Math.abs(e[1]*x+e[5]*y+e[9]*z+e[13])<=w)
        }
        for(let i=from;i+2<end;i+=3){
          const [a,b,c]=[i,i+1,i+2].map(j=>g.index?g.index.getX(j):j)
          n+=seen[a]|seen[b]|seen[c]
        }
      }
    }
    return n
  }
  const path=o=>{
    const names=[]
    for(let x=o;x&&x!==s.scene;x=x.parent)names.unshift(x.name||x.type+' '+x.parent?.children.indexOf(x))
    return names.slice(0,5).join(' / ')
  }
  state.still=true
  await run(30,0)
  const all=await shot(null),again=await shot(null),scene=shapes(s.scene),bare=await shot(x=>scene.has(x)),rows=[]
  const weigh=async(o,depth)=>{
    const own=shapes(o)
    if(!own.size)return
    const without=await shot(x=>own.has(x)),triangles=all.triangles-without.triangles
    if(triangles<least)return
    const alone=await shot(x=>scene.has(x)&&!own.has(x))
    rows.push([path(o),triangles,inside(own)??'?',all.draws-without.draws,apart(all,without),apart(bare,alone)])
    if(depth<3&&triangles>=2*least)for(const child of o.children)await weigh(child,depth+1)
  }
  for(const o of [...s.scene.children])await weigh(o,0)
  state.out=null;state.still=false
  return {triangles:all.triangles,draws:all.draws,noise:apart(all,again),rows}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city')
    parser.add_argument('web', nargs='?', default='web')
    parser.add_argument('--desktop', action='store_true')
    parser.add_argument('--step', type=int, default=3, choices=(3, 4, 5), help='graphics step of --desktop, 5 for Ultra')
    parser.add_argument('--least', type=int, default=4000, help='leave out parts with fewer triangles')
    parser.add_argument('--at', action='append', help='line,metres,hour,season,view')
    args = parser.parse_args()
    phone, errors = not args.desktop, []
    step = 1 if phone else args.step
    with pinned_city(Path(args.city), ROOT/args.web, trial=True) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960 if phone else 1280, phone=phone, level=step)
        for place in args.at or ['12-0,600,13,winter,cab']:
            key, at, hour, season, view = place.split(',')
            page.evaluate(TAKE, [dict(key=key, season=season, weather='clear', graphics=step,
                at=int(at), hour=float(hour), view=view), step if phone else step-2, 30, .3])
            found = page.evaluate(WEIGH, args.least)
            print(f"{place}: {found['triangles']} triangles, {found['draws']} draws, {found['noise']} pixels change on their own")
            print('triangles  in view  draws  pixels   alone  part')
            for part, triangles, inside, draws, pixels, alone in sorted(found['rows'], key=lambda r: r[1]/(r[4]+30), reverse=True):
                print(f'{triangles:9}{inside:>9}{draws:7}{pixels:8}{alone:8}  {part}', flush=True)
    if errors:
        print(errors[:3])
        sys.exit(1)


if __name__ == '__main__':
    main()
