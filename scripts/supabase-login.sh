#!/usr/bin/env bash
# Guarda el token de Supabase en .env.local (permisos 600, ignorado por git).
# El token se escribe oculto: no queda en el historial ni se imprime.
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE=".env.local"

command -v curl >/dev/null || { echo "Falta curl"; exit 1; }
command -v python3 >/dev/null || { echo "Falta python3"; exit 1; }

echo "Token personal de Supabase (empieza con sbp_)."
echo "Se crea en: https://supabase.com/dashboard/account/tokens"
read -r -s -p "Token (oculto): " TOKEN; echo
[[ "$TOKEN" == sbp_* ]] || { echo "No parece un token de Supabase (debe empezar con sbp_)."; exit 1; }

echo "Verificando..."
PROJECTS=$(curl -fsS -H "Authorization: Bearer $TOKEN" https://api.supabase.com/v1/projects) \
  || { echo "El token fue rechazado por Supabase."; exit 1; }

echo "Proyectos disponibles:"
printf '%s' "$PROJECTS" | python3 -c '
import json,sys
for p in json.load(sys.stdin): print(f"  {p[\"id\"]}  {p[\"name\"]}  ({p[\"region\"]})")'

read -r -p "Ref del proyecto a usar: " REF
[[ "$REF" =~ ^[a-z0-9]{20}$ ]] || { echo "El ref debe tener 20 caracteres (letras minúsculas y números)."; exit 1; }

KEYS=$(curl -fsS -H "Authorization: Bearer $TOKEN" "https://api.supabase.com/v1/projects/$REF/api-keys") \
  || { echo "No pude leer las keys del proyecto $REF."; exit 1; }
ANON=$(printf '%s' "$KEYS" | python3 -c '
import json,sys
print(next((k["api_key"] for k in json.load(sys.stdin) if k["name"]=="anon"),""))')
[[ -n "$ANON" ]] || { echo "No encontré la anon key."; exit 1; }

touch "$ENV_FILE"; chmod 600 "$ENV_FILE"
python3 - "$ENV_FILE" "$TOKEN" "$REF" "$ANON" <<'PY'
import sys
path, token, ref, anon = sys.argv[1:5]
new = {
  "SUPABASE_ACCESS_TOKEN": token,
  "SUPABASE_PROJECT_REF": ref,
  "NEXT_PUBLIC_SUPABASE_URL": f"https://{ref}.supabase.co",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY": anon,
}
lines = [l for l in open(path).read().splitlines() if l.split("=",1)[0] not in new]
lines += [f"{k}={v}" for k, v in new.items()]
open(path, "w").write("\n".join(lines) + "\n")
PY

git check-ignore -q "$ENV_FILE" && echo "OK: $ENV_FILE guardado e ignorado por git." \
  || echo "ATENCIÓN: $ENV_FILE NO está ignorado por git. No lo subas."
echo "Listo. Cuando terminemos, revocá el token en https://supabase.com/dashboard/account/tokens"
