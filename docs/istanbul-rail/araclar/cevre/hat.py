import json,numpy as np
from scipy.ndimage import gaussian_filter1d as G
LAT0,LON0,KX,KY=41.03,28.98,84020.,111050.
def eksen(yol,step=5.):
    d=json.load(open(yol))['hat']['MR'];p=np.cumsum(np.array(d['p'],float).reshape(-1,3),0)
    P=np.c_[p[:,0]/10,-p[:,1]/10,p[:,2]/100]           # doğu, güney, yukarı (m)
    keep=np.r_[True,np.hypot(*np.diff(P[:,:2],axis=0).T)>1]
    raw_s=d['s0']+np.arange(len(P))*d['ds'];P=P[keep];raw_s=raw_s[keep]
    # uçlara düz kuyruk
    def ext(a,b,n):
        t=(a-b)/np.hypot(*(a-b)[:2]);t[2]=0;return a+t*10*np.arange(1,n+1)[:,None]
    n=40;P=np.r_[ext(P[0],P[9],n)[::-1],P,ext(P[-1],P[-10],n)]
    raw_s=np.r_[raw_s[0]-10*np.arange(n,0,-1),raw_s,raw_s[-1]+10*np.arange(1,n+1)]
    a=np.r_[0,np.cumsum(np.hypot(*np.diff(P[:,:2],axis=0).T))]
    s2=np.arange(0,a[-1],2.);Q=np.c_[[np.interp(s2,a,P[:,i]) for i in range(3)]].T
    X,Y=G(Q[:,0],7,mode='nearest'),G(Q[:,1],7,mode='nearest');Z=G(Q[:,2],45,mode='nearest')
    for _ in range(14):                                 # 300 m'den dar kırıkları gevşet
        h=np.unwrap(np.arctan2(np.gradient(Y),np.gradient(X)));k=np.abs(G(np.gradient(h)/2,4));bad=k>1/290
        if not bad.any():break
        w=G(np.minimum(1,G(bad.astype(float),12)*3),8);X+=w*(G(X,26)-X);Y+=w*(G(Y,26)-Y)
    a2=np.r_[0,np.cumsum(np.hypot(np.diff(X),np.diff(Y)))];S=np.arange(0,a2[-1],step)
    f=lambda A:np.interp(S,a2,A)
    X,Y,Z=f(X),f(Y),f(Z)
    toS=lambda km:float(np.interp(np.interp(km,raw_s,a),s2,a2))
    H=np.unwrap(np.arctan2(np.gradient(Y),np.gradient(X)));K=G(np.gradient(G(H,2))/step,5);g=np.gradient(Z)/step
    ist=[dict(ad=q['ad'],s=toS(q['s']),tr=q['tr'],yer=q['yer']) for q in d['ist']]
    return dict(S=S,X=X,Y=Y,Z=Z,H=H,K=K,G=g,ist=ist,tunel=[toS(v) for v in d['tunel'][0]],step=step)
