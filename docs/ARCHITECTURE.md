# Guia de Arquitetura e Documentação Técnica

## 1. Fluxo de Dados (Diagrama de Sequência)

Este diagrama ilustra a jornada de uma requisição desde a interface do usuário até a execução na Edge Function e o retorno dos dados.

```mermaid
sequenceDiagram
    participant UI as Componente React (Ex: AdminDashboard)
    participant Hook as Custom Hook (useDataBridge)
    participant Supabase as Supabase Client (SDK)
    participant Edge as Edge Function (external-db-bridge)
    participant DB as PostgreSQL (Supabase)

    UI->>Hook: Chama função execute(action, table, params)
    Hook->>Supabase: supabase.functions.invoke('external-db-bridge', { body })
    Supabase->>Edge: Request POST / (JSON + Auth Header)
    
    Note over Edge: 1. Validação de JWT (Token Usuário)<br/>2. Validação do Esquema da Request<br/>3. Seleção da Ação (select, insert, etc)

    Edge->>DB: Executa Query via Service Role (Bypass RLS se necessário)
    DB-->>Edge: Retorna Dados/Status
    
    Note over Edge: 4. Coleta de Telemetria (Duração, Erros)
    
    alt Erro na Query
        Edge-->>Supabase: Response 500 { error, telemetry }
    else Sucesso
        Edge-->>Supabase: Response 200 { data, meta }
    end

    Supabase-->>Hook: Retorna Objeto Response
    Hook-->>UI: Atualiza Estado/Renderiza Dados
    UI-->>UI: Exibe Toast de Notificação (se sucesso/erro)
```

---

## 2. Estrutura do Projeto

### Mapa de Pastas e Responsabilidades
```text
/src
 ├── components/         # Componentes UI reutilizáveis (Shadcn/UI)
 ├── features/           # Módulos de negócio (Domínios)
 │   ├── auth/           # Login, RBAC, Provedores de Autenticação
 │   ├── admin/          # Painéis de controle, Auditoria, Logs
 │   └── [modulo]/       # Pasta padrão: components/, hooks/, services/
 ├── integrations/       # Configurações externas (Supabase Client, Tipos DB)
 ├── lib/                # Utilitários puros (formatters, validações)
 ├── hooks/              # Hooks globais (useToast, useTheme)
 ├── pages/              # Telas de rota (AppRoutes aponta para cá)
 └── types/              # Tipos compartilhados (Job, JobStatus — ver ADR 0006)

/supabase
 ├── functions/          # Edge Functions (Deno Deploy)
 │   └── external-db-bridge/ # Bridge central para operações complexas
 └── migrations/         # Scripts SQL de evolução do banco
```

Não existe `src/services/`: a comunicação com o banco e com APIs externas
mora em `src/features/<domínio>/services/` (ver ADR 0006), porque serviço sem
domínio era justamente o que duplicava leitura e mascarava erro.

### Camadas do Sistema
1.  **Apresentação (UI):** React + Tailwind + Lucide Icons. Focada em estado visual e experiência do usuário.
2.  **Lógica de Negócio (Hooks):** Gerencia `react-query` para cache, sincronização e estados assíncronos.
3.  **Infraestrutura (Supabase):** Persistência de dados, autenticação via JWT e armazenamento de arquivos.
4.  **Backend (Edge Functions):** Processamento que exige `Service Role` (bypass RLS) ou integrações seguras com APIs de terceiros.

---

## 3. Contrato da Edge Function `external-db-bridge`

Esta função atua como um proxy seguro para operações de banco de dados que exigem privilégios elevados ou monitoramento detalhado (telemetria).

### Request Format (POST)
Endpoint: `POST /functions/v1/external-db-bridge`

```json
{
  "action": "select" | "insert" | "update" | "delete" | "rpc" | "upsert",
  "table": "nome_da_tabela", // Obrigatório para não-RPC
  "rpc": "nome_da_funcao",   // Obrigatório para action "rpc"
  "params": {
    "columns": "*",          // Opcional para select
    "limit": 100,            // Opcional
    "offset": 0,             // Opcional
    "data": { ... },         // Usado em insert/update/upsert
    "match": { "id": "..." } // Filtro para update/delete
  }
}
```

### Response Format (JSON)
*   **Sucesso (200 OK):**
    ```json
    {
      "data": [ ... ],
      "meta": { 
        "duration_ms": 150, 
        "record_count": 10, 
        "severity": "normal" 
      }
    }
    ```
*   **Erro (400/500):**
    ```json
    {
      "error": "Descrição detalhada do erro",
      "telemetry": { 
        "severity": "error", 
        "duration_ms": 45 
      }
    }
    ```

### Monitoramento e Telemetria
A função registra automaticamente em `query_telemetry` qualquer operação que:
- Resulte em erro (`severity: "error"`)
- Demore mais de 3 segundos (`severity: "slow"`)
- Demore mais de 8 segundos (`severity: "very_slow"`)

---

## 4. Padrões Obrigatórios de Uso (External DB Bridge)

Para manter a consistência e segurança, todos os novos desenvolvimentos devem seguir estes padrões:

### 1. Nomenclatura de Parâmetros
- Use `snake_case` para nomes de colunas e parâmetros RPC.
- Sempre defina um `limit` em operações de `select` para evitar payloads massivos.

### 2. Tratamento de Erros Padronizado
A Bridge retorna erros no formato `{ error: string, telemetry: object }`. Nunca exponha stack traces brutos para o frontend; a Bridge já higieniza as mensagens de erro do PostgreSQL.

### 3. Tabelas Permitidas
Atualmente, as seguintes tabelas possuem suporte otimizado:
- `job_status_audit`
- `machine_event_audit`
- `query_telemetry`
- `production_losses`

### 4. Exemplo de Implementação de Referência (TypeScript)

```typescript
// Padrão de Chamada para Novo Desenvolvedor
const callBridge = async (action: string, table: string, data: any) => {
  const { data: response, error } = await supabase.functions.invoke('external-db-bridge', {
    body: { action, table, params: { data } }
  });

  if (error) {
     console.error("Erro na Bridge:", error.message);
     throw new Error("Falha na comunicação com o banco externo");
  }

  return response.data;
};
```

---

## 5. Exemplos de Chamadas Reais

### Exemplo: Buscar Ordens de Serviço via Hook
```typescript
const { data, error } = await supabase.functions.invoke('external-db-bridge', {
  body: {
    action: 'select',
    table: 'jobs',
    params: {
      columns: 'id, order_number, status, client',
      limit: 20
    }
  }
});
```

> Tabelas de auditoria e de segurança (`job_status_audit`, `audit_log`,
> `user_roles`) ficam fora da allowlist do bridge — pedir uma delas responde
> erro, nunca dados. A allowlist vive em
> `supabase/functions/external-db-bridge/index.ts` (`ALLOWED_TABLES`).

### Exemplo: Executar RPC (Procedure)
```typescript
const { data, error } = await supabase.functions.invoke('external-db-bridge', {
  body: {
    action: 'rpc',
    rpc: 'calculate_efficiency_metrics',
    params: {
      machine_id: 'machine-123'
    }
  }
});
```

## 6. Modelo de Autorização (RLS)

Etapa 14 do plano de 24/09 (`docs/plano-50-etapas-260924.md`) — padrão já em uso em praticamente todas as
326 policies do banco canônico (auditado via `pg_policies` em 2026-09-24), só não estava documentado.

### Helpers `SECURITY DEFINER` canônicos

Toda policy nova deve reutilizar um destes em vez de reescrever a lógica de papel inline:

| Função | Assinatura | Retorno | Uso típico |
|---|---|---|---|
| `has_role` | `has_role(_user_id uuid, _role app_role)` | `boolean` | `has_role(auth.uid(), 'coordinator')` — checa um papel específico |
| `is_staff` | `is_staff()` | `boolean` | atalho para "tem algum papel administrativo" (coordinator/manager/admin) |
| `has_any_active_role` | `has_any_active_role()` | `boolean` | "é um usuário autenticado com pelo menos um papel ativo" — usado como piso mínimo antes de checar dono/papel específico |
| `get_user_role` | `get_user_role(_user_id uuid)` | `app_role` | quando a policy precisa do papel em si, não só um booleano |

Padrão de composição visto no banco (ex.: `packaging_defects`, `packaging_waste` — ver
`docs/estado/rls-inventario.md`): `has_any_active_role() AND (<dono> = auth.uid())` para "qualquer
usuário com papel pode agir sobre o que é seu"; `has_role(auth.uid(), 'coordinator') OR has_role(..., 'manager') OR has_role(..., 'admin')` para "só staff administrativo, qualquer registro".

### `RESTRICTIVE` vs. `PERMISSIVE`

O padrão adotado (Etapa 7 do Bloco A, `docs/plano-mestre-10-10.md`) é `RESTRICTIVE` quando duas condições
precisam ser satisfeitas **simultaneamente** (ex.: AAL2 *e* papel elevado em `user_roles`) — policies
`PERMISSIVE` (o default) são combinadas por `OR`, então múltiplas policies `PERMISSIVE` de `SELECT` na
mesma tabela ampliam acesso em vez de restringir (ver a nota sobre policy morta em
`packaging_defects` em `docs/estado/rls-inventario.md` — um caso real desse efeito).

### Service role (bypass de RLS)

Edge Functions que precisam ignorar RLS (ex.: `external-db-bridge`, crons) usam a `service_role key` — ela
não passa pelas policies acima. Nunca expor essa chave ao client; todo uso fica atrás de Edge Function com
autenticação própria (ver `supabase/functions/_shared/auth.ts` e `supabase/functions/README.md`).

---

## 7. Gate de autenticação no frontend: `user?.id`, não `isLoading`

`useAuth()` (`src/features/auth`) expõe `user` e `isLoading` como sinais **diferentes**:
`isLoading` só vira `false` depois do round-trip assíncrono de `fetchUserData()` em `AuthProvider`
(busca `profile` + `user_roles`, até `USER_DATA_TIMEOUT_MS` = 6000ms) — `user` já fica disponível
bem antes disso, assim que `onAuthStateChange(INITIAL_SESSION)` restaura a sessão.

Um componente/provider que só precisa saber **se existe um usuário logado** (ex.: decidir se monta um
listener, habilita uma feature, chama um hook) deve gatear em `Boolean(user?.id)`. Gatear em
`!isLoading` também (`Boolean(user?.id) && !isLoading`) só é necessário quando o componente **consome
`role`/`profile`** — caso contrário, atrasa a montagem em segundos após um hard refresh sem necessidade,
e pode causar falha de teste E2E (timeout esperando algo que só apareceria depois do fetch de perfil).

Corrigido duas vezes nesta base (mesmo padrão, achado em auditorias separadas):
- `ProductDesignFeatureProvider` (`src/providers/AppProviders.tsx`) — gate do `CommandPaletteAdvanced`.
- `Observers()` (`src/providers/AppProviders.tsx`) — gate dos watchers `InAppNotificationWatcher`,
  `SmartAlertsWatcher`, `BIAlertsWatcher`.

Antes de adicionar um novo provider/observer gateado em auth, perguntar: "isso lê `role` ou `profile`?"
Se não, `Boolean(user?.id)` basta.
