import json,io,contextlib
src=open('docs/research/compare/compare2.py').read().split('rows=[]')[0]
g={}
with contextlib.redirect_stdout(io.StringIO()): exec(src,g)
analyse,agree,rubric,prof=g['analyse'],g['agree'],g['rubric'],g['prof']
app=json.load(open('docs/research/compare/app.json')); ab={**json.load(open('docs/research/compare/coach-A.json')),**json.load(open('docs/research/compare/coach-B.json'))}; c=json.load(open('docs/research/compare/coach-C.json'))
m=lambda v:sum(v)/len(v); AA=[];AC=[];CC=[]
for pid,p in prof.items():
  a=analyse(app[pid]); x=analyse(ab[pid]); y=analyse(c[pid])
  r=(agree(p,a,x)[0],agree(p,a,y)[0],agree(p,x,y)[0]); AA.append(r[0]);AC.append(r[1]);CC.append(r[2])
  print(f"{pid} {p['goal'][:7]:7} {p['experience'][:5]:5} {p['days']}d {p['setting'][:20]:20} app~c1 {r[0]:3} app~c2 {r[1]:3} c1~c2 {r[2]:3} | rubric app {rubric(p,a)[0]:3}{'' if rubric(p,a)[1] else ' FAIL'}")
print(f"MEAN app~c1 {m(AA):.1f} app~c2 {m(AC):.1f} c1~c2 {m(CC):.1f} | rubric app {m([rubric(prof[k],analyse(app[k]))[0] for k in prof]):.1f} c1 {m([rubric(prof[k],analyse(ab[k]))[0] for k in prof]):.1f} c2 {m([rubric(prof[k],analyse(c[k]))[0] for k in prof]):.1f}")
