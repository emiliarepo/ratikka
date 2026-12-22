"""Read-only camera replay via the selected checkout's qa/stage.py."""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
root = Path(__file__).resolve().parents[3]
checkout = Path(sys.argv.pop(1) if len(sys.argv)>1 else root/'.')
sys.path.insert(0,str(checkout.resolve()/'qa'))
import stage

# The isolated QA scene normally omits the production quay, furniture and facade kits.
assert 'window.hook=()=>{}' in stage.INIT
stage.INIT = stage.INIT.replace('window.hook=()=>{}', '''
  const {decorate}=await import('./town/buildings/decoration.js')
  const details=decorate(city,await file('fronts.json'))
  window.hook=ctx=>details.update(ctx)
''')
stage.OUT = root/'.local/coastcheck'
stage.CAMERAS = {name:(eye,aim,fov,15.2,'summer','clouds') for name,eye,aim,fov in [
    ('hak-path',[637,4.8,-869],[644,2,-853],63),
    ('hak-side',[609,10,-828],[644,2,-858],57),
    ('channel-walk',[1531,3.78,-1151],[1554,3.3,-1134],63),
    ('channel-side',[1551,6.8,-1120],[1541,2,-1145],62),
    ('pier-side',[1815,12,-598],[1874,2,-595],62),
    ('old-road',[605,22,-823],[635,2,-768],57),
    ('hak-fill',[411,23,-798],[362,2,-869],58),
    ('pal-shore',[2688,18,-656],[2647,2,-690],53),
    ('meri-west',[962,4.7,-926],[970,3.2,-927],65),
    ('meri-east',[1395,10,-919],[1377,3,-947],56),
    ('palosaari',[2628,7.9,-701],[2636,7,-700],65),
    ('east-walk',[3586,11.86,-18],[3592,10,-11],63),
    ('east-high',[3561,22,6],[3594,5,-18],50),
    ('nihti-high',[1500,118,-783],[1570,1,-1011],63),
    ('nihti-channel',[1689,33,-939],[1712,1,-1015],55),
    ('zoo-high',[1880,47,-780],[1999,3,-817],58),
    ('pitka',[288,39,-740],[230,2,-721],65),
    ('ferry',[3478,30,128],[3538,2,76],61),
]}
if __name__=='__main__':
    stage.main()
