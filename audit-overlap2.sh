#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== grep check_job_overlap no código da main ====="
$G grep -n "check_job_overlap" main -- 'src' 'supabase' 2>/dev/null | head -20
echo
echo "===== migrations que definem trigger_check_job_overlap ====="
$G grep -ln "trigger_check_job_overlap" main -- supabase/migrations 2>/dev/null
echo
echo "===== quando a migration orfa foi criada (commits que a contem) ====="
grep "check_job_overlap" /tmp/uc-path.txt