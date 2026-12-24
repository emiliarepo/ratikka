from draw import *
import random
F='Sora';BG,INK,LED='#c6d2da','#17222b','#7ff3ff'
d=Doc(BG);d.rect(0,0,1200,1800,d.grad((0,0),(0,1800),[(0,'#aebdc8'),(.5,'#cfd9df'),(1,'#e4e9ea')]))
N,RR,HH=8,1.0,.40
tl,rl=math.radians(-17),math.radians(20)
def m(q):   # lean: a little towards us and to the right
    x,y,z=q;y,z=y*math.cos(tl)-z*math.sin(tl),y*math.sin(tl)+z*math.cos(tl);return(x*math.cos(rl)+y*math.sin(rl),y*math.cos(rl)-x*math.sin(rl),z)
V=((0,-1.25,4.0),(.0,-.28,0),2090,560,640,(-.5,.75,.45))
def S(t,r):
    """Canopy height and shape: between two ribs the cloth is pulled in and up."""
    u=(t*N/(2*math.pi))%1;s=math.sin(math.pi*u);R=r*RR*(1-.085*s*r);return(R*math.cos(t),HH*(1-r**2.1)+.035*s*r*(1-r*.4),R*math.sin(t))
c=Cam(*V);M=12;K=10
inner=Cam(*V)
for i in range(N*M):
    a,b=2*math.pi*i/(N*M),2*math.pi*(i+1)/(N*M)
    for j in range(K):
        r,q=j/K,(j+1)/K;p=[m(S(a,r)),m(S(b,r)),m(S(b,q)),m(S(a,q))]
        if j==0:p=[p[0],p[2],p[3]]
        nn=cross(sub(p[1],p[0]),sub(p[-1],p[0]));ce=p[0]
        out=dot(nn,sub(ce,c.e))
        up=nn[1]>0
        c.face(p,'#33505f' if out>0 else '#2a4152',two=True,shade=1.25,sw=1.2)
c.draw(d)
# ribs and stretchers under the cloth
q=Cam(*V)
for i in range(N):
    t=2*math.pi*i/N
    for u in range(9):q.tube([m((S(t,u/9)[0],S(t,u/9)[1]-.012,S(t,u/9)[2])),m((S(t,(u+1)/9)[0],S(t,(u+1)/9)[1]-.012,S(t,(u+1)/9)[2]))],.0065,'#9fb0ba',6,caps=False)
    s_=S(t,.52);q.tube([m((s_[0],s_[1]-.015,s_[2])),m((0,.0,0))],.0065,'#c3ced5',6)
q.tube([m((0,.40,0)),m((0,-1.0,0))],.017,'#dfe6ea',16);q.tube([m((0,.03,0)),m((0,-.05,0))],.036,'#17222b',16)
seen=[f for f in q.faces]
q.draw(d)
h=Cam(*V)
h.tube([m((0,-.95,0)),m((0,-1.42,0))],[.043,.047],'#17222b',26);h.tube([m((0,-.955,0)),m((0,-.94,0))],.046,'#c9d3d8',26);h.tube([m((0,-1.42,0)),m((0,-1.435,0))],.044,'#c9d3d8',26);h.draw(d)
A,B=h.p(m((0,-1.06,.045))),h.p(m((0,-1.30,.047)))
ang=math.degrees(math.atan2(B[1]-A[1],B[0]-A[0]));L=math.dist(A,B)
d.open(transform=f'translate({n(A[0])} {n(A[1])}) rotate({n(ang)})');d.rect(0,-18,L,36,'#071015',9)
d.text('3/47',L/2,10,F,29,LED,'c',wght=600);d.close()
# rim: one light for every part of the update, three of them done
P=[]
for i in range(47):
    a=2*math.pi*(i+.0)/47+math.radians(62);P.append([h.p(m(S(a+o*2*math.pi/47,1.0))) for o in(.14,.32,.5,.68,.86)])
for i,p in enumerate(P):d.line(p,'#6f8796',9)
for i in(0,1,2):
    d.line(P[i],LED,30,stroke_opacity='.35',filter=d.blur(9));d.line(P[i],'#d9fdff',13)
# rain, equally heavy above and below the umbrella
r=random.Random(11)
for _ in range(330):
    x,y=r.random()*1300-20,r.random()*1330-60;l=26+r.random()*62;o=.25+.5*r.random()
    d.line([(x,y),(x-l*.16,y+l)],'#ffffff',n(1.6+r.random()*2),stroke_opacity=f'{o:.2f}')
d.lines(['Päivitetään 3/47.','Älä sulje','sateenvarjoa.'],66,1390,F,116,118,INK,track=-.05,wght=600)
d.path('M0 26A28 28 0 0 1 56 26ZM28 26V52',None,stroke=INK,stroke_width=6,stroke_linejoin='round',transform='translate(70 66)')
d.text('Älysateenvarjo',148,112,F,44,INK,track=-.03,wght=600)
d.text('Sateenpitävyys palautuu käyttöön päivityksen jälkeen.',68,1738,F,32,'#4a5d69',track=-.015,wght=400)
d.save('sateenvarjo')
