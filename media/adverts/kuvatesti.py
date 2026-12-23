from draw import *
import random
F='Schibsted';INK='#15131f';V='#4a2bd8'
GR,CR,GL='#1f7a4d','#f0e6c0','#16252c'
def tram(c,n_=4,m=lambda q:q,lit=False,g=GR,cr=CR,glass=GL,roof='#8d9694',ends=(1,1),doors=True):
    """Low-floor tram along x, centred at the origin; n_ modules of 4.6 m."""
    L=n_*4.6/2;w=1.2;f=lambda pts,col,**k:c.face([m(q) for q in pts],col,**k)
    if lit:glass='#ffdc8a'
    for i in range(n_*3):
        a=-L+i*4.6/3;b=a+4.6/3
        for s in (1,-1):
            def q(x0,x1,y0,y1,col,z0=w,z1=w,**k):
                p=[(x0,y0,s*z0),(x1,y0,s*z0),(x1,y1,s*z1),(x0,y1,s*z1)];f(p if s>0 else p[::-1],col,**k)
            q(a,b,.28,1.25,g);q(a,b,1.25,2.6,glass,flat=lit);q(a,b,2.6,3.05,cr);q(a,b,3.05,3.3,cr,w,w-.28)
            q(a,b,1.12,1.25,cr,w+.01,w+.01,bias=.05)
            if doors:
              for x in ((a,a+.09),(b-.09,b)):q(*x,1.25,2.6,g,w+.01,w+.01,bias=.05)
            if doors and i%3==1:
                q(a+.12,b-.12,.4,2.55,cr if not lit else g,w+.02,w+.02,bias=.08);q(a+.2,a+.72,.62,2.42,glass,w+.03,w+.03,bias=.12,flat=lit);q(b-.72,b-.2,.62,2.42,glass,w+.03,w+.03,bias=.12,flat=lit)
        f([(a,3.3,w-.28),(b,3.3,w-.28),(b,3.3,-w+.28),(a,3.3,-w+.28)],roof)
    for i in range(1,n_):
        x=-L+i*4.6
        c.box((x-.2,.3,-w-.015),(x+.2,3.31,w+.015),'#3a4043',m,bias=.1)
    for i in range(n_):
        x=-L+(i+.5)*4.6
        c.box((x-1.3,3.3,-.75),(x+1.2,3.62,.75),'#a7afac',m)
        if i%2==0:
            for s in (1,-1):
                for dx in (-.8,.8):c.tube([m((x+dx,.33,s*1.02)),m((x+dx,.33,s*1.14))],.33,'#30353a',16)
    for s in ends and (1,-1):
        X=s*L;N=s*(L+.75);T=s*(L+.28)
        prof=[(.28,X+s*.5),(.75,N),(1.35,N),(2.65,T),(3.05,T),(3.3,X)];cols=['#22282b',g,glass if not lit else '#28343a',cr,cr]
        for (y0,x0),(y1,x1),col in zip(prof,prof[1:],cols):
            a,b=w-.12,w-.12;p=[(x0,y0,s*a),(x0,y0,-s*a),(x1,y1,-s*b),(x1,y1,s*b)];f(p,col)
            for t in (1,-1):
                r=[(X,y0,t*w),(x0,y0,t*a),(x1,y1,t*b),(X,y1,t*w)];f(r if t*s>0 else r[::-1],glass if (col not in(g,cr,'#22282b')) else col)
        e=s*.03
        f([(T+e,2.72,s*.7),(T+e,2.72,-s*.7),(T+e,2.98,-s*.7),(T+e,2.98,s*.7)],'#1b1a16',bias=.1,flat=True)
        f([(T+2*e,2.77,s*.55),(T+2*e,2.77,-s*.1),(T+2*e,2.93,-s*.1),(T+2*e,2.93,s*.55)],'#ffb52e',bias=.15,flat=True)
        for z in (.78,-.78):
            p=[(N+e,.95+.15*math.sin(t*math.pi/6),z-s*.17*math.cos(t*math.pi/6)) for t in range(12)];f(p,'#fff7d8' if s>0 else '#ff4338',bias=.1,flat=True,two=True)
        c.tube([m((X+s*.33,1.45,-.1)),m((X+s*.73,1.7,-.1))],.01,'#111111',4)
def ground(c,d,col,rail='#c9ccca',m=lambda q:q,L=60,bed=None):
    def strip(z0,z1,k,y=0):
        # split so that nothing passes behind the camera
        pts=[(x,y,z) for z in (z0,) for x in range(-L,L+1,2)]+[(x,y,z1) for x in range(L,-L-1,-2)]
        q=[m(p) for p in pts];q=[p for p in q if dot(sub(p,c.e),c.f)>.6]
        if len(q)>2:d.poly([c.p(p) for p in q],k)
    if bed:strip(-1.7,1.7,bed)
    for z in (-.55,.55):strip(z-.045,z+.045,rail)
def tile(d,i,j,draw):
    s=360;x,y=48+i*372,452+j*372
    k=d.clip(f'<rect x="{x}" y="{y}" width="{s}" height="{s}"/>')
    d.open(clip_path=k);draw(d,x,y,s);d.close()
    d.circ(x+s-34,y+34,17,'#000',fill_opacity='.18',stroke='#fff',stroke_width=4)
def facade(d,x,y,w,h,col,win,nx,ny,mx=.5,lit=0,seed=1):
    r=random.Random(seed);d.rect(x,y,w,h,col)
    for a in range(nx):
        for b in range(ny):
            ww,hh=w/nx,h/ny;d.rect(x+(a+.5-mx/2)*ww,y+(b+.22)*hh,ww*mx,hh*.6,'#ffd37a' if r.random()<lit else win)
def a(d,x,y,s):
    d.rect(x,y,s,s,'#bcdcec');facade(d,x-10,y+20,170,230,'#d99b6c','#8a5a44',4,5);facade(d,x+160,y+60,120,190,'#e8d2a4','#a78b66',3,4);facade(d,x+280,y+34,100,216,'#c3705a','#7b4238',2,5)
    d.rect(x,y+232,s,128,'#9a9890');c=Cam((14.5,2.3,8.2),(2.2,1.5,0),420,x+165,y+190,(.5,.7,.6))
    ground(c,d,0,bed='#86847d');tram(c,3);c.draw(d)
def b(d,x,y,s):
    d.rect(x,y,s,s,'#131a33');facade(d,x,y+10,110,220,'#1f2848','#2d3860',3,6,lit=.35,seed=4);facade(d,x+255,y-10,110,240,'#1b2341','#2d3860',3,6,lit=.4,seed=6)
    d.rect(x,y+235,s,125,'#c9d3e6');c=Cam((17,1.9,.0),(0,1.75,0),900,x+180,y+200,(.9,.5,.1))
    ground(c,d,0,rail='#56617c',bed='#aab6cf')
    d.path(f'M{x+128} {y+262}L{x+20} {y+360}H{x+340}L{x+232} {y+262}Z',d.grad((0,y+255),(0,y+360),[(0,('#fff2b8',.85)),(1,('#fff2b8',0))]))
    tram(c,3,lit=True,g='#1c6d47');c.draw(d)
    for z in(.78,-.78):
        p=c.p((7.7,.95,z));d.circ(*p,58,d.grad(p,None,[(0,('#fff6cf',.95)),(.25,('#fff0b0',.45)),(1,('#fff0b0',0))],58))
    r=random.Random(8)
    for _ in range(80):d.circ(x+r.random()*s,y+r.random()*s,1+r.random()*2.6,'#ffffff',fill_opacity='.85')
def cc(d,x,y,s):
    d.rect(x,y,s,s,'#f6cf9d');d.circ(x+262,y+106,40,'#fff0cf');d.rect(x,y+150,s,90,'#e9a97c');d.path(f'M{x} {y+178}q60 -34 130 -14q80 -30 150 4q50 -20 80 -4v40H{x}Z','#9b6b6b')
    d.rect(x,y+206,s,154,'#5f8ba0')
    for i in range(26):d.rect(x+(i*97)%330,y+290+(i*37)%66,26+(i*13)%40,2.4,'#f6cf9d',fill_opacity='.6')
    c=Cam((0,3.1,26),(0,1.6,0),560,x+180,y+176,(.35,.6,.7))
    tram(c,3,ends=(1,1));c.draw(d)
    d.rect(x,y+206,s,24,'#8b7f79');d.rect(x,y+206,s,5,'#b7aaa0')
    for k in range(4):d.path(f'M{x-50+k*120} {y+300}v-40a50 42 0 0 1 100 0v40h20v-72h-140v72Z','#776c68')
def dd(d,x,y,s):
    d.rect(x,y,s,s,d.grad((0,y),(0,y+s),[(0,'#4f9fd0'),(1,'#cfe8f0')]))
    for u in(0,1):d.ell(x+70+u*190,y+70+u*96,80,17,'#fff',fill_opacity='.65')
    c=Cam((4.2,2.6,8.5),(0,4.35,0),560,x+180,y+170,(.4,.8,.5))
    for i in range(6):
        X=-6+i*2
        c.face([(X,3.3,.9),(X+2,3.3,.9),(X+2,3.3,-.9),(X,3.3,-.9)],'#8d9694',two=True)
        c.face([(X,2.2,1.2),(X+2,2.2,1.2),(X+2,3.05,1.2),(X,3.05,1.2)],CR);c.face([(X,3.05,1.2),(X+2,3.05,1.2),(X+2,3.3,.92),(X,3.3,.92)],CR)
    c.face([(X:=-9,.9,1.2),(9,.9,1.2),(9,2.2,1.2),(X,2.2,1.2)],GL)
    c.box((-1.3,3.3,-.7),(1.1,3.55,.7),'#a7afac')
    for z in(-.45,.45):
        c.tube([(-.9,3.6,z),(.9,4.45,z*.8)],.05,'#2b2f33',8);c.tube([(.9,4.45,z*.8),(-.35,5.42,z*.7)],.035,'#2b2f33',8)
    c.tube([(-.35,5.42,-.95),(-.35,5.42,.95)],.035,'#b8402c',8);c.tube([(-.35,5.5,-.7),(-.35,5.5,.7)],.04,'#2b2f33',8);c.tube([(.9,4.45,-.42),(.9,4.45,.42)],.05,'#2b2f33',8)
    c.draw(d);A,B=c.p((-9,5.55,0)),c.p((3.6,5.55,0));d.line([A,B],'#20262b',3.4)
    A,B=c.p((-9,6.35,0)),c.p((3.6,6.1,0));d.line([A,B],'#20262b',2)
    for X in(-5,-2,.7):d.line([c.p((X,5.55,0)),c.p((X,6.25,0))],'#20262b',1.4)
def e(d,x,y,s):
    # rye loaf, photographed as if it were a vehicle
    d.rect(x,y,s,s,'#b9c3bd');d.rect(x,y+196,s,164,'#d8b78a')
    for k in range(5):d.line([(x,y+212+k*k*8+k*6),(x+s,y+212+k*k*8+k*6)],'#c19b6c',2.2)
    d.ell(x+188,y+268,164,27,'#5b3a1e',fill_opacity='.55',filter=d.blur(9))
    body=f'M{x+30} {y+222}C{x+26} {y+150} {x+92} {y+104} {x+186} {y+104}C{x+288} {y+104} {x+338} {y+156} {x+334} {y+224}C{x+332} {y+262} {x+288} {y+272} {x+184} {y+272}C{x+76} {y+272} {x+32} {y+262} {x+30} {y+222}Z'
    k=d.clip(f'<path d="{body}"/>')
    d.path(body,d.grad((x+150,y+128),None,[(0,'#8a5530'),(.55,'#5f3519'),(1,'#33190b')],215))
    d.open(clip_path=k)
    for t in range(5):
        X=x+72+t*54;b_=26-abs(t-2)*3
        d.path(f'M{X} {y+122+abs(t-2)*9}Q{X+34} {y+140} {X+30} {y+206}Q{X+4} {y+180} {X-b_/3:.0f} {y+138+abs(t-2)*6}Z','#c08a55')
        d.path(f'M{X+2} {y+124+abs(t-2)*9}Q{X+30} {y+144} {X+30} {y+204}','none'if 0 else None,stroke='#2c1508',stroke_width=3.4)
    r=random.Random(3)
    for _ in range(420):
        u=r.gauss(0,.42);v=r.random()**1.6;X=x+182+u*150;Y=y+110+v*105+abs(u)*40
        d.circ(X,Y,.7+r.random()*1.9,'#f3e7d2',fill_opacity=f'{.75-.5*v:.2f}')
    d.path(f'M{x+58} {y+178}C{x+76} {y+134} {x+130} {y+117} {x+188} {y+116}',None,stroke='#e9c9a0',stroke_width=7,stroke_opacity='.35',stroke_linecap='round')
    d.path(f'M{x+30} {y+240}Q{x+184} {y+292} {x+334} {y+240}V{y+290}H{x+30}Z','#1d0c04',fill_opacity='.45');d.close()
    for u,v,q in((60,284,4),(300,290,5),(318,281,3),(96,293,3),(262,300,3)):d.circ(x+u,y+v,q,'#6b3d1c')
def ff(d,x,y,s):
    d.rect(x,y,s,s,'#dfe6ea');c=Cam((0,3.4,0),(30,2.5,0),330,x+180,y+176,(-.6,.7,.2))
    d.rect(x,y+186,s,180,'#a9a49a')
    for side,col in((1,'#cf9c78'),(-1,'#8fa1a3')):
        for k in range(12,0,-1):
            X=k*5;cl=mix(mix(col,'#f3e2c0',.25*(k%2)),'#dfe6ea',min(.75,k/17));q=[(X-.0,0,side*6),(X+5,0,side*6),(X+5,14+k%3*1.6,side*6),(X,14+k%3*1.6,side*6)]
            d.poly([c.p(p) for p in q],cl)
            for fl in range(4):
                for u in(1,3):d.poly([c.p(p) for p in[(X+u,1.6+fl*3.2,side*6),(X+u+1.1,1.6+fl*3.2,side*6),(X+u+1.1,3.6+fl*3.2,side*6),(X+u,3.6+fl*3.2,side*6)]],mix(cl,'#3b3836',.5))
    ground(c,d,0,rail='#e8e8e2',bed='#918c83');mv=lambda q:(q[0]+30,q[1],q[2])
    tram(c,3,mv);c.draw(d)
    d.line([c.p((1.5,6,0)),c.p((60,5.8,0))],'#4d5357',1.6)
def gg(d,x,y,s):
    d.rect(x,y,s,s,'#5d5f5e');r=random.Random(5)
    for j in range(5):
        for i in range(9):d.rect(x-20+i*46+(j%2)*22,y+262+j*24,43,21,mix('#77756f','#8f8c84',r.random()),4)
    d.rect(x,y,s,128,GR);d.rect(x,y,s,20,CR);d.rect(x,y+122,s,8,'#124a2e');d.rect(x,y+130,s,100,'#1b1e20')
    d.path(f'M{x+20} {y+130}h320l-26 34h-268Z','#0f1112')
    for X in(96,264):
        d.circ(x+X,y+206,62,'#2a2e31');d.circ(x+X,y+206,57,d.grad((x+X-22,y+178),None,[(0,'#aeb6b8'),(1,'#5a6266')],80));d.circ(x+X,y+206,43,'#474e52');d.circ(x+X,y+206,17,'#c46a2b');d.circ(x+X,y+206,8,'#7e3f16')
        for t in range(6):d.circ(x+X+30*math.cos(t*1.047),y+206+30*math.sin(t*1.047),4,'#9aa3a6')
    d.rect(x+96,y+182,168,24,'#363c40',6);d.rect(x+150,y+158,60,50,'#40474b',5)
    for t in range(5):d.rect(x+158,y+164+t*8,44,4,'#8d979b',2)
    d.rect(x,y+264,s,9,'#d9dddb');d.rect(x,y+273,s,7,'#6d7272')
    d.path(f'M{x} {y+20}H{x+s}V{y+48}L{x} {y+78}Z','#fff',fill_opacity='.08')
def hh(d,x,y,s):
    # from a window above
    d.rect(x,y,s,s,'#6f7674')
    c=Cam((3,21,11),(-.3,1,.4),560,x+180,y+176,(.3,.85,.45))
    def mv(q,a=.62):return(q[0]*math.cos(a)-q[2]*math.sin(a),q[1],q[0]*math.sin(a)+q[2]*math.cos(a))
    for k in range(-9,10):
        for z in range(-9,10):
            if(k+z)%2==0:d.poly([c.p(p) for p in[(k*1.5,0,z*1.5),(k*1.5+1.4,0,z*1.5),(k*1.5+1.4,0,z*1.5+1.4),(k*1.5,0,z*1.5+1.4)]],'#777f7c')
    ground(c,d,0,m=mv,L=16,bed='#5d6462')
    d.poly([c.p(mv(p)) for p in[(-4.9,0,-1.2),(5.4,0,-1.2),(4.2,0,-2.9),(-6.1,0,-2.9)]],'#2c3231',fill_opacity='.5')
    tram(c,2,mv,doors=False);c.draw(d)
    for(X,Z,k)in((-3.4,2.4,'#c9472f'),(-2.3,3.3,'#e8dcc0'),(3.4,-3,'#2d4d78')):
        p=c.p((X,0,Z));d.ell(p[0]+7,p[1]+3,13,7,'#2c3231',fill_opacity='.5');d.circ(*p,11,k);d.circ(p[0]-1,p[1]-3,6,mix(k,'#ffffff',.25))
def ii(d,x,y,s):
    d.rect(x,y,s,s,d.grad((0,y),(0,y+230),[(0,'#3b3560'),(1,'#d07a72')]));d.path(f'M{x} {y+212}V{y+120}h50v-26h44v40h52v-24h30v90Z','#2b2748');d.path(f'M{x+360} {y+212}V{y+96}h-60v30h-44v86Z','#2b2748')
    d.rect(x,y+206,s,154,'#3a3554')
    c=Cam((-15,2.4,7.4),(-2.6,1.6,0),470,x+196,y+190,(-.4,.7,.5));ground(c,d,0,rail='#d79a8f',bed='#332e4b')
    d.path(f'M{x+60} {y+290}q30 -16 120 -8t150 6q20 14 -60 22t-190 0q-40 -8 -20 -20Z','#d07a72',fill_opacity='.45')
    tram(c,3,lit=True,g='#1b5f45',cr='#d9c79f');c.draw(d)
    r=random.Random(2)
    for _ in range(60):
        X,Y=x+r.random()*380,y+r.random()*360;d.line([(X,Y),(X-7,Y+26)],'#e9dff0',1.5,stroke_opacity='.45')
d=Doc('#ffffff')
d.lines(['Valitse kaikki','ruudut, joissa on','raitiovaunu.'],46,148,F,126,122,INK,track=-.022,wght=760)
for k,t in enumerate((a,b,cc,hh,dd,e,gg,ii,ff)):tile(d,k%3,k//3,t)
# footer
y=1600
d.rect(812,y,340,104,V,14);d.text('Vahvista',982,y+69,F,52,'#fff','c',wght=700)
def ic(x,p):d.path(p,None,stroke='#6d6a7c',stroke_width=6,stroke_linecap='round',stroke_linejoin='round',transform=f'translate({x} {y+52})')
ic(76,'M22 -10A25 25 0 1 0 24 8M24 -28V-9H5');ic(166,'M-24 14V2A24 24 0 0 1 24 2V14M-24 4h8v20h-8ZM24 4h-8v20h8Z');ic(256,'M25 0A25 25 0 1 1 -25 0A25 25 0 1 1 25 0ZM0 -2V13M0 -13V-12')
d.text('Varmistamme, että odotat raitiovaunua etkä ole itse raitiovaunu.',48,1759,F,26,'#5d5a6b',wght=450)
d.path('M0 0h11v28h-11ZM17 0h11v11h-11ZM17 17h11v11h-11Z',V,transform='translate(972 1737)')
d.text('Ihmiskoe',1152,1761,F,29,INK,'r',wght=750)
d.save('kuvatesti')
