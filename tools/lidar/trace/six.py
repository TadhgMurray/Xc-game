import sys
from PIL import Image
S='/tmp/harrier-work/'
for i in sys.argv[1:]:
    o=Image.new('RGB',(1920,1641+0))
    for k in range(6):
        a=Image.open(S+f'f/{i}-hq/f-00{k}.png').convert('RGB');w,h=a.size;o.paste(a.crop((0,0,w,int(h*548/720))).resize((960,547)),(k%2*960,k//2*547))
    o.save(S+f'z_{i}.png')
