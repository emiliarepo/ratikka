"""Reproduce the original game baseline. Nothing under the reference root is edited."""
import json, argparse, subprocess
from browser import ROOT, OUT, chromium, serve, hardware, meter, measure

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--root", type=type(ROOT),default=ROOT/".local/reference/ratikka")
    parser.add_argument("--seconds",type=int,default=18)
    args=parser.parse_args()
    base=OUT/"reference";base.mkdir(exist_ok=True,parents=True)
    for name in ['motion','services','landscape','shaders']:
        subprocess.run(["node","--experimental-default-type=module",f"{name}.test.mjs"],cwd=args.root,check=True)
    report={}
    with serve(args.root) as url, chromium() as browser:
        p=browser.new_page(viewport={"width":1440,"height":900},timezone_id='Europe/Helsinki')
        errors=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.on("console",lambda e: errors.append(e.text) if e.type=='error' and 'favicon' not in e.text and '404' not in e.text else None)
        meter(p)
        p.goto(url+"/scenery.test.html")
        report["hardware"]=hardware(p);print(report["hardware"],flush=True)
        try:
            p.wait_for_function("/complete|Error|failed/i.test(document.querySelector('pre').textContent)",timeout=90000)
        except Exception as e:
            errors.append(str(e))
        scenery=p.locator("pre").text_content()
        (base/"scenery.txt").write_text(scenery)
        report["scenery"]=scenery.count("0 invalid")
        if report["scenery"]!=30 or not all('  0 invalid' in line for line in scenery.splitlines()[1:-1]):
            errors.append(scenery[-500:])
        print('Scenery tests',report["scenery"],errors,flush=True)
        for scene in ["kaisa","kruunusillat","zoo","landing","platform","otaniemi","sello","maari","patterimaki"]:
            p.goto(url+"/dist/?test="+scene+"#"+scene,timeout=90000)
            p.wait_for_selector("#loading",state="detached",timeout=90000)
            p.wait_for_timeout(800)
            report[scene]={"readyMs":round(p.evaluate('performance.now()')-800),
                "canvas":p.evaluate("Array.from(document.querySelectorAll('body>canvas')).map(c=>[c.id,c.width,c.height])")}
            p.screenshot(path=base/(scene+".png"))
            if scene in ('kaisa','kruunusillat'):
                p.keyboard.down('w')
                report[scene]['driving']=measure(p,args.seconds)
                p.keyboard.up('w')
                report[scene]['speed']=p.locator('#speed').inner_text()
            report["errors"]=list(dict.fromkeys(errors))
            print(scene,report[scene],errors[:1],flush=True)
            (base/"report.json").write_text(json.dumps(report,indent=2))
    if errors: print('Reference diagnostics:',list(dict.fromkeys(errors))[:5])
if __name__=="__main__":main()
