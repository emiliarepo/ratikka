from draw import *
F='Hanken';G,CREAM='#143b33','#f6ead8'
d=Doc('#c9a592')
# stairwell wall
d.rect(1060,0,140,1800,d.grad((1060,0),(1200,0),[(0,'#a98170'),(.4,'#c7a08d'),(1,'#d6b4a2')]))
d.circ(1140,640,30,'#8d6656',filter=d.blur(6));d.circ(1136,632,28,'#f3e8dc');d.circ(1136,632,12,'#c8a46a')
# door frame and leaf
d.rect(1020,0,58,1800,d.grad((1020,0),(1078,0),[(0,'#0b231e'),(.22,'#2a5b50'),(1,'#1b463c')]))
d.rect(0,0,1020,1800,d.grad((0,0),(1020,1100),[(0,'#1f5247'),(.55,G),(1,'#0f2f28')]))
# window into the hall
X,Y,WW,HH=436,224,350,790
d.rect(X-26,Y-26,WW+52,HH+52,d.grad((X,Y),(X+WW,Y+HH),[(0,'#0a211c'),(1,'#2f6a5c')]),12);d.rect(X-12,Y-12,WW+24,HH+24,'#0a1f1a',6)
k=d.clip(f'<rect x="{X}" y="{Y}" width="{WW}" height="{HH}"/>');d.open(clip_path=k)
d.rect(X,Y,WW,HH,d.grad((X+160,Y+160),None,[(0,'#ffe0a0'),(.5,'#f0b566'),(1,'#a8622f')],720))
d.rect(X,Y+640,WW,200,'#8a4d28');d.poly([(X,Y+690),(X+WW,Y+640),(X+WW,Y+800),(X,Y+800)],'#74401f')
d.path(f'M{X+150} {Y}V{Y+84}',None,stroke='#54301a',stroke_width=4);d.path(f'M{X+90} {Y+146}Q{X+96} {Y+84} {X+150} {Y+82}Q{X+204} {Y+84} {X+210} {Y+146}Z','#fff4d6');d.circ(X+150,Y+150,120,d.grad((X+150,Y+150),None,[(0,('#fffbe8',.8)),(1,('#fffbe8',0))],120))
# coat with the keys, on its hook
d.rect(X+214,Y+262,140,14,'#6b3b1e',5);d.path(f'M{X+276} {Y+276}v22',None,stroke='#3b2010',stroke_width=7)
d.path(f'M{X+276} {Y+292}C{X+240} {Y+300} {X+222} {Y+330} {X+216} {Y+420}L{X+206} {Y+560}L{X+340} {Y+566}V{Y+306}C{X+318} {Y+298} {X+300} {Y+292} {X+276} {Y+292}Z','#2c4a6b')
d.path(f'M{X+276} {Y+292}C{X+262} {Y+340} {X+270} {Y+460} {X+268} {Y+562}',None,stroke='#1d344e',stroke_width=5);d.path(f'M{X+216} {Y+420}Q{X+238} {Y+330} {X+262} {Y+312}',None,stroke='#4c7096',stroke_width=5)
# table, bowl and the phone that got the code
d.rect(X-10,Y+590,232,24,'#5d3216');d.rect(X-10,Y+590,232,7,'#9c6334');d.rect(X+184,Y+614,16,190,'#4a2610');d.rect(X-10,Y+614,206,44,'#6d3c1b');d.circ(X+88,Y+636,7,'#d9a45e')
d.circ(X+96,Y+500,190,d.grad((X+96,Y+490),None,[(0,('#dff6ff',.75)),(1,('#dff6ff',0))],190))
d.poly([(X+44,Y+586),(X+50,Y+376),(X+162,Y+376),(X+168,Y+586)],'#10161a',stroke='#10161a',stroke_width=16,stroke_linejoin='round')
d.poly([(X+46,Y+584),(X+52,Y+378),(X+160,Y+378),(X+166,Y+584)],'#a9dcef',stroke='#a9dcef',stroke_width=3,stroke_linejoin='round')
d.rect(X+88,Y+384,36,8,'#10161a',4);d.rect(X+56,Y+420,102,86,'#ffffff',12)
d.text('Koodisi',X+107,Y+449,F,23,'#4a6470','c',wght=600);d.text('7409',X+107,Y+493,F,42,'#10161a','c',track=-.02,wght=800)
d.close()
d.poly([(X+190,Y),(X+270,Y),(X+60,Y+HH),(X-0,Y+HH),(X,Y+560)],'#ffffff',fill_opacity='.09');d.rect(X,Y,WW,HH,None,stroke='#071a16',stroke_width=5)
# lock
lx,ly=880,430
d.rect(lx+8,ly+14,86,520,'#04110e',40,fill_opacity='.6',filter=d.blur(10));d.rect(lx-6,ly,88,520,'#0b0e10',40);d.rect(lx-3,ly+3,82,514,None,38,stroke='#3d4a4d',stroke_width=2)
for q in range(4):d.rect(lx+24,ly+52+q*36,28,22,None,5,stroke='#8ff0d2',stroke_width=3)
for q in range(12):
    d.circ(lx+18+q%3*20,ly+232+q//3*26,4.6,'#c6d3d2')
d.path(f'M{lx-64} {ly+398}H{lx+36}',None,stroke='#06100e',stroke_width=40,stroke_linecap='round');d.path(f'M{lx-64} {ly+392}H{lx+36}',None,stroke='#c8a46a',stroke_width=34,stroke_linecap='round');d.path(f'M{lx-62} {ly+383}H{lx+34}',None,stroke='#f0d9a8',stroke_width=7,stroke_linecap='round')
# light from the window
d.path(f'M{X} {Y+HH+26}H{X+WW}L{X+WW+90} 1240H{X-90}Z',d.grad((0,Y+HH+26),(0,1240),[(0,('#ffc977',.22)),(1,('#ffc977',0))]))
# brand: a doorway seen from the wrong side
d.path('M0 58V0H46V58M46 58H78',None,stroke=CREAM,stroke_width=9,transform='translate(76 74)');d.text('Ulkopuoli',176,130,F,58,CREAM,track=-.02,wght=600)
d.lines(['Lähetimme','koodin kotiisi.'],66,1296,F,162,158,CREAM,track=-.045,wght=700)
d.text('Kotiovi 2.0',68,1600,F,70,'#ffcf87',track=-.02,wght=600)
d.lines(['Koodi on voimassa 10 minuuttia. Varakoodi on eteisen lipastossa.','Vara-avain on naapurilla. Naapurilla on samanlainen ovi.'],70,1676,F,31,46,'#cfe0d6',wght=450)
d.save('kotiovi')
