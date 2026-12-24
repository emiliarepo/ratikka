from draw import *
S,F='SourceSerif','PublicSans';K,Y='#141414','#ffc61a'
d=Doc('#ffffff')
# the article that you may not finish
d.rect(64,66,1072,5,K);d.text('Kaupunki',64,122,F,34,K,wght=700);d.text('3 min',1136,122,F,34,'#777777','r',wght=400);d.rect(64,146,1072,2,K)
d.lines(['Asiantuntija kertoo,','mihin laiturilla','kannattaa katsoa'],62,268,S,122,122,K,track=-.02,opsz=60,wght=600)
T=['Useimmat matkustajat katsovat eteenpäin.','Tutkijan mukaan se on virhe, joka toistuu joka aamu.','– Oikea suunta on yllättävän yksinkertainen, hän','sanoo. Kannattaa aina katsoa ensin']
d.lines(T,64,612,S,41,66,K,opsz=14,wght=400)
d.rect(0,540,1200,330,d.grad((0,560),(0,850),[(0,('#ffffff',0)),(.8,('#ffffff',1)),(1,'#ffffff')]))
d.rect(0,868,1200,932,K)
for i in range(3):d.circ(96+i*78,968,28,Y)
for i in range(2):d.circ(330+i*78,968,25,None,stroke='#5c5c5c',stroke_width=6)
d.path('M317 955l26 26M343 955l-26 26M395 955l26 26M421 955l-26 26',None,stroke='#5c5c5c',stroke_width=6)
d.lines(['Olet katsonut tätä','julistetta 3 kertaa.'],62,1140,F,118,126,'#ffffff',track=-.035,wght=800)
d.rect(64,1360,1072,168,Y,8);d.text('Jatka katselua 9,90 €/kk',600,1466,F,66,K,'c',track=-.02,wght=700)
d.text('Poiskatselu on edelleen maksutonta.',64,1640,F,42,'#b9b9b9',wght=400)
d.save('kokeilu')
