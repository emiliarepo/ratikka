"""Short serial desktop WebKit probes. Run each build separately on an idle host."""
import argparse
import json
from browser import ROOT, serve, hardware, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("build", choices=["web", "original", "combined"])
parser.add_argument("view", choices=["portrait", "landscape", "desktop"])
parser.add_argument("--slow", action="store_true")
args = parser.parse_args()
mobile = args.view != "desktop"
w, h = {"portrait": (420, 912), "landscape": (912, 420), "desktop": (1152, 720)}[args.view]
out = ROOT / ".local" / "ilma"
out.mkdir(parents=True, exist_ok=True)
name = f"{args.build}-{args.view}" + ("-slow" if args.slow else "")
root = ROOT / args.build
if args.build != "web":
    root /= "web"

probe = """()=>{
  const a=ratikka,s=a.stage,r=s.display,city=s.city,gl=s.gl
  let row,prev,slow=false
  window.log=[]
  window.limit=v=>slow=v
  const loop=a.frame.bind(a)
  a.frame=t=>{
    if(slow&&t-a.last<65)requestAnimationFrame(n=>a.frame(n))
    else loop(t)
  }
  function time(target,key,label){
    const original=target[key]
    target[key]=function(...args){
      const start=performance.now(),value=original.apply(this,args)
      if(row)row[label]+=performance.now()-start
      return value
    }
  }
  time(city,'make','make')
  time(r,'render','submit')
  const seen=new WeakSet(),draw=r.renderBufferDirect
  r.renderBufferDirect=function(...args){
    const obj=args[4]
    if(row&&!seen.has(obj)){row.first++;seen.add(obj)}
    return draw.apply(this,args)
  }
  for(const key of ['bufferData','bufferSubData','texImage2D','texSubImage2D','linkProgram']){
    const fn=gl[key]
    gl[key]=function(...args){
      if(row){
        if(key==='linkProgram')row.links++
        else if(key.startsWith('tex')){
          row.textures++
          row.texBytes+=args.at(-1)?.byteLength||0
        }else{
          const data=args[key==='bufferData'?1:2]
          row[key]+=typeof data==='number'?data:args[4]?args[4]*data.BYTES_PER_ELEMENT:data.byteLength
        }
      }
      return fn.apply(this,args)
    }
  }
  const frame=s.frame
  s.frame=function(dt,...args){
    const start=performance.now()
    row={start,dt,make:0,submit:0,bufferData:0,bufferSubData:0,texBytes:0,textures:0,links:0,first:0}
    frame.call(this,dt,...args)
    log.push({...row,cpu:performance.now()-start,calls:r.info.render.calls,tris:r.info.render.triangles,
              queue:city.renderQueue.length,scale:r.getPixelRatio(),s:a.game.train.s})
    row=null
  }
}"""

# A single independent frame outside timing. Count submissions with no samples
# passing depth/alpha at draw time. Passing samples might still be overwritten.
layers = """async ()=>{
  const s=ratikka.stage,r=s.display,gl=s.gl,orig=r.renderBufferDirect
  const queries=[],stats={}
  r.renderBufferDirect=function(...args){
    let obj=args[4],node=obj,key=''
    while(node){if(node.name)key=node.name;node=node.parent}
    const q=gl.createQuery(),before=r.info.render.triangles
    gl.beginQuery(gl.ANY_SAMPLES_PASSED,q)
    orig.apply(this,args)
    gl.endQuery(gl.ANY_SAMPLES_PASSED)
    queries.push([q,key,r.info.render.triangles-before])
  }
  const wait=()=>new Promise(requestAnimationFrame)
  await wait()
  r.renderBufferDirect=orig
  for(let i=0;i<20&&queries.length&&!gl.getQueryParameter(queries.at(-1)[0],gl.QUERY_RESULT_AVAILABLE);i++)await wait()
  for(const [q,key,tris] of queries){
    const m=stats[key]??={calls:0,tris:0,hidden:0,unavailable:0}
    m.calls++;m.tris+=tris
    if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))m.unavailable++
    else if(!gl.getQueryParameter(q,gl.QUERY_RESULT))m.hidden++
    gl.deleteQuery(q)
  }
  return {stats,shadow:r.shadowMap.enabled,samples:gl.getParameter(gl.SAMPLES),
    size:[gl.drawingBufferWidth,gl.drawingBufferHeight],errors:gl.getError(),failed:s.city.failed.size}
}"""

with serve(root) as url, sync_playwright() as pw:
    browser = pw.webkit.launch()
    page = browser.new_page(viewport=dict(width=w, height=h), is_mobile=mobile, has_touch=mobile,
                            device_scale_factor=3 if mobile else 1)
    report = {"hardware": hardware(page), "errors": []}
    page.on("pageerror", lambda e: report["errors"].append(str(e)))
    page.goto(url + "/?qa", wait_until="domcontentloaded")
    page.wait_for_function("window.ratikka && !ratikka.loading && document.querySelector('#load').hidden")
    page.evaluate(probe)
    for key in ["12-0", "12-1"]:
        page.evaluate("""async ([key,slow])=>{
          limit(false)
          await ratikka.start({mode:'drive',key,index:0,time:63120,number:638,
            ...(slow?{s:35,manual:{speed:5,holding:false}}:{})})
        }""", [key, args.slow])
        page.wait_for_function("!ratikka.loading && ratikka.game.mode==='drive'")
        page.evaluate("log.length=0")
        page.wait_for_timeout(2650 if mobile else 800)
        data = report[key] = {"settle": page.evaluate("log.splice(0)")}
        page.screenshot(path=out / f"{name}-{key}.png")
        if args.slow:
            page.evaluate("limit(true);log.length=0")
            page.wait_for_timeout(1400)
            frames = data["slow"] = page.evaluate("log.splice(0)")
            assert 10 <= len(frames) <= 23 and frames[-1]["s"] - frames[0]["s"] > 4
            assert frames[-1]["scale"] == .91
            print(key, len(frames), frames[0]["scale"], frames[-1]["scale"], flush=True)
            page.evaluate("limit(false)")
        else:
            data["cab"] = page.evaluate(layers)
            assert not data["cab"]["errors"] and not data["cab"]["failed"]
            frames = data["sweep"] = page.evaluate("""async ()=>{
              const wait=()=>new Promise(requestAnimationFrame)
              await wait(); log.length=0
              for(let i=0;i<50;i++){ratikka.game.train.s+=4;await wait()}
              return log.splice(0)
            }""")
            data["end"] = page.evaluate(layers)
            assert not data["end"]["errors"] and not data["end"]["failed"]
            print(key, data["cab"]["size"], frames[0]["tris"], frames[-1]["tris"],
                  max(f["dt"] for f in frames), flush=True)
        (out / f"{name}.json").write_text(json.dumps(report, indent=1))
    browser.close()
    assert not report["errors"], report["errors"]
