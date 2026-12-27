"""Turns /tmp/models_raw.js from ash.cpp into ../../dist/models.js: one gzipped block of vertices plus a small table."""
import re,json,base64,gzip
s=open('/tmp/models_raw.js').read(); blob=bytearray(); out=[]
def cut(m):
    b=base64.b64decode(m.group(1)); o=len(blob); blob.extend(b); return f'[{o},{len(b)}]'
body=re.sub(r'"([A-Za-z0-9+/=]{40,})"',cut,s); body=body.replace('/* made by tools/sculpt/ash.cpp. Do not edit by hand. */\n','').replace('export const MODELS','export const TABLE')
z=gzip.compress(bytes(blob),9)
open('../../dist/models.js','w').write('/* bodies and weapons, made by tools/sculpt. Do not edit by hand. */\n'+body+'export const BLOB="'+base64.b64encode(z).decode()+'";\n'); print(len(blob),len(z))
