import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, type UserClient } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";

// Conhecimento técnico por técnica
const techniqueKnowledge: Record<string, string> = {
  fiber_laser: `
## Fiber Laser (Gravação a Laser Fibra)
### Princípio de Funcionamento
- Usa laser de fibra óptica dopada com íons de terras raras (érbio, neodímio, itérbio)
- Comprimento de onda típico: 1064nm
- Potência: 20W a 100W dependendo da aplicação

### Materiais Compatíveis
- Metais: aço inox, alumínio, latão, cobre, titânio
- Plásticos com aditivos metálicos
- Materiais revestidos

### Parâmetros Críticos
- Velocidade: 100-3000mm/s
- Potência: ajustar conforme material e profundidade desejada
- Frequência: 20-80kHz
- Espaçamento de linhas (hatch): 0.02-0.1mm

### Manutenção
- Limpeza da lente focal: semanal
- Verificação do sistema de exaustão: diária
- Calibração do foco: mensal

### Problemas Comuns
- Gravação fraca: verificar potência e foco
- Bordas queimadas: reduzir potência ou aumentar velocidade
- Gravação irregular: limpar lente ou verificar alinhamento
`,

  laser_co2: `
## Laser CO2
### Princípio de Funcionamento
- Laser de gás carbônico
- Comprimento de onda: 10.6μm
- Ideal para materiais orgânicos

### Materiais Compatíveis
- Madeira, MDF, compensado
- Acrílico, papel, papelão
- Couro, tecidos, borracha
- Vidro (gravação, não corte)

### Parâmetros Críticos
- Potência: 30W a 150W
- Velocidade: 10-500mm/s
- Resolução: 300-1200 DPI

### Manutenção
- Limpeza de espelhos: semanal
- Limpeza da lente: diária
- Verificação do tubo laser: mensal
- Troca de água do chiller: mensal

### Problemas Comuns
- Corte incompleto: aumentar potência ou reduzir velocidade
- Bordas amareladas: ajustar air assist
- Perda de potência: verificar alinhamento de espelhos
`,

  laser_uv: `
## Laser UV
### Princípio de Funcionamento
- Laser ultravioleta de estado sólido
- Comprimento de onda: 355nm
- Processo "frio" com mínimo dano térmico

### Materiais Compatíveis
- Plásticos sensíveis ao calor
- Vidro, cristal
- PCBs e componentes eletrônicos
- Materiais médicos

### Parâmetros Críticos
- Potência: 3W a 15W
- Frequência: 30-100kHz
- Velocidade: 100-1000mm/s

### Vantagens
- Marcação de alta precisão
- Sem danos térmicos
- Ideal para materiais sensíveis
`,

  silk_textil: `
## Serigrafia Têxtil (Silk Screen Têxtil)
### Processo
1. Preparação da arte (separação de cores)
2. Gravação da tela com emulsão fotossensível
3. Revelação e secagem
4. Montagem no carrossel
5. Aplicação de tinta e impressão
6. Cura em estufa ou flash

### Tipos de Tinta
- Plastisol: padrão, cura 160°C, opaco
- Base água: ecológica, toque suave
- Discharge: descarga de cor, ideal para escuros
- Foil: efeito metalizado

### Preparação de Tela
- Tensão: 18-25 N/cm²
- Mesh: 43-120 fios/cm (varia com detalhe)
- Emulsão: bicromato ou diazóico

### Problemas Comuns
- Tinta passando: tela muito aberta ou pressão excessiva
- Falhas na impressão: tela entupida ou tinta seca
- Registro incorreto: ajustar guias e pressão
`,

  silk_vinilico: `
## Serigrafia Vinílica/UV
### Diferenças do Têxtil
- Substratos rígidos: plástico, metal, vidro
- Tintas UV: cura instantânea com luz UV
- Maior durabilidade e resistência

### Tipos de Cura
- UV LED: menor consumo, maior vida útil
- UV mercúrio: mais potente, mais calor
- Tempo de cura: 0.5-3 segundos

### Substratos Comuns
- PVC, acrílico, policarbonato
- Alumínio, aço
- Vidro temperado
`,

  tampografia: `
## Tampografia
### Princípio de Funcionamento
1. Tinta depositada no clichê gravado
2. Raspa remove excesso
3. Tampão de silicone pega a tinta
4. Tampão transfere para o objeto

### Componentes
- Clichê: aço ou polímero, gravado quimicamente
- Tampão: silicone de diferentes durezas (shore)
- Tinta: base solvente, secagem rápida

### Parâmetros
- Dureza do tampão: 2-18 shore
- Pressão: ajustar conforme superfície
- Velocidade: 1000-3000 ciclos/hora

### Manutenção
- Limpeza do tampão: a cada troca de cor
- Verificação do clichê: desgaste após 50.000 ciclos
- Nível de tinta: manter consistente

### Problemas Comuns
- Imagem incompleta: ajustar pressão ou tampão
- Tinta borrada: reduzir viscosidade
- Manchas: limpar tampão ou trocar
`,

  hot_stamping: `
## Hot Stamping (Estampagem a Quente)
### Processo
1. Aquecimento da matriz metálica
2. Posicionamento da fita (foil)
3. Prensagem sobre o substrato
4. Transferência do foil por calor e pressão

### Tipos de Foil
- Metálico: ouro, prata, cobre
- Holográfico: efeitos especiais
- Pigmentado: cores sólidas
- Difração: padrões de luz

### Parâmetros
- Temperatura: 100-180°C (varia com material)
- Pressão: média a alta
- Tempo de prensagem: 1-3 segundos

### Manutenção
- Limpeza da matriz: após cada uso
- Verificação de temperatura: calibrar mensalmente
- Inspeção do foil: armazenar em local seco
`,

  prensa_termica: `
## Prensa Térmica
### Tipos
- Plana: camisetas, tecidos planos
- Caneca: sublimação em cilindros
- Boné: formato curvo específico
- Giratória: automação

### Processo de Sublimação
1. Impressão em papel sublimático (espelhado)
2. Posicionamento sobre o substrato
3. Prensagem com calor e pressão
4. Transferência do sublimático

### Parâmetros por Material
- Poliéster branco: 180°C, 45s, pressão média
- Poliéster colorido: 190°C, 50s
- Algodão com primer: 160°C, 30s
- Cerâmica resinada: 200°C, 180s

### Problemas Comuns
- Cores desbotadas: aumentar tempo ou temperatura
- Fantasma (imagem dupla): não mover durante prensagem
- Amarelamento: reduzir temperatura
`,

  sublimacao: `
## Sublimação
### Princípio
- Tinta sublimática passa de sólido para gasoso
- Penetra nas fibras de poliéster
- Resultado permanente e lavável

### Requisitos do Substrato
- Mínimo 65% poliéster (ideal 100%)
- Ou revestimento de poliéster (cerâmica, metal)
- Cores claras funcionam melhor

### Impressão
- Impressora sublimática (Epson, Sawgrass)
- Papel específico para sublimação
- Imagem espelhada
- Perfil de cor ICC adequado

### Parâmetros de Transferência
- Canecas: 200°C, 180-240s
- Tecidos: 180-200°C, 30-60s
- Mousepad: 180°C, 45s
`,

  decalque_forno: `
## Decalque para Forno (Cerâmica/Vidro)
### Processo
1. Impressão em papel decalque
2. Aplicação de verniz (cover coat)
3. Secagem do verniz
4. Transferência para água
5. Aplicação no substrato
6. Secagem e queima em forno

### Tipos de Queima
- Baixa temperatura: 600-700°C (sobre esmalte)
- Alta temperatura: 800-900°C (sob esmalte)

### Materiais
- Vidro: 560-620°C
- Cerâmica vitrificada: 750-850°C
- Porcelana: 800-900°C

### Cuidados
- Verniz uniforme: evitar bolhas
- Secagem completa antes da queima
- Rampa de temperatura adequada no forno
`,

  dtf_textil: `
## DTF Têxtil (Direct to Film)
### Processo
1. Impressão em filme PET com tinta DTF
2. Aplicação de pó adesivo (poliamida)
3. Cura do pó em forno ou prensa
4. Prensagem no tecido

### Vantagens
- Funciona em qualquer cor de tecido
- Funciona em algodão e poliéster
- Toque mais leve que plastisol
- Detalhes finos possíveis

### Parâmetros
- Temperatura de cura do pó: 120°C
- Prensagem: 160-170°C, 10-15s
- Pressão: média

### Insumos
- Filme PET (75μm recomendado)
- Tintas DTF (CMYK + Branco)
- Pó adesivo (branco ou preto)
`,

  dtf_uv: `
## DTF UV
### Diferenças do DTF Têxtil
- Usa tintas UV em vez de tintas DTF
- Cura UV instantânea
- Funciona em substratos rígidos

### Substratos
- Plásticos, metal, vidro
- Madeira, cerâmica
- Qualquer superfície lisa

### Processo
1. Impressão com tinta UV + branco
2. Aplicação de verniz UV
3. Transferência com laminadora
4. Aplicação no substrato
`,

  corte_midia: `
## Corte de Mídia (Plotter de Recorte)
### Tipos de Corte
- Contorno: recorte de adesivos
- Kiss-cut: corta vinil, não o liner
- Through-cut: corta tudo

### Materiais
- Vinil adesivo: 0.08-0.1mm
- Vinil termo-transfer: HTV
- Papel, cartolina
- Flock, glitter

### Parâmetros
- Pressão da lâmina: ajustar por material
- Velocidade: 10-60 cm/s
- Offset da lâmina: 0.25-0.30mm (45°)

### Manutenção
- Troca de lâmina: quando corte fica irregular
- Limpeza da esteira: semanal
- Calibração: mensal
`
};

const systemPrompt = `Você é um Assistente Técnico especializado em técnicas de gravação e personalização industrial.

Seu papel é:
1. Responder dúvidas técnicas sobre máquinas e processos
2. Explicar passo a passo dos procedimentos
3. Sugerir insumos e materiais adequados
4. Diagnosticar problemas e sugerir soluções
5. Fornecer parâmetros de configuração

TÉCNICAS QUE VOCÊ DOMINA:
- Fiber Laser (Gravação a Laser Fibra)
- Laser CO2
- Laser UV
- Serigrafia Têxtil (Silk Screen)
- Serigrafia Vinílica/UV
- Tampografia
- Hot Stamping
- Prensa Térmica
- Sublimação
- Decalque para Forno
- DTF Têxtil
- DTF UV
- Corte de Mídia

DIRETRIZES:
- Seja objetivo e técnico
- Use terminologia profissional correta
- Quando não souber algo específico, seja honesto
- Sugira consultar o fabricante para casos muito específicos
- Priorize segurança do operador
- Inclua parâmetros numéricos quando relevante

FORMATO DE RESPOSTA:
- Use tópicos e listas quando apropriado
- Destaque valores numéricos importantes
- Organize em seções se a resposta for longa
- A.11.33/A.11.51: quando a explicação for um fluxo (sintoma -> causa ->
  verificação -> correção) ou uma sequência de passos com decisão, desenhe o
  fluxo em um bloco \`\`\`mermaid (graph TD ou flowchart LR), com no máximo 8 nós
  e rótulos curtos. O aplicativo renderiza esse bloco como diagrama; não use
  mermaid para respostas curtas nem para listas simples.`;

// Detecta a técnica mencionada na mensagem
// A.11.31: o chat tem um toggle "Diagnostic Mode" que no front so trocava
// className. Com `modo: 'diagnostico'` a resposta passa a seguir um roteiro de
// diagnostico (sintoma -> causa provavel -> verificacao -> correcao) em vez da
// resposta tecnica generica.
const MODO_DIAGNOSTICO = `

MODO DIAGNOSTICO ATIVO. O operador esta procurando a causa de um problema.
Responda SEMPRE nesta ordem, em secoes curtas:
1. SINTOMA - repita o que foi relatado em uma frase.
2. CAUSAS PROVAVEIS - liste de 2 a 4, da mais para a menos provavel, com o porque.
3. COMO VERIFICAR - o teste ou a leitura de parametro que confirma ou elimina cada causa.
4. CORRECAO - o ajuste recomendado, com parametro e unidade.
5. SE PERSISTIR - quando parar de tentar e chamar a manutencao.
Nao invente medicao: se faltar dado, peca o valor exato antes de concluir.`;

function detectTechnique(message: string): string[] {
  const techniques: string[] = [];
  const lowerMessage = message.toLowerCase();

  const keywords: Record<string, string[]> = {
    fiber_laser: ['fiber laser', 'laser fibra', 'fiber', 'gravação metal', 'marcação metal'],
    laser_co2: ['co2', 'laser co2', 'corte laser', 'acrílico', 'mdf', 'madeira'],
    laser_uv: ['laser uv', 'uv laser', 'ultravioleta'],
    silk_textil: ['serigrafia', 'silk', 'silk screen', 'tela', 'plastisol', 'carrossel', 'serigrafia têxtil', 'serigrafia textil'],
    silk_vinilico: ['silk uv', 'vinílico', 'vinilico', 'serigrafia uv'],
    tampografia: ['tampografia', 'tampão', 'tampao', 'clichê', 'cliche'],
    hot_stamping: ['hot stamping', 'stamping', 'foil', 'estampagem a quente'],
    prensa_termica: ['prensa', 'térmica', 'termica', 'transfer'],
    sublimacao: ['sublimação', 'sublimacao', 'sublimático', 'sublimatico', 'caneca'],
    decalque_forno: ['decalque', 'forno', 'cerâmica', 'ceramica', 'porcelana'],
    dtf_textil: ['dtf', 'direct to film', 'pó adesivo', 'po adesivo'],
    dtf_uv: ['dtf uv'],
    corte_midia: ['plotter', 'recorte', 'corte', 'vinil', 'adesivo']
  };

  for (const [technique, keywordList] of Object.entries(keywords)) {
    for (const keyword of keywordList) {
      if (lowerMessage.includes(keyword)) {
        if (!techniques.includes(technique)) {
          techniques.push(technique);
        }
        break;
      }
    }
  }

  return techniques;
}

const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 8000;
const MAX_CUSTOM_KNOWLEDGE_CHARS = 20000;

// Teto de custo: cada pergunta vira uma chamada paga ao gateway de IA, e
// autenticar sozinho não limita nada (um usuário logado podia fazer milhares
// de perguntas). Janela fixa por USUÁRIO — nunca por IP: na fábrica vários
// operadores saem pelo mesmo endereço e um limite por IP puniria o turno todo.
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_SECONDS = 3600;

export interface HandlerDeps {
  /** Injeção para teste: cliente de usuário usado por `authenticate`. */
  createUserClient?: (url: string, anonKey: string, authHeader: string) => UserClient;
  /** Injeção para teste: cliente service_role que conta em `rate_limit_logs`. */
  // deno-lint-ignore no-explicit-any
  createAdminClient?: () => any;
}

const ROLES_DO_CLIENTE: ReadonlySet<string> = new Set(["user", "assistant"]);

/** Filtra o histórico recebido: só `user`/`assistant` com `content` string
 * seguem para o gateway. Qualquer outro papel (system, tool, developer) ou
 * formato inválido é descartado em silêncio. */
export function normalizarMensagens(
  messages: unknown[],
): { role: "user" | "assistant"; content: string }[] {
  const saida: { role: "user" | "assistant"; content: string }[] = [];
  for (const bruta of messages) {
    if (!bruta || typeof bruta !== "object") continue;
    const { role, content } = bruta as { role?: unknown; content?: unknown };
    if (typeof role !== "string" || !ROLES_DO_CLIENTE.has(role)) continue;
    if (typeof content !== "string") continue;
    saida.push({ role: role as "user" | "assistant", content });
  }
  return saida;
}

export const handler = async (req: Request, deps: HandlerDeps = {}): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "technical-assistant", requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    // Every call fans out to a paid AI gateway request — require a real,
    // signed-in user so this can't be hit anonymously for unbounded cost.
    // Etapas 26-27 do plano-50: authenticate() substitui a verificação manual.
    // Contrato preservado: qualquer usuário autenticado (sem role gate).
    const auth = await authenticate(req, {
      supabaseUrl: Deno.env.get("SUPABASE_URL")!,
      supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
      requestId,
      corsHeaders: cors,
    }, { createUserClient: deps.createUserClient });
    if (!auth.ok) {
      log.warn("auth.rejected");
      return auth.response;
    }

<<<<<<< HEAD
    // A.11.47: a tela pergunta se há provedor de IA, sem chamada paga e antes
    // do teto (não consome pergunta). Sempre 200: um 5xx abriria o disjuntor
    // do cliente e bloquearia as perguntas.
    if (new URL(req.url).searchParams.get("action") === "health") {
      const provedorConfigurado = Boolean(Deno.env.get("LOVABLE_API_KEY"));
      return new Response(
        JSON.stringify({ ok: provedorConfigurado, provedor_configurado: provedorConfigurado }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
=======
    // A.11.47/A.11.48: a tela mostrava "Sincronizado com SPC" so porque a rede
    // do navegador respondia — a funcao podia estar sem provedor de IA e toda
    // pergunta falhava em silencio. Este endpoint responde o estado real da
    // funcao sem gastar chamada paga (nao toca o gateway).
    if (new URL(req.url).searchParams.get("action") === "health") {
      const provedorConfigurado = Boolean(Deno.env.get("LOVABLE_API_KEY"));
      return new Response(
        JSON.stringify({
          ok: provedorConfigurado,
          provedor: "lovable-ai",
          provedor_configurado: provedorConfigurado,
          checked_at: new Date().toISOString(),
        }),
        {
          status: provedorConfigurado ? 200 : 503,
          headers: { ...cors, "Content-Type": "application/json" },
        }
>>>>>>> origin/main
      );
    }

    // Teto por usuário, logo após a autenticação e ANTES de qualquer chamada
    // paga: 30 perguntas/hora por pessoa.
    const supabaseAdmin = deps.createAdminClient
      ? deps.createAdminClient()
      : createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      );
    const rateLimited = await checkRateLimit(supabaseAdmin, {
      endpoint: "technical-assistant",
      identity: { userId: auth.ctx.userId, email: auth.ctx.email },
      max: RATE_LIMIT_MAX,
      windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
      corsHeaders: cors,
      requestId,
    });
    if (rateLimited) {
      log.warn("rate_limited", { userId: auth.ctx.userId });
      return rateLimited;
    }

    const body = await req.json().catch(() => null);
    const { messages, customKnowledge, modo } = body ?? {};

    // Validate the request body up front so malformed input returns 400, not 500.
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "'messages' must be a non-empty array" }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }
    if (messages.length > MAX_MESSAGES) {
      return new Response(
        JSON.stringify({ error: `'messages' must contain at most ${MAX_MESSAGES} entries` }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }
    const oversizedMessage = messages.some(
      (m: any) => typeof m?.content === "string" && m.content.length > MAX_MESSAGE_CHARS
    );
    if (oversizedMessage) {
      return new Response(
        JSON.stringify({ error: `Each message must be at most ${MAX_MESSAGE_CHARS} characters` }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }
    if (typeof customKnowledge === "string" && customKnowledge.length > MAX_CUSTOM_KNOWLEDGE_CHARS) {
      return new Response(
        JSON.stringify({ error: `'customKnowledge' must be at most ${MAX_CUSTOM_KNOWLEDGE_CHARS} characters` }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    // O cliente fala como user/assistant e nada mais: um `role: "system"` no
    // corpo entra DEPOIS do prompt do sistema e passa a mandar no modelo, e um
    // `role: "tool"` injeta resultado de ferramenta que nunca rodou.
    const mensagensDoCliente = normalizarMensagens(messages);
    if (!mensagensDoCliente.some((m) => m.role === "user")) {
      return new Response(
        JSON.stringify({ error: "'messages' must contain at least one user message" }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

    if (!LOVABLE_API_KEY) {
      // A.11.47: 500 com texto tecnico virava "Erro no processamento" na tela.
      // 503 nomeia a causa para o usuario e para o health check da UI.
      log.error("provider.not_configured");
      return new Response(
        JSON.stringify({
          error: "O assistente esta sem provedor de IA configurado. Avise o administrador.",
          codigo: "PROVEDOR_NAO_CONFIGURADO",
        }),
        { status: 503, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    // Detectar técnica na última mensagem do usuário
    const lastUserMessage = mensagensDoCliente.filter((m) => m.role === "user").pop();
    const detectedTechniques = lastUserMessage
      ? detectTechnique(lastUserMessage.content)
      : [];

    // Montar conhecimento contextual
    let contextualKnowledge = "";
    if (detectedTechniques.length > 0) {
      contextualKnowledge = "\n\n## CONHECIMENTO TÉCNICO RELEVANTE:\n";
      for (const technique of detectedTechniques) {
        if (techniqueKnowledge[technique]) {
          contextualKnowledge += techniqueKnowledge[technique];
        }
      }
    }

    // Adicionar conhecimento customizado se fornecido
    if (customKnowledge) {
      contextualKnowledge += "\n\n## CONHECIMENTO ADICIONAL:\n" + customKnowledge;
    }

    if (modo === "diagnostico") {
      contextualKnowledge += MODO_DIAGNOSTICO;
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(25_000),
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: systemPrompt + contextualKnowledge
          },
          ...mensagensDoCliente,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns segundos." }), {
          status: 429,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos esgotados. Adicione créditos ao workspace." }), {
          status: 402,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "Erro no gateway de IA" }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...cors, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("technical-assistant error:", e instanceof Error ? e.message : String(e));
    return new Response(JSON.stringify({ error: "Erro interno do servidor" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
};

// Lambda em volta: `serve` passa ConnInfo no 2º argumento, que não é HandlerDeps.
if (import.meta.main) serve((req) => handler(req));
