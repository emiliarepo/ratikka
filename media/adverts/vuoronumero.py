from draw import *
F='LibreFranklin';RD='#d81e2c';d=Doc(RD)
d.rect(0,0,1200,1800,d.grad((0,0),(1200,1800),[(0,'#e32a37'),(1,'#c01522')]))
# the paper ticket hanging from its slot
d.rect(190,150,820,120,'#7f0c15',60);d.rect(236,196,728,30,'#2c0508',15)
p='M260 212H940V1250'+''.join(f'L{940-i*34-17} {1232 if i%2==0 else 1250}' for i in range(20))+'Z'
d.path(p,'#5c0810',transform='translate(18 26)',fill_opacity='.45',filter=d.blur(16));d.path(p,'#fdfbf5')
d.rect(260,212,680,60,d.grad((0,212),(0,272),[(0,('#000000',.35)),(1,('#000000',0))]))
K='#1a1a1a';d.text('Vuoronumeronne',600,370,F,56,K,'c',wght=500);d.text('847',600,740,F,340,K,'c',track=-.06,wght=800)
d.rect(310,830,580,4,K);d.text('Nyt palvellaan',326,920,F,46,K,wght=500);d.text('12',874,924,F,72,K,'r',wght=800)
d.rect(310,962,580,4,K);d.lines(['Kiitos, että odotatte.'],600,1050,F,48,60,K,anchor='c',wght=500);
for i in range(46):d.rect(330+i*11.8,1090,(3,7,5,3,8)[(i*i+3*i)%5],86,K)
d.text('Emme myy mitään.',600,1474,F,126,'#ffffff','c',track=-.04,wght=800)
d.lines(['Jonon ohi pääsee ottamalla uuden numeron.','Numerot eivät vanhene. Asiakkaat kyllä.'],600,1588,F,43,62,'#ffd9d6',anchor='c',wght=500)
d.save('vuoronumero')
