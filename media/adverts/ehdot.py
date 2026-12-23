from draw import *
F='Newsreader';BG,G='#dfe8e0','#12382c'
d=Doc(BG)
# ticked, and not yours to untick
d.rect(72,78,372,372,'#8fa89b',56);d.path('M160 272l74 78L362 176',None,stroke=BG,stroke_width=58,stroke_linecap='round',stroke_linejoin='round')
d.text('Laituriehdot',1128,120,F,40,G,'r',opsz=40,wght=600);d.text('versio 14.0',1128,166,F,34,'#5c7a6c','r',opsz=30,wght=400)
d.lines(['Olemme','päivittäneet','ehtojamme.'],66,652,F,184,176,G,track=-.03,opsz=72,wght=600)
d.lines(['Hyväksyit ne','tullessasi laiturille.'],70,1186,F,108,110,G,track=-.018,opsz=72,wght=400)
d.rect(72,1352,1056,3,G)
A=[('1','”Laituri” tarkoittaa laituria.'),('2','”Sinä” tarkoittaa sinua, vaikka','katsoisit muualle.'),('3','Keltaisen viivan takana seisominen','katsotaan allekirjoitukseksi.'),('4','Istuminen katsotaan kahdeksi','allekirjoitukseksi.'),('5','Voit perua hyväksyntäsi poistumalla','laiturilta samaa reittiä takaperin.')]
B=[('6','Ehdot sitovat myös matkalaukkua.'),('7','Huokaus ei ole reklamaatio.'),('8','Jos vaunu tulee kesken lukemisen,','loput ehdot hyväksytään puolestasi.'),('9','Ehdot muuttuvat,','kun käännät selkäsi.'),('10','Kohta 9 on jo muuttunut.')]
for x,c in((72,A),(616,B)):
    y=1412
    for k,*t in c:
        d.text(k+'.',x+34,y,F,30,G,'r',opsz=16,wght=700)
        y=d.lines(t,x+50,y,F,30,35,'#2c5144',opsz=16,wght=450)+47
d.save('ehdot')
