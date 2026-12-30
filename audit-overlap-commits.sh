#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
for f in "supabase/migrations/20261118100000_fix_check_job_overlap_update_sem_mudanca.sql" "supabase/migrations/20261117120000_fix_check_job_overlap_update_sem_mudanca.sql"; do
  echo "===== commits unreachable contendo: $f ====="
  while read c; do
    [ -z "$c" ] && continue
    if $G rev-list --objects "$c" 2>/dev/null | grep -qF "$f"; then
      $G log -1 --format="%H | %ad | %s" --date=iso "$c" 2>/dev/null
    fi
  done < /tmp/uc.txt
  echo
done