#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
echo "===== HEAD main ====="
$G log -1 --format="%H %ad %s" --date=iso main 2>/dev/null
echo
echo "===== linhagem de e986d9e1 (ascendente até main) ====="
$G log --oneline --date=iso --format="%h %ad %s" --date=short 9ed883f2..e986d9e1d42bbaba60ef49c2df44ec53460a6ae6 2>/dev/null | head -20
echo
echo "===== linhagem de 8e222f9f ====="
$G log --oneline --date=iso --format="%h %ad %s" --date=short 9ed883f2..8e222f9f082717952bf79b6d45b4932a63c52062 2>/dev/null | head -20
echo
echo "===== parents do e986d9e1 ====="
$G show -s --format="%P" e986d9e1d42bbaba60ef49c2df44ec53460a6ae6
echo "===== parents do 8e222f9f ====="
$G show -s --format="%P" 8e222f9f082717952bf79b6d45b4932a63c52062
echo
echo "===== 8e222f9f é ancestral de algum commit unreachable? ====="
while read c; do
  [ -z "$c" ] && continue
  if [ "$c" != "8e222f9f082717952bf79b6d45b4932a63c52062" ] && $G merge-base --is-ancestor 8e222f9f082717952bf79b6d45b4932a63c52062 "$c" 2>/dev/null; then
    $G log -1 --format="%h %ad %s" --date=short "$c" 2>/dev/null
  fi
done < /tmp/uc.txt | head -20