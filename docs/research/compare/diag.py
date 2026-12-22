import json,io,contextlib,sys
src=open('compare2.py').read().split('rows=[]')[0]
g={}
with contextlib.redirect_stdout(io.StringIO()): exec(src,g)
analyse,prof,MAJ,GROUP=g['analyse'],g['prof'],g['MAJ'],g['GROUP']
app=json.load(open('app.json')); c1={**json.load(open('coach-A.json')),**json.load(open('coach-B.json'))}; c2=json.load(open('coach-C.json'))
loss={'vol':0,'freq':0,'pat':0,'reps':0,'rir':0,'time':0,'focus':0}; mus={m:0 for m in MAJ}; fm={m:0 for m in MAJ}
for pid,p in prof.items():
  a=analyse(app[pid]); out=[]
  for cc in (c1,c2):
    c=analyse(cc[pid])
    bad=[m for m in MAJ if not abs(a['w'][m]-c['w'][m])<=max(2,0.2*c['w'][m])]; loss['vol']+=35*len(bad)/8
    for m in bad: mus[m]+=1
    tol=1 if len(a['sess'])>=5 else 0
    bf=[m for m in MAJ if abs(a['freq'][m]-c['freq'][m])>tol]; loss['freq']+=20*len(bf)/8
    for m in bf: fm[m]+=1
    loss['pat']+=15-15*len(a['pats']&c['pats'])/max(1,len(a['pats']|c['pats']))
    am=sum(r*n for r,n,_ in a['reps'])/max(1,sum(n for _,n,_ in a['reps'])); cm=sum(r*n for r,n,_ in c['reps'])/max(1,sum(n for _,n,_ in c['reps']))
    ar=sum(r*n for r,n in a['rir'])/max(1,sum(n for _,n in a['rir'])); cr=sum(r*n for r,n in c['rir'])/max(1,sum(n for _,n in c['rir']))
    loss['reps']+=7.5*(abs(am-cm)>2); loss['rir']+=7.5*(abs(ar-cr)>1)
    at=sum(a['sess'])/len(a['sess']); ct=sum(c['sess'])/len(c['sess']); loss['time']+=10*(abs(at-ct)>max(3,0.2*ct))
    out.append(f"vol-bad {','.join(f'{m}:{a['w'][m]:.0f}/{c['w'][m]:.0f}' for m in bad)} | freq-bad {','.join(f'{m}:{a['freq'][m]}/{c['freq'][m]}' for m in bf)} | reps {am:.0f}/{cm:.0f} rir {ar:.1f}/{cr:.1f} sets/s {at:.0f}/{ct:.0f} pats {sorted(a['pats']^c['pats'])}")
  if '-v' in sys.argv: print(pid, p['goal'],p['experience'],p['days'],p['minutes'],p['setting'][:30],p['focus'],p.get('restrictions'),'\n  c1',out[0],'\n  c2',out[1])
print({k:round(v/40,1) for k,v in loss.items()}); print('vol mismatches',mus); print('freq mismatches',fm)
