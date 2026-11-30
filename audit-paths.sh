#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
# paths of orphan blobs
grep -Ff /tmp/uc-orphan.txt /tmp/uc-path.txt | awk '{print $2}' | sort -u > /tmp/orphan-paths.txt
echo "paths orfaos unicos: $(wc -l < /tmp/orphan-paths.txt)"
# paths that ever existed in main history
$G rev-list --objects main 2>/dev/null | awk '{print $2}' | sort -u > /tmp/main-paths.txt
echo "paths main: $(wc -l < /tmp/main-paths.txt)"
comm -23 /tmp/orphan-paths.txt /tmp/main-paths.txt > /tmp/orphan-paths-not-in-main.txt
echo "paths orfaos que NUNCA existiram na main: $(wc -l < /tmp/orphan-paths-not-in-main.txt)"
cat /tmp/orphan-paths-not-in-main.txt