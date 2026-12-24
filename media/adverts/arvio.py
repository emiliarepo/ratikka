from draw import *
import random
F='Bricolage';K='#1c1a4a';r=random.Random(9)
d=Doc('#c9c3b4')
# the wall itself, tile by tile
for j in range(16):
    for i in range(-1,9):
        x=i*150+(j%2)*75;y=j*120;c=mix('#f4efe2','#e2dac7',r.random())
        d.rect(x,y,144,114,c,5);d.path(f'M{x+10} {y+104}V{y+12}H{x+132}',None,stroke='#ffffff',stroke_width=5,stroke_opacity='.75',stroke_linecap='round',stroke_linejoin='round')
d.rect(0,0,1200,1800,d.grad((0,0),(1200,1800),[(0,('#ffffff',.18)),(.5,('#ffffff',0)),(1,('#5b4a2e',.3))]))
d.path('M1040 0L1010 116L1052 236L1022 330',None,stroke='#8d846f',stroke_width=5,stroke_linejoin='round');d.path('M1052 236L1112 290',None,stroke='#8d846f',stroke_width=4)
# a label stuck on it
d.rect(74,424,1052,1100,'#6b5f45',10,fill_opacity='.45',filter=d.blur(16));d.rect(66,404,1068,1100,K,10)
d.lines(['Miten tämä','seinä suoriutui','tänään?'],124,582,F,158,150,'#ffffff',track=-.03,opsz=96,wdth=92,wght=800)
def star(x,y,q,c,**kw):d.poly([(x+(q if k%2==0 else q*.47)*math.sin(k*math.pi/5),y-(q if k%2==0 else q*.47)*math.cos(k*math.pi/5)) for k in range(10)],c,stroke_linejoin='round',**kw)
for i in range(5):
    on=i<2;star(214+i*193,1134,80,'#ffb91f' if on else K,stroke='#ffb91f' if on else '#7f7bc4',stroke_width=13)
d.text('Oli paikallaan',124,1298,F,44,'#c5c2f0',opsz=20,wdth=100,wght=500);d.text('Kantoi katon',1076,1298,F,44,'#c5c2f0','r',opsz=20,wdth=100,wght=500)
d.rect(124,1350,952,3,'#4a4691')
d.lines(['Edellinen matkustaja antoi kaksi tähteä.','Seinä on tietoinen asiasta.'],124,1414,F,42,52,'#ffffff',opsz=20,wdth=100,wght=400)
d.save('arvio')
