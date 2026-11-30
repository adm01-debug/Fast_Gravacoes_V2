#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== e986d9e1: detalhes ====="
$G log -1 --format="commit %H%nauthor: %an <%ae>%ndate: %ad%nparents: %P%nsubject: %s" --date=iso e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 2>/dev/null
echo "--- tree paths ---"
$G ls-tree -r --name-only e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 2>/dev/null | head -20
echo
echo "===== a main contem esse fix sob outro nome? (procura IS NOT DISTINCT FROM no check_job_overlap) ====="
$G grep -n "IS NOT DISTINCT FROM" main -- supabase/migrations 2>/dev/null | head
echo
echo "===== 8e222f9f: fila offline ====="
$G log -1 --format="commit %H%nauthor: %an <%ae>%ndate: %ad%nparents: %P%nsubject: %s" --date=iso 8e222f9f082717952bf79b6d45b4932a63c52062 2>/dev/null
echo "--- files changed vs parent ---"
$G show --stat --format="" 8e222f9f082717952bf79b6d45b4932a63c52062 2>/dev/null | head -20