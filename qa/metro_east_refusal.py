"""Public entry and withdrawn east preview preserve exact ordinary and Tapiola worlds."""
import json
from hashlib import sha256
from browser import ROOT, chromium, hardware, serve

TWELVE='4856a19f7e1bc2ff22d752d7905166ae32dd11a06e9307e260267fdae31df0b9'
TAPIOLA='ba06425b4070e213e52fc7480f7cab57cc8a4b04ee9acbc956ce9e8554435612'
def main():
    for file,expected in [('metro.rc',TWELVE),('metro-tapiola-preview.rc',TAPIOLA)]:
        assert sha256((ROOT/'web/city'/file).read_bytes()).hexdigest()==expected,(file,'wrong archive')
    with serve(ROOT/'web') as base, chromium() as client:
        for option,expected,touch in [('',12,False),('&metro-preview=east',12,True),
          ('&metro-preview=tapiola',13,True)]:
            p=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                              has_touch=touch,is_mobile=touch)
            req,warnings,errors=[],[],[]
            p.on('request',lambda r:req.append(r.url))
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('console',lambda e:warnings.append(e.text) if e.type=='warning' else None)
            p.goto(base+'/?qa'+option)
            p.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
            got=p.evaluate("""() => {
              const app=ratikka,{stage,subway}=app
              return {size:subway?.data.stations.length,registered:subway?.points.filter(x=>
                ['1000109','1000110','1000111'].includes(x.station)).length,
                helmakuja:subway?.points.some(x=>x.entrance==='n6901808975'),
                eastScene:!!stage.city.east,eastGround:!!stage.city.ground.eastAccess,
                slots:Object.keys(localStorage).filter(k=>k.includes('east-trunk'))}
            }""")
            assert got==dict(size=expected,registered=0,helmakuja=expected==13,eastScene=False,
                             eastGround=False,slots=[]),(option,got,errors,warnings)
            assert not any('/metro-east-preview.rc' in r or '/east-access/scene.js' in r for r in req),req
            assert not errors,errors
            if 'east' in option: assert any('no reviewed 16-station pack' in x for x in warnings)
            else: assert not any('no reviewed 16-station pack' in x for x in warnings)
            print(json.dumps(dict(option=option or 'ordinary',hardware=hardware(p),**got)),flush=True)
            p.close()

if __name__=='__main__':
    main()
