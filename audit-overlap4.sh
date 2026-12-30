#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
for c in 32e3c550d68592fb9b3b601e35187b90f9b0efd2 cd3e2f3a3de2a65d07c88a3db12b7055d4ecbe04; do
  echo "===== $c ====="
  $G log -1 --format="commit %H%nauthor: %an <%ae>%ndate: %ad%nsubject: %s%n" --date=iso "$c" 2>/dev/null
  echo "--- parents ---"
  $G show -s --format="parents: %P" "$c" 2>/dev/null
  echo "--- files changed ---"
  $G show --stat --format="" "$c" 2>/dev/null | head -15
  echo "--- reflog mention? ---"
  $G reflog show --all 2>/dev/null | grep -i "$c" | head -3
  echo
done
echo "===== diff 20261117 vs 20261118 ====="
$G diff cd3e2f3a3de2a65d07c88a3db12b7055d4ecbe04 32e3c550d68592fb9b3b601e35187b90f9b0efd2 -- supabase/migrations 2>/dev/null | head -40