# Envia uma figura ao motor local do Gerador3D (aberto na porta 8766) e guarda o .glb.
# Uso: gerar.py figura.png saida.glb hunyuan-mini textura [semente]
import base64, json, sys, time, urllib.request
B = 'http://127.0.0.1:8766'
def chama(caminho, corpo=None):
    r = urllib.request.Request(B + caminho, data=json.dumps(corpo).encode() if corpo else None, headers={'Content-Type': 'application/json'})
    return urllib.request.urlopen(r, timeout=60).read()
fig, saida, backend = sys.argv[1:4]
url = 'data:image/png;base64,' + base64.b64encode(open(fig, 'rb').read()).decode()
j = json.loads(chama('/api/local/generate', dict(task='image_to_3d', imageDataUrl=url, backend=backend, texture=len(sys.argv) > 4, mcResolution=384, seed=int(sys.argv[5]) if len(sys.argv) > 5 else -1)))
print(j); jid = j.get('id') or j.get('jobId')
t = time.time()
while True:
    time.sleep(5)
    s = json.loads(chama(f'/api/local/jobs/{jid}'))
    if s['status'] in ('succeeded', 'failed'): break
print(round(time.time() - t), 's', {k: s.get(k) for k in ('status', 'error', 'warning', 'fallback', 'outputs')})
if s['status'] == 'succeeded': open(saida, 'wb').write(urllib.request.urlopen(B + s['outputs']['glbUrl'], timeout=120).read())
