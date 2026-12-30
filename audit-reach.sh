#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== alcancabilidade ====="
for c in e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 8e222f9f082717952bf79b6d45b4932a63c52062; do
  echo "--- $c ---"
  $G branch -a --contains "$c" 2>/dev/null | head -5
  $G tag --contains "$c" 2>/dev/null | head -3
  echo "merge-base com main? (vazio=nao é ancestral):"
  $G merge-base main "$c" 2>/dev/null | head -1
done
echo
echo "===== useOfflineSync.ts na main vs commit 8e222f9f ====="
$G show main:src/hooks/useOfflineSync.ts 2>/dev/null > /tmp/main-offline.ts
$G show 8e222f9f082717952bf79b6d45b4932a63c52062:src/hooks/useOfflineSync.ts 2>/dev/null > /tmp/commit-offline.ts
diff /tmp/main-offline.ts /tmp/commit-offline.ts >/dev/null 2>&1 && echo "IDENTICOS" || { echo "DIFEREM:"; diff /tmp/main-offline.ts /tmp/commit-offline.ts | head -20; }
echo
echo "===== main contem o fix do overlap? procura OLD/NEW no trigger ====="
$G show main:supabase/migrations/20260511192402_c6c4fbcf-9983-4e89-9e99-ea48b6af942d.sql 2>/dev/null | grep -c "OLD\." 