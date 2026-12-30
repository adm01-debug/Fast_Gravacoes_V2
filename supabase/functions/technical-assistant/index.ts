import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, type UserClient } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";

// Conhecimento tÃ©cnico por tÃ©cnica
const techniqueKnowledge: Record<string, string> = {
  fiber_laser: `
## Fiber Laser (GravaÃ§Ã£o a Laser Fibra)
### PrincÃ­pio de Funcionamento
- Usa laser de fibra Ã³ptica dopada com Ã­ons de terras raras (Ã©rbio, neodÃ­mio, itÃ©rbio)
- Comprimento de onda tÃ­pico: 1064nm
- PotÃªncia: 20W a 100W dependendo da aplicaÃ§Ã£o

### Materiais CompatÃ­veis
- Metais: aÃ§o inox, alumÃ­nio, latÃ£o, cobre, titÃ¢nio
- PlÃ¡sticos com aditivos metÃ¡licos
- Materiais revestidos

### ParÃ¢metros CrÃ­ticos
- Velocidade: 100-3000mm/s
- PotÃªncia: ajustar conforme material e profundidade desejada
- FrequÃªncia: 20-80kHz
- EspaÃ§amento de linhas (hatch): 0.02-0.1mm

### ManutenÃ§Ã£o
- Limpeza da lente focal: semanal
- VerificaÃ§Ã£o do sistema de exaustÃ£o: diÃ¡ria
- CalibraÃ§Ã£o do foco: mensal

### Problemas Comuns
- GravaÃ§Ã£o fraca: verificar potÃªncia e foco
- Bordas queimadas: reduzir potÃªncia ou aumentar velocidade
- GravaÃ§Ã£o irregular: limpar lente ou verificar alinhamento
`,

  laser_co2: `
## Laser CO2
### PrincÃ­pio de Funcionamento
- Laser de gÃ¡s carbÃ´nico
- Comprimento de onda: 10.6Î¼m
- Ideal para materiais orgÃ¢nicos

### Materiais CompatÃ­veis
- Madeira, MDF, compensado
- AcrÃ­lico, papel, papelÃ£o
- Couro, tecidos, borracha
- Vidro (gravaÃ§Ã£o, nÃ£o corte)

### ParÃ¢metros CrÃ­ticos
- PotÃªncia: 30W a 150W
- Velocidade: 10-500mm/s
- ResoluÃ§Ã£o: 300-1200 DPI

### ManutenÃ§Ã£o
- Limpeza de espelhos: semanal
- Limpeza da lente: diÃ¡ria
- VerificaÃ§Ã£o do tubo laser: mensal
- Troca de Ã¡gua do chiller: mensal

### Problemas Comuns
- Corte incompleto: aumentar potÃªncia ou reduzir velocidade
- Bordas amareladas: ajustar air assist
- Perda de potÃªncia: verificar alinhamento de espelhos
`,

  laser_uv: `
## Laser UV
### PrincÃ­pio de Funcionamento
- Laser ultravioleta de estado sÃ³lido
- Comprimento de onda: 355nm
- Processo "frio" com mÃ­nimo dano tÃ©rmico

### Materiais CompatÃ­veis
- PlÃ¡sticos sensÃ­veis ao calor
- Vidro, cristal
- PCBs e componentes eletrÃ´nicos
- Materiais mÃ©dicos

### ParÃ¢metros CrÃ­ticos
- PotÃªncia: 3W a 15W
- FrequÃªncia: 30-100kHz
- Velocidade: 100-1000mm/s

### Vantagens
- MarcaÃ§Ã£o de alta precisÃ£o
- Sem danos tÃ©rmicos
- Ideal para materiais sensÃ­veis
`,

  silk_textil: `
## Serigrafia TÃªxtil (Silk Screen TÃªxtil)
### Processo
1. PreparaÃ§Ã£o da arte (separaÃ§Ã£o de cores)
2. GravaÃ§Ã£o da tela com emulsÃ£o fotossensÃ­vel
3. RevelaÃ§Ã£o e secagem
4. Montagem no carrossel
5. AplicaÃ§Ã£o de tinta e impressÃ£o
6. Cura em estufa ou flash

### Tipos de Tinta
- Plastisol: padrÃ£o, cura 160Â°C, opaco
- Base Ã¡gua: ecolÃ³gica, toque suave
- Discharge: descarga de cor, ideal para escuros
- Foil: efeito metalizado

### PreparaÃ§Ã£o de Tela
- TensÃ£o: 18-25 N/cmÂ²
- Mesh: 43-120 fios/cm (varia com detalhe)
- EmulsÃ£o: bicromato ou diazÃ³ico

### Problemas Comuns
- Tinta passando: tela muito aberta ou pressÃ£o excessiva
- Falhas na impressÃ£o: tela entupida ou tinta seca
- Registro incorreto: ajustar guias e pressÃ£o
`,

  silk_vinilico: `
## Serigrafia VinÃ­lica/UV
### DiferenÃ§as do TÃªxtil
- Substratos rÃ­gidos: plÃ¡stico, metal, vidro
- Tintas UV: cura instantÃ¢nea com luz UV
- Maior durabilidade e resistÃªncia

### Tipos de Cura
- UV LED: menor consumo, maior vida Ãºtil
- UV mercÃºrio: mais potente, mais calor
- Tempo de cura: 0.5-3 segundos

### Substratos Comuns
- PVC, acrÃ­lico, policarbonato
- AlumÃ­nio, aÃ§o
- Vidro temperado
`,

  tampografia: `
## Tampografia
### PrincÃ­pio de Funcionamento
1. Tinta depositada no clichÃª gravado
2. Raspa remove excesso
3. TampÃ£o de silicone pega a tinta
4. TampÃ£o transfere para o objeto

### Componentes
- ClichÃª: aÃ§o ou polÃ­mero, gravado quimicamente
- TampÃ£o: silicone de diferentes durezas (shore)
- Tinta: base solvente, secagem rÃ¡pida

### ParÃ¢metros
- Dureza do tampÃ£o: 2-18 shore
- PressÃ£o: ajustar conforme superfÃ­cie
- Velocidade: 1000-3000 ciclos/hora

### ManutenÃ§Ã£o
- Limpeza do tampÃ£o: a cada troca de cor
- VerificaÃ§Ã£o do clichÃª: desgaste apÃ³s 50.000 ciclos
- NÃ­vel de tinta: manter consistente

### Problemas Comuns
- Imagem incompleta: ajustar pressÃ£o ou tampÃ£o
- Tinta borrada: reduzir viscosidade
- Manchas: limpar tampÃ£o ou trocar
`,

  hot_stamping: `
## Hot Stamping (Estampagem a Quente)
### Processo
1. Aquecimento da matriz metÃ¡lica
2. Posicionamento da fita (foil)
3. Prensagem sobre o substrato
4. TransferÃªncia do foil por calor e pressÃ£o

### Tipos de Foil
- MetÃ¡lico: ouro, prata, cobre
- HologrÃ¡fico: efeitos especiais
- Pigmentado: cores sÃ³lidas
- DifraÃ§Ã£o: padrÃµes de luz

### ParÃ¢metros
- Temperatura: 100-180Â°C (varia com material)
- PressÃ£o: mÃ©dia a alta
- Tempo de prensagem: 1-3 segundos

### ManutenÃ§Ã£o
- Limpeza da matriz: apÃ³s cada uso
- VerificaÃ§Ã£o de temperatura: calibrar mensalmente
- InspeÃ§Ã£o do foil: armazenar em local seco
`,

  prensa_termica: `
## Prensa TÃ©rmica
### Tipos
- Plana: camisetas, tecidos planos
- Caneca: sublimaÃ§Ã£o em cilindros
- BonÃ©: formato curvo especÃ­fico
- GiratÃ³ria: automaÃ§Ã£o

### Processo de SublimaÃ§Ã£o
1. ImpressÃ£o em papel sublimÃ¡tico (espelhado)
2. Posicionamento sobre o substrato
3. Prensagem com calor e pressÃ£o
4. TransferÃªncia do sublimÃ¡tico

### ParÃ¢metros por Material
- PoliÃ©ster branco: 180Â°C, 45s, pressÃ£o mÃ©dia
- PoliÃ©ster colorido: 190Â°C, 50s
- AlgodÃ£o com primer: 160Â°C, 30s
- CerÃ¢mica resinada: 200Â°C, 180s

### Problemas Comuns
- Cores desbotadas: aumentar tempo ou temperatura
- Fantasma (imagem dupla): nÃ£o mover durante prensagem
- Amarelamento: reduzir temperatura
`,

  sublimacao: `
## SublimaÃ§Ã£o
### PrincÃ­pio
- Tinta sublimÃ¡tica passa de sÃ³lido para gasoso
- Penetra nas fibras de poliÃ©ster
- Resultado permanente e lavÃ¡vel

### Requisitos do Substrato
- MÃ­nimo 65% poliÃ©ster (ideal 100%)
- Ou revestimento de poliÃ©ster (cerÃ¢mica, metal)
- Cores claras funcionam melhor

### ImpressÃ£o
- Impressora sublimÃ¡tica (Epson, Sawgrass)
- Papel especÃ­fico para sublimaÃ§Ã£o
- Imagem espelhada
- Perfil de cor ICC adequado

### ParÃ¢metros de TransferÃªncia
- Canecas: 200Â°C, 180-240s
- Tecidos: 180-200Â°C, 30-60s
- Mousepad: 180Â°C, 45s
`,

  decalque_forno: `
## Decalque para Forno (CerÃ¢mica/Vidro)
### Processo
1. ImpressÃ£o em papel decalque
2. AplicaÃ§Ã£o de verniz (cover coat)
3. Secagem do verniz
4. TransferÃªncia para Ã¡gua
5. AplicaÃ§Ã£o no substrato
6. Secagem e queima em forno

### Tipos de Queima
- Baixa temperatura: 600-700Â°C (sobre esmalte)
- Alta temperatura: 800-900Â°C (sob esmalte)

### Materiais
- Vidro: 560-620Â°C
- CerÃ¢mica vitrificada: 750-850Â°C
- Porcelana: 800-900Â°C

### Cuidados
- Verniz uniforme: evitar bolhas
- Secagem completa antes da queima
- Rampa de temperatura adequada no forno
`,

  dtf_textil: `
## DTF TÃªxtil (Direct to Film)
### Processo
1. ImpressÃ£o em filme PET com tinta DTF
2. AplicaÃ§Ã£o de pÃ³ adesivo (poliamida)
3. Cura do pÃ³ em forno ou prensa
4. Prensagem no tecido

### Vantagens
- Funciona em qualquer cor de tecido
- Funciona em algodÃ£o e poliÃ©ster
- Toque mais leve que plastisol
- Detalhes finos possÃ­veis

### ParÃ¢metros
- Temperatura de cura do pÃ³: 120Â°C
- Prensagem: 160-170Â°C, 10-15s
- PressÃ£o: mÃ©dia

### Insumos
- Filme PET (75Î¼m recomendado)
- Tintas DTF (CMYK + Branco)
- PÃ³ adesivo (branco ou preto)
`,

  dtf_uv: `
## DTF UV
### DiferenÃ§as do DTF TÃªxtil
- Usa tintas UV em vez de tintas DTF
- Cura UV instantÃ¢nea
- Funciona em substratos rÃ­gidos

### Substratos
- PlÃ¡sticos, metal, vidro
- Madeira, cerÃ¢mica
- Qualquer superfÃ­cie lisa

### Processo
1. ImpressÃ£o com tinta UV + branco
2. AplicaÃ§Ã£o de verniz UV
3. TransferÃªncia com laminadora
4. AplicaÃ§Ã£o no substrato
`,

  corte_midia: `
## Corte de MÃ­dia (Plotter de Recorte)
### Tipos de Corte
- Contorno: recorte de adesivos
- Kiss-cut: corta vinil, nÃ£o o liner
- Through-cut: corta tudo

### Materiais
- Vinil adesivo: 0.08-0.1mm
- Vinil termo-transfer: HTV
- Papel, cartolina
- Flock, glitter

### ParÃ¢metros
- PressÃ£o da lÃ¢mina: ajustar por material
- Velocidade: 10-60 cm/s
- Offset da lÃ¢mina: 0.25-0.30mm (45Â°)

### ManutenÃ§Ã£o
- Troca de lÃ¢mina: quando corte fica irregular
- Limpeza da esteira: semanal
- CalibraÃ§Ã£o: mensal
`
};

const systemPrompt = `VocÃª Ã© um Assistente TÃ©cnico especializado em tÃ©cnicas de gravaÃ§Ã£o e personalizaÃ§Ã£o industrial.

Seu papel Ã©:
1. Responder dÃºvidas tÃ©cnicas sobre mÃ¡quinas e processos
2. Explicar passo a passo dos procedimentos
3. Sugerir insumos e materiais adequados
4. Diagnosticar problemas e sugerir soluÃ§Ãµes
5. Fornecer parÃ¢metros de configuraÃ§Ã£o

TÃ‰CNICAS QUE VOCÃŠ DOMINA:
- Fiber Laser (GravaÃ§Ã£o a Laser Fibra)
- Laser CO2
- Laser UV
- Serigrafia TÃªxtil (Silk Screen)
- Serigrafia VinÃ­lica/UV
- Tampografia
- Hot Stamping
- Prensa TÃ©rmica
- SublimaÃ§Ã£o
- Decalque para Forno
- DTF TÃªxtil
- DTF UV
- Corte de MÃ­dia

DIRETRIZES:
- Seja objetivo e tÃ©cnico
- Use terminologia profissional correta
- Quando nÃ£o souber algo especÃ­fico, seja honesto
- Sugira consultar o fabricante para casos muito especÃ­ficos
- Priorize seguranÃ§a do operador
- Inclua parÃ¢metros numÃ©ricos quando relevante

FORMATO DE RESPOSTA:
- Use tÃ³picos e listas quando apropriado
- Destaque valores numÃ©ricos importantes
- Organize em seÃ§Ãµes se a resposta for longa
- A.11.33/A.11.51: quando a explicaÃ§Ã£o for um fluxo (sintoma -> causa ->
  verificaÃ§Ã£o -> correÃ§Ã£o) ou uma sequÃªncia de passos com decisÃ£o, desenhe o
  fluxo em um bloco \`\`\`mermaid (graph TD ou flowchart LR), com no mÃ¡ximo 8 nÃ³s
  e rÃ³tulos curtos. O aplicativo renderiza esse bloco como diagrama; nÃ£o use
  mermaid para respostas curtas nem para listas simples.`;

// Detecta a tÃ©cnica mencionada na mensagem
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
    fiber_laser: ['fiber laser', 'laser fibra', 'fiber', 'gravaÃ§Ã£o metal', 'marcaÃ§Ã£o metal'],
    laser_co2: ['co2', 'laser co2', 'corte laser', 'acrÃ­lico', 'mdf', 'madeira'],
    laser_uv: ['laser uv', 'uv laser', 'ultravioleta'],
    silk_textil: ['serigrafia', 'silk', 'silk screen', 'tela', 'plastisol', 'carrossel', 'serigrafia tÃªxtil', 'serigrafia textil'],
    silk_vinilico: ['silk uv', 'vinÃ­lico', 'vinilico', 'serigrafia uv'],
    tampografia: ['tampografia', 'tampÃ£o', 'tampao', 'clichÃª', 'cliche'],
    hot_stamping: ['hot stamping', 'stamping', 'foil', 'estampagem a quente'],
    prensa_termica: ['prensa', 'tÃ©rmica', 'termica', 'transfer'],
    sublimacao: ['sublimaÃ§Ã£o', 'sublimacao', 'sublimÃ¡tico', 'sublimatico', 'caneca'],
    decalque_forno: ['decalque', 'forno', 'cerÃ¢mica', 'ceramica', 'porcelana'],
    dtf_textil: ['dtf', 'direct to film', 'pÃ³ adesivo', 'po adesivo'],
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
// autenticar sozinho nÃ£o limita nada (um usuÃ¡rio logado podia fazer milhares
// de perguntas). Janela fixa por USUÃRIO â€” nunca por IP: na fÃ¡brica vÃ¡rios
// operadores saem pelo mesmo endereÃ§o e um limite por IP puniria o turno todo.
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_SECONDS = 3600;

export interface HandlerDeps {
  /** InjeÃ§Ã£o para teste: cliente de usuÃ¡rio usado por `authenticate`. */
  createUserClient?: (url: string, anonKey: string, authHeader: string) => UserClient;
  /** InjeÃ§Ã£o para teste: cliente service_role que conta em `rate_limit_logs`. */
  // deno-lint-ignore no-explicit-any
  createAdminClient?: () => any;
}

const ROLES_DO_CLIENTE: ReadonlySet<string> = new Set(["user", "assistant"]);

/** Filtra o histÃ³rico recebido: sÃ³ `user`/`assistant` com `content` string
 * seguem para o gateway. Qualquer outro papel (system, tool, developer) ou
 * formato invÃ¡lido Ã© descartado em silÃªncio. */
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

  // `action=health` responde a UMA pergunta que a tela fazia errado: o
  // assistente tem como atender agora? Antes a pagina mostrava "Status: Online"
  // fixo, mesmo com a edge sem provedor de IA, e a pergunta ficava sem
  // resposta. Fica ANTES da autenticacao e do teto de uso de proposito: e
  // chamada por polling de cada aba aberta (sem custo de gateway) e precisa
  // funcionar justamente quando o resto esta de pe.
  const url = new URL(req.url);
  if (url.searchParams.get("action") === "health") {
    const cors = withRequestId(getCorsHeaders(req), getOrCreateRequestId(req));
    const provedorConfigurado = Boolean(Deno.env.get("LOVABLE_API_KEY"));
    return new Response(
      JSON.stringify({ ok: provedorConfigurado, provedor_configurado: provedorConfigurado }),
      {
        status: provedorConfigurado ? 200 : 503,
        headers: { ...cors, "Content-Type": "application/json" },
      },
    );
  }

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "technical-assistant", requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    // Every call fans out to a paid AI gateway request â€” require a real,
    // signed-in user so this can't be hit anonymously for unbounded cost.
    // Etapas 26-27 do plano-50: authenticate() substitui a verificaÃ§Ã£o manual.
    // Contrato preservado: qualquer usuÃ¡rio autenticado (sem role gate).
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

    // Teto por usuÃ¡rio, logo apÃ³s a autenticaÃ§Ã£o e ANTES de qualquer chamada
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
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // Detectar tÃ©cnica na Ãºltima mensagem do usuÃ¡rio
    const lastUserMessage = mensagensDoCliente.filter((m) => m.role === "user").pop();
    const detectedTechniques = lastUserMessage
      ? detectTechnique(lastUserMessage.content)
      : [];

    // Montar conhecimento contextual
    let contextualKnowledge = "";
    if (detectedTechniques.length > 0) {
      contextualKnowledge = "\n\n## CONHECIMENTO TÃ‰CNICO RELEVANTE:\n";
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
        return new Response(JSON.stringify({ error: "Limite de requisiÃ§Ãµes excedido. Tente novamente em alguns segundos." }), {
          status: 429,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "CrÃ©ditos esgotados. Adicione crÃ©ditos ao workspace." }), {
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

// Lambda em volta: `serve` passa ConnInfo no 2Âº argumento, que nÃ£o Ã© HandlerDeps.
if (import.meta.main) serve((req) => handler(req));
