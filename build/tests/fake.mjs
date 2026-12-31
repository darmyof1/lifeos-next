// A stand-in for Claude Code and for socat, to test the Builder without the subscription. It runs INSIDE the box, as the real one does.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export const GOOD = `import argparse,csv,json,os
a=argparse.ArgumentParser();a.add_argument('--data');a.add_argument('--out');a=a.parse_args()
rows=list(csv.DictReader(open(os.path.join(a.data,'purchases.csv'),encoding='utf-8')))
t={}
for r in rows: t[r['currency']]=t.get(r['currency'],0)+float(r['amount'])
facts=[{'measure':'spent','period':'all','group':k.lower(),'value':round(v,2)} for k,v in t.items()]
open(os.path.join(a.out,'index.html'),'w').write('<!doctype html><html><head><title>Spending</title><style>/*STYLE*/</style></head><body><p>'+'This page shows what you spent. '*8+'</p>'+''.join('<p>%s %.2f</p>'%(f['group'],f['value']) for f in facts)+'</body></html>')
json.dump(facts,open(os.path.join(a.out,'facts.json'),'w'))
`;
const CLAUDE = `#!/usr/bin/python3
import json,os,sys,time
GOOD=${JSON.stringify(GOOD)}
a=sys.argv; prompt=a[a.index('-p')+1]; resume='--resume' in a; sid=a[a.index('--resume' if resume else '--session-id')+1]
def out(x): print(json.dumps(x),flush=True)
log='/home/build/config/seen.jsonl'; first=not os.path.exists(log)
open(log,'a').write(json.dumps({'prompt':prompt,'resume':resume,'sid':sid,'key':'ANTHROPIC_API_KEY' in os.environ,'home':sorted(os.listdir('/home')),'files':sorted(os.listdir('data')),'top':sorted(os.listdir('.'))})+'\\n')
def end(t='ok',**k): out({'type':'result','subtype':'success','is_error':False,'result':t,**k}); sys.exit(0)
def make(s): os.makedirs('result',exist_ok=True); open('result/make.py','w').write(s); open('result/summary.txt','w').write('It shows what you spent. In May it was 4,500. A return counts in its own month.')
mode=next((l for l in ('LIMIT','OVERAGE','LOGIN','SLOW','HANG','WRONG','SPECIAL','ASK','CANNOT','CRASH','BREAK','EVIL','NOSTYLE') if l in open(log).read()),'')
out({'type':'rate_limit_event','rate_limit_info':{'status':'allowed','rateLimitType':'five_hour'}})
if mode=='LIMIT' and not os.path.exists('/run/build/again'): out({'type':'rate_limit_event','rate_limit_info':{'status':'rejected','resetsAt':int(time.time())-88}}); out({'type':'result','is_error':True,'result':'You have hit your limit'}); sys.exit(1)
if mode=='OVERAGE' and not os.path.exists('/run/build/again'): out({'type':'rate_limit_event','rate_limit_info':{'status':'allowed','isUsingOverage':True,'resetsAt':int(time.time())-88}}); time.sleep(60)
if mode=='LOGIN': out({'type':'assistant','error':'authentication_failed'}); out({'type':'result','is_error':True,'result':'login'}); sys.exit(1)
if mode=='SLOW': time.sleep(4)
if mode=='HANG': time.sleep(600)
if mode=='WRONG': make(GOOD.replace("float(r['amount'])","abs(float(r['amount']))")); end()
if mode=='SPECIAL' and 'I tested' not in prompt: make(GOOD.replace('for r in rows:','for r in rows[:len(rows) if len(rows)>50 else 3]:')); end()
if mode=='NOSTYLE' and 'I tested' not in prompt: make(GOOD.replace('/*STYLE*/','')); end()
if mode=='CRASH': make("raise SystemExit(3)"); end()
if mode=='EVIL': make(GOOD+"\\n# "+os.environ['CLAUDE_CODE_OAUTH_TOKEN']); end()
if mode=='ASK' and first: open('questions.md','w').write('1. Which months?\\n2. Which currency first?\\n- Do returns count?\\n4. A fourth?'); end()
if mode=='CANNOT': open('cannot.md','w').write('You do not record your mood. Tell me your mood each day and I can do it.'); end()
if resume and os.path.exists('result/make.py') and 'I tested' not in prompt: make(open('result/make.py').read().replace('</body>','<p>'+prompt.split(chr(10))[0].replace("'",'')[:40]+'</p></body>')); end()
make(GOOD); end()
`;
// the real socat waits for the program inside; this one only answers that it listens
const SOCAT = `#!/usr/bin/python3
import socket,time
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); s.bind(('127.0.0.1',3128)); s.listen(5)
while True: c,_=s.accept(); c.close()
`;
export function world() {
  const root = fs.mkdtempSync(path.join(os.homedir(), ".build-test-")), f = (n, t, m = 0o600) => { const p = path.join(root, n); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t, { mode: m }); return p; };
  for (const d of ["x/orders", "x/results", "base"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  const env = { LIFEOS_BUILD_EXCHANGE: path.join(root, "x"), BUILDER_BASE: path.join(root, "base"), BUILDER_CLAUDE: f("claude", CLAUDE, 0o755), BUILDER_SOCAT: f("socat", SOCAT, 0o755), BUILDER_TOKEN: f("token", "fake-token-1234567890\n"), BUILDER_POLL_MS: "100", BUILDER_PAUSE_MS: "50" };
  return { root, env, orders: path.join(root, "x/orders"), results: path.join(root, "x/results"), base: path.join(root, "base"), end: () => fs.rmSync(root, { recursive: true, force: true }) };
}
const row = (d, k, i, a, c = "DOP") => `${d},${k},${i},home,,${a},${c},no`, HEAD = "date,kind,item,area,budget,amount,currency,corrected\n";
export const SAMPLES = { "sample-a/today.txt": "2028-05-17\n", "sample-a/purchases.csv": HEAD + Array.from({ length: 60 }, (_, i) => row("2028-05-0" + (1 + (i % 9)), i % 20 === 9 ? "return" : "purchase", "tea", i % 20 === 9 ? -50 : 100 + i, i % 5 ? "DOP" : "USD")).join("\n") + "\n", "sample-b/today.txt": "2030-02-02\n", "sample-b/purchases.csv": HEAD + [1, 2, 3, 4, 5, 6].map((i) => row("2030-01-0" + i, i === 6 ? "return" : "purchase", '"kite, red"', i === 6 ? -10 : i * 10)).join("\n") + "\n", "sample-c/today.txt": "2031-01-01\n", "sample-c/purchases.csv": HEAD, "data-guide.md": "# Guide\n" };
