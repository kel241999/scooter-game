"""Bakes every surface of Catcher Freeman into ../../dist/tex. Tiling noise comes from filtered spectra, so nothing has a seam.
run: python3 bake.py"""
import numpy as np, cv2
from scipy.spatial import cKDTree
OUT='../../dist/tex/'; R=np.random.default_rng(1868)
def spec(n,b,lo=1,hi=1e9,ax=1.,ay=1.):
    fx=np.fft.fftfreq(n)*n*ax; fy=(np.fft.fftfreq(n)*n*ay)[:,None]; f=np.hypot(fx,fy); f[0,0]=1
    a=np.where((f>=lo)&(f<=hi),f**-b,0); a[0,0]=0
    z=np.fft.ifft2(np.fft.fft2(R.standard_normal((n,n)))*a).real; return z/z.std()
def n01(z,a=-2,b=2): return np.clip((z-a)/(b-a),0,1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lerp(a,b,t): return a+(b-a)*t[...,None]
def col(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
def worley(n,k,s=1.):
    p=R.random((k,2)); y,x=np.mgrid[0:n,0:n]/n; d,i=cKDTree(p,boxsize=1).query(np.c_[x.ravel(),y.ravel()],k=2); return d[:,0].reshape(n,n),d[:,1].reshape(n,n),i[:,0].reshape(n,n)
def normal(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(dx*dx+dy*dy+1); return np.stack([-dx/l,dy/l,1/l],-1)*.5+.5
def save(name,rgb,q=86): cv2.imwrite(OUT+name+'.webp',(np.clip(rgb[...,::-1],0,1)*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
def nr(name,h,k,rough,q=76):
    """normal xy in r,g and roughness in b"""
    m=normal(h,k); m[...,2]=rough; save(name+'_n',m,q)
def cavity(h,s=6): b=cv2.GaussianBlur(np.tile(h,(3,3)).astype(np.float32),(0,0),s); n=h.shape[0]; return h-b[n:2*n,n:2*n]
def dirt(n=1024):
    big=spec(n,1.7,1,40); fine=spec(n,.9,20,400); h=big*.35+fine*.22
    c=lerp(col('5b4630'),col('8a6c4c'),n01(big+fine*.5)); c=lerp(c,np.broadcast_to(col('3c2d1f'),c.shape),ss(.3,1.6,spec(n,1.4,3,60))*.6)
    for k,s,a in((420,.013,.9),(1500,.0065,.5)):
        d,d2,i=worley(n,k); r=s*(.45+.9*R.random(k))[i]; on=(R.random(k)<.55)[i]; m=ss(1.05,.75,d/r)*on; hh=np.sqrt(np.clip(1-(d/r)**2,0,1))*on
        t=(.75+.5*R.random(k))[i]; pc=np.array([col('8d8376'),col('6f6558'),col('9c8468'),col('5a5049')])[R.integers(0,4,k)][i]*t[...,None]; pc=pc*(.88+.12*fine[...,None]*.5)
        c=c*(1-m[...,None])+pc*m[...,None]; h=h+hh*a
    cv=cavity(h); c=c*(1+np.clip(cv,-1.2,1)[...,None]*.33); nr('dirt',h,1.5,np.clip(.90-.1*n01(big),0,1)); save('dirt',c)
def turf(n=1024):
    base=spec(n,1.5,1,60); c=lerp(col('2e2a17'),col('4b4424'),n01(base)); h=spec(n,1.,8,300)*.15
    pal=[col(x) for x in('6d6233','7d6c3a','55562b','8f7a45','46491f','a0884f','3d3a1c')]; img=(c*255).astype(np.float32); hh=(h*20).astype(np.float32).copy()
    for i in range(15000):
        x,y=R.random(2)*n; a=R.random()*6.283; l=14+R.random()*34; b=R.normal()*.7; pc=pal[R.integers(7)]*(.45+.75*i/15000)*(.85+.3*R.random())
        t=np.linspace(0,1,6)[:,None]; P=np.array([[x,y]])+np.c_[np.cos(a+b*t[:,0])*t[:,0]*l,np.sin(a+b*t[:,0])*t[:,0]*l]
        for ox in(-n,0,n):
            for oy in(-n,0,n):
                Q=P+[ox,oy]
                if Q.max()<-2 or Q.min()>n+2 or Q[:,0].max()<0 or Q[:,1].max()<0 or Q[:,0].min()>n or Q[:,1].min()>n: continue
                q=(Q*16).astype(np.int32)[None]; cv2.polylines(img,q,False,tuple(float(v*255) for v in pc),1+(i%3==0),cv2.LINE_AA,4); cv2.polylines(hh,q,False,float(2+10*i/15000),1+(i%3==0),cv2.LINE_AA,4)
    leaf=[col(x) for x in('7a3f18','9a5a20','5c2f16','8c6a2e')]
    for i in range(170):
        x,y=R.random(2)*n; a=R.random()*360; s=5+R.random()*8; pc=leaf[R.integers(4)]*(.6+.6*R.random())
        for ox in(-n,0,n):
            for oy in(-n,0,n):
                if -20<x+ox<n+20 and -20<y+oy<n+20: cv2.ellipse(img,(int(x+ox),int(y+oy)),(int(s),int(s*.5)),a,0,360,tuple(float(v*255) for v in pc),-1,cv2.LINE_AA); cv2.ellipse(hh,(int(x+ox),int(y+oy)),(int(s),int(s*.5)),a,0,360,float(13+R.random()*2),-1,cv2.LINE_AA)
    h=hh/9; cv_=cavity(h,5); nr('turf',h,1.1,np.full((n,n),.93)); save('turf',img/255*(1+np.clip(cv_,-1,.8)[...,None]*.45))
def boards(name,n,rows,c0,c1,paint=None,vert=False,rough=.82,lap=True):
    y,x=np.mgrid[0:n,0:n]/n; r=np.floor(y*rows).astype(int); f=y*rows-r; g=np.zeros((n,n)); t=np.zeros((n,n)); joint=np.zeros((n,n))
    big=spec(n,1.0,2,300,ax=9.,ay=1.); fib=spec(n,.55,30,900,ax=14.,ay=1.)
    for i in range(rows):
        m=r==i; s=R.integers(n); g[m]=np.roll(big,(s,R.integers(n)),(1,0))[m]; t[m]=R.random(); j=R.random(); w=np.abs((x-j+.5)%1-.5)+(0 if i%3==0 or paint is None else 1); joint[m]=ss(.0026,.0012,w)[m]
        for k in range(2):
            kx,ky=R.random(),(i+.3+.4*R.random())/rows; d=np.hypot(((x-kx+.5)%1-.5)*rows*.75,(y-ky)*rows*1.7); g[m]+=(np.sin(d*70)*np.exp(-d*9)*1.5-3.0*np.exp(-(d*13)**2))[m]
    h=g*.10+fib*.09; edge=ss(.0,.055,f)*ss(1.,.965,f)
    c=lerp(col(c0),col(c1),n01(g+fib*.8+(t-.5)*1.6)); c*=(.78+.44*t)[...,None]
    if paint is not None:
        w=spec(n,1.0,2,400,ax=.5,ay=.09)*.8+fib*.75+(t-.5)*.5-1.6*np.exp(-(f/.10)**2); m=ss(-1.75,-1.15,w)*.94; pc=col(paint)*(.92+.08*n01(fib)+.05*(t-.5))[...,None]; c=c*(1-m[...,None])+pc*m[...,None]; h=h*(1-m*.6)+m*.35
    dirt_=ss(-.4,1.8,spec(n,1.5,1,30,ax=.8,ay=.25) if paint else spec(n,1.5,1,30,ax=2.,ay=.6)); c=c*(1-(.20 if paint else .38)*dirt_[...,None])
    c*=(.25+.75*edge)[...,None]*(1-.75*joint[...,None]); hh=h+edge*1.2-joint*1.5+(f*2.2 if lap else 0)
    for i in range(rows):
        for nx in np.arange(.08,1,.25):
            d=np.hypot(((x-nx+.5)%1-.5),(y-(i+.72)/rows))*n; m=ss(4.2,2.8,d); c=c*(1-m[...,None])+col('2b2320')*m[...,None]; rs=ss(26,0,(y-(i+.72)/rows)*n)*ss(3.5,0,np.abs(((x-nx+.5)%1-.5))*n)*((y-(i+.72)/rows)>0); c=c*(1-.35*rs[...,None])
    ro=np.clip(rough+.08*n01(g)-.02,0,1); 
    if vert: c=c.transpose(1,0,2); hh=hh.T; ro=ro.T
    nr(name,hh,1.4,ro); save(name,c)
def shingles(n=1024,rows=9,cols=11):
    y,x=np.mgrid[0:n,0:n]/n; r=np.floor(y*rows).astype(int); f=y*rows-r; off=R.random(rows); u=(x*cols+off[r]*3)%cols; w=np.cumsum(.7+.6*R.random((rows,cols)),1); w=w/w[:,-1:]*cols
    idx=np.zeros((n,n),int); fr=np.zeros((n,n)); 
    for i in range(rows):
        m=r==i; k=np.searchsorted(w[i],u[m]); k=np.clip(k,0,cols-1); lo=np.concatenate([[0],w[i][:-1]])[k]; idx[m]=k; fr[m]=np.minimum(u[m]-lo,w[i][k]-u[m])
    t=R.random((rows,cols))[r,idx]; drop=(R.random((rows,cols))*.16)[r,idx]; g=spec(n,.8,4,500,ax=1.,ay=11.)
    gap=ss(.0,.045,fr); end=ss(1.0-drop,1.0-drop-.03,f); c=lerp(col('3a3029'),col('6e6153'),n01(g*.8+(t-.5)*3)); mo=ss(.5,1.5,spec(n,1.4,2,60)); c=lerp(c,np.broadcast_to(col('454a2a'),c.shape),mo*.55)
    c*=(.22+.78*gap*np.maximum(end,.35))[...,None]*(.62+.38*ss(0,.35,f))[...,None]; h=g*.12+gap*1.+f*3*end+t*.8; nr('shingle',h,1.5,np.full((n,n),.9)); save('shingle',c)
def stone(n=1024):
    d,d2,i=worley(n,85); e=ss(.004,.020,d2-d+spec(n,1.2,8,200)*.0012); t=R.random(85)[i]; b=spec(n,1.5,2,60); f=spec(n,.9,20,400); pc=np.array([col('77706a'),col('625a52'),col('857a6a'),col('5b5853')])[R.integers(0,4,85)][i]; c=pc*(.8+.4*t[...,None])*(1+.10*b[...,None]+.09*f[...,None]); c=c*e[...,None]+col('3a332a')*(1-e[...,None]); mo=ss(.6,1.6,spec(n,1.4,2,40)); c=lerp(c,np.broadcast_to(col('4a4f30'),c.shape),mo*.4); h=e*2.4+b*.3+f*.14; nr('stone',h,1.5,np.clip(.82+.08*f*.3,0,1)); save('stone',c)
def bark(n=512):
    g=spec(n,1.1,3,200,ax=1.,ay=5.); r=1-np.abs(g)/1.2; c=lerp(col('2b211a'),col('6a594a'),n01(-np.abs(g)+spec(n,.8,20,200)*.3,-1.8,.4)); h=np.clip(np.abs(g),0,1.6); mo=ss(.4,1.6,spec(n,1.5,1,30)); c=c*(.5+.7*np.clip(h,0,1))[...,None]; c=lerp(c,np.broadcast_to(col('565a36'),c.shape),mo*.35); nr('bark',h*1.4,1.6,np.full((n,n),.93)); save('bark',c)
def details(n=512):
    y,x=np.mgrid[0:n,0:n]/n; k=64
    # cloth: a twill, r,g normal, b shade
    a=np.sin((x*k+y*k)*2*np.pi)*.5+np.sin((x*k*2)*2*np.pi)*.18; fz=spec(n,.4,60,256); sl=spec(n,1.2,4,60,ax=1,ay=4)*.3; h=a+fz*.45+sl; m=normal(h,.55); m[...,2]=np.clip(.5+.16*a+.10*fz+.10*spec(n,1.4,2,40),0,1); save('d_cloth',m,90)
    d,d2,_=worley(n,2600); h=ss(0,.010,d2-d)*1.0+spec(n,1.2,3,50)*.35; cr=1-ss(.0,.12,np.abs(spec(n,1.5,3,40))); h-=cr*.8; m=normal(h,1.2); m[...,2]=np.clip(.5+.22*(h-.6)-.18*cr,0,1); save('d_leather',m,90)
    d,d2,_=worley(n,3600); h=ss(0,.008,d2-d)*.6-np.exp(-(d/.0022)**2)*.8+spec(n,1.,10,160)*.22; m=normal(h,.7); m[...,2]=np.clip(.5+.10*(h-.4)+.10*spec(n,1.5,2,40),0,1); save('d_skin',m,90)
    v=np.exp(-(spec(n,1.7,2,40)*3.2)**2); v2=np.exp(-(spec(n,1.5,5,80)*4)**2); w=spec(n,1.4,3,120); h=v*1.3+v2*.5+w*.5+spec(n,.8,40,250)*.2; m=normal(h,1.0); m[...,2]=np.clip(.55-.30*v-.12*v2+.13*w,0,1); save('d_flesh',m,90)
    g=spec(n,.9,3,250,ax=10,ay=1); f=spec(n,.5,40,256,ax=12,ay=1); m=normal(g*.4+f*.3,.7); m[...,2]=np.clip(.5+.19*g+.10*f,0,1); save('d_wood',m,90)
    sc=np.zeros((n,n),np.float32)
    for i in range(420):
        p=R.random(2)*n; a=R.normal()*.5; l=20+R.random()*150; q=p+[np.cos(a)*l,np.sin(a)*l]
        for ox in(-n,0,n):
            for oy in(-n,0,n): cv2.line(sc,tuple(int(v) for v in p+[ox,oy]),tuple(int(v) for v in q+[ox,oy]),float(R.random()),1,cv2.LINE_AA)
    pt=ss(.6,1.7,spec(n,1.1,6,200)); h=-sc*.7-pt*1.1+spec(n,1.,30,250)*.12; m=normal(h,.7); m[...,2]=np.clip(.5-.12*sc-.28*pt+.07*spec(n,1.4,2,40),0,1); save('d_metal',m,90)
    # grime: r clouds, g splatter, b streaks, all tiling
    sp=np.zeros((n,n)); 
    for kk,rr in((60,.030),(260,.012),(900,.005)): d,_,i=worley(n,kk); q=rr*R.random(kk)[i]+1e-4; sp=np.maximum(sp,ss(1.1,.75,d/q+spec(n,1.2,4,100)*.10))
    save('grime',np.stack([n01(spec(n,1.6,1,200)),sp,n01(spec(n,1.2,2,200,ax=3.,ay=.7))],-1),90)
def faces():
    n=512; A=np.zeros((n*2,n*2,3)); S=.24; X=((np.arange(n)+.5)/n-.5)*S; Y=1.79-(np.arange(n)+.5)/n*S; x,y=np.meshgrid(X,Y); ax=np.abs(x)
    G=lambda cx,cy,sx,sy:np.exp(-((ax-cx)/sx)**2-((y-cy)/sy)**2)
    def skin(r,g,b): return np.array([r,g,b])**(1/2.2)
    F=[dict(s=skin(.300,.165,.105),lip=(.62,.40,.36),br=.05,bt=.0062,iris='2a170c',age=.55,red=.10,stub=.6),dict(s=skin(.52,.32,.235),lip=(1.,.62,.58),br=.24,bt=.0048,iris='5a6a62',age=.7,red=.40,stub=.5),dict(s=skin(.56,.36,.28),lip=(.98,.66,.62),br=.62,bt=.0070,iris='6b7f8e',age=1.5,red=.45,stub=.25),dict(s=skin(.33,.185,.12),lip=(.80,.42,.40),br=.05,bt=.0036,iris='28160c',age=.15,red=.14,stub=0)]
    for k,f in enumerate(F):
        c=np.broadcast_to(f['s'],(n,n,3)).copy(); mot=spec(n,1.3,3,120)[:n,:n]; pore=spec(n,.4,60,256)[:n,:n]
        c*=(1+.030*mot+.022*pore)[...,None]
        red=G(.040,1.640,.022,.016)+G(0,1.637,.017,.013)*1.0+G(.080,1.668,.015,.03); c*=1+np.stack([.16*red,-.10*red,-.09*red],-1)*f['red']*2
        c*=(1-.26*G(.0318,1.6765,.021,.0125)-.22*G(.034,1.6640,.015,.005)*f['age']-.18*G(.0125,1.685,.008,.012))[...,None]
        for yy,l in((1.722,.05),(1.734,.045),(1.746,.038)): c*=(1-.16*min(f['age'],1.3)*np.exp(-((y-yy-.004*np.cos(x*60))/.0011)**2)*ss(l,l*.6,ax))[...,None]
        nl=np.abs(ax-(.0165+(1.637-y)*.42))*ss(1.600,1.608,y)*1+ (y>1.638)*1.+(y<1.602)*1.; c*=(1-.24*min(f['age'],1.4)*np.exp(-(nl/.0020)**2))[...,None]
        for a in(-.35,0,.35): c*=(1-.18*min(f['age'],1.4)*np.exp(-(((y-1.675)-(ax-.050)*a)/.0010)**2)*ss(.048,.052,ax)*ss(.068,.058,ax))[...,None]
        # stubble
        st=ss(1.626,1.606,y+np.maximum(0,.045-ax)*-.10)*ss(.0,.35,1-G(0,1.609,.026,.009)*1.3)*f['stub']; c*=(1-st[...,None]*(.24+.22*(pore>.7)[...,None]))
        # lips
        cup=.0022*np.exp(-(ax/.006)**2); up=1.6170-cup-.0052*(ax/.0250)**2; lo=1.5985+.0085*(ax/.0250)**2; m=ss(.0012,-.0006,y-up)*ss(-.0012,.0010,y-lo)*ss(.0258,.0235,ax); c=c*(1-m[...,None]*.78)+(f['s']*np.array(f['lip'])*(1.0+.10*(y<1.609)[...,None]))*m[...,None]*.78; ml=np.exp(-((y-1.6096+.0004*np.cos(x*250))/.0011)**2)*ss(.027,.022,ax); c*=(1-.72*ml)[...,None]
        c*=(1-.55*np.exp(-((ax-.0072)/.0034)**2-((y-1.6315)/.0022)**2))[...,None]
        # eyes
        ex=ax-.0318; ey=y-1.6757; opn=np.sqrt(np.clip(1-(ex/.0142)**2,0,1)); ey2=ey-ex*.06; m=ss(.0008,-.0004,ey2-.0058*opn)*ss(-.0008,.0004,ey2+.0046*opn)*(np.abs(ex)<.0142)
        w=np.array([.74,.69,.64])*(1-.35*ss(.004,.014,np.abs(ex)))[...,None]*np.array([1,.95,.92]); rr=np.hypot(ex+np.where(x>0,-.0,.0),ey2-.0006); ir=col(f['iris'])*(.7+.8*ss(.0020,.0050,rr)*ss(.0064,.0050,rr)+.25*np.sin(np.arctan2(ey2,ex)*23))[...,None]; w=w*(1-ss(.0064,.0056,rr))[...,None]+ir*ss(.0064,.0056,rr)[...,None]; w*=(1-.96*ss(.0028,.0022,rr))[...,None]; w*=(1-.62*ss(.0010,.0060,ey2-.0058*opn+.0058))[...,None]; gl=np.exp(-(((ex*np.sign(x)-.0018)/.0009)**2+((ey2-.0024)/.0009)**2)); w=w+gl[...,None]*.9; c=c*(1-m[...,None])+w*m[...,None]
        lash=np.exp(-((ey2-.0062*opn)/.0011)**2)*(np.abs(ex)<.0150); c*=(1-.80*lash)[...,None]; lw=np.exp(-((ey2+.0050*opn)/.0009)**2)*(np.abs(ex)<.0145); c*=(1-.38*lw)[...,None]; fold=np.exp(-((ey2-.0098*opn)/.0010)**2)*(np.abs(ex)<.0150); c*=(1-.28*fold)[...,None]
        # brows, hair by hair
        by=1.6975+.0050*np.sin(np.clip((ax-.010)/.040,0,1)*2.4)-.0070*ss(.034,.052,ax); th=f['bt']*ss(.008,.016,ax)*ss(.055,.030,ax); hr=np.sin((ax*1.0+(y-by)*-.55)*5200+mot*2.2); mb=ss(1.15,.45,np.abs(y-by)/np.maximum(th,1e-5))*(th>1e-4); c=c*(1-mb[...,None]*(.60+.25*(hr>0)[...,None]))+f['s']*f['br']*mb[...,None]*(.60+.25*(hr>0)[...,None])
        A[(k//2)*n:(k//2+1)*n,(k%2)*n:(k%2+1)*n]=c
    save('faces',A,93)
def cards():
    # oak spray: r,g,b,a
    n=512; im=np.zeros((n,n,4),np.float32); im[...,:3]=np.array([.30,.17,.07])
    def leaf(cx,cy,a,s,c):
        t=np.linspace(0,1,26); w=np.sin(np.pi*t**.8)*(.30+.13*np.sin(t*21)); L=np.r_[np.c_[t,w],np.c_[t[::-1],-w[::-1]]]*s; ca,sa=np.cos(a),np.sin(a); P=np.c_[cx+L[:,0]*ca-L[:,1]*sa,cy+L[:,0]*sa+L[:,1]*ca]; cv2.fillPoly(im,[(P*16).astype(np.int32)],(*[float(v) for v in c],1.),cv2.LINE_AA,4); e=(int(cx+s*ca),int(cy+s*sa)); cv2.line(im,(int(cx),int(cy)),e,(*[float(v*.6) for v in c],1.),1,cv2.LINE_AA)
    pal=[col(q) for q in('a4501b','8c3a17','b8742a','6f2f16','9a6a28','7c5a2a')]
    for b in range(9):
        a=-1.57+(b-4)*.34; x,y=n/2,n*.98; L=n*(.62+.22*R.random())
        for i in range(12): x2,y2=x+np.cos(a)*L/12,y+np.sin(a)*L/12; cv2.line(im,(int(x),int(y)),(int(x2),int(y2)),(.16,.11,.08,1.),max(1,5-i//2),cv2.LINE_AA); x,y=x2,y2; a+=R.normal()*.10; [leaf(x,y,a+R.normal()*1.0,34+R.random()*30,pal[R.integers(6)]*(.55+.65*R.random())) for _ in range(3 if i>2 else 0)]
    cv2.imwrite(OUT+'oak.webp',(np.clip(im[...,[2,1,0,3]],0,1)*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88])
    im=np.zeros((n,n,4),np.float32); im[...,:3]=np.array([.09,.13,.08]); cv2.line(im,(n//2,n),(n//2,16),(.17,.12,.08,1.),6,cv2.LINE_AA)
    for i in range(46):
        y=n-8-i*10.6; l=(1-i/50)*n*.47
        for s in(-1,1):
            a=.62; ex,ey=n/2+s*l*np.cos(a),y-l*np.sin(a)*.55; cv2.line(im,(n//2,int(y)),(int(ex),int(ey)),(.15,.11,.07,1.),2,cv2.LINE_AA)
            for t in np.arange(.05,1,.035):
                px,py=n/2+(ex-n/2)*t,y+(ey-y)*t; g=np.array([.10,.17,.09])*(.6+.8*R.random())
                for q in(-1,1): an=np.arctan2(ey-y,ex-n/2)+q*(.65+.2*R.random()); cv2.line(im,(int(px),int(py)),(int(px+np.cos(an)*17),int(py+np.sin(an)*17)),(*[float(v) for v in g],1.),1,cv2.LINE_AA)
    cv2.imwrite(OUT+'pine.webp',(np.clip(im[...,[2,1,0,3]],0,1)*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88])
    # 4x4 sheet of black powder smoke, lit from above; r light, a density
    m=128; sh=np.zeros((m*4,m*4,4)); y,x=np.mgrid[-1:1:m*1j,-1:1:m*1j]; nz=[spec(512,1.6,1,60) for _ in range(3)]
    for k in range(16):
        ox,oy=R.integers(0,380,2); q=nz[k%3][oy:oy+m,ox:ox+m]; q2=nz[(k+1)%3][oy:oy+m,ox:ox+m]; r=np.hypot(x+q*.10,y+q2*.10); d=np.clip(ss(1.0,.15,r)*(.62+.34*q),0,1); li=np.clip(.62-.30*y+.22*q,0,1); sh[(k//4)*m:(k//4+1)*m,(k%4)*m:(k%4+1)*m]=np.dstack([li,li,li,d])
    cv2.imwrite(OUT+'smoke.webp',(sh*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90])
    # 2x2 blood
    bl=np.zeros((512,512,4)); m=256; y,x=np.mgrid[-1:1:m*1j,-1:1:m*1j]
    for k in range(4):
        a=np.arctan2(y,x); r=np.hypot(x,y); e=.40+.10*np.sin(a*3+k)+sum(.13*R.random()*np.maximum(0,np.cos(a-R.random()*6.28))**40*3 for _ in range(16)); d=ss(.03,-.03,r-e)
        for _ in range(60): px,py=R.normal(0,.42,2); s=.008+.035*R.random()**2; d=np.maximum(d,ss(1.2,.8,np.hypot(x-px,y-py)/s))
        d*=ss(1,.93,np.maximum(abs(x),abs(y))); t=np.clip(cv2.GaussianBlur(d,(0,0),7),0,1); bl[(k//2)*m:(k//2+1)*m,(k%2)*m:(k%2+1)*m]=np.dstack([.02+0*t,.012+0*t,.20-.09*t,d*.94])
    cv2.imwrite(OUT+'blood.webp',(bl*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,92])
if __name__=='__main__':
    dirt(); turf(); boards('clap',1024,11,'5a4c3e','8a7a66',paint='a89c86'); boards('barn',1024,8,'3b2a20','6d5442',vert=True,lap=False); boards('plank',512,5,'4a3a2b','7d674e',lap=False); shingles(); stone(); bark(); details(); faces(); cards()
