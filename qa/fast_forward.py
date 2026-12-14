"""Time the passenger cab with real traffic, timetable and WebGL presentation."""
import argparse
import json

from browser import ROOT, serve, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web", type=str, default=str(ROOT / "web"))
    parser.add_argument("--route", default="10-0")
    parser.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    parser.add_argument("--frames", type=int, default=80)
    parser.add_argument("--realtime", action="store_true")
    parser.add_argument("--rates", nargs="+", type=int, default=[1, 4, 8])
    args = parser.parse_args()
    with serve(args.web) as url, sync_playwright() as pw:
        browser = (pw.webkit.launch() if args.engine == "webkit" else
                   pw.chromium.launch(channel="chromium", args=["--enable-gpu", "--use-angle=metal"]))
        page = browser.new_page(viewport={"width": 1240, "height": 720})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(120_000)
        page.goto(url + "/?qa", wait_until="domcontentloaded")
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        print(page.evaluate("""async key=>{
          const a=window.ratikka, g=a.game
          await a.start({key,mode:'ride',time:63120,index:0,view:'cab'})
          a.loading=true
          g.view='cab'
          g.paused=false
          const advance=g.advance.bind(g)
          g.advance=(...args)=>{
            const t=performance.now()
            advance(...args)
            window.cpuTime=performance.now()-t
          }
          return [g.mode,g.key,g.view,g.clock,g.traffic.length,a.settings.quality]
        }""", args.route), flush=True)
        for rate in args.rates:
            result = page.evaluate("""async ([rate,frames,realtime])=>{
              const a=window.ratikka, g=a.game,s=a.stage
              const tick=()=>new Promise(requestAnimationFrame)
              g.rate=rate
              const data=[],cpu=[],frame=[]
              let now=performance.now(), start=g.clock, elapsed=0
              for(let i=0;i<frames+12;i++){
                await tick()
                const t=performance.now(),dt=t-now
                now=t
                const step=realtime?Math.min(.33,dt/1000):1/30
                elapsed+=step
                s.frame(step,{})
                if(i>=12){
                  data.push(dt)
                  cpu.push(window.cpuTime)
                  frame.push(performance.now()-t)
                }
              }
              const stats=times=>{
                times.sort((a,b)=>a-b)
                return [.5,.95].map(q=>Math.round(times[Math.floor(q*times.length)]*10)/10)
              }
              const gl=document.querySelector('canvas').getContext('webgl2')
              return {rate,sim:stats(cpu),frame:stats(frame),present:stats(data),
                span:g.clock-start,elapsed,metres:g.train.s,key:g.key,view:g.view,gl:gl?.getError()}
            }""", [rate, args.frames, args.realtime])
            print(json.dumps(result), flush=True)
            assert result["key"] == args.route and result["view"] == "cab"
            assert result["gl"] == 0 and not errors, errors
            assert abs(result["span"] - result["elapsed"] * rate) < .001
        browser.close()


if __name__ == "__main__":
    main()
