"""Text -> the phonemes Kokoro was trained on. Words come from the CMU dictionary inside flite (Debian: libflite1); names, small words
and everything the dictionary gets wrong come from the tables below.
say(text) gives a list of tokens: ('w', word, [phones], loud) and ('p', mark, dots). misaki(tokens) writes them the way Kokoro's own reader does.
python3 g2p.py "Some text" shows what comes out."""
import re
from ctypes import CDLL, RTLD_GLOBAL, c_char_p, c_int, c_void_p
D='/usr/lib/x86_64-linux-gnu/'
_fl=CDLL(D+'libflite.so.1',RTLD_GLOBAL); _us=CDLL(D+'libflite_usenglish.so.1',RTLD_GLOBAL); _cx=CDLL(D+'libflite_cmulex.so.1',RTLD_GLOBAL)
_fl.flite_init(); _cx.cmu_lex_init.restype=c_void_p; _LEX=_cx.cmu_lex_init()
for f,r,a in [('lex_lookup',c_void_p,[c_void_p,c_char_p,c_char_p,c_void_p]),('val_car',c_void_p,[c_void_p]),('val_cdr',c_void_p,[c_void_p]),('val_string',c_char_p,[c_void_p]),('in_lex',c_int,[c_void_p,c_char_p,c_char_p,c_void_p]),('new_features',c_void_p,[])]:
    q=getattr(_fl,f); q.restype=r; q.argtypes=a
_F=_fl.new_features()
def arpa(w,pos=None):
    v=_fl.lex_lookup(_LEX,w.encode(),pos.encode() if pos else None,_F); out=[]
    while v: out.append(_fl.val_string(_fl.val_car(v)).decode()); v=_fl.val_cdr(v)
    return [q.upper().replace('AX','AH') for q in out]
def known(w): return bool(_fl.in_lex(_LEX,w.encode(),None,_F))
T=lambda s:{k:v.split() for k,v in (l.split('=') for l in s.strip().replace('\n',';').split(';') if l.strip())}
# what the dictionary gets wrong, names, short forms
FIX=T("""aren't=AA1 R N T;haven't=HH AE1 V AH0 N T;hadn't=HH AE1 D AH0 N T;weren't=W ER1 N T;shouldn't=SH UH1 D AH0 N T;one's=W AH1 N Z;dumbest=D AH1 M IH0 S T;barbershop=B AA1 R B ER0 SH AA2 P;bedroom=B EH1 D R UW2 M;boss=B AO1 S;cousin's=K AH1 Z AH0 N Z;doesn't=D AH1 Z AH0 N T;don't=D OW1 N T;else's=EH1 L S AH0 Z
everybody=EH1 V R IY0 B AA2 D IY0;everybody's=EH1 V R IY0 B AA2 D IY0 Z;every=EH1 V R IY0;everything=EH1 V R IY0 TH IH2 NG;hall's=HH AO1 L Z;hasn't=HH AE1 Z AH0 N T;here's=HH IH1 R Z;hired=HH AY1 ER0 D
isn't=IH1 Z AH0 N T;it'll=IH1 T AH0 L;ma'am=M AE1 M;mama's=M AA1 M AH0 Z;mina=M IY1 N AH0;mina's=M IY1 N AH0 Z;nobody=N OW1 B AA2 D IY0;nobody's=N OW1 B AA2 D IY0 Z;o'clock=AH0 K L AA1 K;okay=OW2 K EY1;ow=AW1
pastor's=P AE1 S T ER0 Z;photo=F OW1 T OW0;real=R IY1 L;rios=R IY1 OW0 S;safe's=S EY1 F S;shotgun=SH AA1 T G AH2 N;sidewalk=S AY1 D W AO2 K;something's=S AH1 M TH IH0 NG Z;something=S AH1 M TH IH0 NG
suv=EH2 S Y UW2 V IY1;tire's=T AY1 ER0 Z;tires=T AY1 ER0 Z;tre=T R EY1;uh=AH1;um=AH1 M;vance's=V AE1 N S AH0 Z;wasn't=W AA1 Z AH0 N T;whoever's=HH UW0 EH1 V ER0 Z;whoever=HH UW0 EH1 V ER0;hahaha=HH AA1 HH AA1 HH AA1
houses=HH AW1 Z AH0 Z;live=L IH1 V;lives=L IH1 V Z;gonna=G AH1 N AH0;gotta=G AA1 T AH0;wanna=W AA1 N AH0;sunday=S AH1 N D EY2;northside=N AO1 R TH S AY2 D;southside=S AW1 TH S AY2 D;neighborhood=N EY1 B ER0 HH UH2 D;neighborhood's=N EY1 B ER0 HH UH2 D Z
paperwork=P EY1 P ER0 W ER2 K;midnight=M IH1 D N AY2 T;anybody=EH1 N IY0 B AA2 D IY0;anything=EH1 N IY0 TH IH2 NG;anyway=EH1 N IY0 W EY2;courthouse=K AO1 R T HH AW2 S;doorbell=D AO1 R B EH2 L;somebody=S AH1 M B AA2 D IY0;somebody's=S AH1 M B AA2 D IY0 Z
runnr=R AH1 N ER0;runner=R AH1 N ER0;delivery=D IH0 L IH1 V ER0 IY0;gasoline=G AE1 S AH0 L IY2 N;medication=M EH2 D AH0 K EY1 SH AH0 N;boulevard=B UH1 L AH0 V AA2 R D;restaurant=R EH1 S T ER0 AA2 N T;outside=AW2 T S AY1 D;inspector=IH0 N S P EH1 K T ER0
million=M IH1 L Y AH0 N;use=Y UW1 Z;until=AH2 N T IH1 L;stupid=S T UW1 P IH0 D;minutes=M IH1 N IH0 T S;promise=P R AA1 M IH0 S;promises=P R AA1 M IH0 S AH0 Z;promised=P R AA1 M IH0 S T;whatever=W AH2 T EH1 V ER0;borrowed=B AA1 R OW0 D;almost=AO1 L M OW2 S T;honest=AA1 N IH0 S T;eighth=EY1 T TH;read=R IY1 D;address=AE1 D R EH2 S;company=K AH1 M P AH0 N IY0;ambulances=AE1 M B Y AH0 L AH0 N S AH0 Z;camera=K AE1 M R AH0;cameras=K AE1 M R AH0 Z;family=F AE1 M L IY0;evening=IY1 V N IH0 NG;business=B IH1 Z N AH0 S
bro=B R OW1;yo=Y OW1;nah=N AA1;yeah=Y AE1;whoa=W OW1;huh=HH AH1;hey=HH EY1;ha=HH AA1;oh=OW1;ooh=UW1;whip=W IH1 P;filming=F IH1 L M IH0 NG;dude=D UW1 D;ayo=EY1 OW2;ain't=EY1 N T;y'all=Y AO1 L;c'mon=K AH0 M AA1 N;nope=N OW1 P;outta=AW1 T AH0;lemme=L EH1 M IY0;kinda=K AY1 N D AH0;'em=AH0 M
upstairs=AH2 P S T EH1 R Z;downstairs=D AW2 N S T EH1 R Z;record=R EH1 K ER0 D;goin'=G OW1 IH0 N;scooter=S K UW1 T ER0;whoop=W UW1 P;ouch=AW1 CH;hospital=HH AA1 S P IH2 T AH0 L;grandma=G R AE1 N D M AA2;auntie=AE1 N T IY0""")
# small words: how strong they are said when nothing special is meant. 0 none, 2 a little, 1 full
WEAK=T("""a=AH0;an=AH0 N;the=DH AH0;and=AE0 N D;or=AO0 R;of=AH0 V;to=T AH0;for=F AO0 R;from=F R AH0 M;in=IH0 N;on=AO2 N;at=AE0 T;by=B AY0;with=W IH0 DH;as=AE0 Z;is=IH0 Z;it=IH0 T;it's=IH0 T S;its=IH0 T S;i=AY0;i'm=AY0 M;i'll=AY0 L;i've=AY0 V;i'd=AY0 D
you=Y UW0;you're=Y UH0 R;you'll=Y UW0 L;you've=Y UW0 V;you'd=Y UW0 D;he=HH IY0;he's=HH IY0 Z;he'll=HH IY0 L;he'd=HH IY0 D;she=SH IY0;she's=SH IY0 Z;she'll=SH IY0 L;we=W IY0;we'll=W IY0 L;we're=W IH0 R;we've=W IY0 V;they=DH EY0;they're=DH EH0 R;they'll=DH EY0 L;they'd=DH EY0 D;they've=DH EY0 V
me=M IY0;him=HH IH2 M;her=HH ER0;us=AH2 S;them=DH EH2 M;my=M AY0;your=Y UH0 R;his=HH IH0 Z;our=AW2 ER0;their=DH EH0 R;this=DH IH0 S;that=DH AE0 T;that's=DH AE0 T S;these=DH IY0 Z;those=DH OW0 Z;there=DH EH0 R;there's=DH EH0 R Z
be=B IY0;been=B IH2 N;am=AE0 M;are=AA0 R;was=W AH0 Z;were=W ER0;have=HH AE0 V;has=HH AE0 Z;had=HH AE0 D;do=D UW1;does=D AH1 Z;did=D IH1 D;will=W IH0 L;would=W UH0 D;could=K UH0 D;should=SH UH2 D;can=K AE0 N;if=IH0 F;but=B AH2 T;so=S OW2;than=DH AE0 N
not=N AA2 T;what=W AH2 T;what's=W AH2 T S;who=HH UW2;who's=HH UW2 Z;how=HH AW2;how's=HH AW2 Z;when=W EH2 N;where=W EH2 R;where's=W EH2 R Z;why=W AY2;which=W IH2 CH;into=IH2 N T UW0;onto=AA2 N T UW0;over=OW2 V ER0;under=AH2 N D ER0;about=AH0 B AW2 T;up=AH2 P
through=TH R UW2;because=B IH0 K AH2 Z;after=AE2 F T ER0;before=B IH0 F AO2 R;some=S AH2 M;any=EH2 N IY0;all=AO1 L;just=JH AH1 S T;like=L AY1 K;let's=L EH1 T S;got=G AA1 T;get=G EH1 T;then=DH EH1 N;off=AO1 F;out=AW1 T""")
# at the end of a phrase, or on their own, small words are said in full
FULL=T("""a=EY1;the=DH IY1;to=T UW1;by=B AY1;for=F AO1 R;from=F R AH1 M;of=AH1 V;at=AE2 T;with=W IH1 DH;in=IH1 N;on=AO1 N;is=IH1 Z;it=IH2 T;you=Y UW1;he=HH IY1;she=SH IY1;we=W IY1;they=DH EY1;me=M IY1;him=HH IH1 M;her=HH ER1;us=AH1 S;them=DH EH1 M;this=DH IH1 S;that=DH AE1 T;there=DH EH1 R;i=AY1;his=HH IH1 Z
are=AA1 R;was=W AA1 Z;were=W ER1;have=HH AE1 V;has=HH AE1 Z;had=HH AE1 D;can=K AE1 N;will=W IH1 L;would=W UH1 D;could=K UH1 D;should=SH UH1 D;not=N AA1 T;so=S OW1;but=B AH1 T;up=AH1 P;about=AH0 B AW1 T;over=OW1 V ER0;through=TH R UW1;what=W AH1 T;who=HH UW1;how=HH AW1;why=W AY1;where=W EH1 R;when=W EH1 N;some=S AH1 M;any=EH1 N IY0;been=B IH1 N;be=B IY1;mine=M AY1 N;before=B IH0 F AO1 R;after=AE1 F T ER0;if=IH1 F""")
VOW=set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split())
NUM={'1':'one','2':'two','3':'three','4':'four','5':'five','6':'six','7':'seven','8':'eight','9':'nine','10':'ten','911':'nine one one','14':'fourteen','35':'thirty five'}
def clean(t):
    t=t.replace('’',"'").replace('‘',"'").replace('“','"').replace('”','"').replace('…','...').replace('—',', ').replace('–',', ')
    t=re.sub(r'\bMr\.','mister',t); t=re.sub(r'\bMrs\.','missus',t); t=re.sub(r'(?<=[a-z])-(?=[a-z])',' ',t,flags=re.I); t=re.sub(r'\d+',lambda m:NUM.get(m[0],m[0]),t); t=t.replace('"','').replace('*','')
    t=re.sub(r'^\.\.\.\s*','',t); t=re.sub(r'\s*\.\.\.\s*$','...',t); return t.strip()
FIX['missus']=['M','IH1','S','IH0','Z']; FIX['mister']=['M','IH1','S','T','ER0']
def say(t,over=None):
    t=clean(t); toks=re.findall(r"[A-Za-z']+|\.\.\.|[.,!?;:]",t); toks=[q for q in toks if q!="'"]; out=[]; W=[i for i,q in enumerate(toks) if re.match(r"[A-Za-z']",q)]
    for i,q in enumerate(toks):
        if not re.match(r"[A-Za-z']",q):
            if q=='...' and out and out[-1][0]=='p': continue
            out.append(('p',',' if q in('...',';',':') and i<len(toks)-1 else '.' if q=='...' else q,q=='...'))
            continue
        w=q.lower(); w=w if w in FIX or w in WEAK else w.strip("'"); last=i+1>=len(toks) or not re.match(r"[A-Za-z']",toks[i+1]); loud=q.isupper() and len(q)>1 and w not in('suv','rico'); nxt=None if last else toks[i+1].lower()
        if over and w in over: ph=over[w].split()
        elif w=='it' and last and out and out[-1][1].lower() in('is','was',"that's"): ph='IH1 T'.split()
        elif w=='used' and nxt=='to': ph='Y UW1 S T'.split()
        elif (last or loud) and w in FULL: ph=FULL[w]
        elif w=='have' and nxt=='to': ph='HH AE1 F'.split()
        elif w in WEAK: ph=WEAK[w]
        elif w in FIX: ph=FIX[w]
        else:
            ph=arpa(w); k=[j for j,p in enumerate(ph) if p[-1]=='1']
            for j in k[1:]: ph[j]=ph[j][:-1]+'2'
        ph=list(ph)
        if loud and not any(p[-1]=='1' for p in ph): ph=[p[:-1]+'1' if p[-1] in '02' and k==min(j for j,z in enumerate(ph) if z[-1] in '02') else p for k,p in enumerate(ph)]
        out.append(('w',q,ph,loud))
    # the before a vowel, to before a vowel
    for i,q in enumerate(out):
        if q[0]=='w' and i+1<len(out) and out[i+1][0]=='w' and out[i+1][2][0][:2] in VOW:
            if q[2]==['DH','AH0']: out[i]=(q[0],q[1],['DH','IY0'],q[3])
            elif q[2]==['T','AH0']: out[i]=(q[0],q[1],['T','UH0'],q[3])
    return out
CON=dict(B='b',CH='tʃ',D='d',DH='ð',F='f',G='ɡ',HH='h',JH='dʒ',K='k',L='l',M='m',N='n',NG='ŋ',P='p',R='ɹ',S='s',SH='ʃ',T='t',TH='θ',V='v',W='w',Y='j',Z='z',ZH='ʒ')
RAW={'AYYY!':'ˈAːː!','WOOO!':'wˈuːːː!','Nooo, my whip!':'nˈOːː, mI wˈɪp!','Oh sh—':'ˈO ʃ—','Sheesh!':'ʃˈiːʃ!','Whoa!':'wˈOː!','Bruh!':'bɹˈʌː!'}   # stretched
MV=dict(AA='ɑ',AE='æ',AO='ɔ',AW='W',AY='I',EH='ɛ',EY='A',IH='ɪ',IY='i',OW='O',OY='Y',UH='ʊ',UW='u')
def wmis(word,ph):
    o=''; n=len(ph)
    for i,p in enumerate(ph):
        b=p[:2] if p[-1] in '012' else p; s=p[-1] if p[-1] in '012' else ''; nx=ph[i+1] if i+1<n else ''; nb=nx[:2] if nx and nx[-1] in '012' else nx; pv=ph[i-1] if i else ''; pb=pv[:2] if pv and pv[-1] in '012' else pv
        if b in VOW:
            m={'1':'ˈ','2':'ˌ'}.get(s,''); v=('ʌ' if s and s in '12' else 'ᵻ' if i==n-2 and (nb=='D' and pb in('T','D') or nb=='Z' and pb in('S','Z','SH','CH','JH')) else 'ɐ' if word.lower() in('a','an') else 'ə') if b=='AH' else ('ɜɹ' if s in '12' or word.lower() in('her','were') else 'əɹ') if b=='ER' else MV[b]; o+=m+v
        elif b=='T' and pb in VOW|{'R'} and nb in VOW and nx[-1]=='0' and i>0: o+='t' if nb=='AH' and i+2<n and ph[i+2]=='N' else 'T'
        elif b=='CH': o+='ʧ'
        elif b=='JH': o+='ʤ'
        else: o+=CON[b]
    return re.sub('(?<=[ptkbdɡfvszʃʒʧʤmnT])əl$','ᵊl',o)
def misaki(toks):
    s=''
    for q in toks: s+= (('…' if q[2] else q[1]) if q[0]=='p' else (' ' if s else '')+wmis(q[1],q[2]))
    return s
if __name__=='__main__':
    import sys
    for t in sys.argv[1:]: print(t,'  ',RAW.get(t) or misaki(say(t)))
