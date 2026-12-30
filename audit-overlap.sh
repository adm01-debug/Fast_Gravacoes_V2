#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== migrations na main sobre check_job_overlap ====="
$G ls-tree -r --name-only main supabase/migrations 2>/dev/null | grep -i "overlap\|check_job" 
echo "===== conteudo da migration orfa ====="
$G cat-file -p $(grep -Ff /tmp/uc-orphan.txt /tmp/uc-path.txt | grep "check_job_overlap" | awk '{print $1}' | head -1) 2>/dev/null | head -40
echo "===== onde a funcao check_job_overlap_update aparece nas migrations da main ====="
$G grep -l "check_job_overlap_update" main -- supabase/migrations 2>/dev/null | head