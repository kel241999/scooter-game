"""What every recording goes through: silence off the ends, tone, loudness, the shapes of the mouth, MP3. Needs ffmpeg."""
import numpy as np, subprocess
from scipy.signal import butter, sosfilt, sosfiltfilt, tf2sos
FPS=25
V={'ɑ':(7,0),'æ':(6,0),'a':(6,0),'ʌ':(4.4,0),'ɐ':(3.2,0),'ə':(2.6,0),'ɛ':(4.2,0),'e':(4,0),'ɪ':(2.7,0),'i':(2.1,0),'ᵻ':(2.1,0),'ɔ':(5,4.6),'o':(4,6),'ʊ':(2.6,5),'u':(2,7),'ɜ':(3,2.6),'ɚ':(2.6,2.6),
 'A':(3.4,0),'I':(5.2,0),'O':(3.8,6),'W':(5,3),'Y':(4,3),'ᵊ':(2,0),
 'j':(1.5,0),'w':(1,7),'ɹ':(2,3),'l':(2.6,0),'n':(1.4,0),'t':(1.3,0),'d':(1.4,0),'s':(1.1,0),'z':(1.1,0),'ɾ':(1.8,0),'T':(1.8,0),'ʔ':(1.4,0),'ʃ':(1.5,3.6),'ʒ':(1.5,3.6),'ʧ':(1.5,3.4),'ʤ':(1.5,3.4),'θ':(1.5,0),'ð':(1.5,0),'f':(.5,0),'v':(.6,0),'m':(0,.6),'b':(0,.6),'p':(0,.6),'k':(2,0),'ɡ':(2,0),'g':(2,0),'ŋ':(2,0),'h':(2.8,0)}
def mouth(marks,t0,dur,a,sr):
    """marks: [(sound, start, end)] in seconds of the untrimmed recording. One character for every 1/25 s"""
    n=int(np.ceil(dur*FPS)); K=8; T=(np.arange(n*K)+.5)/(FPS*K)+t0; O=np.zeros(n*K); R=np.zeros(n*K); shut=np.zeros(n*K,bool); 
    for c,s,e in marks:
        if c not in V: continue
        i=(T>=s)&(T<e); O[i],R[i]=V[c]; shut[i]=c in 'mbp'
    # stress marks and spaces take the shape of what comes next
    know=np.zeros(n*K,bool)
    for c,s,e in marks:
        if c in V or (c in ',.!?…;:'): know[(T>=s)&(T<e)]=True
    idx=np.where(know)[0]
    if len(idx):
        nx=np.searchsorted(idx,np.arange(n*K)); nx=idx[np.minimum(nx,len(idx)-1)]; O=np.where(know,O,O[nx]*.8); R=np.where(know,R,R[nx])
    ker=np.hanning(K*2+3)[1:-1]; ker/=ker.sum(); O2=np.convolve(O,ker,'same'); R2=np.convolve(np.roll(R,-K//2),np.ones(K*2)/(K*2),'same'); O2=np.where(shut,np.minimum(O2,.7),O2)
    x=a*a; w=int(sr*.04); e=np.sqrt(np.convolve(x,np.ones(w)/w,'same')); ref=np.percentile(e,92)+1e-9; te=((T-t0)*sr).astype(int).clip(0,len(a)-1); L=np.clip((20*np.log10(e[te]/ref+1e-6)+30)/26,.12,1.1); O2=O2*L
    o=O2.reshape(n,K); r=R2.reshape(n,K).mean(1); o=np.where(shut.reshape(n,K).mean(1)>.45,o.min(1),o.mean(1)*.55+o.max(1)*.45)
    return ''.join(chr(48+int(np.clip(round(p),0,7))+8*int(np.clip(round(q),0,7))) for p,q in zip(o,r))
def tone(a,sr,cfg,loud):
    a=sosfiltfilt(butter(2,75,'high',fs=sr,output='sos'),a)
    def peak(x,f,db,q):   # a bell filter
        A=10**(db/40); w=2*np.pi*f/sr; al=np.sin(w)/(2*q); b=np.array([1+al*A,-2*np.cos(w),1-al*A]); c=np.array([1+al/A,-2*np.cos(w),1-al/A]); return sosfilt(tf2sos(b/c[0],c/c[0]),x)
    for f,db,q in cfg.get('eq',[]): a=peak(a,f,db,q)
    if loud: a=peak(a,2600,3.5*loud,.7); a=peak(a,180,-2.5*loud,.8)
    # even out the loudness: a slow, soft compressor
    w=int(sr*.03); e=np.sqrt(np.convolve(a*a,np.ones(w)/w,'same'))+1e-6; ref=np.sqrt((a[e>e.max()*.1]**2).mean())+1e-9; g=np.minimum(4,(e/ref))**(-.38); g=np.where(e<ref*.06,np.minimum(g,1.4),np.minimum(g,2.0)); g=sosfiltfilt(butter(1,9,fs=sr,output='sos'),g); a=a*g
    if loud: a=np.tanh(a/ref/3*(1+.8*loud))*ref*3
    e=np.sqrt(np.convolve(a*a,np.ones(w)/w,'same')); ref=np.sqrt((a[e>e.max()*.12]**2).mean())+1e-9; a=a*(10**((-19.5+cfg.get('gain',0)+2.2*loud)/20)/ref)
    k=.89; return np.where(np.abs(a)>k*.7,np.sign(a)*(k*.7+k*.3*np.tanh((np.abs(a)-k*.7)/(k*.3))),a)
def trim(a,sr,m):
    """cut the silence in front and behind, but nothing that can be heard"""
    w=int(sr*.012); e=np.sqrt(np.convolve(a*a,np.ones(w)/w,'same')); on=np.where(e>e.max()*.008)[0]; S=[(p,q) for s,p,q in m if s in V]; i=max(0,min(on[0]-int(sr*.03),int(S[0][0]*sr))); i=max(i,on[0]-int(sr*.12))
    j=min(len(a),max(np.where(e>e.max()*.012)[0][-1]+int(sr*.10),int((S[-1][0]+.06)*sr))); b=a[i:j].copy(); e=e[i:j]
    g=np.where(e<e.max()*.018,.3,1.); k=int(sr*.03); g=np.convolve(np.pad(g,k//2,'edge'),np.hanning(k)/np.hanning(k).sum(),'same')[k//2:k//2+len(b)]; b*=g   # hush between the words
    f=int(sr*.008); b[:f]*=np.linspace(0,1,f); f=int(min(sr*.17,len(b)*.32)) if e[-int(sr*.05):].max()>e.max()*.15 else int(sr*.045); b[-f:]*=np.linspace(1,0,f)**1.5; return b,i/sr   # a shout that has no end of its own fades
def mp3(a,sr,out=22050,kb=32):
    p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-ar',str(out),'-c:a','libmp3lame','-b:a',f'{kb}k','-write_xing','0','-id3v2_version','0','-compression_level','0','-f','mp3','-'],input=a.astype('<f4').tobytes(),capture_output=True); assert p.returncode==0,p.stderr[-400:]; return p.stdout
def key(s):
    """the same short name for a line that src/voice.js works out"""
    h=2166136261
    for c in map(ord,s): h=((h^c)*16777619)&0xffffffff
    d='0123456789abcdefghijklmnopqrstuvwxyz'; o=''
    while True:
        h,m=divmod(h,36); o=d[m]+o
        if not h: return o
