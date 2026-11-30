#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
# obj -> path mapping via all unreachable commits' trees
cat /tmp/uc.txt | while read c; do $G rev-list --objects "$c" 2>/dev/null; done | sort -u > /tmp/uc-path.txt
# keep only orphan hashes
grep -Ff /tmp/uc-orphan.txt /tmp/uc-path.txt | awk '{print $2}' | sort | uniq -c | sort -rn | head -80