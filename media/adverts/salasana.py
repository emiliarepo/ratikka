from draw import *
F='PublicSans';G,W,R='#04393c','#ffffff','#d3202f'
d=Doc(G)
for k in range(13):d.rect(k*100,0,1.5,1800,'#0d4a4d')
for k in range(19):d.rect(0,k*100,1200,1.5,'#0d4a4d')
d.lines(['Salasanasi on','vanhentunut.'],66,226,F,150,150,W,track=-.035,wght=700)
d.rect(66,480,1068,1000,W)
d.text('Uusi salasana',120,570,F,48,'#37474a',wght=600)
d.rect(120,604,960,176,None,stroke=R,stroke_width=8)
for i in range(9):d.circ(178+i*62,692,18,'#11282a')
d.rect(730,640,7,104,'#11282a')
d.path('M980 692q46 -46 92 0q-46 46 -92 0Z',None,stroke='#7a8b8d',stroke_width=6,transform='translate(-24 0)');d.circ(1002,692,13,'#7a8b8d')
for i,(t,ok) in enumerate(((['Vähintään 8 merkkiä'],1),(['Yksi iso kirjain'],1),(['Ei sama kuin mikään','edellisistä asemista'],0))):
    y=900+i*118
    if ok:d.circ(152,y,32,'#17803d');d.path(f'M137 {y+1}l11 12l20 -24',None,stroke=W,stroke_width=8,stroke_linecap='round',stroke_linejoin='round')
    else:d.circ(152,y,32,R);d.path(f'M140 {y-12}l24 24M164 {y-12}l-24 24',None,stroke=W,stroke_width=8,stroke_linecap='round')
    d.lines(t,216,y+21,F,62,74,'#11282a' if ok else R,track=-.02,wght=500 if ok else 700)
d.rect(120,1296,960,128,'#c6cfd0');d.text('Vaihda salasana',600,1380,F,58,'#7d8c8e','c',track=-.015,wght=700)
d.lines(['”Kulosaari” on jo käytössä 4 211 matkustajalla.','Seuraava yritys on mahdollinen seuraavalla asemalla.'],66,1602,F,43,64,'#b9d6d4',track=-.01,wght=400)
d.save('salasana')
