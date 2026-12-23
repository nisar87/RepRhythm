import json, sys
D='/tmp/claude-0/s/612756242468/scratchpad/compare/'
prof={p['id']:p for p in json.load(open(D+'profiles.json'))}
app=json.load(open(D+'app.json'))
coach={}
for f in ['coach-A.json','coach-B.json']:
    try: coach.update(json.load(open(D+f)))
    except Exception as e: print('missing',f,e)
GROUP={'chest':'chest','upper_back':'back','lats':'back','front_delts':'delts','side_delts':'delts','quads':'quads','hamstrings':'hamstrings','glutes':'glutes','biceps':'biceps','triceps':'triceps'}
MAJ=['chest','back','delts','quads','hamstrings','glutes','biceps','triceps']
PAT={'squat':'knee','lunge':'knee','step_up':'knee','hinge':'hip','hip_extension':'hip','horizontal_push':'hpush','vertical_push':'vpush','horizontal_pull':'hpull','vertical_pull':'vpull'}
VOL={('muscle_gain','beginner'):(4,6,12,15),('muscle_gain','intermediate'):(6,10,16,20),('muscle_gain','experienced'):(8,12,20,25),
     ('strength','beginner'):(3,5,10,15),('strength','intermediate'):(4,6,12,18),('strength','experienced'):(6,8,15,22)}
def vol(g,l): return VOL.get((g,l)) or ((4,6,14,18) if g=='fat_loss' else (3,4,10,15))
def analyse(plan):
    w={m:0.0 for m in MAJ}; freq={m:0 for m in MAJ}; pats=set(); push=pull=0; sess=[]; reps=[]; rir=[]
    for s in plan['sessions']:
        sw={m:0.0 for m in MAJ}; n=0
        for e in s['exercises']:
            sets=e.get('sets') or 0; n+=sets
            prim={GROUP[t] for t in e.get('primary',[]) if t in GROUP}
            sec={GROUP[t] for t in e.get('secondary',[]) if t in GROUP}-prim
            # Research convention (Pelland 2026): synergists of compound lifts count half, on both sides.
            pat=e.get('pattern')
            syn={'horizontal_push':{'triceps','delts'},'vertical_push':{'triceps'},'horizontal_pull':{'biceps'},'vertical_pull':{'biceps'},'squat':{'glutes'},'hinge':set()}.get(pat,set())
            if pat=='horizontal_push' and 'chest' not in prim: syn=set()
            move=prim & syn if len(prim)>1 else set()
            prim-=move; sec|=move
            for m in prim: sw[m]+=sets
            for m in sec: sw[m]+=0.5*sets
            p=PAT.get(e.get('pattern'))
            if p: pats.add(p)
            if e.get('pattern') in ('horizontal_push','vertical_push'): push+=sets
            if e.get('pattern') in ('horizontal_pull','vertical_pull'): pull+=sets
            if e.get('repsMin'): reps.append(((e['repsMin']+e['repsMax'])/2,sets,e.get('pattern')))
            if e.get('rir') is not None: rir.append((e['rir'],sets))
        for m in MAJ:
            w[m]+=sw[m]
            if sw[m]>=1: freq[m]+=1
        sess.append(n)
    return dict(w=w,freq=freq,pats=pats,push=push,pull=pull,sess=sess,reps=reps,rir=rir)
def rubric(p,a):
    lo,o1,o2,hi=vol(p['goal'],p['experience']); s=0; notes=[]
    inr=sum(o1<=a['w'][m]<=o2 for m in MAJ); below=[m for m in MAJ if a['w'][m]<lo]; over=[m for m in MAJ if a['w'][m]>hi]
    s+=16 if inr>=7 else 8 if inr>=5 and not below else 0
    mp=not below and not [m for m in MAJ if a['w'][m]>hi+5]
    s+=10 if mp else 0
    f2=sum(a['freq'][m]>=2 for m in MAJ); s+=9 if f2>=6 else 4.5 if f2>=4 else 0
    s+=3 if len(a['sess'])>=2 else 0
    np_=len(a['pats']); s+=9 if np_>=6 else 4.5 if np_==5 else 0
    r=a['pull']/a['push'] if a['push'] else 9; s+=4 if 0.9<=r<=1.5 else 2 if 0.67<=r<=2 else 0
    if below: notes.append('below min: '+','.join(f"{m}={a['w'][m]:.1f}" for m in below))
    if over: notes.append('over caution: '+','.join(f"{m}={a['w'][m]:.1f}" for m in over))
    if f2<6: notes.append(f'2x/wk only {f2}/8')
    if np_<6: notes.append('patterns '+','.join(sorted(a['pats'])))
    if not 0.9<=r<=1.5: notes.append(f'pull:push {r:.2f}')
    return round(s/54*100), mp, notes  # scored part covers 54 of the 100 weight
def agree(p,a,c):
    s=0
    ok=sum(abs(a['w'][m]-c['w'][m])<=max(2,0.2*c['w'][m]) for m in MAJ); s+=35*ok/8
    tol=1 if len(a['sess'])>=5 else 0
    okf=sum(abs(a['freq'][m]-c['freq'][m])<=tol for m in MAJ); s+=20*okf/8
    s+=15*len(a['pats']&c['pats'])/max(1,len(a['pats']|c['pats']))
    am=sum(r*n for r,n,_ in a['reps'])/max(1,sum(n for _,n,_ in a['reps'])); cm=sum(r*n for r,n,_ in c['reps'])/max(1,sum(n for _,n,_ in c['reps']))
    ar=sum(r*n for r,n in a['rir'])/max(1,sum(n for _,n in a['rir'])); cr=sum(r*n for r,n in c['rir'])/max(1,sum(n for _,n in c['rir']))
    s+=7.5*(abs(am-cm)<=2)+7.5*(abs(ar-cr)<=1)
    at=sum(a['sess'])/len(a['sess']); ct=sum(c['sess'])/len(c['sess']); s+=10*(abs(at-ct)<=max(3,0.2*ct))
    foc=[GROUP.get(f, 'delts' if f=='shoulders' else 'back' if f=='back' else f) for f in p['focus']]
    if foc:
        mean=sum(a['w'].values())/8; s+=5*all(a['w'].get(m,0)>=mean for m in foc)
    else: s+=5
    diff=sum(abs(a['w'][m]-c['w'][m]) for m in MAJ)/8
    return round(s), round(diff,1), am, cm, ar, cr, at, ct
rows=[]
for pid,p in prof.items():
    a=analyse(app[pid]); sa=rubric(p,a)
    line=f"{pid} {p['goal'][:6]:6} {p['experience'][:5]:5} {p['days']}d {p['minutes']}m {p['setting'][:22]:22} | APP rubric {sa[0]:3} MP={'ok' if sa[1] else 'FAIL'}"
    if pid in coach:
        c=analyse(coach[pid]); sc=rubric(p,c); ag=agree(p,a,c); rows.append(ag[0])
        line+=f" | COACH rubric {sc[0]:3} MP={'ok' if sc[1] else 'FAIL'} | AGREE {ag[0]:3} meanΔsets {ag[1]}"
        line+=f"\n    sets app  {' '.join(f'{m[:4]}={a['w'][m]:.0f}' for m in MAJ)}  reps~{ag[2]:.0f} rir~{ag[4]:.1f} sets/sess~{ag[6]:.0f}"
        line+=f"\n    sets coach{' '.join(f'{m[:4]}={c['w'][m]:.0f}' for m in MAJ)}  reps~{ag[3]:.0f} rir~{ag[5]:.1f} sets/sess~{ag[7]:.0f}"
        if sc[2]: line+=f"\n    coach notes: {'; '.join(sc[2])}"
    if sa[2]: line+=f"\n    app notes: {'; '.join(sa[2])}"
    print(line)
if rows: print(f"\nAGREEMENT mean {sum(rows)/len(rows):.1f}, min {min(rows)}, n={len(rows)}")
