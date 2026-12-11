#!/bin/bash
R=~/projetos/Fast_Gravacoes_V2
G="git -C $R -c core.hooksPath=/dev/null"
# For each unreachable commit, which orphan blobs does it contain?
# Print: orphanBlob -> commit -> date -> subject
cat /tmp/uc-orphan.txt | while read blob; do
  grep -m1 "^$blob " /tmp/uc-path.txt | awk '{print $1, $2}'
done | head -0 >/dev/null
# Better: for each unreachable commit, list objects, intersect with orphan set
: > /tmp/orphan-matrix.txt
while read c; do
  # get date+subject once
  meta=$($G log -1 --format="%ad|%s" --date=short "$c" 2>/dev/null)
  hits=$($G rev-list --objects "$c" 2>/dev/null | awk '{print $1}' | grep -Ff /tmp/uc-orphan.txt)
  if [ -n "$hits" ]; then
    n=$(echo "$hits" | wc -l)
    echo "$n|$c|$meta" >> /tmp/orphan-matrix.txt
  fi
done < /tmp/uc.txt
echo "commits com blobs orfaos: $(wc -l < /tmp/orphan-matrix.txt)"
sort -rn /tmp/orphan-matrix.txt | head -50