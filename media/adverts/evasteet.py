from draw import *
F='Onest';P,Y,B='#f0297a','#ffe04a','#1c3df5'
d=Doc(P)
# the advert nobody gets to see
for k in range(28):
    a=k*2*math.pi/28;b=a+math.pi/28;d.poly([(600,900),(600+1500*math.cos(a),900+1500*math.sin(a)),(600+1500*math.cos(b),900+1500*math.sin(b))],'#f7468c')
d.circ(600,960,640,Y)
d.text('Vain tänään',600,206,'Unbounded',138,Y,'c',track=-.03,wght=850)
d.ell(600,1532,520,52,'#d99b12')
o='#ff7a1c'
def ball(x,y,r):d.circ(x,y,r,d.grad((x-r*.35,y-r*.4),None,[(0,'#ffc27a'),(.35,o),(1,'#a83406')],r*1.5))
def pipe(p,w):
    for ww,c in((w,'#7d2a08'),(w*.86,'#d6550f'),(w*.62,o),(w*.2,'#ffb46a')):d.path(p,None,stroke=c,stroke_width=n(ww),stroke_linecap='round',transform=f'translate({n(-(w-ww)*.16)} {n(-(w-ww)*.2)})')
pipe('M820 520C812 420 850 372 912 356',64)                                            # horn
for r_,c in((1,'#7d2a08'),(.93,'#d6550f'),(.8,o),(.62,'#3d1303')):d.path('M-60 -30C-10 -34 44 -78 60 -112C92 -70 92 70 60 112C44 78 -10 34 -60 30Z' if r_>.9 else 'M60 -112C34 -70 34 70 60 112C92 70 92 -70 60 -112Z',c,transform=f'translate(948 346) rotate(-16) scale({r_})')
pipe('M240 1130C60 1140 34 1040 40 930C46 830 90 800 220 806',56)                      # handle
pipe('M1000 1010H1150',44);ball(1152,1006,38)                                          # lever
for x in(250,590,930):pipe(f'M{x} 1440V1500',62);d.ell(x+10,1532,64,25,'#7d2a08');d.ell(x+6,1523,60,22,o)   # feet
d.text('ei koskaan enää',600,1722,'Unbounded',104,Y,'c',track=-.03,wght=850)
# the box
X,T,BW,BH=92,396,1016,1072
d.rect(X+6,T+26,BW-12,BH,'#4a0626',34,fill_opacity='.5',filter=d.blur(22));d.rect(X,T,BW,BH,'#ffffff',34)
d.lines(['Tämä juliste','käyttää','evästeitä.'],X+62,T+168,F,140,140,'#121521',track=-.035,wght=800)
d.lines(['Juliste ja sen 1 284 kumppania haluavat','muistaa, että seisoit tässä.'],X+66,T+544,F,44,58,'#555b6d',track=-.01,wght=450)
d.rect(X+60,T+668,BW-120,258,B,30)
d.text('Hyväksy kaikki',X+BW/2,T+833,F,112,'#ffffff','c',track=-.025,wght=750)
d.text('Lue 40 minuuttia',X+BW/2,T+1004,F,28,'#a2a6b1','c',wght=450)
d.save('evasteet')
