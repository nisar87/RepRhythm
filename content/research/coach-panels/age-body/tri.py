import json,io,contextlib,sys
D='/tmp/claude-0/s/612756242468/scratchpad/'
src=open(D+'compare/compare2.py').read().split('rows=[]')[0].replace("prof={p['id']:p for p in json.load(open(D+'profiles.json'))}","prof={}").replace("app=json.load(open(D+'app.json'))","app={}")
g={}
with contextlib.redirect_stdout(io.StringIO()): exec(src,g)
analyse,agree,rubric=g['analyse'],g['agree'],g['rubric']; MAJ=g['MAJ']
prof={p['id']:p for p in json.load(open(D+'age/profiles.json'))}
app=json.load(open(D+'age/app.json')); c1=json.load(open(D+'age/coach-1.json')); c2=json.load(open(D+'age/coach-2.json'))
m=lambda v:sum(v)/len(v); A=[];B=[];C=[]
verbose='-v' in sys.argv
for pid,p in prof.items():
  a=analyse(app[pid]); x=analyse(c1[pid]); y=analyse(c2[pid])
  r=(agree(p,a,x),agree(p,a,y),agree(p,x,y)); A.append(r[0][0]);B.append(r[1][0]);C.append(r[2][0])
  print(f"{pid} {p['sex'][0]}{p['age']} bmi{p['weightKg']/(p['heightCm']/100)**2:4.1f} {p['goal'][:7]:7} {p['experience'][:5]:5} {p['days']}d {p['setting'][:14]:14} app~c1 {r[0][0]:3} app~c2 {r[1][0]:3} c1~c2 {r[2][0]:3}")
  if verbose:
    for nm,z in (('app',a),('c1 ',x),('c2 ',y)):
      reps=sum(q*n for q,n,_ in z['reps'])/max(1,sum(n for _,n,_ in z['reps'])); rir=sum(q*n for q,n in z['rir'])/max(1,sum(n for _,n in z['rir']))
      print(f"   {nm} "+' '.join(f"{k[:4]}={z['w'][k]:4.1f}/{z['freq'][k]}" for k in MAJ)+f" reps~{reps:.0f} rir~{rir:.1f} sets/sess {[int(s) for s in z['sess']]} pats {sorted(z['pats'])}")
print(f"MEAN app~c1 {m(A):.1f} app~c2 {m(B):.1f} c1~c2 {m(C):.1f}  app~avg {(m(A)+m(B))/2:.1f}")
