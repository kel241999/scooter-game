"""Directing: says a line the way it is meant. Words in capitals are stressed (higher, stronger, longer, and what follows stays low), a ! is louder and
higher, and everybody has a pitch, a range, a pace and a throat of their own (cast.json)."""
import numpy as np
from scipy.signal import iirnotch, sosfiltfilt, tf2sos, resample_poly
from g2p import say, RAW, wmis
from kokoro import A, B, C, D, F, N, VOC, voice, SR, HOP
VOWELS=set('AIOWYæɑɔəɛɜɪʊʌiuᵊᵻɐ')
def spell(text):
    """the phonemes, and for every word (from, to, in capitals, sentence)"""
    if text in RAW: return RAW[text],[(0,len(RAW[text])-1,text.upper()==text,0)]
    s='';spans=[];k=0
    for q in say(text):
        if q[0]=='p': s+='…' if q[2] else q[1]; k+=q[1] in '.!?' ; continue
        s+=' ' if s else ''; a=len(s); s+=wmis(q[1],q[2]); spans.append((a,len(s),bool(q[3]),k))
    return s,spans
def curve(text,c,loud):
    """lengths, pitch and strength before the sound is made"""
    ph,sp=spell(text); assert all(q in VOC for q in ph),(text,[q for q in ph if q not in VOC]); x=np.array([[0]+[VOC[q] for q in ph]+[0]],np.int64); st=voice(c['v'])[min(len(ph)-1,509)][None]; r=2**(c.get('form',0)/12)
    d=A.run(None,{'input_ids':x,'style':st,'speed':np.array([c.get('speed',1.)*(1+.04*loud)],np.float32)})[0].reshape(-1).astype(float); emph=[w for w in sp if w[2]]; many=len(emph)>2
    for a,b,_,k in emph:   # a stressed word takes its time
        v=[i for i in range(a,b) if ph[i] in VOWELS]; j=next((i for i in v if i and ph[i-1]=='ˈ'),v[0] if v else a); d[j+1]*=1.2 if many else 1.4
        for i in range(a,b):
            if i!=j and ph[i] not in 'ˈˌ': d[i+1]*=1.1
    for i,q in enumerate(ph):
        if q=='…': d[i+1]=max(d[i+1]*1.25,9)
        elif q in '.?!' and i<len(ph)-1: d[i+1]*=c.get('rest',1.)
    d=np.maximum(1,np.round(d*r)); f,n=B.run([F,N],{'input_ids':x,'style':st,'dur_in':d[None].astype(np.float32)}); f=f.reshape(-1).astype(float); n=n.reshape(-1).astype(float); T=np.concatenate([[0],np.cumsum(d)]); S=len(f); at=lambda i:int(T[i]*2)
    on=f>55; lf=np.where(on,12*np.log2(np.maximum(f,1)/100),0.); m=np.median(lf[on]) if on.any() else 0.; add=np.zeros(S); ran=np.full(S,c.get('range',1.)*(1+.30*loud)); up=np.zeros(S)
    for a,b,_,k in emph:
        i,j=at(a+1),at(b+1); w=np.zeros(S); w[i:j]=np.sin(np.pi*np.clip((np.arange(j-i)+.5)/max(1,j-i)*.92+.04,0,1))**.6; h=2.2 if many else 3.6; add+=w*h; up+=w*.7
        if not many:   # what follows a stressed word in the same sentence stays low
            nxt=[q for q in sp if q[3]==k and q[0]>=b]
            if nxt: i2,j2=at(nxt[0][0]+1),at(nxt[-1][1]+1); add[i2:j2]-=1.4; ran[i2:j2]*=.75
    ker=np.hanning(9)[1:-1]; ker/=ker.sum(); add=np.convolve(add,ker,'same'); ran=np.convolve(np.pad(ran,3,'edge'),ker,'valid') if S>8 else ran
    lf=m+(lf-m)*ran+add+c.get('pitch',0)+c.get('lift',2.4)*loud
    if c.get('old'): t=np.arange(S)*.0125; rg=np.random.default_rng(len(text)); ph0=2*np.pi*np.cumsum(5.2+np.interp(t,np.arange(0,t[-1]+.6,.5),rg.normal(0,.5,int(t[-1]*2)+3)[:len(np.arange(0,t[-1]+.6,.5))]))*.0125; lf+=c['old']*(.42*np.sin(ph0)+np.convolve(rg.normal(0,.5,S),np.ones(5)/5,'same')); n=n+c['old']*.35*np.sin(ph0+1)*(n>0)
    f2=np.where(on,100*2**(lf/12)/r,f); n2=n+np.where(n>-3,up+.55*loud+c.get('push',0),0); return dict(ph=ph,x=x,st=st,d=d,f=f2,n=n2,f0=f,r=r,med=float(np.median(f2[on]*r)) if on.any() else 0.)
def record(text,c,loud):
    q=curve(text,c,loud); a=C.run(None,{'input_ids':q['x'],'style':q['st'],'dur_in':q['d'][None].astype(np.float32),'f0_in':q['f'][None].astype(np.float32),'n_in':q['n'][None].astype(np.float32)})[0].reshape(-1).astype(np.float64)
    for h,k in((2400,90),(4800,70),(7200,70),(9600,60)): a=sosfiltfilt(tf2sos(*iirnotch(h,k,SR)),a)   # the faint whistle its upsampler leaves
    if abs(q['r']-1)>.002: u=int(round(1000/q['r'])); a=resample_poly(a,u,1000)   # a shorter or longer throat: played faster or slower, with the pitch and the pace set to match
    t=0;m=[]
    for s,n in zip([None]+list(q['ph'])+[None],q['d']):
        n=n*HOP/SR/q['r']
        if s: m.append([s,t,t+n])
        t+=n
    return a,m
