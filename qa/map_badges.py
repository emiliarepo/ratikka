"""Zoom the game map around a fixed cursor and check the actual line number."""
import argparse
from pathlib import Path
from browser import ROOT, OUT, chromium, serve


def run(browser, url, lines, out):
    out.mkdir(exist_ok=True,parents=True)
    page=browser.new_page(viewport=dict(width=1600,height=932),color_scheme='light')
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_selector('#load',state='hidden')
    page.wait_for_function('!!ratikka.subway')
    page.click('[data-do=ride]:visible')
    page.wait_for_selector('#atlas canvas[aria-label="Route map"]')
    page.evaluate("""()=>{
      const ctx=document.querySelector('#atlas canvas').getContext('2d')
      const draw=ctx.fillText
      ctx.fillText=function(text,x,y,...args){
        if(text===window.line)window.badge=[x,y-.5]
        return draw.call(this,text,x,y,...args)
      }
    }""")
    failed=[]
    for line in lines:
        page.click('#route-dir')
        page.evaluate('line=>{window.line=line;window.badge=null}',line)
        page.click(f'.line-list [data-line="{line}"]')
        for side in range(2):
            if side:
                page.click('.line-swap')
            page.wait_for_timeout(300)
            key=page.evaluate('ratikka.pages.form.key')
            page.screenshot(path=out/(key+'.png'))
            result=page.evaluate("""async ()=>{
              const canvas=document.querySelector('#atlas canvas[aria-label="Route map"]')
              const r=canvas.getBoundingClientRect()
              const wheel=async deltaY=>{
                window.badge=null
                const e=new WheelEvent('wheel',{clientX:Math.floor(r.x+r.width*.51),
                  clientY:Math.floor(r.y+r.height*.46),deltaY,cancelable:true})
                canvas.dispatchEvent(e)
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
                return [e.clientX-r.left,e.clientY-r.top]
              }
              let factor=1
              const samples=[]
              for(const d of [0,...Array(9).fill(-34),...Array(9).fill(34),
                                ...Array(4).fill(34),...Array(4).fill(-34)]){
                const [u,v]=await wheel(d)
                factor*=Math.exp(-d*.002)
                if(window.badge){
                  const [x,y]=window.badge
                  samples.push([u+(x-u)/factor,v+(y-v)/factor])
                }
              }
              const first=samples[0]
              return [samples.length, Math.max(0,...samples.map(([x,y])=>Math.hypot(x-first[0],y-first[1])))]
            }""")
            count,drift=result
            print(key,count,'visible frames,',round(drift,4),'px drift at fit scale',flush=True)
            if count<2 or drift>.05:
                failed.append((key,count,drift))
    page.close()
    assert not errors,errors
    assert not failed,failed


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=OUT/'badges')
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('lines',nargs='*',default=['10','12','M1','M2'])
    args=parser.parse_args()
    with serve(args.web.resolve()) as url, chromium() as client:
        run(client,url,args.lines,args.out)
