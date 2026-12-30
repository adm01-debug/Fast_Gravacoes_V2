#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
echo "===== COMMITS UNREACHABLE (data, msg) ====="
git -C "$R" -c core.hooksPath=/dev/null fsck --unreachable --no-reflogs 2>/dev/null | grep "unreachable commit" | awk "{print \$2}" | while read c; do
  git -C "$R" -c core.hooksPath=/dev/null log -1 --format="%H %ad %s" --date=short "$c" 2>/dev/null
done | sort
echo "===== TOTAL ====="
git -C "$R" -c core.hooksPath=/dev/null fsck --unreachable --no-reflogs 2>/dev/null | grep -c "unreachable commit"