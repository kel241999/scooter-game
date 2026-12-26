"""Records everything that is said in the game: voice/<mission>.mp3, voice/street.mp3 and the list of them, src/assets_voice.js.
   KOKORO=/path/to/kokoro VOICE_WORK=/path/for/scratch python3 tools/voice/render.py      make the files
   ... render.py fill k n                                                                  only record, every n-th line from k (to use all cores)
What the model says is kept in VOICE_WORK/said, so a second run only records what is new, and changes to the tone take a minute.
cast.json: v the voice or a mix, speed, pitch and form (length of the throat) and lift (how much higher when shouting) in half tones, range of the pitch,
push how much stronger, rest how long the pauses are, eq [[Hz, dB, Q]], old: trembles.
act.json: in what mood a line is said, line by line."""
import hashlib, json, os, re, subprocess, sys, time, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); REPO=os.path.join(HERE,'../..')
import kokoro; from direct import record; from pack import *
SR=kokoro.SR; KEEP=os.path.join(kokoro.WORK,'said'); os.makedirs(KEEP,exist_ok=True); CAST=json.load(open(os.path.join(HERE,'cast.json'))); RATE={'street':32}; FULL=48
LINES=json.loads(subprocess.run(['node','--expose-internals',os.path.join(HERE,'lines.js')],capture_output=True,check=True).stdout); HOW=('form','lift','old','pitch','push','range','rest','speed','v')
def loudness(t):
    caps=[w for w in re.findall(r"[A-Z’']{2,}",t) if w not in('SUV','RICO','I’M','I’LL','I’VE')]; return 1. if caps or '?!' in t else .6 if t.rstrip().endswith('!') else .35 if '!' in t else 0.
ACT=json.load(open(os.path.join(HERE,'act.json'),encoding='utf-8'))
def cast(o):
    """who says it, and in what mood (act.json): speed and range multiply, pitch and push add up"""
    c=dict(CAST[o['v']]); m=ACT['moods'].get(ACT.get(o['v'],{}).get(o['text']))
    if m: c['speed']=round(c.get('speed',1.)*m.get('speed',1),3); c['range']=round(c.get('range',1.)*m.get('range',1),3); c['pitch']=round(c.get('pitch',0)+m.get('pitch',0),2); c['push']=round(c.get('push',0)+m.get('push',0),2)
    return c
def said(o):
    c=cast(o); loud=loudness(o['text'])*c.get('loud',1); f=os.path.join(KEEP,hashlib.md5(json.dumps([o['text'],{q:c[q] for q in HOW if q in c},round(loud,2),1]).encode()).hexdigest()+'.npz')
    if not os.path.exists(f): a,m=record(o['text'],c,loud); np.savez(f,a=np.clip(a*32000,-32767,32767).astype(np.int16),m=json.dumps(m))
    z=np.load(f,allow_pickle=True); return z['a'].astype(np.float64)/32000,json.loads(str(z['m'])),c,loud
def one(o): a,m,c,loud=said(o); b,t0=trim(a,SR,m); b=tone(b,SR,c,loud); return mp3(b,SR,SR,RATE.get(o['pack'],FULL)),mouth(m,t0,len(b)/SR,b,SR),len(b)/SR
if __name__=='__main__':
    t=time.time(); missing={o['v'] for o in LINES}-set(CAST); assert not missing,missing
    if sys.argv[1:2]==['fill']:
        Q=LINES[int(sys.argv[2])::int(sys.argv[3])]
        for i,o in enumerate(Q):
            said(o)
            if i%20==0: print(i,'of',len(Q),round(time.time()-t),'s',flush=True)
        sys.exit()
    P={}; tot=0; done=set(); out=os.path.join(REPO,'voice'); os.makedirs(out,exist_ok=True)
    for o in LINES:
        k=key(o['v']+'|'+o['text'])
        if (o['pack'],k) in done: continue
        done.add((o['pack'],k)); b,m,d=one(o); P.setdefault(o['pack'],[]).append((k,b,m)); tot+=d
    for f in os.listdir(out):
        if f[:-4] not in P: os.remove(os.path.join(out,f))
    for p,q in P.items(): open(os.path.join(out,p+'.mp3'),'wb').write(b''.join(b for _,b,_ in q))
    D={'rate':FULL*125,'rates':{p:r*125 for p,r in RATE.items()},'lead':round(1105/SR,3),'packs':{p:'\n'.join(f'{k} {len(b)} {m}' for k,b,m in q) for p,q in P.items()}}
    open(os.path.join(REPO,'src/assets_voice.js'),'w',encoding='utf-8').write('/* made by tools/voice/render.py: for every recording its key, its length in bytes and what the mouth does, 25 times a second */\nG.VOICES = '+json.dumps(D,ensure_ascii=False,separators=(',',':'))+';\n')
    print(len(done),'recordings,',round(tot/60,1),'minutes,',{p:round(sum(len(b) for _,b,_ in q)/1e3) for p,q in P.items()},'KB, took',round(time.time()-t),'s')
