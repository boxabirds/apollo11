# usage: pickout.py (skips matching hunks) <tree> <file> <regex>...  apply to <tree>/<file> only those working-tree hunks whose added or removed text matches a regex
import re,subprocess,sys
tree,f,pats=sys.argv[1],sys.argv[2],sys.argv[3:]
d=subprocess.run(['git','diff','-U0',f],capture_output=True,text=True,cwd='/Users/julian/expts/moonlander').stdout
old=subprocess.run(['git','show','HEAD:'+f],capture_output=True,text=True,cwd='/Users/julian/expts/moonlander').stdout.split('\n')
hunks=[];cur=None
for l in d.split('\n'):
    m=re.match(r'@@ -(\d+)(?:,(\d+))? \+',l)
    if m:cur=dict(at=int(m[1]),n=int(m[2] if m[2] is not None else 1),add=[],rem=[]);hunks.append(cur)
    elif cur is not None and l.startswith('+'):cur['add'].append(l[1:])
    elif cur is not None and l.startswith('-'):cur['rem'].append(l[1:])
lines=old[:];took=0
for h in reversed(hunks):
    if any(re.search(p,'\n'.join(h['add']+h['rem'])) for p in pats):continue
    i=h['at']-1 if h['n'] else h['at']
    assert lines[i:i+h['n']]==h['rem'],h
    lines[i:i+h['n']]=h['add'];took+=1
open(tree+'/'+f,'w').write('\n'.join(lines));print(f,'took',took,'of',len(hunks))
