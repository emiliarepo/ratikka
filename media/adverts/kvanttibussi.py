from draw import *
F='BigShoulders';BG,B,R='#f2ede1','#1277d6','#f0442e';d=Doc(BG)
def bus(col,dx,op):
    c=Cam((8.6,2.5,9.2),(0,1.5,0),1010,560+dx,1190,(.5,.7,.6));L,w=5.6,1.25
    def f(p,k,**q):c.face(p,k,**q)
    ink=mix(col,'#ffffff',.18);pale=mix(col,'#ffffff',.72)
    m=8
    for i in range(m):
        a=-L+i*2*L/m;b=a+2*L/m
        for s in(1,-1):
            def q(y0,y1,k,x0=a,x1=b,z=w,**e):p=[(x0,y0,s*z),(x1,y0,s*z),(x1,y1,s*z),(x0,y1,s*z)];f(p if s>0 else p[::-1],k,**e)
            q(.35,1.3,ink);q(1.3,2.55,pale);q(2.55,3.1,ink);q(1.3,2.55,ink,a,a+.1,w+.01,bias=.05)
            if i in(2,6):q(.45,2.5,ink,a+.15,b-.05,w+.015,bias=.08);q(.6,2.4,pale,a+.25,(a+b)/2,w+.02,bias=.12);q(.6,2.4,pale,(a+b)/2+.1,b-.15,w+.02,bias=.12)
        f([(a,3.1,w),(b,3.1,w),(b,3.1,-w),(a,3.1,-w)],mix(col,'#ffffff',.35))
    X=L;f([(X,.35,w),(X,.35,-w),(X,1.35,-w),(X,1.35,w)],ink);f([(X,1.35,w),(X,1.35,-w),(X,2.6,-w),(X,2.6,w)],pale);f([(X,2.6,w),(X,2.6,-w),(X,3.1,-w),(X,3.1,w)],mix(col,'#000000',.25))
    for z in(.85,-.85):f([(X+.02,.7+.17*math.sin(t*math.pi/6),z-.2*math.cos(t*math.pi/6)) for t in range(12)],BG,two=True,bias=.1,flat=True)
    for x in(-3.6,3.3):c.tube([(x,.5,1.05),(x,.5,1.3)],.5,mix(col,'#000000',.45),26,bias=.15);c.tube([(x,.5,1.3),(x,.5,1.32)],.24,pale,20,bias=.2)
    d.open(opacity=op);c.draw(d);d.close()
d.lines(['Tulee ja','ei tule.'],48,390,F,400,366,'#15151a',track=-.02,opsz=72,wght=900)
d.ell(560,1420,520,44,'#d9d2c0')
bus(R,-60,'1');bus(B,60,'.62')
d.text('Kvanttibussi',52,1722,F,104,'#15151a',track=-.005,opsz=72,wght=800)
d.lines(['Bussin tila selviää,','kun katsot tietä.'],1150,1676,F,50,52,'#15151a',anchor='r',opsz=20,wght=600)
d.save('kvanttibussi')
