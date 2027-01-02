#!/usr/bin/env bash
# Prova do resgate com saldo (20270101120000), com sessoes simultaneas de verdade.
# Uso: bash <este arquivo> <URL de banco DESCARTAVEL, superusuario, com a estrutura real>
# Grava dados ficticios: recusa qualquer endereco que nao seja local. Nao fica em supabase/migrations.
set -uo pipefail
URL=${1:?uso: $0 <URL do banco descartavel>}
case "$URL" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "so roda em banco local descartavel"; exit 2 ;; esac

SQL() { psql "$URL" -XqAt -v ON_ERROR_STOP=1 "$@"; }
# Sessao de usuario logado: papel authenticated, com o proprio id no token.
como() { printf "set local role authenticated; set local request.jwt.claim.sub='%s'; set local request.jwt.claims='{\"sub\":\"%s\",\"role\":\"authenticated\"}';" "$1" "$1"; }

OP=00000000-0000-4000-8000-0000000e5231
OUTRO=00000000-0000-4000-8000-0000000e5232
CHEFE=00000000-0000-4000-8000-0000000e5233
P60=00000000-0000-4000-8000-0000000e5260
P60B=00000000-0000-4000-8000-0000000e5261
P100=00000000-0000-4000-8000-0000000e5100
P101=00000000-0000-4000-8000-0000000e5101
FALHAS=0

confere() { # nome, esperado, obtido
  if [ "$2" = "$3" ]; then echo "ok     $1 -> $3"; else echo "FALHOU $1 -> esperado [$2], veio [$3]"; FALHAS=$((FALHAS + 1)); fi
}
# Roda o comando e devolve "aceito" ou a mensagem de recusa do banco.
tenta() {
  local saida
  if saida=$(SQL -c "begin; $1; commit;" 2>&1); then echo aceito; else grep -m1 -oE 'ERROR: .*' <<<"$saida" | cut -c9-; fi
}
saldo() { SQL -c "select 100 - coalesce(sum(points_spent),0) from public.reward_redemptions where user_id='$OP' and status is distinct from 'cancelled'"; }
linhas() { SQL -c "select count(*) from public.reward_redemptions where user_id in ('$OP','$OUTRO')"; }
estoque() { SQL -c "select stock from public.gamification_rewards where id='$1'"; }
zera() { SQL -c "delete from public.reward_redemptions where user_id in ('$OP','$OUTRO'); update public.gamification_rewards set stock=-1 where id in ('$P60','$P60B','$P100','$P101')"; }

limpa() {
  SQL >/dev/null 2>&1 <<SQL
delete from public.reward_redemptions where user_id in ('$OP','$OUTRO');
delete from public.operator_achievements where operator_id in ('$OP','$OUTRO');
delete from public.gamification_rewards where id in ('$P60','$P60B','$P100','$P101');
delete from public.user_roles where user_id in ('$OP','$OUTRO','$CHEFE');
delete from public.profiles where id in ('$OP','$OUTRO','$CHEFE');
delete from auth.users where id in ('$OP','$OUTRO','$CHEFE');
SQL
}
limpa
trap limpa EXIT

SQL >/dev/null <<SQL || { echo "nao consegui montar os dados do teste"; exit 2; }
insert into auth.users (id, email) values
  ('$OP','op@teste.invalid'), ('$OUTRO','outro@teste.invalid'), ('$CHEFE','chefe@teste.invalid') on conflict do nothing;
insert into public.profiles (id, full_name) values ('$OP','Teste Op'), ('$OUTRO','Teste Outro'), ('$CHEFE','Teste Chefe') on conflict do nothing;
delete from public.user_roles where user_id in ('$OP','$OUTRO','$CHEFE');
insert into public.user_roles (user_id, role, is_active) values
  ('$OP','operator',true), ('$OUTRO','operator',true), ('$CHEFE','coordinator',true);
insert into public.operator_achievements (operator_id, achievement_type, achievement_name, points) values
  ('$OP','teste','Teste A',70), ('$OP','teste','Teste B',30);
insert into public.gamification_rewards (id, name, cost_points, stock, is_active) values
  ('$P60','Teste 60',60,-1,true), ('$P60B','Teste 60 B',60,-1,true),
  ('$P100','Teste 100',100,-1,true), ('$P101','Teste 101',101,-1,true);
SQL

pede() { echo "select * from public.resgatar_recompensa('$1')"; }
grava() { echo "insert into public.reward_redemptions (user_id, reward_id, points_spent, status) values ('$OP','$1',$2,'${3:-pending}')"; }

echo "== funcao"
confere "saldo 100, premio 60" aceito "$(tenta "$(como $OP) $(pede $P60)")"
confere "saldo depois" 40 "$(saldo)"
confere "sem saldo restante, segundo resgate" "Saldo insuficiente. Voce tem 40 pontos, mas este resgate custa 60." "$(tenta "$(como $OP) $(pede $P60)")"
zera
confere "saldo 100, premio 100" aceito "$(tenta "$(como $OP) $(pede $P100)")"
confere "saldo depois" 0 "$(saldo)"
zera
confere "saldo 100, premio 101" "Saldo insuficiente. Voce tem 100 pontos, mas este resgate custa 101." "$(tenta "$(como $OP) $(pede $P101)")"
confere "nada gravado" 0 "$(linhas)"
confere "quem nao tem pontos" "Saldo insuficiente. Voce tem 0 pontos, mas este resgate custa 60." "$(tenta "$(como $OUTRO) $(pede $P60)")"
confere "sem login" "permission denied for function resgatar_recompensa" "$(tenta "set local role anon; $(pede $P60)")"

echo "== gravacao direta"
confere "usuario logado, INSERT" "permission denied for table reward_redemptions" "$(tenta "$(como $OP) $(grava $P60 60)")"
confere "papel que ignora RLS, INSERT acima do saldo" "Saldo insuficiente. o operador tem 100 pontos, mas este resgate custa 101." "$(tenta "set local role service_role; $(grava $P101 101)")"
confere "nada gravado" 0 "$(linhas)"
tenta "set local role service_role; $(grava $P60 60)" >/dev/null
confere "usuario logado, UPDATE" "permission denied for table reward_redemptions" "$(tenta "$(como $OP) update public.reward_redemptions set points_spent=101 where user_id='$OP'")"
confere "papel que ignora RLS, UPDATE acima do saldo" "Saldo insuficiente. o operador tem 100 pontos, mas este resgate custa 101." "$(tenta "set local role service_role; update public.reward_redemptions set points_spent=101 where user_id='$OP'")"
confere "registro intacto" "60|pending" "$(SQL -c "select points_spent, status from public.reward_redemptions where user_id='$OP'")"

echo "== duas sessoes ao mesmo tempo (a primeira segura a transacao aberta por 3 s)"
# nome, comando da sessao A, comando da sessao B
duas() {
  local a b
  a=$(mktemp); b=$(mktemp)
  tenta "$2; select pg_sleep(3)" >"$a" &
  sleep 1
  tenta "$3" >"$b"
  wait
  confere "$1: aceitos" 1 "$(cat "$a" "$b" | grep -cx aceito)"
  confere "$1: saldo" 40 "$(saldo)"
  echo "       sessao A: $(cat "$a") | sessao B: $(cat "$b")"
  rm -f "$a" "$b"
}
for par in "mesmo premio:$P60" "premios diferentes:$P60B"; do
  nome=${par%%:*}; segundo=${par##*:}
  zera
  duas "direta, $nome" "set local role service_role; $(grava $P60 60)" "set local role service_role; $(grava $segundo 60)"
  zera
  duas "funcao, $nome" "$(como $OP) $(pede $P60)" "$(como $OP) $(pede $segundo)"
  zera
  duas "funcao e direta, $nome" "$(como $OP) $(pede $P60)" "set local role service_role; $(grava $segundo 60)"
done
zera
tenta "set local role service_role; $(grava $P60 60 cancelled); $(grava $P60B 60 cancelled)" >/dev/null
reabre() { echo "set local role service_role; update public.reward_redemptions set status='pending' where user_id='$OP' and reward_id='$1'"; }
duas "reabrir dois cancelados" "$(reabre $P60)" "$(reabre $P60B)"

echo "== reabrir cancelado confere o estoque"
reaberto() { SQL -c "select status from public.reward_redemptions where user_id='$OP'"; }
# estoque no momento de reabrir, resposta, estoque depois, situacao do resgate depois
for caso in "0:Este premio esta esgotado.:0:cancelled" "1:aceito:0:pending" "-1:aceito:-1:pending"; do
  IFS=: read -r antes resposta depois situacao <<<"$caso"
  zera
  tenta "set local role service_role; $(grava $P60 60 cancelled)" >/dev/null
  SQL -c "update public.gamification_rewards set stock=$antes where id='$P60'"
  confere "reabrir com estoque $antes" "$resposta" "$(tenta "$(reabre $P60)")"
  confere "estoque depois" "$depois" "$(estoque $P60)"
  confere "situacao depois" "$situacao" "$(reaberto)"
done

echo "== decisao da coordenacao"
for decisao in cancelled approved; do
  zera
  SQL -c "update public.gamification_rewards set stock=3 where id='$P60'"
  tenta "$(como $OP) $(pede $P60)" >/dev/null
  ID=$(SQL -c "select id from public.reward_redemptions where user_id='$OP'")
  confere "estoque depois do pedido" 2 "$(estoque $P60)"
  confere "operador nao decide" "So a coordenacao decide resgates." "$(tenta "$(como $OUTRO) select public.decidir_resgate('$ID','$decisao')")"
  confere "coordenacao: $decisao" aceito "$(tenta "$(como $CHEFE) select public.decidir_resgate('$ID','$decisao')")"
  if [ $decisao = cancelled ]; then
    confere "recusado devolve 1 unidade, nao 2" 3 "$(estoque $P60)"
    confere "pontos devolvidos" 100 "$(saldo)"
  else
    confere "aprovado nao mexe no estoque" 2 "$(estoque $P60)"
    confere "pontos seguem gastos" 40 "$(saldo)"
  fi
  confere "decidir de novo" "Este resgate ja foi decidido." "$(tenta "$(como $CHEFE) select public.decidir_resgate('$ID','$decisao')")"
done

echo "== falhas: $FALHAS"
[ "$FALHAS" -eq 0 ]
