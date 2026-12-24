from draw import *
F='PlexMono';S='Epilogue';d=Doc('#d8b98f');K='#1e1a16'
import random;r=random.Random(4)
for _ in range(1500):x,y=r.random()*1200,r.random()*1800;d.path(f'M{n(x)} {n(y)}l{n(r.uniform(-16,16))} {n(r.uniform(-5,5))}',None,stroke=r.choice(('#c9a779','#e4cba6','#bb9768')),stroke_width=2)
L=dict(stroke=K,stroke_width=7,stroke_linejoin='round',stroke_linecap='round')
# exploded shelf, as in every manual
def P(x,y,z):return (600+(x-z)*.80,560+(x+z)*.40-y)
def slab(x0,y0,z0,x1,y1,z1):
    for q in([(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],[(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[(x1,y0,z0),(x1,y0,z1),(x1,y1,z1),(x1,y1,z0)]):d.poly([P(*p) for p in q],'#f3e6cf',**L)
slab(-330,-360,-90,-300,330,130)
for y in(-300,-60,180):slab(-190,y,-90,190,y+28,130)
slab(320,-360,-90,350,330,130)
for y in(-286,-46,194):
    for z in(-30,70):
        a,b=P(-290,y,z),P(-200,y,z);d.line([a,b],K,4,stroke_dasharray='4 14');a,b=P(200,y,z),P(315,y,z);d.line([a,b],K,4,stroke_dasharray='4 14')
# the one that is left
d.circ(600,1130,176,'#f3e6cf',stroke=K,stroke_width=7)
d.open(transform='translate(600 1130) rotate(38)')
d.path('M-128 -30Q-128 -44 -112 -44H-92L-66 -18V18L-92 44H-112Q-128 44 -128 30Z','#d23b22',**L);d.path('M-66 -18H86L128 0L86 18H-66Z','#d23b22',**L)
for i in range(8):d.line([(-50+i*18,-26),(-38+i*18,26)],K,7)
d.close()
d.text('1×',806,1236,F,70,K)
d.lines(['Mukana yksi','ylimääräinen ruuvi.'],600,1436,S,108,112,K,anchor='c',track=-.05,wght=800)
d.lines(['Hylly pysyy pystyssä myös ilman sitä.','Emme suosittele kokeilemaan.'],600,1662,F,40,58,K,anchor='c',track=-.03)
d.save('ruuvi')
