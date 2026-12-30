#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
git -C "$R" -c core.hooksPath=/dev/null fsck --unreachable --no-reflogs 2>/dev/null | grep "unreachable commit" | awk '{print $2}' > /tmp/uc.txt
echo "count: $(wc -l < /tmp/uc.txt)"
head -3 /tmp/uc.txt
echo "--- first commit log ---"
FIRST=$(head -1 /tmp/uc.txt)
git -C "$R" -c core.hooksPath=/dev/null log -1 --format="%H|%ad|%s" --date=short "$FIRST" 2>&1