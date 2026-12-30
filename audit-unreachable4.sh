#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
git -C "$R" -c core.hooksPath=/dev/null fsck --unreachable --no-reflogs 2>/dev/null | awk '$2=="commit"{print $3}' > /tmp/uc.txt
echo "count: $(wc -l < /tmp/uc.txt)"
while read c; do
  [ -z "$c" ] && continue
  git -C "$R" -c core.hooksPath=/dev/null log -1 --format="%ad %s" --date=short "$c" 2>/dev/null
done < /tmp/uc.txt | sort | uniq -c | sort -rn | head -60