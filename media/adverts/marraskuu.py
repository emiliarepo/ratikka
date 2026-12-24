from draw import *
import random
F='Josefin';r=random.Random(8);d=Doc('#a9adac')
d.rect(0,0,1200,1260,d.grad((0,0),(0,1260),[(0,'#8e9394'),(1,'#c4c6c2')]))
for i,(y,c) in enumerate(((520,'#a4a8a7'),(600,'#979c9c'),(690,'#878d8e'))):
    d.path(f'M0 {y}Q{160+i*90} {y-70} {330+i*40} {y-14}T{700+i*60} {y-20}T1200 {y-40}V1260H0Z',c)
# a wet square with one lamp, two umbrellas and no one going anywhere
d.path('M0 900H1200V1260H0Z','#6d7375')
for x,w,h in((0,210,300),(190,170,240),(800,190,270),(970,230,340)):
    d.rect(x,900-h,w,h+4,'#5d6365')
    for a in range(int(w//58)):
        for b in range(int(h//70)):
            d.rect(x+22+a*56,900-h+28+b*66,24,36,'#e2c98a' if (a*3+b*5+x)%17==0 else '#4b5153')
d.poly([(600,900),(600,900),(860,1260),(340,1260)],'#7f8587')
for i in range(26):
    y=915+i*13;w=30+r.random()*200;x=r.random()*1100;d.rect(x,y,w,3.5,'#8f9597')
d.rect(590,520,12,520,'#34393b');d.path('M596 530Q596 470 660 470H690',None,stroke='#34393b',stroke_width=11);d.path('M664 470H722L712 498H674Z','#34393b');d.path('M676 500L560 1040H840L710 500Z','#f0dfae',fill_opacity='.22');d.ell(700,1040,150,20,'#f0dfae',fill_opacity='.4')
def person(x,y,s,c):
    d.open(transform=f'translate({x} {y}) scale({s})')
    d.path('M-26 0V-70M20 0V-70',None,stroke='#2b3032',stroke_width=17);d.path('M-46 -56L-34 -190Q0 -222 34 -190L46 -56Z','#33393c')
    d.path('M0 -190V-290',None,stroke='#22272a',stroke_width=6);d.path('M-104 -238Q-88 -330 0 -334Q88 -330 104 -238Q78 -258 52 -238Q26 -258 0 -238Q-26 -258 -52 -238Q-78 -258 -104 -238Z',c);d.close()
person(430,1110,1.0,'#454c4f');person(720,1078,.82,'#b4452f')
for _ in range(330):
    x,y=r.random()*1230,r.random()*1260;l=30+r.random()*50;d.path(f'M{n(x)} {n(y)}l{n(-l*.22)} {n(l)}',None,stroke='#e3e6e5',stroke_width=2.4,stroke_opacity='.5')
d.rect(0,1260,1200,540,'#ece7da');d.rect(0,1260,1200,12,'#3a3f41')
d.text('MARRASKUU',600,1450,F,1068/width('MARRASKUU',F,1,.01,wght=700),'#33383a','c',track=.01,wght=700)
d.text('Nyt ympäri vuoden.',600,1552,F,84,'#b4452f','c',wght=600)
d.text('Matkatoimisto Harmaa',600,1660,F,50,'#33383a','c',track=.03,wght=700)
d.text('Valoisaa 0–6 tuntia päivässä. Kaikissa huoneissa on ikkuna.',600,1728,F,39,'#5b6164','c',wght=500)
d.save('marraskuu')
