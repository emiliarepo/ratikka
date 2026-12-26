from draw import *
F='Familjen';d=Doc('#f2f1ee');K='#101010'
d.rect(0,0,1200,1190,d.grad((600,480),None,[(0,'#ffffff'),(1,'#d5d3cd')],900))
c=Cam((4.6,3.0,8.2),(0,1.55,0),2080,600,640,(-.6,.8,.45))
c.box((-1.15,-1.2,-1.15),(1.15,1.0,1.15),'#fafaf8');c.draw(d)
c.box((-.16,1.0,-.16),(.16,1.12,.16),'#2b2d30');c.draw(d)
m=lambda q:(q[0],1.22+(q[1])*.96,q[2]+q[1]*-.22)
c.box((-.42,0,-.06),(.42,1.5,.06),'#17181b',m);c.face([m((-.36,.1,.064)),m((.36,.1,.064)),m((.36,1.4,.064)),m((-.36,1.4,.064))],'#2f6bff',two=True,bias=.2,flat=True)
c.draw(d)
# many fingerprints
P=[c.p(m((x,y,.066))) for x,y in((-.12,1.05),(.14,.86),(-.02,.6),(.2,.42),(-.2,.34),(.05,1.22))]
for i,(x,y) in enumerate(P):
    for q in range(1,4):d.ell(x,y,q*7,q*9,None,stroke='#ffffff',stroke_width=2.6,stroke_opacity='.55',transform=f'rotate({i*31} {n(x)} {n(y)})')
# glass case
a,b=1.02,2.95;V={(x,y,z):c.p((x*1.0,y,z*1.0)) for x in(-1,1) for y in(a,b) for z in(-1,1)}
d.poly([V[-1,a,1],V[1,a,1],V[1,b,1],V[-1,b,1]],'#bfe0ea',fill_opacity='.2');d.poly([V[1,a,1],V[1,a,-1],V[1,b,-1],V[1,b,1]],'#9ecbd8',fill_opacity='.28');d.poly([V[-1,b,1],V[1,b,1],V[1,b,-1],V[-1,b,-1]],'#e6f6fa',fill_opacity='.5')
for p,q in(((-1,a,1),(1,a,1)),((1,a,1),(1,a,-1)),((-1,b,1),(1,b,1)),((1,b,1),(1,b,-1)),((1,b,-1),(-1,b,-1)),((-1,b,-1),(-1,b,1)),((-1,a,1),(-1,b,1)),((1,a,1),(1,b,1)),((1,a,-1),(1,b,-1))):d.line([V[p],V[q]],'#6fa5b5',5)
s,e=V[-1,b,1],V[1,a,1];d.poly([(s[0]+60,s[1]+30),(s[0]+130,s[1]+34),(s[0]+20,s[1]+330),(s[0]+16,s[1]+180)],'#ffffff',fill_opacity='.5')
d.rect(0,1190,1200,610,K)
d.text('Älä koske',54,1416,F,232,'#ffffff',track=-.045,wght=700)
d.text('Kosketusnäytön historia',62,1524,F,88,'#ffffff',track=-.025,wght=500)
d.text('Vitriinimuseo',62,1716,F,60,'#8fb0ff',track=-.02,wght=700)
d.lines(['Näyttely käynnistyy','koskettamalla.'],1138,1668,F,42,52,'#c9c9c5',anchor='r',wght=400)
d.save('vitriinimuseo')
