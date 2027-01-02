import requests,re,sys,pyarrow as pa,pyarrow.parquet as pq,pyarrow.compute as pc,io,concurrent.futures as cf,pickle,os,time
REL='release/2026-12-16.0/';B='https://overturemaps-us-west-2.s3.amazonaws.com/'
S=requests.Session()
S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=40,max_retries=5))
def ls(p):
    out=[];t=None
    while 1:
        q={'list-type':2,'prefix':REL+p}
        if t:q['continuation-token']=t
        x=S.get(B,params=q,timeout=60).text
        out+=[(k,int(s)) for k,s in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>(.*?)<',x)
        if not m:return out
        t=m[1]
def rng(k,a,b):
    for i in range(6):
        try:
            r=S.get(B+k,headers={'Range':f'bytes={a}-{b}'},timeout=120)
            if r.status_code==206:return r.content
        except Exception as e: time.sleep(1+i)
    raise IOError(k)
class RF(io.RawIOBase):
    def __init__(s,k,n,tail=b''):s.k,s.n,s.p,s.t=k,n,0,tail
    def seekable(s):return True
    def readable(s):return True
    def seek(s,o,w=0):s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def tell(s):return s.p
    def read(s,c=-1):
        if c is None or c<0:c=s.n-s.p
        if c==0:return b''
        a=s.p;st=s.n-len(s.t)
        d=s.t[a-st:a-st+c] if a>=st and s.t else rng(s.k,a,a+c-1)
        s.p+=len(d);return d
    def readinto(s,b):d=s.read(len(b));b[:len(d)]=d;return len(d)
def foot(kn):
    k,n=kn;t=rng(k,max(0,n-65536),n-1);L=int.from_bytes(t[-8:-4],'little')+8
    if L>len(t):t=rng(k,n-L,n-1)
    return k,n,t,pq.read_metadata(io.BytesIO(t) if False else RF(k,n,t))
def get(p,bb,cols,out):
    fs=[f for f in ls(p) if f[0].endswith('.parquet')];print(p,len(fs),sum(f[1] for f in fs)>>30,'GB',flush=True)
    W,S_,E,N=bb;jobs=[]
    with cf.ThreadPoolExecutor(24) as ex:
        for k,n,t,m in ex.map(foot,fs):
            ix={m.schema.column(i).path:i for i in range(m.num_columns)}
            for g in range(m.num_row_groups):
                rg=m.row_group(g);st=lambda c:rg.column(ix['bbox.'+c]).statistics
                a,b,c,d=st('xmin'),st('xmax'),st('ymin'),st('ymax')
                if a.min<=E and b.max>=W and c.min<=N and d.max>=S_:jobs.append((k,n,t,g))
    print('rowgroups',len(jobs),flush=True)
    def rd(j):
        k,n,t,g=j;f=pq.ParquetFile(RF(k,n,t),pre_buffer=True);names=f.schema_arrow.names
        T=f.read_row_group(g,columns=[c for c in cols if c in names]);b=T['bbox'].combine_chunks()
        q=lambda c:b.field(c)
        mk=pc.and_(pc.and_(pc.less_equal(q('xmin'),E),pc.greater_equal(q('xmax'),W)),pc.and_(pc.less_equal(q('ymin'),N),pc.greater_equal(q('ymax'),S_)))
        return T.filter(mk)
    with cf.ThreadPoolExecutor(6) as ex:R=pa.concat_tables(list(ex.map(rd,jobs)),promote_options='default')
    pq.write_table(R,out);print(out,R.num_rows,os.path.getsize(out)>>20,'MB',flush=True)
BB=(28.74,40.765,29.45,41.06)
if __name__=='__main__':
    os.makedirs('ham',exist_ok=True)
    J={'yol':('theme=transportation/type=segment/',['id','geometry','bbox','subtype','class','subclass','names','road_flags','rail_flags','width_rules','level_rules','road_surface','routes']),
    'bina':('theme=buildings/type=building/',['id','geometry','bbox','height','num_floors','class','subtype','names','roof_shape','roof_color','facade_color','facade_material','min_height','is_underground','sources']),
    'kullanim':('theme=base/type=land_use/',['id','geometry','bbox','class','subtype','names']),
    'arazi':('theme=base/type=land/',['id','geometry','bbox','class','subtype','names','elevation']),
    'altyapi':('theme=base/type=infrastructure/',['id','geometry','bbox','class','subtype','names','height','surface','level']),
    'su':('theme=base/type=water/',['id','geometry','bbox','class','subtype','names'])}
    for n in sys.argv[1:]:
        try:get(J[n][0],BB,J[n][1],f'ham/{n}.parquet')
        except Exception as e:print('HATA',n,repr(e),flush=True)
