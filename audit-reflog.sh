#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== reflog: quando esses commits apareceram ====="
$G reflog show --all 2>/dev/null | grep -E "e986d9e1|8e222f9f" | head -10
echo
echo "===== bundles contem? ====="
for b in ~/backups/branches-20261108/Fast_Gravacoes_V2.bundle ~/backups/branches-apagadas-20261029/Fast_Gravacoes_V2.bundle; do
  [ -f "$b" ] || continue
  echo "--- $b ---"
  git --git-dir="$b" cat-file -t e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 2>/dev/null && echo "  e986d9e1 presente" || echo "  e986d9e1 ausente"
  git --git-dir="$b" cat-file -t 8e222f9f082717952bf79b6d45b4932a63c52062 2>/dev/null && echo "  8e222f9f presente" || echo "  8e222f9f ausente"
done
echo
echo "===== log completo do e986d9e1 (msg inteira) ====="
$G log -1 --format="%B" e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 2>/dev/null | head -30
echo
echo "===== log completo do 8e222f9f ====="
$G log -1 --format="%B" 8e222f9f082717952bf79b6d45b4932a63c52062 2>/dev/null | head -30