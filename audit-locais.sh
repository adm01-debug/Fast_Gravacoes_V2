#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
echo "===== WORKTREES ====="
git -C "$R" -c core.hooksPath=/dev/null worktree list 2>&1
echo "===== BRANCHES LOCAIS ====="
git -C "$R" -c core.hooksPath=/dev/null branch --no-color 2>&1
echo "===== STASHES ====="
git -C "$R" -c core.hooksPath=/dev/null stash list 2>&1
echo "===== ORFAOS ====="
git -C "$R" -c core.hooksPath=/dev/null fsck --unreachable --no-reflogs 2>/dev/null | head -40
echo "===== LIXEIRA ====="
ls ~/_lixeira-20261108/claude-worktrees 2>&1 | head -20
echo "===== GIT-AUTOSAVE ====="
ls ~/.local/state/git-autosave/ 2>&1 | head -30
echo "===== AUTOMATION-SNAPSHOTS ====="
ls ~/.local/share/repo-maintenance/automation-snapshots/Fast_Gravacoes_V2 2>&1 | head