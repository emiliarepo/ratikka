"""Scenic replay positions for reviewing the city with a tram in frame."""
import base64
import sys
from browser import ROOT, OUT, serve, chromium, hardware

# Train centre, camera, target, vertical FOV, Helsinki solar time and conditions.
VIEWS={
    'rain':(369,[159,7.38,-319],[132,8.35,-290],29,21.98,'rain'),
    'reflection':(373,[159,7.1,-319],[135,7.55,-293],25,20.78,'rain'),
    'museo':(91,[-39.5,4.35,-156],[-75,10,-70],33,19.5,'clear'),
    'november':(7520,[-39,4.2,-183],[-91,12,-274],31,22.64,'rain','autumn','12-1'),
    'snowfall':(7529,[-39,4.2,-183],[-91,12,-274],31,15.2,'snow','winter','12-1'),
    'railway':(7522,[-39,4.2,-183],[-91,12,-274],31,12.4,'clouds','summer','12-1'),
    'palace':(89,[-42,4.4,-156],[-82,10,-70],33,19.5,'clear'),
    'dawn':(253,[80,7.88,-216],[76,9.3,-186],25,9.6,'clear'),
    'sompasaari':(2690,[1893,16,-837],[1698,14,-959],17,15.2,'clouds'),
    'art':(116,[-64,4.15,-131],[-18,9,-91],33,15.2,'clear'),
    'hill':(480,[211,9,-411],[174,12,-368],30,13.8,'clear'),
    'metro':(574,[256,7.9,-493],[213,11,-441],26,14.1,'clouds'),
    'market':(1035,[259,5.4,-956],[221,15,-897],31,16.3,'clouds'),
    'paanu':(2924,[2089,7.4,-816],[2048,8,-788],24,21,'clouds'),
}

CAPTURE="""async ([station,eye,aim,fov,hour,weather,season='summer',key='12-0'])=>{
 const a=window.ratikka,s=a.stage,g=a.game
 a.loading=true
 Object.assign(a.settings,{quality:2,season,weather,resolution:1,shadows:true,optics:true,reflections:true})
 s.resize()
 await s.prepare({mode:'drive',key,time:hour*3600,s:station,view:'exterior'})
 const [x,y,z]=eye,[u,v,w]=aim
 s.lens.fly({x,y,z,pitch:Math.atan2(v-y,Math.hypot(u-x,w-z)),yaw:Math.atan2(x-u,z-w),fov})
 for(let i=0;i<7;i++)s.frame(1/60,{})
 if(s.gl.getError()||s.city.failed.size)throw Error('Failed scene')
 return document.querySelector('#world').toDataURL('image/png').split(',')[1]
}"""


def main():
    directory = OUT/'postcards'
    directory.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page=client.new_page(viewport=dict(width=1800,height=1125))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        for name in (sys.argv[1:] or VIEWS):
            data=page.evaluate(CAPTURE,VIEWS[name])
            (directory/(name+'.png')).write_bytes(base64.b64decode(data))
            print(name,len(data),flush=True)
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
