#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
S="/mnt/c/Users/Joaquim Ataides/.copilot/session-state/239a835e-023c-48c5-955a-62c220ae5b7e/scratch-fg-pinar"
echo "===== bundle-diff na main remota ====="
git -C "$S" ls-tree -r --name-only origin/main 2>/dev/null | grep -i "bundle-diff"
echo "===== commit orfao que contem bundle-diff.test.mjs ====="
B3=$(grep -Ff /tmp/orphan-paths-v2.txt /tmp/uc-path.txt | grep "bundle-diff.test.mjs" | awk '{print $1}' | head -1)
while read c; do
  [ -z "$c" ] && continue
  if $G rev-list --objects "$c" 2>/dev/null | grep -qF "$B3"; then
    $G log -1 --format="%h %ad %s" --date=short "$c" 2>/dev/null
  fi
done < /tmp/uc.txt | head -5
echo "===== _tmp-regenerate-deno-lock.yml (workflow temp) ====="
B4=$(grep -Ff /tmp/orphan-paths-v2.txt /tmp/uc-path.txt | grep "_tmp-regenerate" | awk '{print $1}' | head -1)
$G cat-file -p "$B4" 2>/dev/null | head -20
echo "===== cli-latest (temp) ====="
B5=$(grep -Ff /tmp/orphan-paths-v2.txt /tmp/uc-path.txt | grep "cli-latest" | awk '{print $1}' | head -1)
$G cat-file -p "$B5" 2>/dev/null | head -5