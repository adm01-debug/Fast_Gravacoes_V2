#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
S="/mnt/c/Users/Joaquim Ataides/.copilot/session-state/239a835e-023c-48c5-955a-62c220ae5b7e/scratch-fg-pinar"
# paths orfaos
grep -Ff /tmp/orphans-v2.txt /tmp/uc-path.txt | awk '{print $2}' | sort -u > /tmp/orphan-paths-v2.txt
# paths que existem na main remota
git -C "$S" rev-list --objects origin/main 2>/dev/null | awk '{print $2}' | sort -u > /tmp/mainremote-paths.txt
echo "paths main remota: $(wc -l < /tmp/mainremote-paths.txt)"
comm -23 /tmp/orphan-paths-v2.txt /tmp/mainremote-paths.txt > /tmp/orphan-paths-vs-remote.txt
echo "paths orfaos que NUNCA existiram na main remota: $(wc -l < /tmp/orphan-paths-vs-remote.txt)"
cat /tmp/orphan-paths-vs-remote.txt