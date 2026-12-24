from draw import *
F='Lexend';d=Doc('#ffe3d3');K='#2a1a3d'
C=['fi','sv','et','en','de','fr']
P=[(70,90,520,250,1),(640,170,490,230,0),(110,430,440,220,1),(610,480,520,270,0),(66,730,560,250,1),(690,830,440,210,0)]
for i,((x,y,w,h,l),c) in enumerate(zip(P,C)):
    q=('#ff6b4a','#2a1a3d','#ffb63d','#3a8f86','#8a5cd6','#e9527f')[i];r=70
    d.rect(x,y,w,h,q,r);t=x+80 if l else x+w-80
    d.path(f'M{t} {y+h-4}L{t+(-26 if l else 26)} {y+h+58}L{t+(76 if l else -76)} {y+h-4}Z',q)
    d.text(c,x+w-44 if l else x+44,y+62,F,34,mix(q,'#ffffff',.55),'r' if l else 'l',wght=600)
d.lines(['Opi olemaan hiljaa','kuudella kielellä.'],62,1240,F,122,134,K,track=-.055,wght=700)
d.text('Mykkäkoulu',66,1580,F,64,'#d8432b',track=-.04,wght=700)
d.lines(['Alkeiskurssilla riittää nyökkäys.','Suullista koetta ei ole.'],66,1660,F,42,58,K,track=-.02,wght=400)
d.save('mykkakoulu')
