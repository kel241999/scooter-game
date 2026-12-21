"""turn a rendered scene (colour + distance) into an inked, flat-colour illustration"""
import sys, cv2, numpy as np
def ink(name, out, W=1280, H=720, q=72, warm=1.0, lift=1.0, crop=None, soft=1.0, rim=(), rimd=4.6):
    c=cv2.imread(f'{name}-c.png'); d=cv2.imread(f'{name}-d.png'); h,w=c.shape[:2]
    if d.shape[:2]!=(h,w): d=cv2.resize(d,(w,h),interpolation=cv2.INTER_NEAREST)
    ld=(d[...,2].astype(np.float32)*256+d[...,1])/6000.0          # log2(1+metres)
    # 1. open up the shadows and even out the light
    lab=cv2.cvtColor(c,cv2.COLOR_BGR2LAB); L0=lab[...,0]
    cl=cv2.createCLAHE(clipLimit=2.2*lift,tileGridSize=(6,4)).apply(L0); near=np.clip(1-(2**ld-1-2.5)/7,0,1).astype(np.float32); near=cv2.GaussianBlur(near,(0,0),5)
    L1=L0.astype(np.float32)*(1-.62)+cl.astype(np.float32)*.62; L1=255*np.power(np.clip(L1/255,0,1),1-.16*lift*near); lab[...,0]=np.clip(L1,0,255).astype(np.uint8); c=cv2.cvtColor(lab,cv2.COLOR_LAB2BGR)
    # 2. melt small detail into flat shapes
    s=c
    for _ in range(3): s=cv2.bilateralFilter(s,9,26,7)
    s=cv2.pyrMeanShiftFiltering(s,9,17,maxLevel=1)
    # 3. a few steps of tone, with slightly soft edges
    lab=cv2.cvtColor(s,cv2.COLOR_BGR2LAB).astype(np.float32); L=lab[...,0]; n=9; st=255/n; b=np.floor(L/st)*st+st/2; Lq=b+st*.5*np.tanh((L-b)/st*3.4); lab[...,0]=L*.30+Lq*.70
    a=1.24; lab[...,1]=128+(lab[...,1]-128)*a; lab[...,2]=128+(lab[...,2]-128)*a+1.5*warm; lab[...,0]=128+(lab[...,0]-128)*1.10+4
    s=cv2.cvtColor(np.clip(lab,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR).astype(np.float32)/255
    # 4. ink: outlines where the distance jumps, thicker on what is close
    k3=np.ones((3,3),np.uint8); mx=cv2.dilate(ld,k3); mn=cv2.erode(ld,k3); jump=(mx-mn)/(.055+.022*mn); e=np.clip((jump-1.1)/1.6,0,1); inner=(ld-mn<(mx-mn)*.62).astype(np.float32); e=(e*inner)
    e1=cv2.GaussianBlur(e,(0,0),.7); fat=cv2.dilate(e,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))); fat=cv2.GaussianBlur(fat,(0,0),.75); e=np.clip(e1*1.25*(1-near)+fat*1.15*near,0,1)
    far=np.clip((2**ld-60)/140,0,1); e*=1-.75*far
    # thin pen lines from the picture itself
    g=cv2.cvtColor(cv2.bilateralFilter(c,7,20,4),cv2.COLOR_BGR2GRAY).astype(np.float32)/255; g1=cv2.GaussianBlur(g,(0,0),1.05); g2=cv2.GaussianBlur(g,(0,0),1.05*1.7); t=(1+17)*g1-17*g2; th=.50; x=np.where(t>th,1,1+np.tanh(9*(t-th))); dog=g1-g2; pen=np.clip((-dog-.012)*42,0,1); pen*=(.35+.65*near)*(1-.8*far); sky=(ld>9.2).astype(np.float32); pen*=1-sky; e*=1-cv2.GaussianBlur(sky,(0,0),1.2)*.0
    line=np.clip(np.maximum(e,pen*.72),0,1)[...,None]; inkc=np.array([.085,.045,.060],np.float32)
    o=s*(1-line)+inkc*line
    # light wrapping round the edge of whoever is close
    m=((2**ld-1)<rimd).astype(np.float32); bk=cv2.GaussianBlur(s,(0,0),26)
    for dx,dy,k,col in rim:
        M=np.float32([[1,0,-dx],[0,1,-dy]]); fl=cv2.warpAffine(ld,M,(w,h),borderMode=cv2.BORDER_REPLICATE); r=np.clip((fl-ld-.55)*3,0,1)*m; r=cv2.GaussianBlur(r,(0,0),.9)*(1-line[...,0]); r=r[...,None]*k; o=o*(1-r)+np.array(col,np.float32)[::-1]*r
    # 5. a rim of light just inside the outline of whoever is close, on the sun's side
    hl=cv2.cvtColor(np.clip(c,0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)/255; hl=np.clip((hl-.80)/.18,0,1); o=o+(1-o)*cv2.GaussianBlur(hl,(0,0),1.2)[...,None]*.55
    # 6. dots in the shadows, like a printed page
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32); p=6.2; u=(xx*.7071+yy*.7071)/p; v=(-xx*.7071+yy*.7071)/p; r=np.hypot(u-np.floor(u)-.5,v-np.floor(v)-.5); lum=cv2.GaussianBlur(cv2.cvtColor(np.clip(s*255,0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)/255,(0,0),4); rad=np.clip(.46-lum*1.05,0,.40); dots=np.clip((rad-r)*5+.5,0,1)*np.clip((.42-lum)*6,0,1); o*=1-.20*dots[...,None]*soft
    vg=1-.26*np.clip(np.hypot((xx/w-.5)*1.05,(yy/h-.5))*1.7-.55,0,1); o*=vg[...,None]
    o=np.clip(o*255,0,255).astype(np.uint8)
    if crop: x0,y0,x1,y1=[int(k*m) for k,m in zip(crop,(w,h,w,h))]; o=o[y0:y1,x0:x1]
    o=cv2.resize(o,(W,H),interpolation=cv2.INTER_AREA); cv2.imwrite(out+'.png',o); cv2.imwrite(out+'.webp',o,[cv2.IMWRITE_WEBP_QUALITY,q]); return o
if __name__=='__main__':
    import os
    LOOK={'a1':dict(rim=[(7,-2,.85,(1,.78,.45)),(-4,-2,.45,(.92,.55,.95))]),'a2':dict(rim=[(6,-3,.85,(1,.84,.48))],rimd=5.5),'a3':dict(rim=[(-5,-3,.55,(.80,1,.45)),(4,-3,.45,(.80,1,.45))],rimd=6.5),'a4':dict(rim=[(-7,-1,.85,(1,.25,.20)),(6,-2,.65,(.35,.62,1))])}
    for n in sys.argv[2:]:
        ink(f'{sys.argv[1]}/{n}',f'{sys.argv[1]}/ink-{n}',**LOOK.get(n,{})); print(n,os.path.getsize(f'{sys.argv[1]}/ink-{n}.webp'))
