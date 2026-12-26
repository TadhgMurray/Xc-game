# pave.py id "comment" "name;name;..." < pw.py's lines : the course's own strips in paved.js (replaced if there), and its places in paved.test.js
import sys,re,json
R='/home/user/Xc-game/';i,cm,nm=sys.argv[1:4];w=sys.stdin.read();p=R+'js/data/paved.js';s=open(p).read()
s=re.sub(rf"  // [^\n]*\n  {i}: \{{ ground: \[\n.*?\n  \] \}},\n",'',s,flags=re.S);s=s[:s.rindex('};')]+f"  // {cm}\n  {i}: {{ ground: [\n{w}  ] }},\n}};\n";open(p,'w').write(s)
p=R+'tests/paved.test.js';t=open(p).read();t=re.sub(rf"  \[[^\n]*, '{i}', \[\[[^\n]*\n",'',t);T,nm=nm.split(':')
L=''.join(f"  ['{T}, {n}', '{i}', {json.dumps([[round(x[0],1),round(x[1],1)] for x in json.loads(q)][:6])}],\n" for n,q in zip(nm.split(';'),re.findall(r"way: (\[\[.*?\]\])",w)))
a=t.index("  ['Hyères, the trotting track', 'hyeres'");open(p,'w').write(t[:a]+L+t[a:])
