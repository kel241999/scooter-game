"""Kokoro-82M (Apache 2.0) with onnxruntime. KOKORO is a folder with model.onnx (the full one, 325 MB: the quantized one hisses), tokenizer.json
and voices.npz: kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx/releases, the vocab from its config.json. The older layout (model_quantized.onnx, voices/*.bin) works too.
The model is cut in three, so that a line can be directed in between: how long every sound is (A), the pitch and the strength (B), the sound itself (C).
The parts are made the first time, by editing the file's own bytes: no onnx package needed."""
import json, os, numpy as np, onnxruntime as ort
R=os.environ.get('KOKORO','kokoro'); WORK=os.environ.get('VOICE_WORK',os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')); os.makedirs(WORK,exist_ok=True); SR=24000; HOP=600
D,F,N='/encoder/Clip_output_0','/encoder/Reshape_output_0','/encoder/Reshape_1_output_0'
SWAP={D:('/encoder/Cast','dur_in'),F:('/decoder/decoder/Unsqueeze','f0_in'),N:('/decoder/decoder/Unsqueeze_1','n_in')}   # who uses it next, and the name it gets when it comes from outside
def _vi(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i
def _ev(n):
    o=bytearray()
    while True:
        c=n&127; n>>=7; o.append(c|(128 if n else 0))
        if not n: return bytes(o)
def _fields(b,i,e):
    while i<e:
        s=i; k,i=_vi(b,i); t=k&7
        if t==0: _,i=_vi(b,i); yield k>>3,s,i,i
        else:
            n=(8 if t==1 else 4)
            if t==2: n,i=_vi(b,i)
            yield k>>3,s,i,i+n; i+=n
def _f(n,s): s=s.encode() if isinstance(s,str) else s; return _ev(n<<3|2)+_ev(len(s))+s
def _info(name): return _f(1,name)+_f(2,_f(1,_ev(1<<3)+_ev(1)))
def _cut(b,dst,swap,want):
    """only what leads to the wanted outputs, with some of the values inside coming from outside"""
    _,gs,a,z=[x for x in _fields(b,0,len(b)) if x[0]==7][0]; txt=lambda i,e:b[i:e].decode(); nodes=[];rest=[];init={};ins=[]
    for f,s,i,e in _fields(b,a,z):
        if f==1:
            q=list(_fields(b,i,e)); nm=''.join(txt(i2,e2) for f2,_,i2,e2 in q if f2==3); I=[txt(i2,e2) for f2,_,i2,e2 in q if f2==1]; O=[txt(i2,e2) for f2,_,i2,e2 in q if f2==2]; hit=[k for k in swap if nm==SWAP[k][0] and k in I]; r=b[s:e]
            if hit: r=_f(1,b''.join(_f(1,SWAP[txt(i2,e2)][1]) if f2==1 and txt(i2,e2) in hit else b[s2:e2] for f2,s2,i2,e2 in q)); I=[SWAP[k][1] if k in hit else k for k in I]
            nodes.append((I,O,r))
        elif f==5: init[[txt(i2,e2) for f2,_,i2,e2 in _fields(b,i,e) if f2==8][0]]=b[s:e]
        elif f==11: ins.append(([txt(i2,e2) for f2,_,i2,e2 in _fields(b,i,e) if f2==1][0],b[s:e]))
        elif f not in(12,13): rest.append(b[s:e])
    made={o:k for k,n in enumerate(nodes) for o in n[1]}; need=set(); todo=list(want); used=set()
    while todo:
        x=todo.pop()
        if x in used: continue
        used.add(x)
        if x in made and made[x] not in need: need.add(made[x]); todo+=[q for q in nodes[made[x]][0] if q]
    g=b''.join(nodes[k][2] for k in sorted(need))+b''.join(rest)+b''.join(v for k,v in init.items() if k in used)+b''.join(v for k,v in ins if k in used)+b''.join(_f(11,_info(SWAP[k][1])) for k in swap)+b''.join(_f(12,_info(k)) for k in want)
    open(dst,'wb').write(b[:gs]+b'\x3a'+_ev(len(g))+g+b[z:])
PART=[os.path.join(WORK,f'k{c}.onnx') for c in 'ABC']
if not all(map(os.path.exists,PART)):
    _b=open(next(q for q in(os.path.join(R,n) for n in('model.onnx','model_quantized.onnx')) if os.path.exists(q)),'rb').read(); _out='audio' if b'\x12\x05audio' in _b else 'waveform'; _cut(_b,PART[0],[],[D]); _cut(_b,PART[1],[D],[F,N]); _cut(_b,PART[2],[D,F,N],[_out])
_o=ort.SessionOptions(); _o.intra_op_num_threads=1; A,B,C=[ort.InferenceSession(p,_o,providers=['CPUExecutionProvider']) for p in PART]; VOC=json.load(open(os.path.join(R,'tokenizer.json')))['model']['vocab']; _v={}
IDS=next(i.name for i in A.get_inputs() if i.name in('tokens','input_ids')); _z=os.path.join(R,'voices.npz'); _Z=np.load(_z,allow_pickle=False) if os.path.exists(_z) else None
def _one(k): return (_Z[k].astype(np.float32) if _Z is not None else np.fromfile(os.path.join(R,'voices',k+'.bin'),np.float32)).reshape(-1,256)[:510]
def voice(n):
    """one of its voices, or a mix of them: 'am_fenrir*.6+am_michael*.4'"""
    if n not in _v:
        s=0; w=0
        for q in n.split('+'): k,_,f=q.partition('*'); f=float(f or 1); s=s+f*_one(k); w+=f
        _v[n]=(s/w).astype(np.float32)
    return _v[n]
