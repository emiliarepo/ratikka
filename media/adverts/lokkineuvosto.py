from draw import *
F='Playfair';d=Doc('#21352f')
d.rect(0,0,1200,1800,d.grad((600,620),None,[(0,'#5d7467'),(.6,'#31493f'),(1,'#182722')],900))
G=d.grad((90,60),(1110,1190),[(0,'#e9c878'),(.3,'#a67c2d'),(.5,'#f1dc9f'),(.75,'#9a702a'),(1,'#d9b45f')])
d.rect(110,70,980,1130,G);d.rect(146,106,908,1058,'#5d4317');d.rect(160,120,880,1030,'#2c3f45')
k=d.clip('<rect x="160" y="120" width="880" height="1030"/>');d.open(clip_path=k)
d.rect(160,120,880,1030,d.grad((430,420),None,[(0,'#8b9a94'),(.55,'#4b5d5f'),(1,'#1f2c31')],820))
d.path('M160 120H420C380 420 300 700 160 860Z','#6d1f22');d.path('M160 120H330C300 420 240 640 160 760Z','#8c2c2c')
# body, grey wings, then the head in profile
d.path('M300 1160C300 900 420 760 560 700C700 650 860 740 930 900C980 1010 990 1100 990 1160Z',d.grad((300,700),(980,1160),[(0,'#ffffff'),(.55,'#dfe4e4'),(1,'#9aa5a8')]))
d.path('M640 1160C640 960 760 820 880 830C980 880 1010 1050 1010 1160Z',d.grad((640,830),(1010,1160),[(0,'#aeb9bf'),(1,'#5f6d75')]))
for i in range(4):d.path(f'M{690+i*64} 1160C{700+i*60} {1010+i*18} {780+i*48} {900+i*20} {870+i*34} {858+i*34}',None,stroke='#7f8d95',stroke_width=7)
d.path('M430 860C440 700 410 610 420 500C432 372 540 300 650 326C760 352 800 450 780 560C764 650 770 740 830 830C700 930 520 930 430 860Z',d.grad((420,330),(800,880),[(0,'#ffffff'),(.6,'#f0f3f2'),(1,'#b9c3c5')]))
# bill
d.path('M446 452C380 446 300 462 250 500C236 512 236 540 252 552C262 536 280 530 300 532C350 536 400 534 440 530Z',d.grad((250,450),(440,550),[(0,'#f0b429'),(1,'#e2952a')]))
d.path('M300 532C350 552 400 560 446 552L442 528C400 536 350 536 300 532Z','#c97a1d');d.circ(296,540,15,'#c5321f');d.path('M250 512C300 514 380 514 440 508',None,stroke='#9c5a12',stroke_width=5)
d.circ(560,456,37,'#e8c33a');d.circ(560,456,43,None,stroke='#c4472e',stroke_width=8);d.circ(556,456,18,'#161410');d.circ(550,449,6,'#ffffff');d.path('M506 420C540 396 590 398 622 424',None,stroke='#a8b2b4',stroke_width=12,stroke_linecap='round')
# chain of office
d.path('M418 760C470 960 640 1010 800 812',None,stroke='#7e5a1a',stroke_width=34);
for i in range(17):
    t=i/16;a=(1-t)**3;b=3*(1-t)**2*t;c=3*(1-t)*t*t;e=t**3;d.circ(418*a+470*b+640*c+800*e,760*a+960*b+1010*c+812*e,17,'#e9c566',stroke='#7e5a1a',stroke_width=4)
d.circ(590,960,58,'#e9c566',stroke='#7e5a1a',stroke_width=6);d.path('M556 970q18 -26 34 -4q16 -22 34 4',None,stroke='#7e5a1a',stroke_width=9,stroke_linecap='round')
d.rect(160,120,880,1030,d.grad((560,500),None,[(0,('#000000',0)),(.6,('#000000',.05)),(1,('#0b1012',.6))],850));d.close()
d.lines(['Se oli meidän','lihapiirakkamme.'],600,1352,F,126,124,'#f6eed8',anchor='c',track=-.02,wght=700)
d.text('Lokkineuvosto',600,1594,F,56,'#e2bd63','c',track=.04,wght=600)
d.lines(['Neuvosto kiittää Kauppatorin asiakkaita','hyvästä yhteistyöstä.'],600,1668,F,38,52,'#c9d2c6',anchor='c',wght=400)
d.save('lokkineuvosto')
