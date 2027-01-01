#!/bin/bash
# Do .glb bruto de cada personagem (pasta $1, NN_nome.glb) até public/modelos/personagens. Uso: tudo.sh pasta_dos_brutos [NN_nome ...]
set -e
mkdir -p "$1/mesa/saida"
aqui="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"; raiz="$aqui/../../.."; B="${BLENDER:-blender}"; brutos="$1"; shift
for f in "${@:-$(cd "$brutos" && ls [0-9][0-9]_*.glb | sed 's/.glb$//')}"; do for n in $f; do
  "$B" -b --factory-startup -P "$aqui/reduzir.py" -- "$brutos/$n.glb" "$brutos/mesa/$n.glb" 12000 1024 | grep -E "TRIS|SOLTOS|rror" || true
  "$B" -b --factory-startup -P "$aqui/armar.py" -- "$aqui/.." "$brutos/mesa/$n.blend" "$brutos/mesa/saida/$n" "$aqui/juntas.json" | grep -E "ARQ|rror" || true
  mv "$brutos/mesa/saida/$n.glb.gz" "$brutos/mesa/saida/$n.leve.glb.gz" "$raiz/public/modelos/personagens/"
done; done
