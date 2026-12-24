from draw import *
F='Onest';d=Doc('#f4f5fb');B,K='#4b53d6','#23253a'
d.rect(0,0,1200,132,B);d.text('Torstai 24.',66,86,F,48,'#ffffff',wght=600);d.text('Viikko 52',1134,86,F,42,'#d6d8ff','r',wght=400)
for i in range(11):
    y=132+i*152;d.rect(0,y,1200,2,'#d5d8e8')
    d.text(f'{8+i}.00',150,y+46,F,36,'#7f839c','r',wght=500)
d.rect(184,132,2,1668,'#d5d8e8')
def ev(x,y,w,h,c,t,s=None,k=K):
    d.rect(x,y,w,h,c,14);d.rect(x,y,14,h,mix(c,'#1b1d50',.55),7);d.text(t,x+36,y+50,F,34,k,wght=600)
    if s:d.text(s,x+36,y+96,F,30,k,wght=400)
ev(206,144,470,128,'#cfe9d9','Aamupalaveri');ev(692,144,488,128,'#ffe0b8','Aamupalaverin purku')
ev(206,296,974,128,'#f6cfdc','Valmistautuminen','Palaveriin valmistautumisen palaveriin')
# the poster itself
x,y,w,h=206,448,974,900;d.rect(x,y+10,w,h,'#20235c',18,fill_opacity='.28',filter=d.blur(16));d.rect(x,y,w,h,B,18)
d.lines(['Tämä juliste','olisi voinut','olla sähkö-','posti.'],x+48,y+176,F,150,156,'#ffffff',track=-.05,wght=800)
d.text('10.00–16.00',x+52,y+748,F,46,'#dfe1ff',wght=500);d.text('Kutsuttu 214. Paikalla sinä.',x+52,y+820,F,46,'#dfe1ff',wght=500)
ev(206,1364,470,128,'#ffe0b8','Yhteenveto');ev(692,1364,488,128,'#cfe9d9','Yhteenvedon jatko')
ev(206,1516,974,128,'#dcdcf7','Varattu','Varsinainen työ siirretty huomiselle')
d.save('palaveri')
