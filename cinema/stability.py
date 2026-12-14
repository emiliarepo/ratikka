"""Check depth shimmer in two small regions of the actual moving city."""
from io import BytesIO

import numpy as np
from PIL import Image

from shoot import CAMERA, SHOTS, ROOT, serve, chromium, b64decode


# Freeze the scene and move the camera 4 mm per frame along its own axis.
# At this distance the total projected motion is below one pixel. Count
# repeated bright/dark changes, ignoring the usual single edge transition.
CAPTURE = """([near,i])=>{
  const s=ratikka.stage,c=s.camera,lens=s.lens
  if(i===0)window.stationary={...lens.free}
  const direction=c.getWorldDirection(c.position.clone())
  for(const a of ['x','y','z'])lens.free[a]=stationary[a]+direction[a]*i*.004
  const old=lens.frame
  if(near)lens.frame=function(f,x=0,y=0){old.call(lens,f,x,y,near)}
  try{s.frame(0,{})}finally{lens.frame=old}
  if(s.gl.getError()||s.gl.isContextLost()||s.city.failed.size)throw Error('Failed scene')
  const image=s.display.domElement.toDataURL('image/png').split(',')[1]
  if(i===8)Object.assign(lens.free,stationary)
  return image
}"""


def repeated(page, box, near=None):
    frames=[]
    for i in range(9):
        blob=b64decode(page.evaluate(CAPTURE,[near,i]))
        with Image.open(BytesIO(blob)) as frame:
            frames.append(np.array(frame.crop(box).convert('L'),dtype='int16'))
    delta=np.abs(np.diff(frames,axis=0))
    return int(np.count_nonzero((delta>22).sum(axis=0)>=3))


def main():
    boxes={'steeple':(117,181,212,504),'square':(276,85,603,385)}
    with serve(ROOT/'web') as url, chromium() as client:
        p=client.new_page(viewport=dict(width=1280,height=720))
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(url+'/?qa',wait_until='domcontentloaded')
        p.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
        p.evaluate(CAMERA)
        for tag,box in boxes.items():
            shot=next(z for z in SHOTS if z['name']==tag)
            p.evaluate('async sh=>await director.start(sh)',shot)
            p.evaluate('()=>director.render(.49,0)')
            before=repeated(p,box,.065)
            after=repeated(p,box)
            print(tag,before,after,flush=True)
            assert not errors,errors[:2]
            # Different depth formats can already resolve the details.
            assert after<=max(15,before*.65),(tag,before,after)


if __name__=='__main__':
    main()
