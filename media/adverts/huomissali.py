from draw import *
F='Anton';d=Doc('#111111');Y='#d7ff3e'
d.rect(0,0,1200,1800,d.grad((820,760),None,[(0,'#4a4d50'),(.55,'#222426'),(1,'#101112')],980))
# a loaded barbell that nobody has touched
d.rect(0,1190,1200,610,d.grad((0,1190),(0,1800),[(0,'#2b2d2f'),(.25,'#17181a'),(1,'#0e0e0f')]))
d.ell(600,1206,560,34,'#000000',fill_opacity='.7',filter=d.blur(14))
d.rect(30,1000,1140,24,d.grad((0,1000),(0,1024),[(0,'#f3f5f6'),(.5,'#a7adb1'),(1,'#5d6266')]),8)
def disc(x,w,h,c):d.rect(x,1012-h/2,w,h,d.grad((x,0),(x+w,0),[(0,mix(c,'#ffffff',.32)),(.35,c),(1,mix(c,'#000000',.5))]),12)
for s in(0,1):
    m=(lambda x,w:x) if not s else (lambda x,w:1200-x-w)
    for x,w,h,c in((96,34,240,'#3a3d40'),(134,46,300,'#2f6fd0'),(184,56,380,'#d92f2f'),(244,56,380,'#d92f2f'),(304,22,120,'#8a9094')):disc(m(x,w),w,h,c)
# a web from bar to floor
d.path('M900 1024L850 1200M900 1024L780 1130M900 1024L720 1026M850 1200L812 1106L760 1026M868 1136L830 1082L800 1026M884 1080L856 1052L842 1026',None,stroke='#d9dfe2',stroke_width=2.6,stroke_opacity='.75')
d.text('ALOITA',56,372,F,300,Y,track=-.005);d.text('HUOMENNA.',56,706,F,1088/width('HUOMENNA.',F,1),Y)
d.text('Huomissali',60,1450,F,112,'#ffffff')
d.lines(['Yli 12 000 jäsentä aloittaa huomenna.','Ensimmäinen kuukausi alkaa huomenna.'],62,1560,'Barlow',56,70,'#c9ccce')
d.save('huomissali')
