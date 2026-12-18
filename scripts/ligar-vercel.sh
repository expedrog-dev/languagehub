#!/bin/bash
# ============================================================
# Liga o banco do languageHub na Vercel e publica (rodar uma vez).
# O SESSION_SECRET e o MONGODB_DB já estão na Vercel; falta só o
# endereço do MongoDB Atlas. Você cola quando o script pedir:
# ele não aparece na tela nem fica salvo em arquivo.
# Uso: bash scripts/ligar-vercel.sh
# ============================================================
set -euo pipefail
V="npx -y vercel@latest"
$V whoami >/dev/null 2>&1 || $V login
$V link --yes --project languagehub >/dev/null
echo "Cole o endereço do MongoDB (mongodb+srv://...) e aperte Enter. Ele não aparece na tela:"
read -rs uri
[[ "$uri" == mongodb* ]] || { echo "Isso não parece um endereço do MongoDB."; exit 1; }
for amb in production preview; do
  $V env rm MONGODB_URI "$amb" --yes >/dev/null 2>&1 || true
  printf '%s' "$uri" | $V env add MONGODB_URI "$amb" --sensitive >/dev/null
done
echo "✓ MONGODB_URI"
$V deploy --prod --yes
echo "Pronto. Avise o Claude para testar o site publicado."
