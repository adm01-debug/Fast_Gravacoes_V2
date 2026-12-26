#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
S="/mnt/c/Users/Joaquim Ataides/.copilot/session-state/239a835e-023c-48c5-955a-62c220ae5b7e/scratch-fg-pinar"
echo "===== blob da 17120000 (orfã) ====="
B1=$(grep -Ff /tmp/orphan-paths-v2.txt /tmp/uc-path.txt | grep "20261117120000" | awk '{print $1}')
echo "blob: $B1"
$G cat-file -p "$B1" 2>/dev/null > /tmp/orphan-1712.sql
wc -l /tmp/orphan-1712.sql
echo "===== blob da 18100000 (na main remota) ====="
B2=$(git -C "$S" ls-tree -r origin/main -- supabase/migrations/20261118100000_fix_check_job_overlap_update_sem_mudanca.sql | awk '{print $3}')
echo "blob: $B2"
git -C "$S" cat-file -p "$B2" 2>/dev/null > /tmp/main-1810.sql
wc -l /tmp/main-1810.sql
echo "===== diff entre as duas ====="
diff /tmp/orphan-1712.sql /tmp/main-1810.sql && echo "IDENTICAS (fix ja incorporado, sem perda)" || echo "DIFEREM"
echo
echo "===== bundle-diff.test.mjs orfao ====="
B3=$(grep -Ff /tmp/orphan-paths-v2.txt /tmp/uc-path.txt | grep "bundle-diff.test.mjs" | awk '{print $1}' | head -1)
$G cat-file -p "$B3" 2>/dev/null | head -30