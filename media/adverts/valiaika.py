from draw import *
F='Limelight';S='Lora';d=Doc('#1c0b10');G='#e8c886'
# the curtain, closed
x=0;W_=100
for i in range(12):
    d.path(f'M{x} 0Q{x+8} 700 {x-6} 1190H{x+W_+6}Q{x+W_+12} 700 {x+W_} 0Z',d.grad((x,0),(x+W_,0),[(0,'#3d0710'),(.3,'#a01c2a'),(.5,'#c62c3a'),(.72,'#8b1522'),(1,'#2f050c')]));x+=W_
d.rect(0,0,1200,1200,d.grad((600,560),None,[(0,('#000000',0)),(.55,('#000000',.08)),(1,('#0c0205',.72))],860))
for i in range(5):
    a=i*240;d.path(f'M{a-10} 0H{a+250}Q{a+240} 190 {a+120} 210Q{a} 190 {a-10} 0Z',d.grad((0,0),(0,210),[(0,'#4a0a13'),(1,'#b02332')]));d.path(f'M{a} 118Q{a+16} 190 {a+120} 210Q{a+224} 190 {a+240} 118',None,stroke=G,stroke_width=10)
d.rect(0,1176,1200,30,G);d.rect(0,1206,1200,594,'#1c0b10')
d.text('VÄLIAIKA',600,560,F,1010/width('VÄLIAIKA',F,1,.01),G,'c',track=.01)
d.text('Nyt ilman esitystä.',600,700,S,88,'#fff3dc','c',wght=500)
# what people came for
def cup(x):
    d.ell(x,1136,112,17,'#fff8ec');d.path(f'M{x-62} 1048H{x+62}Q{x+60} 1124 {x+22} 1130H{x-22}Q{x-60} 1124 {x-62} 1048Z','#fff8ec');d.path(f'M{x+58} 1066q44 -4 34 26q-8 20 -44 18',None,stroke='#fff8ec',stroke_width=11);d.ell(x,1048,62,11,'#4a2a18')
    for k in(-22,14):d.path(f'M{x+k} 1022q-16 -26 0 -48t0 -46',None,stroke='#fff3dc',stroke_width=6,stroke_opacity='.5',stroke_linecap='round')
cup(470);cup(740)
d.rect(0,1150,1200,28,'#6b4320')
d.text('Teatteri Lämpiö',600,1350,F,84,G,'c')
d.lines(['Kesto 2 h 40 min. Ei varsinaista näytöstä.','Kahvi tilataan etukäteen. Kello soi kolme kertaa,','mutta siihen ei tarvitse reagoida.'],600,1466,S,46,70,'#e9d9c6',anchor='c',wght=400)
d.save('valiaika')
