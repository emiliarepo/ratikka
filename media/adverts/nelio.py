from draw import *
F='InstrumentSerif';S='Manrope';d=Doc('#fbfaf6');K='#23231f';G='#7c8b6f'
d.text('Kaksio, Kallio',66,128,S,42,K,track=-.01,wght=600);d.text('38 m²',1134,128,S,42,K,'r',track=-.01,wght=600);d.rect(66,164,1068,2.5,K)
d.lines(['Merinäköala, jos','naapuri siirtyy.'],58,356,F,190,176,K,track=-.03)
# plan
x,y=66,660;W_=16
d.rect(x,y,760,620,None,stroke=K,stroke_width=W_);d.path(f'M{x+430} {y}V{y+250}M{x+430} {y+360}V{y+620}M{x} {y+390}H{x+180}M{x+290} {y+390}H{x+430}',None,stroke=K,stroke_width=W_)
d.path(f'M{x+430} {y+250}A110 110 0 0 1 {x+540} {y+360}H{x+430}M{x+180} {y+390}A110 110 0 0 0 {x+290} {y+500}V{y+390}',None,stroke=K,stroke_width=3)
for t,a,b in(('OH',215,190),('MH',600,150),('K',215,540),('KPH',600,520)):d.text(t,x+a,y+b+16,S,44,'#8b897e','c',wght=600)
d.rect(x+40,y+250,230,90,'#e7e3d6',16);d.rect(x+560,y+210,160,200,'#e7e3d6',12);d.rect(x+40,y+560,300,36,'#e7e3d6')
d.rect(x+752,y+60,16,170,'#fbfaf6',stroke=K,stroke_width=3)          # window
wy=y+145
d.poly([(x+768,wy-60),(1200,wy-160),(1200,wy+160),(x+768,wy+60)],'#cfe0e6',fill_opacity='.75')
d.rect(1104,560,96,860,'#8fb6c6');
for i in range(12):d.path(f'M1108 {600+i*70}q22 -18 44 0t44 0',None,stroke='#ffffff',stroke_width=5)
# the neighbour, from above
d.ell(966,wy,42,74,'#c4603d');d.circ(966,wy,34,'#5a3c26');d.rect(990,wy-62,44,20,'#c4603d',10);d.rect(990,wy+42,44,20,'#c4603d',10)
d.path(f'M{966} {wy+110}V{y+452}',None,stroke=K,stroke_width=3);d.text('naapuri',966,y+500,S,38,K,'c',wght=600);d.text('meri',1134,1470,S,38,K,'r',wght=600)
d.lines(['Naapuri on luvannut harkita asiaa. Hän on harkinnut','sitä vuodesta 2009. Uusi hinta.'],66,1590,S,41,58,'#55544c',track=-.015,wght=500)
d.save('nelio')
