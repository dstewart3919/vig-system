import json,re,os,glob
import numpy as np
from PIL import Image
s=open('/root/ref/wheel/matlib.js').read(); G=json.loads(re.search(r'GROUPS = (\[.*?\]);',s).group(1)); body=s[s.index('ROWS = ')+7:]; body=body[:body.rindex(']')+1]; rows=json.loads(re.sub(r',\s*\]$',']',body.strip()))
nm=json.load(open('newmats.json')); bk=json.load(open('baked.json')); G2=G+['Vehicle interior']
def L(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def H(c): c=np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055); return '#%02x%02x%02x'%tuple(int(round(v*255)) for v in np.clip(c,0,1))
NEU='nappa_fine nappa_diamond nappa_hex nappa_pleat biscuit headliner soft_touch flock coil_mat wilton ejection harness pod_pad tech_knit sound_blanket'.split()
D=os.path.expanduser('~/cabin/mats/'); tiles={}
for f in sorted(glob.glob(D+'*.webp')):
    i=os.path.basename(f)[:-5]; im=Image.open(f).convert('RGB'); q=im.height; c=L(np.asarray(im.crop((0,0,q,q)),float)/255).reshape(-1,3).mean(0); tiles[i]=[nm['tiles'][i][0] if i in nm['tiles'] else bk[i]['m'][0],H(c)]
    if i[6:] in NEU: tiles[i].append(1)
recs=[]
for r in nm['records']: recs.append([r['id'],r['name'],len(G),r['color'],r['metal'],r['rough'],r.get('coat',0),r.get('coatRough',.06),r.get('sheen',0),'#ffffff',0,380,0,r.get('emit','#000000'),r.get('glow',0)])
for r in rows: recs.append([r[0],r[1],r[2],r[3],r[4],r[5],r[6],r[7],r[8],r[9],r[10],r[11],r[17],r[18],r[19]])
with open(os.path.expanduser('~/cabin/matlib.json'),'w') as f:
    f.write('{"groups":'+json.dumps(G2)+',\n"tiles":'+json.dumps(tiles,separators=(',',':')).replace('],','],\n')+',\n"records":[\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in recs)+'\n]}\n')
print(len(recs),len(tiles))
