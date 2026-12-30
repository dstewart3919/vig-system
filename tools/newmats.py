# New "Vehicle interior" materials in the Material Manager's record shape. Seamless 512 px tiles: colour | normal | occlusion-roughness-metal.
import numpy as np, json, os, sys
from PIL import Image
S=512; OUT=os.path.expanduser('~/cabin/mats/'); y,x=np.mgrid[0:S,0:S]; u=(x+.5)/S; v=1-(y+.5)/S
rng=np.random.default_rng
def lin(h): h=h.lstrip('#'); c=np.array([int(h[i:i+2],16) for i in (0,2,4)])/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def nz(seed,lo,hi,ax=1,ay=1):
    f=np.fft.fft2(rng(seed).standard_normal((S,S))); kx=np.fft.fftfreq(S)*S*ax; ky=(np.fft.fftfreq(S)*S*ay)[:,None]; k=np.hypot(kx,ky); m=np.where((k>=lo)&(k<=hi),1/np.maximum(k,1),0); r=np.fft.ifft2(f*m).real; r-=r.min(); return r/r.max()
def blur(a,s): kx=np.fft.fftfreq(S); ky=kx[:,None]; return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*(np.pi*s)**2*(kx**2+ky**2))).real
def sm(a,b,t): t=np.clip((t-a)/(b-a),0,1); return t*t*(3-2*t)
def tri(t): return np.abs((t%1)*2-1)
def worley(n,seed,jit=.9):
    r=rng(seed); px=r.random((n,n))*jit; py=r.random((n,n))*jit; gx=u*n; gy=v*n; ix=np.floor(gx).astype(int); iy=np.floor(gy).astype(int); d1=np.full((S,S),9.); d2=d1.copy(); idd=np.zeros((S,S))
    ids=r.random((n,n))
    for a in range(-2,3):
        for b in range(-2,3):
            cx=(ix+a)%n; cy=(iy+b)%n; d=np.hypot(ix+a+px[cy,cx]-gx,iy+b+py[cy,cx]-gy); near=d<d1; d2=np.where(near,d1,np.minimum(d2,d)); idd=np.where(near,ids[cy,cx],idd); d1=np.where(near,d,d1)
    return d1,d2,idd
def grain(n=44,seed=3,k=.35): a,b,_=worley(n,seed); g=sm(0,.35,b-a); return g*(1-k)+k*nz(seed+9,30,160)
def mix(a,b,t): t=np.asarray(t)[...,None]; return a*(1-t)+b*t
def flat(h): return np.ones((S,S,1))*lin(h)
def thread(d,w): return sm(w,w*.4,d)   # d: distance to seam line
REC=[]; TILE={}
NEUTRAL='nappa_fine nappa_diamond nappa_hex nappa_pleat biscuit headliner soft_touch flock coil_mat wilton ejection harness pod_pad tech_knit sound_blanket'.split()
def out(id,name,m,col,h,depth,rough,metal=0,ao=None,avg=None,**kw):
    # depth: metres of relief for h 0..1; m: metres across
    px=m/S; dx=(np.roll(h,-1,1)-np.roll(h,1,1))/2*depth/px; dy=-(np.roll(h,-1,0)-np.roll(h,1,0))/2*depth/px; l=np.sqrt(dx*dx+dy*dy+1); N=np.stack([-dx/l,-dy/l,1/l],-1)*.5+.5
    orig=srgb(col.reshape(-1,3).mean(0))
    if id in NEUTRAL: col=np.clip(col/col.reshape(-1,3).mean(0)*.3,0,1); g=col.mean(-1,keepdims=True); col=g*.85+col*.15
    rough=np.ones((S,S))*rough; metal=np.ones((S,S))*metal; ao=np.ones((S,S)) if ao is None else ao
    im=np.concatenate([srgb(col),N,np.stack([ao,np.clip(rough,.03,1),metal],-1)],1); Image.fromarray((np.clip(im,0,1)*255+.5).astype('uint8')).save(OUT+'cabin.'+id+'.webp',quality=78,method=5)
    mean=orig; hx='#%02x%02x%02x'%tuple((mean*255+.5).astype(int)); TILE['cabin.'+id]=[m,m]; REC.append(dict(id='cabin.'+id,name=name,group='Vehicle interior',color=avg or hx,metal=round(float(metal.mean()),2),rough=round(float(rough.mean()),2),**kw))
G=grain()
fine=grain(64,5,.4)
# ---- leathers ----
out('nappa_fine','Nappa leather, fine grain',.16,flat('#2a2522')*(.8+.25*fine)[...,None],fine,.00016,.5+.12*(1-fine),sheen=.15)
def quilt(id,name,d,base,thr,puff=.0055,w=.02,m=.24,holes=None,double=None):
    h=np.sqrt(np.clip(d,0,1)); H=h+.03*fine; c=flat(base)*(.72+.3*sm(0,.25,d)+.08*fine)[...,None]; st=np.zeros((S,S))
    lines=[0] if double is None else [double]
    dash=(tri((u+v)*m/.009)>.22)&(tri((u-v)*m/.009)>-1)
    for L in lines: st=np.maximum(st,sm(w,w*.35,np.abs(d-L))*dash)
    c=mix(c,flat(thr),st*.95); H=H+st*.12
    if holes is not None: c=mix(c,flat(base)*.12,holes); H=H-holes*.18
    out(id,name,m,c,H,puff,.48+.15*(1-sm(0,.2,d))+.2*st,sheen=.12)
a=tri((u+v)*3); b=tri((u-v)*3); dia=np.minimum(1-a,1-b)
quilt('nappa_diamond','Nappa, double-stitched diamonds',dia,'#33201a','#d9b98a',double=.13)
def hexd(n):
    # distance to edge of a hex lattice, n columns, n rows (aspect 1.1547 folded into the tile)
    q=np.full((S,S),9.); q2=q.copy()
    for (ox,oy) in [(0,0),(.5,.5)]:
        for i in range(-1,n+1):
            for j in range(-1,n+1):
                d=np.hypot((u*n-(i+ox)),(v*n-(j+oy))*.577*1.0); q2=np.where(d<q,q,np.minimum(q2,d)); q=np.minimum(q,d)
    return q,q2
q,q2=hexd(5); hx=np.clip((q2-q)/.5,0,1); hx/=hx.max()
quilt('nappa_hex','Nappa, honeycomb quilt',hx,'#22262c','#8fb4d8',puff=.004,double=.16)
pl=1-tri(v*8+.5); quilt('nappa_pleat','Tuck-and-roll pleats',1-pl,'#8a1c1c','#8a1c1c',puff=.009,m=.24)
hol=np.zeros((S,S)); n=48
for o in (0,.5): hol=np.maximum(hol,sm(.24,.15,np.hypot((u*n+o)%1-.5,(v*n+o)%1-.5)))
fade=.5+.5*np.cos(2*np.pi*(u+v)*2)*np.cos(2*np.pi*(u-v)*2); hol2=np.zeros((S,S)); ci=np.floor(u*n)/n; cj=np.floor(v*n)/n; fd=.5+.5*np.cos(2*np.pi*(ci+cj)*2)*np.cos(2*np.pi*(ci-cj)*2); hol2=sm(.36*fd+.02,.24*fd,np.hypot((u*n)%1-.5,(v*n)%1-.5))
out('perf_fade','Perforated leather, fading diamonds',.24,mix(flat('#3a3d42')*(.85+.2*fine)[...,None],flat('#c33a22')*.55,hol2),1-hol2*.9+.05*fine,.0007,.52,sheen=.12)
bx=(u*4)%1-.5; by=((v*4+.5*(np.floor(u*4)%2))%1)-.5; r=np.hypot(bx,by); folds=np.minimum(np.abs(np.abs(bx)-np.abs(by)),1); tuft=sm(0,.5,r)*(.6+.4*sm(0,.12,folds)); btn=sm(.09,.06,r)
out('biscuit','Buttoned biscuit tuft',.44,flat('#6b2a1c')*(.45+.65*sm(0,.4,tuft)+.05*G)[...,None],tuft+btn*.35,.022,.45,sheen=.1,coat=.12)
w=nz(21,2,14); cr=sm(.03,0,np.abs(nz(22,4,40)-.5)); out('aviator','Aviator hide, worn saddle',.3,mix(flat('#5a3218'),flat('#a8703c'),np.clip(w*1.25-.2+.25*cr,0,1))*(.75+.3*G)[...,None],G*.8-.6*cr+.3*w,.0006,.62-.22*w)
# ---- cloths ----
n=60; wx=u*n; wy=v*n; k=(np.floor(wx)+np.floor(wy))%2; th=np.where(k>0,np.sin(np.pi*(wx%1)),np.sin(np.pi*(wy%1))); chev=((tri(u*6)*.5+v*6)%1)<.5
out('tech_knit','Tech knit, two-tone chevron',.18,mix(flat('#30343a'),flat('#8c949c'),chev*.85)*(.45+.65*th)[...,None],th*.7+chev*.3,.0008,.9,sheen=.3)
def cloth(id,name,m,c,seed=1,dep=.0009,rough=.95,sheen=.35,n=72): 
    wx=u*n; wy=v*n; k=(np.floor(wx)+np.floor(wy))%2; t=np.where(k>0,np.sin(np.pi*(wx%1)),np.sin(np.pi*(wy%1))); f=nz(seed,60,220); out(id,name,m,c*(.6+.4*t+.35*(f-.5))[...,None],t*.6+.4*f,dep,rough,sheen=sheen)
s1=sm(.04,0,np.abs(((v*4+.12*np.sign(np.sin(u*8*np.pi))*tri(u*8))%1)-.5)-.05); s2=sm(.03,0,np.abs(((v*4+.12*np.sign(np.sin(u*8*np.pi))*tri(u*8))%1)-.32)-.02)
cloth('trucker','Trucker velour, sunset bands',.4,mix(mix(flat('#4a2c1c'),flat('#d8812c'),s1),flat('#e9c27a'),s2),4)
d1,d2,idd=worley(9,8); conf=(d1<.16+.14*idd); pal=np.array([lin('#f0a52c'),lin('#d5483e'),lin('#7fc6d8'),lin('#efe6d2')]); c=np.where(conf[...,None],pal[(idd*3.99).astype(int)],lin('#1f3b73')); sw=sm(.05,.0,np.abs(nz(31,1,4)-.5)); cloth('coach','Coach moquette, confetti',.36,mix(c,flat('#3f66ad'),sw*(~conf)),6,.0014)
dots=sm(.2,.12,np.hypot((u*20)%1-.5,((v*20+.5*(np.floor(u*20)%2))%1)-.5)); cloth('airliner','Airliner cloth, pin-dot navy',.2,mix(flat('#1d2c4c'),flat('#7f97c2'),dots*.9),7)
cloth('ejection','Flight-seat cloth, sage',.12,flat('#5d6350'),9,.0007,n=56,sheen=.1)
rib=np.abs(np.sin(np.pi*u*9)); tw=tri(v*40+np.floor(u*9)*.5); out('harness','Harness webbing',.05,flat('#a3121a')*(.55+.35*rib+.25*tw)[...,None],rib*.6+.4*tw,.0008,.62,sheen=.15)
f=nz(41,20,200); d1,d2,_=worley(90,12); out('headliner','Headliner cloth, foam-backed',.3,flat('#b9b5ae')*(.86+.2*f+.08*sm(.1,.5,d1))[...,None],f*.6+.4*d1,.0004,.98,sheen=.2)
n=30; hp=sm(.13,.07,np.hypot((u*n)%1-.5,(v*n)%1-.5)); out('headliner_perf','Headliner, perforated vinyl',.3,mix(flat('#e4dfd2')*(.93+.08*fine)[...,None],flat('#2a2824'),hp),1-hp+.05*fine,.0006,.6)
r=rng(77); st=np.zeros((S,S)); col=np.ones((S,S,3))
for i in range(150):
    X,Y=r.random(2)*S; R=r.choice([1.0,1.3,1.8,2.4],p=[.45,.3,.18,.07]); dx=np.abs(x-X); dx=np.minimum(dx,S-dx); dy=np.abs(y-Y); dy=np.minimum(dy,S-dy); st=np.maximum(st,np.exp(-(dx*dx+dy*dy)/(R*R)))
suede=nz(43,30,220); out('starlight','Starlight headliner, fibre points',.9,mix(flat('#12131c')*(.8+.4*suede)[...,None],flat('#ffffff'),np.clip(st,0,1)),suede,.0003,.95,sheen=.3,glow=2.2,emit='#dfe8ff',star=1)
f=nz(44,40,240); out('felt','Recycled felt, melange',.3,(flat('#75787a')*(.7+.6*f)[...,None])+mix(flat('#000000'),flat('#4d7a86'),sm(.62,.7,nz(45,30,120)))*.35+mix(flat('#000000'),flat('#b98a4c'),sm(.66,.74,nz(46,30,120)))*.4,f,.0008,.98,sheen=.4)
p=nz(47,50,250); out('wilton','Wilton carpet, deep pile',.4,flat('#4a1f24')*(.55+.75*p+.25*(nz(48,2,10)-.5))[...,None],p,.004,1,sheen=.55)
d1,d2,_=worley(34,14); lp=sm(.1,.32,np.abs(d1-.3)); out('coil_mat','Coil-loop floor mat',.2,flat('#26282a')*(.35+.9*(1-lp))[...,None],1-lp,.004,.7)
fl=nz(49,90,256); out('flock','Flocked dash, anti-glare',.15,flat('#17181a')*(.6+.8*fl)[...,None],fl,.0008,1,sheen=.25)
# ---- skins and plastics ----
d1,d2,_=worley(70,16); sg=sm(0,.4,d2-d1); out('soft_touch','Soft-touch dash skin',.2,flat('#2c2d30')*(.86+.16*sg)[...,None],sg,.00022,.72+.08*(1-sg))
pb=nz(51,16,60); out('grp_panel','Wipe-clean wall panel, pebbled',.3,flat('#e6e9e7')*(.95+.06*pb)[...,None],pb,.0009,.32,coat=.2)
rb=np.sqrt(np.clip(1-(2*((v*6)%1)-1)**4,0,1)); vs=sm(.0,.03,np.abs((u%1)-.5)*1); out('pod_pad','Pod padding, white ribs',.6,flat('#e4e6e8')*(.55+.45*rb*(.6+.4*vs)+.03*fine)[...,None],rb*vs,.022,.55,sheen=.1)
out('panel_glass','Panel glass, black',.5,flat('#050607'),np.zeros((S,S)),0,.05,coat=1)
# ---- woods and trims ----
def wood(seed,sx,sy,stretch=14,rings=9):
    a=nz(seed,1,9,1,stretch); g=nz(seed+1,8,120,1,stretch*1.6); return a,.5+.5*np.sin(2*np.pi*(a*rings)),g
a,rg,g=wood(61,1,1); gg=sm(.35,.62,g); out('openpore','Open-pore ash, charcoal',.35,mix(flat('#3b3733'),flat('#181614'),np.clip(rg*.55+gg*.5,0,1)),1-.6*gg-.3*rg,.0005,.62)
bn=nz(63,2,9); b2=nz(64,3,20); wv=.5+.5*np.sin(2*np.pi*(bn*7+b2*2.4)); ey=worley(11,17)[0]; eye=sm(.2,.05,ey); c=mix(flat('#7a3d16'),flat('#c98440'),np.clip(wv*.75+.25*b2,0,1)); c=mix(c,flat('#2e1408'),np.clip(eye*.8+sm(.8,1,wv)*.0,0,1)); out('burl_gloss','Burr walnut, book-matched gloss',.4,c*(.85+.25*nz(65,30,200))[...,None],np.zeros((S,S)),0,.32,coat=1,coatRough=.03)
a,rg,g=wood(67,1,1,18,6); ln=sm(.075,.045,np.abs((v*10)%1-.5)); out('pinstripe','Pinstriped wood, aluminium lines',.2,mix(mix(flat('#4a3324'),flat('#22160f'),np.clip(rg*.6+.4*g,0,1)),flat('#d3d5d6'),ln),1-.4*g*(1-ln),.0003,.5-.2*ln,metal=ln,ao=None)
a,rg,g=wood(69,1,1,16,7); pk=np.floor(v*5); hol_=np.abs((v*5)%1-.5)>.44; tk=mix(flat('#a8672c'),flat('#7a431a'),np.clip(rg*.5+.5*g+.12*np.sin(pk*2.4),0,1)); out('teak_holly','Teak-and-holly sole',.35,mix(tk,flat('#ecd9ae')*(.85+.2*g)[...,None],hol_),1-.4*g,.0003,.4,coat=.55,coatRough=.1)
a,rg,g=wood(71,1,1,16,6); pl_=np.floor(v*4); off=(pl_*.37)%1; jn=(np.minimum((v*4)%1,1-(v*4)%1)<.012)|(np.abs(((u+off)%1)-.5)<.003); out('camper_plank','Camper floor, pale oak plank',.6,mix(mix(flat('#c9a878'),flat('#a17f50'),np.clip(rg*.45+.5*g+.18*np.sin(pl_*3.1),0,1)),flat('#4b3a24'),jn*.9),1-.3*g-jn*.7,.0008,.55)
n=6; gx=(u*n+.0)%1-.5; gy=(v*n)%1-.5; tn=np.zeros((S,S)); 
best=np.full((S,S),9.); swirl=np.zeros((S,S))
for ox in (0,.5):
    X=(u*n+ox)%1-.5; Y=(v*n+ox)%1-.5; R=np.hypot(X,Y); near=R<.42; swirl=np.where(near,.5+.5*np.sin(R*95),swirl); best=np.minimum(best,R)
out('engine_turned','Engine-turned aluminium',.15,flat('#c6c8ca')*(.78+.3*swirl)[...,None],swirl,.00012,.24+.18*swirl,metal=1)
n=40; X=u*n; Y=v*n; tw=((np.floor(X)+np.floor(Y))%4<2); t=np.where(tw,np.sin(np.pi*(X%1)),np.sin(np.pi*(Y%1))); cu=((np.floor(Y)%8)==3)&(~tw); out('carbon_copper','Carbon twill, copper thread',.12,mix(mix(flat('#0d0e10'),flat('#3a3d42'),tw*.8),flat('#b5642f'),cu)*(.55+.5*t)[...,None],t,.0002,.34,metal=np.where(cu,.9,.25),coat=1,coatRough=.03)
n=48; X=u*n; Y=v*n; tw=((np.floor(X)+np.floor(Y))%4<2); t=np.where(tw,np.sin(np.pi*(X%1)),np.sin(np.pi*(Y%1))); out('carbon_twill','Carbon twill, wet lay-up',.12,mix(flat('#0a0b0c'),flat('#4a4e54'),tw*.85)*(.5+.55*t)[...,None],t,.00022,.33,metal=.35,coat=1,coatRough=.02)
# ---- paints, armour and cargo ----
def paint(id,name,m,base,bare,seed,rough=.45,chips=.7,**k):
    a=nz(seed,2,24); e=nz(seed+1,20,120); chips=np.quantile(a*.75+e*.35,.988);  ch=sm(chips,chips+.03,a*.75+e*.35); sc=sm(.012,0,np.abs(nz(seed+2,2,60,1,.2)-.5))*sm(.5,.7,a); ch=np.maximum(ch,sc*.7); pr=sm(chips-.035,chips-.02,a*.75+e*.35); o=nz(seed+3,60,200); out(id,name,m,mix(mix(flat(base)*(.93+.12*nz(seed+4,1,6))[...,None],flat(bare)*.55,pr*(1-ch)),flat(bare),ch),1-ch+.1*o,.0004,rough+.08*o-.05*ch,metal=ch*.8,**k)
paint('turquoise','Cockpit paint, turquoise',1.0,'#3f8f8c','#9aa0a2',81)
paint('gull_grey','Cockpit paint, gull grey',1.0,'#565c61','#a5a9ab',86)
paint('chromate','Cockpit paint, chromate green',1.0,'#6d7a35','#a9a89a',91)
paint('tank_white','Tank interior paint, off-white',1.0,'#dcdccb','#4a4a48',96,.36)
paint('tank_mint','Tank interior paint, pale mint',1.0,'#a9c4ab','#4c4b49',101,.36)
qx=tri(u*4); qy=tri(v*4); sq=np.minimum(1-qx,1-qy); bolt=sm(.13,.1,np.hypot((u*4+.5)%1-.5,(v*4+.5)%1-.5)); n=90; X=u*n; Y=v*n; k=(np.floor(X)+np.floor(Y))%2; t=np.where(k>0,np.sin(np.pi*(X%1)),np.sin(np.pi*(Y%1)))
out('spall','Spall liner, bolted aramid',1.0,mix(flat('#a89a62')*(.6+.45*t)[...,None],flat('#5a5d5f'),bolt),sm(0,.3,sq)*.7+.12*t+bolt*.4,.012,.8-.4*bolt,metal=bolt*.8)
qx=tri(u*3); qy=tri(v*3); sq=np.minimum(1-qx,1-qy); sn=sm(.07,.055,np.hypot((u*3+.5)%1-.5,(v*3+.5)%1-.5)); wr=nz(111,6,40); out('sound_blanket','Sound blanket, quilted with studs',.9,mix(flat('#6b7077')*(.6+.4*sm(0,.3,sq)+.25*(wr-.5))[...,None],flat('#c9cccf'),sn),np.sqrt(sq)+.18*wr+sn*.1,.02,.6-.35*sn,metal=sn,sheen=.1)
n=20; X=(u*n)%1-.5; Y=((v*n+.5*(np.floor(u*n)%2))%1)-.5; hr=np.maximum(np.abs(X)*1.1,np.abs(Y)+np.abs(X)*.5); ln=sm(.38,.44,hr); out('hex_ply','Van lining, hex-grip ply',.5,mix(flat('#4b3524')*(.85+.3*nz(113,2,80,1,8))[...,None],flat('#2c1e14'),ln),ln,.0008,.42)
X=(u*4)%1; Y=(v*4)%1; sl=np.maximum(np.abs(X-.5)*3.4,np.abs(Y-.5)*1.25); slot=sm(.56,.5,sl); lip=sm(.7,.6,sl)*(1-slot); out('etrack','E-track cargo rail',.3,mix(flat('#b4b8ba')*(.85+.2*nz(115,3,60,1,6))[...,None],flat('#0c0c0d'),slot),lip*.6+(1-slot)*.4,.004,.42,metal=1-slot*.9,ao=1-slot*.8)
sp=nz(117,120,256); d1,d2,idd=worley(64,19); sk=(d1<.2); c=np.where(sk[...,None],np.array([lin('#8f959b'),lin('#e6e6e2'),lin('#a03a34'),lin('#34383d')])[(idd*3.99).astype(int)],lin('#4d5a66')); out('bus_floor','Safety vinyl, sparkle chips',.3,c*(.9+.2*sp)[...,None],sp*.5+sk*.3,.0003,.6)
X=u*4; Y=v*4; cell=(np.floor(X)+np.floor(Y))%2; f=np.where(cell>0,X%1,Y%1); ff=np.where(cell>0,Y%1,X%1); bars=sm(.09,.05,np.abs((f*5)%1-.5)-.12)*sm(.02,.1,np.minimum(ff,1-ff))*sm(0.02,.08,np.minimum(f,1-f)); out('five_bar','Five-bar tread plate',.3,flat('#a9adb0')*(.8+.2*bars+.1*nz(119,20,120))[...,None],bars,.0025,.4-.12*bars,metal=1)
json.dump(dict(records=REC,tiles=TILE),open('newmats.json','w')); print(len(REC))
