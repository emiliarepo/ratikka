from draw import *
F='Archivo';Y,K='#d8f01c','#101210'
d=Doc(Y)
th=math.radians(9.3)
def m(q):
    # on the ground: the side of the scooter becomes its bottom, then it is turned so that the stem points right
    x,y,z=q;X,Y,Z=x-.1,z*math.cos(th)+y*math.sin(th)+.062,-(y*math.cos(th)-z*math.sin(th))+.5
    a=math.radians(-68);return(X*math.cos(a)-Z*math.sin(a),Y,X*math.sin(a)+Z*math.cos(a))
V=((-.35,1.9,2.6),(0,.05,0),2450,590,712,(-.5,.8,-.25))
def scooter(c):
    def T(p,r,col,s=20,**k):c.tube([m(q) for q in p],r,col,s,**k)
    BL,GRY,OR='#1b1e1d','#c9d0cf','#ff5b2e'
    c.box((-.42,.085,-.075),(.36,.125,.075),GRY,m)
    for i in range(8):c.box((-.4+i*.09,.125,-.066),(-.4+i*.09+.086,.134,.066),'#262a29',m,bias=.02)
    c.box((-.42,.075,-.03),(.36,.087,.03),'#8b9493',m)
    def wheel(x,y=.105,r=.105):
        T([(x,y,-.026),(x,y,.026)],r,BL,36);T([(x,y,.0265),(x,y,.031)],r*.66,GRY,30,bias=.03);T([(x,y,.031),(x,y,.037)],r*.3,OR,20,bias=.06)
    wheel(-.53);wheel(.53)
    # rear arms and mudguard, fork, stem
    for z in(-.04,.04):T([(-.40,.105,z),(-.53,.105,z)],.012,GRY,8,bias=.02)
    arc=[(-.53+.125*math.cos(a),.105+.125*math.sin(a),0) for a in [math.radians(40+i*13) for i in range(9)]]
    for p,q in zip(arc,arc[1:]):
        f=[(p[0],p[1],-.036),(q[0],q[1],-.036),(q[0],q[1],.036),(p[0],p[1],.036)];c.face([m(v) for v in f],BL,two=True,bias=.03)
    T([(-.665,.13,-.02),(-.665,.13,.02)],.014,'#ff3b30',10)
    for z in(-.04,.04):T([(.53,.105,z),(.50,.24,z)],.013,GRY,10,bias=.03)
    T([(.5,.232,-.045),(.5,.232,.045)],.024,BL,14)
    T([(.34,.105,0),(.43,.15,0),(.485,.28,0)],.034,GRY,18)
    T([(.505,.22,0),(.482,.34,0)],.033,BL,18);T([(.482,.34,0),(.375,1.06,0)],.024,GRY,22);T([(.47,.42,0),(.455,.52,0)],.0262,OR,22,bias=.02)
    T([(.38,1.03,0),(.371,1.09,0)],.031,BL,18)
    T([(.373,1.075,-.13),(.373,1.075,.13)],.0145,GRY,14)
    for s in(1,-1):
        T([(.373,1.075,s*.13),(.36,1.075,s*.245)],.02,BL,16);T([(.36,1.075,s*.245),(.358,1.075,s*.252)],.021,OR,16,bias=.01);T([(.392,1.07,s*.12),(.41,1.06,s*.215)],.006,GRY,8,bias=.02)
    c.box((.335,1.08,-.045),(.40,1.1,.045),BL,m,bias=.03)
    T([(.40,.98,0),(.435,.975,0)],.022,'#f4f7ea',16)
    cable=[(.42,1.06,.1),(.47,.98,.06),(.475,.85,.035),(.46,.7,.03),(.475,.5,.035),(.49,.3,.03)];T(cable,.0045,'#101210',6,caps=False,bias=.03)
class Flat(Cam):
    """The same shape pressed flat on the ground along the light."""
    def face(s,pts,col,**k):
        p=[s.p((x-s.l[0]/s.l[1]*y,0,z-s.l[2]/s.l[1]*y)) for x,y,z in pts]
        if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))<0:p=p[::-1]     # one winding, so that overlaps stay filled
        s.faces.append('M'+'L'.join('%.1f %.1f'%q for q in p)+'Z')
f=Flat(*V);scooter(f);d.path(''.join(f.faces),'#93a80a',stroke='#93a80a',stroke_width=1.5,stroke_linejoin='round')
c=Cam(*V);scooter(c);c.draw(d)
d.lines(['Valmiiksi','kyljellään.'],50,1424,F,218,184,K,track=-.045,wdth=100,wght=800)
d.text('KAATUNUT',52,172,F,150,K,track=-.03,wdth=125,wght=900)
d.lines(['Toimitus jalkakäytävälle. Poikittain.','Nostaminen pystyyn ei kuulu hintaan.'],60,1712,F,38,48,K,wdth=100,wght=600)
d.save('kaatunut')
