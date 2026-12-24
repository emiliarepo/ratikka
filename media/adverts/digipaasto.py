from draw import *
F='Manrope';d=Doc('#dfe6df')
d.rect(0,0,1200,1130,d.grad((0,0),(0,1130),[(0,'#c8d8d9'),(.7,'#f0e9dc'),(1,'#e9ddc8')]))
d.circ(900,790,96,'#fdf8ee');d.rect(0,930,1200,130,d.grad((0,930),(0,1060),[(0,'#9ebabd'),(1,'#bccfca')]))
for i,(x,w) in enumerate(((700,320),(760,210),(800,140))):d.rect(x,956+i*30,w,5,'#f7efe0')
d.rect(0,1050,1200,750,d.grad((0,1050),(0,1800),[(0,'#e2d4bb'),(1,'#cdbb9c')]))
for i in range(9):d.path(f'M-20 {1110+i*34}C300 {1076+i*40} 820 {1080+i*42} 1220 {1122+i*36}',None,stroke='#c4b18f',stroke_width=5,stroke_opacity='.7')
# balanced stones, with one that is not a stone
d.ell(430,1146,330,40,'#8f7d5e',fill_opacity='.45')
def stone(x,y,a,b,c):d.ell(x,y,a,b,d.grad((x-a*.4,y-b),(x+a*.3,y+b),[(0,mix(c,'#ffffff',.42)),(.5,c),(1,mix(c,'#1c1a18',.45))]))
stone(420,1072,250,86,'#77756f');stone(436,922,190,70,'#a49a8b');
d.open(transform='rotate(-3 430 830)');d.rect(262,822,340,34,'#17191c',15);d.rect(262,822,340,8,'#5d646b',4);d.rect(596,834,3,10,'#8d959c');d.close()
stone(424,772,142,54,'#5f646a');stone(436,680,96,40,'#c3b8a6');stone(430,612,58,28,'#7f7a72')
# notification
d.rect(520,470,614,152,'#ffffff',36,fill_opacity='.94');d.rect(546,498,92,92,'#3f7568',24);d.path('M574 562c0 -34 14 -46 40 -46c0 34 -14 46 -40 46Z','#ffffff')
d.text('Digipaasto',662,538,F,36,'#1f2b2a',track=-.01,wght=700);d.text('Et ole avannut meitä hetkeen.',662,586,F,32,'#4c5a58',track=-.02,wght=500)
d.lines(['Digipaasto.','Lataa sovellus.'],62,204,F,136,146,'#1f3b38',track=-.05,wght=700)
d.text('Digipaasto',66,1610,F,60,'#2b3b36',track=-.03,wght=800)
d.lines(['Muistutamme tauosta 40 kertaa päivässä.','Tauon voi jakaa.'],66,1680,F,41,56,'#4d4a3c',track=-.015,wght=500)
d.save('digipaasto')
