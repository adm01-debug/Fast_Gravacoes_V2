#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
for c in f1288f71dfbc9259d088c3c86b73402ac205ddb3 b91b71216d84d4ce5c655dbb7b8a763acda09e87 de2ef2c996470bd9102e26a8314626665d701377 fcc9650a463f420c24a3e443146649841da13944; do
  echo "===== $c ====="
  $G log -1 --format="%H %ad %s" --date=iso "$c" 2>/dev/null
  $G rev-list --objects "$c" 2>/dev/null | awk '{print $2}' | grep -E '^(src/|supabase/|docs/|scripts/|\.github/)' | sort | uniq -c | sort -rn | head -25
  echo
done