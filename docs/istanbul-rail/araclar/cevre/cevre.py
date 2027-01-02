"""Overture Maps verisinden data/cevre.json üretir: rayların altından geçen yollar, yaya köprüleri, tek tek ağaçlar.
Kullanım: python indir.py HAM && python cevre.py HAM ../../data/hat.json ../../data/cevre.json   (duckdb, shapely, scipy, pillow, requests ister)
Çerçeve: x = doğu, y = güney (oyundaki z), metre."""
import sys,os,json,struct,heapq,math,io,collections,concurrent.futures as cf
import numpy as np,duckdb,shapely,requests
from shapely import STRtree
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as G2,gaussian_filter1d as G1,map_coordinates
from PIL import Image
from hat import eksen,LAT0,LON0,KX,KY
HAM,HATJ,OUT=sys.argv[1:4];KARO=500.;HUC=5.;YARI=430.;Q=.02
XY=lambda c:np.c_[(c[:,0]-LON0)*KX,-(c[:,1]-LAT0)*KY]
def geo(wkb):return shapely.transform(shapely.from_wkb([bytes(b) for b in wkb]),XY)
sq=lambda s:duckdb.sql(s).fetchnumpy()
def col(d,k):
    a=d[k];return np.array([None if m else v for v,m in zip(a.data,a.mask)],object) if np.ma.isMaskedArray(a) else a
import time;T_=time.time();log=lambda *a:print(f'[{time.time()-T_:.0f}s]',*a,flush=True)
# ---------- hat
E=eksen(HATJ);S,X,Y,Z,H,K,step=(E[k] for k in('S','X','Y','Z','H','K','step'));N=len(S);T0,T1=E['tunel']
RT=cKDTree(np.c_[X,Y])
# ---------- arazi
def karo_dem(z,x,y):
    p=f'{HAM}/dem_{z}_{x}_{y}.png'
    if not os.path.exists(p):open(p,'wb').write(requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=60).content)
    a=np.asarray(Image.open(p).convert('RGB'),float);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
ZM=13;n=2**ZM;tx=lambda lon:(lon+180)/360*n;ty=lambda lat:(1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*n
x0,x1,y0,y1=int(tx(28.70)),int(tx(29.50)),int(ty(41.10)),int(ty(40.73))
with cf.ThreadPoolExecutor(16) as ex:P=list(ex.map(lambda q:karo_dem(ZM,*q),[(i,j) for j in range(y0,y1+1) for i in range(x0,x1+1)]))
w=x1-x0+1;DEM=np.block([[P[j*w+i] for i in range(w)] for j in range(y1-y0+1)]);DEM=np.where(DEM<-20,0,DEM);DEM=G2(DEM,2.2)
def dem(x,y):
    lon=x/KX+LON0;lat=-y/KY+LAT0
    return map_coordinates(DEM,[(ty(lat)-y0)*256-.5,(tx(lon)-x0)*256-.5],order=1,mode='nearest')
log('dem',DEM.shape,'ray-arazi farkı (yüzey)',np.percentile((Z-dem(X,Y))[(S<T0)|(S>T1)],[1,10,50,90,99]).round(1))
# ---------- su
d=sq(f"select geometry::blob g,class,subtype from '{HAM}/su.parquet'");g=geo(d['g']);ok=np.isin(shapely.get_type_id(g),(3,6));SU=shapely.make_valid(g[ok])
def suda(x,y):
    r=np.zeros(len(x),bool);bb=shapely.bounds(SU);o=np.argsort(x);xs=x[o];ys=y[o]
    a=np.searchsorted(xs,bb[:,0]);b=np.searchsorted(xs,bb[:,2],'right')        # noktaları x'e göre sırala, çokgeni hazırla
    for q in np.where(b>a)[0]:
        k=np.arange(a[q],b[q]);k=k[(ys[k]>=bb[q,1])&(ys[k]<=bb[q,3])]
        if len(k):shapely.prepare(SU[q]);r[o[k[shapely.contains_xy(SU[q],xs[k],ys[k])]]]=1
    return r
# ---------- karo seçimi
yuz=(S<T0+150)|(S>T1-150);ix=np.floor(np.c_[X,Y]/KARO).astype(int);Tset=set()
for (i,j) in {tuple(v) for v in ix[yuz]}:
    for a in(-1,0,1):
        for b in(-1,0,1):Tset.add((i+a,j+b))
RY=cKDTree(np.c_[X,Y][yuz]);tl=[]
for t in sorted(Tset):
    c=(np.array(t)+.5)*KARO;qx=np.clip(X[yuz],t[0]*KARO,(t[0]+1)*KARO);qy=np.clip(Y[yuz],t[1]*KARO,(t[1]+1)*KARO)
    if np.hypot(qx-X[yuz],qy-Y[yuz]).min()<YARI*.62:tl.append(t)
Tset={t:i for i,t in enumerate(tl)};log('karo',len(tl))
LOc,HIc=np.array(tl).min(0)*KARO,(np.array(tl).max(0)+1)*KARO
ALAN=shapely.unary_union([shapely.box(a*KARO,b*KARO,(a+1)*KARO,(b+1)*KARO) for a,b in tl]);shapely.prepare(ALAN)
# ---------- ray düzeni: yarı aralık (eksen→hat), 3. ray güneyde
half=np.full(N,2.25)
def yum(a,b,t):t=np.clip((t-a)/(b-a),0,1);return t*t*(3-2*t)
for q in E['ist']:half=np.maximum(half,2.25+4.25*(1-yum(125,260,abs(S-q['s']))))
tun=(S>=T0)&(S<=T1)
half=np.where(tun,np.maximum(half,5.6),half)
for e in(T0,T1):half=np.maximum(half,2.25+3.35*(1-yum(20,240,abs(S-e))))
uc=~tun                                   # üçüncü (ana hat) rayı yalnız yerüstünde; tünele 320 m kala biter
sol=half+4.2;sag=half+np.where(uc,4.5,0)+4.2
# ---------- yollar
d=sq(f"""select geometry::blob g,class,names.primary nm,to_json(road_flags)::varchar fl,to_json(level_rules)::varchar lv from '{HAM}/yol.parquet'
 where subtype='road' and class not in('bridleway','track','path') """)
g=geo(d['g']);rc=d['class'].astype(str);nm=col(d,'nm');fl=col(d,'fl')
m=shapely.intersects(ALAN,g);g,rc,nm,fl=g[m],rc[m],nm[m],fl[m];log('yol',len(g))
GEN=dict(motorway=14,trunk=12,primary=11,secondary=9.5,tertiary=8,residential=6.2,living_street=5.5,unclassified=6,service=4,unknown=4.5,footway=2.4,pedestrian=5,steps=2.4,cycleway=2.4)
SIN=dict(motorway=0,trunk=0,primary=1,secondary=1,tertiary=2,residential=3,living_street=3,unclassified=3,service=4,unknown=4,footway=5,pedestrian=5,steps=5,cycleway=5)
SIRA=sorted(range(len(g)),key=lambda i:-SIN.get(rc[i],4))
def bayrak(i,ad,t):
    if not fl[i]:return False
    for r in json.loads(fl[i]):
        b=r.get('between')
        if ad in(r.get('values') or []) and (b is None or b[0]-1e-6<=t<=b[1]+1e-6):return True
    return False
pts=[];par=[];ow=[];of=[0]
for i,l in enumerate(g):
    c=shapely.get_coordinates(l);a=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]
    L=max(a[-1],1e-3);t=np.unique(np.round(np.r_[a,np.arange(0,L,8)],2));t=t[np.r_[True,np.diff(t)>.4]]
    if t[-1]<L-.05:t=np.r_[t,L]
    pts.append(np.c_[np.interp(t,a,c[:,0]),np.interp(t,a,c[:,1])]);par.append(t/L);of.append(of[-1]+len(t))
of=np.array(of);V=np.vstack(pts);PAR=np.concatenate(par);SEG=np.repeat(np.arange(len(g)),np.diff(of))
KOP=np.array([bayrak(s,'is_bridge',t) for s,t in zip(SEG,PAR)]);TUN=np.array([bayrak(s,'is_tunnel',t) for s,t in zip(SEG,PAR)])
# ---------- zemin: koridora uydurulmuş arazi
def zemin0(x,y):
    b=dem(x,y);r,i=RT.query(np.c_[x,y],distance_upper_bound=90);ok=r<90;i=np.where(ok,i,0)
    u=-(x-X[i])*np.sin(H[i])+(y-Y[i])*np.cos(H[i]);acik=ok&~tun[i]
    ic=np.where(u<0,-u-sol[i],u-sag[i]);zr=Z[i]-.78;gen=np.clip(abs(b-zr)*1.9,8,62)
    w=1-yum(0,1,np.clip(ic/gen,0,1));o=np.where(acik,b*(1-w)+zr*w,b)
    # aç-kapa: tünel ağzına yakın örtü
    yak=ok&tun[i]&((S[i]-T0<450)|(T1-S[i]<450));o=np.where(yak&(abs(u)<16),np.maximum(o,Z[i]+7.3),o)
    return o
Rz=zemin0(V[:,0],V[:,1]);
for a,b in zip(of[:-1],of[1:]):
    if b-a>2:Rz[a:b]=G1(Rz[a:b],1.6,mode='nearest')
# ---------- demiryolu kesişmeleri
mrk=shapely.linestrings(np.c_[X,Y]);tip=np.zeros(N,np.uint8);kes=[]
anah=lambda p:(round(p[0]*2),round(p[1]*2));dug=collections.defaultdict(list)
for k,p in enumerate(V):dug[anah(p)].append(k)
TR=STRtree(g)
for i in TR.query(mrk,predicate='intersects'):
    for p in shapely.get_coordinates(shapely.intersection(g[i],mrk)):
        _,r=RT.query(p);
        if tun[r] or rc[i]=='steps':continue
        k=of[i]+int(np.argmin(np.hypot(*(pts[i]-p).T)));y=rc[i] in('footway','pedestrian','cycleway','unknown','service')
        ust=bool(KOP[max(of[i],k-1):k+2].any());gen=GEN.get(rc[i],5)
        if not ust and y and not TUN[k]:continue     # haritada geçit bilgisi olmayan patika: geometri kurulmaz
        if not ust and rc[i] in('footway','pedestrian','cycleway'):continue
        kes.append((float(S[r]),int(r),int(i),int(k),ust,gen))


SNF=dict(motorway=0,trunk=1,primary=2,secondary=3,tertiary=4,residential=5,living_street=5,unclassified=5,service=6,unknown=6)
def izle(k,yon,L=100):
    o=[];a=k;t=0;g_={SEG[k]};q=k-yon;v=V[k]-V[q] if 0<=q<len(V) and SEG[q]==SEG[k] else V[k+yon]-V[k]
    while t<L:
        sa=SEG[a];nb=[b for b in((a+yon),) if 0<=b<len(V) and SEG[b]==sa]
        if not nb:
            best=None
            for b in dug[anah(V[a])]:
                if SEG[b] in g_:continue
                for d_ in(1,-1):
                    c=b+d_
                    if not(0<=c<len(V) and SEG[c]==SEG[b]):continue
                    w=V[c]-V[b];cs=float(w@v/(np.hypot(*w)*np.hypot(*v)+1e-9))+(.2 if nm[SEG[b]] and nm[SEG[b]]==nm[sa] else .1 if rc[SEG[b]]==rc[sa] else 0)
                    if cs>.8 and(best is None or cs>best[0]):best=(cs,b,d_)
            if best is None:break
            a=best[1];yon=best[2];g_.add(SEG[a]);continue
        b=nb[0];v=V[b]-V[a];t+=math.hypot(*v);o.append(V[b]);a=b
    return o
def duz(P,a0,b0):   # çizgi: kesişmeden a0 geri, b0 ileri; 4 m adım
    a=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))];j=np.argmin(np.hypot(*(P-a0).T));return a-a[j]
alt=[]
for s,r,i,k,u,w in kes:
    if u:continue
    c=np.array([X[r],Y[r]]);P=np.array(izle(k,-1)[::-1]+[V[k]]+izle(k,1));a=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    ok=np.r_[True,np.diff(a)>.05];P,a=P[ok],a[ok];t=np.arange(0,a[-1],1.);D=np.c_[np.interp(t,a,P[:,0]),np.interp(t,a,P[:,1])];j=int(np.argmin(np.hypot(*(D-c).T)))
    if len(D)<20:continue
    D=np.c_[G1(D[:,0],4,mode='nearest'),G1(D[:,1],4,mode='nearest')]
    alt.append(dict(s=s,w=GEN.get(rc[i],5),k=SNF.get(rc[i],6),j=j,D=D,h=D[min(j+4,len(D)-1)]-D[max(0,j-4)],nm=nm[i],r=r))
alt.sort(key=lambda q:q['s']);gr=[]
for q in alt:                         # bölünmüş yol: yan yana şeritler tek açıklık olur
    for g_ in gr:
        p=g_[-1]
        cs=abs(p['h']@q['h'])/(np.hypot(*p['h'])*np.hypot(*q['h'])+1e-9);d_=np.hypot(*(p['D'][p['j']]-q['D'][q['j']]))
        if cs>.9 and d_<(p['w']+q['w'])/2+7:g_.append(q);break
    else:gr.append([q])
out=[]
for g_ in gr:
    m=max(g_,key=lambda q:len(q['D']));L=[];hv=m['h']/np.hypot(*m['h']);nv=np.array([-hv[1],hv[0]]);off=[(float((q['D'][q['j']]-m['D'][m['j']])@nv),q['w']) for q in g_]
    lo=min(o-w/2 for o,w in off);hi=max(o+w/2 for o,w in off);W=max(4.5,hi-lo);mid=(lo+hi)/2;D=m['D'];T=np.gradient(D,axis=0);T/=np.hypot(*T.T)[:,None]+1e-9
    if W>34:print('geniş',m['s'],W)
    D=D+np.c_[-T[:,1],T[:,0]]*mid;ii=np.r_[np.arange(m['j']%3,len(D),3)]
    out.append(dict(s=round(m['s'],1),w=round(min(W,34),1),k=min(q['k'] for q in g_),serit=len(g_),j=int(np.where(ii==m['j'])[0][0]),p=[round(float(v),1) for v in D[ii].ravel()]))
ist=[q['s'] for q in E['ist']]
yay=[];son=-99
for s,r,i,k,u,w in sorted(kes):
    if u and rc[i] in('footway','pedestrian','unknown') and min(abs(s-t) for t in ist)>190 and s-son>45:
        P=pts[i];uu=-(P[:,0]-X[r])*np.sin(H[r])+(P[:,1]-Y[r])*np.cos(H[r]);yay.append([round(float(X[r]),1),round(float(Y[r]),1),round(float(np.clip(uu.min(),-60,-8)),1),round(float(np.clip(uu.max(),8,60)),1)]);son=s
d=sq(f"select geometry::blob g,class c from '{HAM}/arazi.parquet' where class in('tree','tree_row')");g2=geo(d['g']);ag=[]
for q in g2:
    l=q if q.geom_type=='LineString' else q.exterior if q.geom_type=='Polygon' else None
    if l is None:ag.append(shapely.get_coordinates(shapely.centroid(q))[0])
    else:ag+=[shapely.get_coordinates(l.interpolate(t))[0] for t in np.arange(3,l.length,7.5)]
ag=np.array(ag);dd,_=RY.query(ag);ag=ag[dd<700];print('alt',len(out),'yaya',len(yay),'ağaç',len(ag))
out.sort(key=lambda q:q['s']);tek=[]
for q in out:                         # üst üste binen iki açıklıktan geniş olanı kalır
    q.pop('serit')
    if tek and q['s']-tek[-1]['s']<(q['w']+tek[-1]['w'])/2+4:
        if q['w']>tek[-1]['w']:tek[-1]=q
    else:tek.append(q)
json.dump(dict(kaynak='Overture Maps 2026-12-16 / OpenStreetMap (ODbL)',alt=tek,yaya=yay,agac=[int(round(v)) for v in ag.ravel()],kot='hesap'),open(OUT,'w'),separators=(',',':'),ensure_ascii=False)
