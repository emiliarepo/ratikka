from draw import *
F='Epilogue';d=Doc('#bfe3ea');K='#122a3b'
d.rect(0,0,1200,1800,d.grad((0,0),(0,1300),[(0,'#8fd0dd'),(1,'#e6f3ee')]))
# houses at the edges, the pavement far below
def house(x,w,c,s):
    d.rect(x,0,w,1330,c)
    for j in range(5):
        for i in range(2):
            a=x+w*(.16+.42*i);d.rect(a,60+j*250,w*.27,150,s);d.rect(a,60+j*250,w*.27,14,mix(c,'#000000',.28));d.rect(a+w*.127,60+j*250,6,150,c);d.rect(a-8,210+j*250,w*.27+16,14,mix(c,'#ffffff',.35))
house(0,250,'#e8a88f','#51707c');house(950,250,'#f0cf8e','#5a7681')
d.rect(0,1330,1200,470,K);d.rect(0,1310,1200,26,'#8fa3a8')
# grand piano on its rope
d.path('M600 -10V260',None,stroke='#5c4322',stroke_width=11);d.path('M600 250L312 520M600 250L838 606M600 250L548 462',None,stroke='#5c4322',stroke_width=8);d.circ(600,252,17,'#c9882f')
d.open(transform='rotate(5 600 560)')
c=Cam((5.2,3.6,7.4),(0,0,0),1330,600,600,(-.5,.85,.5))
O=[(-2,.95),(2,.95),(2,.1),(1.75,-.45),(1.1,-.75),(.6,-1.25),(.25,-1.95),(-.6,-2.35),(-1.45,-2.25),(-2,-1.6)]
top=[(x,.36,z) for x,z in O];bot=[(x,-.36,z) for x,z in O]
c.face(top,'#23262d',two=True);
for i in range(len(O)):j=(i+1)%len(O);c.face([bot[i],bot[j],top[j],top[i]],'#1b1d23',two=True)
c.box((-1.92,-.16,.95),(1.92,-.02,1.5),'#1b1d23');c.box((-1.75,-.02,1.0),(1.75,.03,1.46),'#fbf7ea',bias=.1)
for i in range(20):
    if i%7 not in(2,6):c.box((-1.75+(i+1)*.1667-.05,.03,1.0),(-1.75+(i+1)*.1667+.05,.09,1.27),'#15161a',bias=.25)
for x,z in((-1.7,.9),(1.7,.9),(-.8,-1.9)):c.tube([(x,-.36,z),(x,-1.6,z)],[.13,.07],'#1b1d23',10);c.tube([(x,-1.6,z),(x,-1.72,z)],.1,'#c9a04a',10)
c.draw(d);d.close()
# somebody who has just stepped aside
d.ell(640,1318,150,13,'#5f787e');d.path('M800 1270V1318M818 1270V1318',None,stroke=K,stroke_width=11);d.path('M784 1284L792 1216Q809 1196 826 1216L834 1284Z','#c2362b');d.path('M828 1222L852 1190',None,stroke='#c2362b',stroke_width=11,stroke_linecap='round');d.circ(808,1184,16,'#e6b894');d.path('M824 1184a16 16 0 0 1 -26 12q-8 -14 4 -28Z','#4a2f22')
d.lines(['Korvaamme myös sen,','mitä ei tapahtunut.'],62,1472,F,102,112,'#ffffff',track=-.045,wght=700)
d.text('Jossittelu',66,1724,F,58,'#ffd36b',track=-.03,wght=800)
d.lines(['Viime vuonna sitä ei tapahtunut','41 200 kertaa.'],1134,1682,F,37,50,'#bfd3d8',anchor='r',track=-.01,wght=400)
d.save('jossittelu')
