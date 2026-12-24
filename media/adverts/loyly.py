from draw import *
import random
F='Fraunces';BR,CR,OR,MID='#33130e','#f3e3c3','#ee6a24','#5a2318'
r=random.Random(4);d=Doc(BR)
def cut(x,y,l,w,col,a=0):
    """One gouge mark of the lino knife."""
    c_,s_=math.cos(a),math.sin(a);p=lambda u,v:f'{n(x+u*c_-v*s_)} {n(y+u*s_+v*c_)}'
    d.path(f'M{p(0,0)}Q{p(l*.4,-w)} {p(l,0)}Q{p(l*.5,w)} {p(0,0)}Z',col)
# boards of the sauna wall, cut with grain
for k in range(9):
    x=k*134-4;d.rect(x,0,128,1800,MID)
    for _ in range(34):cut(x+14+r.random()*100,r.random()*1800,60+r.random()*170,1.6+r.random()*2.2,BR,math.pi/2+r.uniform(-.02,.02))
# benches on both sides
for y in(1330,1560):
    for a,b in((0,300),(900,1200)):
        d.rect(a,y,b-a,34,CR);d.rect(a,y+34,b-a,12,OR);d.rect(a,y+46,b-a,46,BR)
        for _ in range(9):cut(a+r.random()*(b-a-110),y+6+r.random()*22,60+r.random()*70,2,BR)
# steam: grows out of the stones and carries the words
P=[(600,1240,58),(560,1180,84),(655,1150,92),(520,1090,110),(690,1066,120),(420,1000,150),(600,980,190),(800,975,160),(230,880,176),(960,880,196),(130,700,170),(1070,700,170),(110,500,170),(1090,500,176),(150,290,180),(1040,290,186),(320,180,150),(520,150,140),(720,160,140),(890,180,150),(600,560,520),(330,640,330),(880,640,330)]
for x,y,q in P:d.circ(x,y,q+13,BR)
for x,y,q in P:d.circ(x,y,q,CR)
for x,y,q in P[8:20]:                          # shaded rims, in strokes that follow the curl
    a0=math.atan2(y-600,x-600)
    for t in range(-7,8):
        a=a0+t*.13;rr=q-16-abs(t)*.6
        for g in range(3-abs(t)//3):cut(x+(rr-g*17)*math.cos(a),y+(rr-g*17)*math.sin(a),30-g*5,4.2,OR if g==0 else BR,a+math.pi/2)
for x,y,q in P[1:6]:
    s=1 if x>600 else -1
    for t in range(6):a=(0 if s>0 else math.pi)+(t-2.5)*.17;cut(x+(q-15)*math.cos(a),y+(q-15)*math.sin(a),24,4,OR,a+math.pi/2)
# stove: a server rack with stones on it
X,Y,WW=386,1330,428
d.rect(X-14,Y-14,WW+28,500,BR);d.rect(X,Y,WW,470,CR);d.rect(X+16,Y+16,WW-32,470,BR)
for k in range(6):
    y=Y+30+k*66;d.rect(X+30,y,WW-60,54,OR if k%2==0 else '#c94f17')
    for t in range(13):d.rect(X+46+t*18,y+11,8,32,BR,3)
    d.circ(X+WW-112,y+27,10,CR);d.circ(X+WW-82,y+27,10,CR if k not in(1,4) else BR);d.rect(X+WW-62,y+16,16,22,BR,3)
for x,y,w,h_,a in((410,1300,74,46,-8),(486,1294,80,52,6),(566,1300,78,46,-4),(642,1294,84,54,5),(722,1300,82,46,-6),(790,1306,50,38,8),(446,1246,78,50,10),(526,1240,84,52,-7),(612,1242,86,50,5),(694,1246,80,50,-9),(764,1258,56,40,12)):
    d.open(transform=f'rotate({a} {x} {y})');d.path(f'M{x-w/2} {y+h_*.2}Q{x-w*.46} {y-h_*.5} {x-w*.1} {y-h_*.52}Q{x+w*.42} {y-h_*.54} {x+w/2} {y+h_*.06}Q{x+w*.5} {y+h_*.5} {x+w*.06} {y+h_*.5}Q{x-w*.44} {y+h_*.54} {x-w/2} {y+h_*.2}Z','#8d3a1c',stroke=BR,stroke_width=7)
    for t in range(3):cut(x-w*.28,y-h_*.26+t*8,w*(.5-.1*t),3,CR if t==0 else OR)
    d.close()
# bucket and ladle on the bench
bx,by=1010,1330
d.path(f'M{bx-74} {by-124}H{bx+74}L{bx+60} {by}H{bx-60}Z',CR,stroke=BR,stroke_width=9,stroke_linejoin='round')
for t in range(-2,3):d.line([(bx+t*27,by-118),(bx+t*22,by-6)],BR,4)
for y,w in((by-98,143),(by-34,130)):d.rect(bx-w/2,y,w,14,OR);
d.ell(bx,by-124,74,15,BR);d.ell(bx,by-122,62,9,OR)
d.line([(bx-18,by-126),(bx+96,by-236)],BR,24);d.line([(bx-18,by-126),(bx+96,by-236)],CR,11)
kw=dict(track=-.02,opsz=144,wght=800,SOFT=0,WONK=0)
d.lines(['Tämän löylyn','takana on 40 000','kysymystä, joihin','kukaan ei tarvinnut','vastausta.'],600,302,F,122,134,BR,anchor='c',**kw)
# plate with the name
d.rect(0,1660,1200,140,OR);d.rect(0,1660,1200,8,BR)
d.text('Turha Löyly',60,1757,F,78,BR,track=-.015,opsz=144,wght=900,SOFT=0,WONK=0)
d.lines(['Löyly on lämmintä,','vaikka vastaus olisi väärä.'],1140,1720,F,35,42,BR,anchor='r',opsz=20,wght=650,SOFT=0,WONK=0)
d.save('loyly')
