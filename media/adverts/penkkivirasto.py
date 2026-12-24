from draw import *
F='Overpass';BL,K='#123a7a','#1b2430';d=Doc('#f5f3ec')
d.rect(0,0,1200,232,BL)
# coat of arms: a bench
d.path('M70 46h140v86q0 46 -70 66q-70 -20 -70 -66Z','#ffffff');
for y in(84,104):d.rect(94,y,92,11,BL)
d.rect(100,132,80,12,BL);d.rect(104,144,10,26,BL);d.rect(166,144,10,26,BL)
d.text('Penkkivirasto',252,122,F,86,'#ffffff',track=-.02,wght=700);d.text('Bänkverket',254,186,F,50,'#c6d5f0',wght=400)
d.lines(['Istuminen on','luvanvaraista.'],62,420,F,156,156,K,track=-.035,wght=800)
d.text('Lupa haetaan seisten.',66,694,F,78,BL,track=-.02,wght=700)
# form 14 b
x,y,w,h=66,780,1068,720;d.rect(x,y,w,h,'#ffffff',stroke=K,stroke_width=4)
d.text('Istumislupahakemus',x+28,y+62,F,46,K,wght=700);d.text('Lomake 14 b',x+w-28,y+62,F,38,'#5c6672','r',wght=400);d.rect(x,y+92,w,3,K)
R=[('Penkki, jolle aiotte istuutua',None),('Peruste',['Väsymys','Näköala','Muu']),('Arvioitu nousuaika',None),('Selkänojaa',['käytetään','ei käytetä'])]
for i,(t,o) in enumerate(R):
    yy=y+95+i*118;d.text(t,x+28,yy+38,F,32,'#5c6672',wght=400);d.rect(x,yy+118,w,2,'#a9afb7')
    if o:
        u=x+28
        for j,s in enumerate(o):
            d.rect(u,yy+58,38,38,None,stroke=K,stroke_width=4)
            if s in('Muu','ei käytetä'):d.path(f'M{u+7} {yy+76}l10 12l20 -32',None,stroke=BL,stroke_width=8,stroke_linecap='round',stroke_linejoin='round')
            d.text(s,u+54,yy+91,F,42,K,wght=500);u+=100+width(s,F,42,wght=500)
d.text('Hakijan allekirjoitus (seisten)',x+28,y+606,F,32,'#5c6672',wght=400);d.path(f'M{x+30} {y+670}H{x+620}',None,stroke=K,stroke_width=3)
d.open(transform=f'rotate(-11 {x+850} {y+560})');d.rect(x+660,y+498,380,122,None,10,stroke='#c02a2a',stroke_width=9);d.text('VARATTU',x+850,y+583,F,68,'#c02a2a','c',track=.04,wght=800);d.close()
d.lines(['Käsittelyaika 6–8 viikkoa. Penkki on käsittelyn','ajan viraston käytössä.'],66,1592,F,45,62,K,wght=500)
d.save('penkkivirasto')
