#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
# Orphan blobs (nunca na main local nem branches)
cp /tmp/uc-orphan.txt /tmp/orphans-v2.txt
# Blob set do historico COMPLETO da main remota: usar o clone scratch via /mnt/c
S="/mnt/c/Users/Joaquim Ataides/.copilot/session-state/239a835e-023c-48c5-955a-62c220ae5b7e/scratch-fg-pinar"
git -C "$S" rev-list --objects origin/main 2>/dev/null | awk '{print $1}' | sort -u > /tmp/mainremote-objs.txt
echo "blobs main remota: $(wc -l < /tmp/mainremote-objs.txt)"
comm -23 /tmp/orphans-v2.txt /tmp/mainremote-objs.txt > /tmp/orphan-vs-remote.txt
echo "orfanos que TAMBEM nao estao na main remota: $(wc -l < /tmp/orphan-vs-remote.txt)"
# paths desses
grep -Ff /tmp/orphan-vs-remote.txt /tmp/uc-path.txt | awk '{print $2}' | sort | uniq -c | sort -rn | head -40