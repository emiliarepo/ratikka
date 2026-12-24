from draw import *
F='Bitter';d=Doc('#c98f5a');K='#3a1f12'
d.rect(0,0,1200,1800,d.grad((560,900),None,[(0,'#e0b07c'),(1,'#b87b47')],1050))
# rings from earlier cups, and one from now
def ring(x,y,q,o):d.circ(x,y,q,None,stroke='#7a4524',stroke_width=17,stroke_opacity=o);d.circ(x+3,y-2,q-13,None,stroke='#7a4524',stroke_width=4,stroke_opacity=o)
ring(1040,640,205,'.34');ring(150,1240,205,'.26');ring(1090,1120,205,'.18')
d.circ(590,1000,372,'#6d3d1f',fill_opacity='.45',filter=d.blur(26),transform='translate(30 38)')
d.circ(600,980,366,d.grad((330,700),(860,1280),[(0,'#fffdf7'),(1,'#d9cdb9')]));d.circ(600,980,240,'#c9bca6',fill_opacity='.6')
d.path('M842 900Q1010 846 1026 930Q1032 1000 850 1016Z','#f3ebdc');d.path('M850 930Q960 896 968 938Q968 972 852 982Z','#d8b182')
d.circ(600,980,262,d.grad((420,800),(800,1180),[(0,'#ffffff'),(1,'#cbbda6')]));d.circ(600,980,236,d.grad((600,980),None,[(0,'#5b3018'),(.8,'#4a2512'),(1,'#33170a')],236))
# a skin on it
d.path('M426 960C450 840 560 790 660 812C770 838 806 930 784 1010C764 1090 700 1140 610 1142C560 1142 590 1080 540 1052C480 1024 418 1030 426 960Z','#7d4a29',fill_opacity='.55');d.path('M452 940C480 862 570 826 650 842M650 1112C710 1096 750 1050 760 990',None,stroke='#a8703f',stroke_width=5,stroke_opacity='.7');d.path('M470 866Q520 806 600 792',None,stroke='#ffffff',stroke_width=12,stroke_opacity='.35',stroke_linecap='round')
d.lines(['Valmiiksi','jäähtynyttä.'],58,250,F,196,186,K,track=-.045,wght=800)
d.text('Haalea',62,1600,F,120,K,track=-.03,wght=800)
d.lines(['Paahdettu kahdesti.','Unohdettu kerran.'],1138,1548,F,50,66,K,anchor='r',track=-.01,wght=500)
d.text('Suodatinkahvi. Otettu esiin aamulla.',64,1706,F,40,'#5d3419',wght=500)
d.save('haalea')
