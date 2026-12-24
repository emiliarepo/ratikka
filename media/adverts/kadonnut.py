from draw import *
import random
F='Rubik';r=random.Random(5);d=Doc('#a8a49b')
# taped to a concrete wall, printed at home
for _ in range(900):d.circ(r.random()*1200,r.random()*1800,1+r.random()*5,r.choice(('#9a958b','#b6b2a9','#8d897f')),fill_opacity='.6')
for x,y in((90,70),(1110,70),(90,1730),(1110,1730)):d.circ(x,y,20,'#7c776d')
def sheet(x,y,k,deep):
    d.open(transform=f'translate({n(x)} {n(y)}) scale({k:.4f})')
    if deep==0:d.rect(22,26,1000,1560,'#3c3831',fill_opacity='.4',filter=d.blur(18))
    d.rect(0,0,1000,1560,'#fdfdfb');K='#141414'
    d.text('KADONNUT',500,212,F,914/width('KADONNUT',F,1,-.02,wght=900),K,'c',track=-.02,wght=900)
    d.text('Juliste',500,316,F,84,K,'c',wght=500)
    a,b,w,h=250,366,500,780;d.rect(a-6,b-6,w+12,h+12,K)
    if deep<4:sheet(a,b,w/1000,deep+1)
    else:d.rect(a,b,w,h,'#dddddd')
    d.lines(['Nähty viimeksi tässä.'],500,1250,F,72,60,K,anchor='c',track=-.02,wght=700)
    d.text('Valkoinen, A4, hieman vinossa.',500,1318,F,46,K,'c',wght=400)
    # strips to tear off, all but one gone
    for i in range(9):
        u=20+i*107
        if i in(1,2,4,5,6,8):d.path(f'M{u} 1562V{1384+(i*7)%5*4}l22 9l26 -12l28 13l31 -8V1562Z','#a8a49b' if deep==0 else '#cfcfca')
        else:
            d.path(f'M{u} 1372V1560',None,stroke='#8c8c88',stroke_width=2.5,stroke_dasharray='9 9')
            d.open(transform=f'translate({u+66} 1546) rotate(-90)');d.text('Tämä on lappu',0,0,F,23,K,wght=500);d.close()
    d.path('M0 1372H1000',None,stroke='#b5b5b0',stroke_width=2,stroke_dasharray='10 10')
    d.close()
d.open(transform='rotate(-1.6 600 900)');sheet(100,96,1.0,0)
for x,y,q in((40,70,-38),(960,64,36),(46,1420,30),(1010,1440,-34)):
    d.open(transform=f'translate({x+60} {y+30}) rotate({q})');d.rect(-86,-30,172,60,'#d9c68c',fill_opacity='.78');d.close()
d.close()
d.save('kadonnut')
