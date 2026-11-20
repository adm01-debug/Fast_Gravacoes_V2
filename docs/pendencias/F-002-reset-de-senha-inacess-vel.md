---
tipo: pendencia
id: F-002
titulo: Reset de senha inacessível
prioridade: P1
status: resolvida
fonte: BALANCO-DOCS-2026-10-28.md (secao C)
---

# F-002 - Reset de senha inacessível

## Impacto no negocio
Recuperação de senha falha para todos

## Estado atual
RESOLVIDA em produção (verificado 2026-11-20):
- Migration 20261031184500_fix_password_reset_anon_policy.sql criou a policy
  "Anyone can request password reset" (INSERT TO anon,authenticated WITH CHECK status='pending').
- Migration 20261107000000_fix_permissive_insert_policies.sql removeu a policy permissiva
  WITH CHECK(true) antiga ("Anyone can create password reset requests").
- Evidência real: INSERT via REST com chave publishable (role anon) retornou 201 e o
  registro 35faf000-b0d8-4479-ba08-2ded10a11940 foi persistido com status pending
  (registro de teste removido em seguida).
