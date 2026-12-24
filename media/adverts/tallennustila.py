from draw import *
F='Figtree';BG,K='#a9d2ff','#0b1f3d'
d=Doc(BG)
d.lines(['Julisteen','tallennustila','on lähes','täynnä.'],62,240,F,198,184,K,track=-.045,wght=800)
d.text('63,9 / 64 Gt',1134,1000,F,58,K,'r',track=-.02,wght=700);d.text('Käytössä',66,1000,F,58,K,track=-.02,wght=500)
P=[('Sininen','41,2 Gt','#1660e8',.645),('Kirjaimet','2,1 Gt','#ff5d47',.05),('Tyhjä tila','14,0 Gt','#ffffff',.215),('Muu','6,6 Gt','#0b1f3d',.088)]
k=d.clip('<rect x="66" y="1040" width="1068" height="128" rx="36"/>');d.open(clip_path=k);d.rect(66,1040,1068,128,'#d5e8ff');x=66
for _,_,c,w in P:d.rect(x,1040,w*1068-6,128,c);x+=w*1068
d.close()
for i,(n_,g,c,_) in enumerate(P):
    y=1262+i*96;d.rect(66,y-40,46,46,c,14);d.text(n_,140,y,F,56,K,track=-.015,wght=600);d.text(g,1134,y,F,56,'#34507c','r',track=-.015,wght=500)
    d.rect(140,y+30,994,2.5,'#7fb2ea')
# it ran out here
d.text('Vapauta tilaa poistamalla julisteen alareu',66,1716,F,51,K,track=-.015,wght=600)
d.save('tallennustila')
