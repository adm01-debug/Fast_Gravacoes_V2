#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== funcao na main hoje (20260511192402) ====="
$G show main:supabase/migrations/20260511192402_c6c4fbcf-9983-4e89-9e99-ea48b6af942d.sql 2>/dev/null | head -50
echo
echo "===== diffs: migration orfa 20261118 vs main ====="
$G cat-file -p 32e3c550d68592fb9b3b601e35187b90f9b0efd2 >/dev/null 2>&1 && echo "commit 32e3c550 ok" || echo "commit 32e3c550 AUSENTE (só blob)"
$G cat-file -p cd3e2f3a3de2a65d07c88a3db12b7055d4ecbe04 >/dev/null 2>&1 && echo "commit cd3e2f3a ok" || echo "commit cd3e2f3a AUSENTE"
echo "===== commits unreachable com essas migrations no path ====="
grep "fix_check_job_overlap" /tmp/uc-path.txt