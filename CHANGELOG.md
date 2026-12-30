# Changelog do produto

O que mudou para quem usa o sistema. Montado em 2026-12-25 a partir dos commits `feat` da `main`; o
número é o do PR. "Entrou na `main`" não prova que está no ar: banco e Edge Functions só sobem pelo
`deploy.yml` com a CI verde. Correções (`fix`) e trabalho interno ficam no histórico do git. O que veio
antes de 28/11/2026 não está listado.

## 20 a 25 de dezembro de 2026

- A aba aberta passa a ficar no endereço da página em 10 telas (#1225).
- Dicas contextuais no kanban, no novo job e no quiosque (#1220).
- Detalhe da ordem de serviço com anterior/próximo (#1160); cadastro em etapas (#984).
- Indicador do gesto de voltar mostra o destino (#1161); o Voltar respeita a origem da busca (#1085).
- Criação de lote com validação dos campos (#1178).
- Agenda, botões e títulos mais claros para leitor de tela (#1073, #1146, #1105).
- Porta somente-leitura de indicadores para o painel 360 (#1189) e kit de eventos entre sistemas (#1191).

## 13 a 19 de dezembro de 2026

- Primeira peça com aprovação e portão do lote (#815).
- Avisos ao colaborador e a grupos pelo WhatsApp do Zapp (#809, #810).
- Convite de usuário por e-mail (#741).
- Redefinição de MFA por outro administrador, para quem perdeu o celular (#950).
- Manutenção: checklist de qualidade gravado (#835), registro autônomo corrigível (#940), modelos de
  checklist cadastrados pela tela (#914), abrir execução por link (#781).
- Assistente: avaliação da resposta gravada (#888), link para a máquina citada (#826), comparação com a
  faixa da ficha técnica (#832).
- Fotos comprimidas e enviadas em paralelo (#886); referência visual da ficha técnica como imagem (#830).
- Relatórios compartilháveis com a equipe (#916); aviso de backup diário incompleto (#938).
- Rascunho automático em embarque, lote e estoque e aviso ao sair sem salvar (#880, #881, #882).
- Busca global no celular (#944); busca e criação de ordem por voz (#792).
- Fila de pendências paginada no servidor (#751).

## 6 a 12 de dezembro de 2026

- Manutenção: checklist autônomo (#663), execução aprovada congelada (#619), histórico de alterações
  (#558), avisos ligáveis pela tela (#715), aviso a coordenadores e gerentes (#620).
- Fichas técnicas: cadastro de material e categoria (#557), versões com comparação e restauração (#546).
- Telas para parâmetros de negócio (#549) e OS arquivadas (#544).
- Kanban passa a barrar acima da capacidade (#665).
- Dashboard volta a mostrar energia, manutenção e qualidade (#709); filtro de operador no histórico
  (#706); simulador de OEE com cálculo real (#720).
- Custo da ordem considera a técnica da atividade (#714).
- Preferências de notificação por categoria passam a valer (#600).

## 28 de novembro a 5 de dezembro de 2026

- Estoque: cadastrar e editar itens e materiais (#458).
- Manutenção: editar e desativar agendamentos.
- Importação CSV auditada e histórico de capacidade do processo (#459).
- Chaves da API para ERP, com documentação na tela (#431).
- Etiqueta por lote, meta do painel executivo salva e preferência de atualização automática.
- Backup diário com teste de restauração (#416).
- Telas de operação mostram erro quando a carga falha (#397).
- Toda troca de status de OS passa pela validação de transição (#348).
