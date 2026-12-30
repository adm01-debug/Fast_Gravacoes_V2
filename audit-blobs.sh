#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
# Blob set da main (histórico completo)
$G rev-list --objects main 2>/dev/null | awk '{print $1}' | sort -u > /tmp/main-objs.txt
# Blob set de todas as branches locais + main
$G for-each-ref --format='%(refname:short)' refs/heads 2>/dev/null > /tmp/branches.txt
cat /tmp/branches.txt | while read b; do $G rev-list --objects "$b" 2>/dev/null | awk '{print $1}'; done | sort -u > /tmp/allbranch-objs.txt
# Blobs reachable a partir dos commits unreachable
$G fsck --unreachable --no-reflogs 2>/dev/null | awk '$2=="commit"{print $3}' > /tmp/uc.txt
cat /tmp/uc.txt | while read c; do $G rev-list --objects "$c" 2>/dev/null | awk '{print $1}'; done | sort -u > /tmp/uc-objs.txt
echo "blobs main: $(wc -l < /tmp/main-objs.txt)"
echo "blobs branches: $(wc -l < /tmp/allbranch-objs.txt)"
echo "objs unreachable: $(wc -l < /tmp/uc-objs.txt)"
# Unreachable blobs que NAO estao na main
comm -23 /tmp/uc-objs.txt /tmp/main-objs.txt > /tmp/uc-not-main.txt
echo "unreachable NOT in main: $(wc -l < /tmp/uc-not-main.txt)"
# E que tambem nao estao em nenhuma branch local
comm -23 /tmp/uc-not-main.txt /tmp/allbranch-objs.txt > /tmp/uc-orphan.txt
echo "unreachable orphan (not main, not branches): $(wc -l < /tmp/uc-orphan.txt)"
head -20 /tmp/uc-orphan.txt