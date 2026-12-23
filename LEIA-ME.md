# Teste de usabilidade · Agente Comercial da Cibele (PBI 7480)

Web app que simula o agente comercial da Cibele no WhatsApp. O participante abre um link no celular, faz 9 missões curtas, uma ação de cada vez, responde a nota de facilidade (SEQ) depois de cada uma e o SUS no fim. Tudo o que ele faz fica registrado sozinho.

Clientes, produtos, preços e pedidos são fictícios. O login da Microsoft e o do Salesforce aparecem como conexão automática (SSO), como num celular da empresa já conectado: nenhuma senha é pedida.

## Arquivos

| Arquivo | Para que serve |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | O app do teste |
| `config.js` | O único arquivo a editar: chave do PostHog e, se quiser, um endereço para receber o resultado |
| `resultados.html` | Junta os resultados de todos os participantes e calcula sucesso, tempo, SEQ, SUS e as frases digitadas |
| `assets/` | Avatar da Cibele e a biblioteca do PostHog (licença MIT, em `assets/vendor/POSTHOG-LICENSE`) |

## 1. Criar a conta gratuita no PostHog (5 minutos)

1. Crie uma conta em posthog.com. O plano gratuito cobre 1 milhão de eventos e 5 mil gravações de sessão por mês.
2. Crie um projeto chamado "Teste Cibele".
3. Copie a chave do projeto (começa com `phc_`) e a região (US ou EU).
4. Em `config.js`, preencha `POSTHOG_KEY` (já preenchida com a chave do projeto "Teste Cibele") e, se a conta for na Europa, troque `POSTHOG_HOST` para `https://eu.i.posthog.com`.
5. No PostHog, ligue a gravação de sessão: Settings > Session replay > Record user sessions.

Sem a chave do PostHog, o app funciona, mas os resultados ficam só no celular de cada participante. Com a chave, nada precisa ser baixado: tudo vai para o PostHog.

## 2. Publicar o link (GitHub Pages, gratuito)

1. Crie um repositório no GitHub, por exemplo `teste-cibele`. Pode ser privado se a conta tiver GitHub Pro ou for de organização; no plano gratuito, o repositório precisa ser público.
2. Envie todos os arquivos desta pasta para o repositório (Add file > Upload files).
3. Em Settings > Pages, escolha "Deploy from a branch", branch `main`, pasta `/ (root)`.
4. Em um ou dois minutos, o link fica pronto: `https://<seu-usuario>.github.io/teste-cibele/`.

Funciona também no Cloudflare Pages ou no Netlify: é só arrastar a pasta.

## 3. Mandar o link para cada participante

Use o código do participante no fim do link, para ele não precisar digitar:

- S1: `https://<seu-usuario>.github.io/teste-cibele/?p=S1`
- S2: `...?p=S2`
- S3: `...?p=S3`
- G1: `...?p=G1`
- C5: `...?p=C5`

O participante só toca no link. Nada é instalado. Se quiser, ele pode usar "Adicionar à tela inicial" para abrir em tela cheia.

## 4. Ver os resultados

**No PostHog:**

- Activity mostra cada evento: `tarefa_inicio`, `mensagem` (com o texto digitado), `botao`, `tela`, `toque_fora`, `tarefa_fim`, `seq`, `sus`, `resultado_final`.
- Session replay mostra a gravação de cada sessão.

**Na página `resultados.html`** (ninguém precisa baixar nada no celular):

- O app manda ao PostHog o evento `resultado_parcial` ao fim de cada missão e o `resultado_final` quando a pessoa envia as respostas. Assim, mesmo quem fecha a página no meio deixa o que já fez.
- No PostHog, em Activity › Events, filtre os eventos `resultado_final` e `resultado_parcial` no período do teste e exporte em CSV.
- Arraste o CSV para `resultados.html`. A página fica com o resultado mais completo de cada participante e mostra:
  - sucesso por missão, com a meta de 4 de 5;
  - tempo mediano, SEQ, toques fora do lugar e desistências;
  - SUS por pessoa e médio;
  - a resposta de compreensão da M4;
  - todas as frases digitadas, por missão;
  - as respostas abertas.
- O botão "Baixar CSV por missão" gera a planilha para a síntese.

## As 9 missões e o que conta como sucesso

Cada missão pede uma única ação. Tudo acontece numa barra fixa no topo da tela, sem janelas por cima da conversa: a barra apresenta a missão com o botão "Começar missão", mostra o texto da missão o tempo todo (com "Não consegui" para pular), avisa quando a missão foi concluída e só segue quando a pessoa toca em "Continuar". Depois, na própria barra, vêm a pergunta de compreensão (só na M4) e a nota de facilidade de 1 a 7. Fora de uma missão ativa, a conversa pode ser lida e rolada, mas não recebe ações.

| Missão | Texto mostrado | Sucesso quando |
| --- | --- | --- |
| M1 Primeiro acesso | Comece a usar a Cibele aqui no WhatsApp. | Entra com a conta (conexão automática) e recebe a apresentação da Cibele |
| M2 Carteira | Descubra quanto a Fazenda Boa Esperança, de Rio Verde (GO), ainda tem a faturar. | Vê a carteira da fazenda de Rio Verde, passando pelo login do Salesforce e pela escolha entre as duas fazendas |
| M3 Boleto | Consiga o PDF da 2ª via do boleto do pedido 4521. | Recebe o PDF, depois de tocar em Gerar |
| M4 Boleto de outro cliente | Peça a 2ª via do boleto do pedido 4588, da Agro Serra Azul. | Recebe a resposta do título cedido; depois responde uma pergunta de compreensão |
| M5 Nota fiscal | Peça a nota fiscal do pedido 4522, da Fazenda Boa Esperança. | Recebe a resposta de nota não faturada |
| M6 Aviso de preço | A Cibele vai te mandar um aviso. Abra o arquivo com a lista de preço completa. | Abre o arquivo da planilha, que chega como anexo depois da mensagem com o que mudou |
| M7 Criar lembrete | Peça para a Cibele te lembrar amanhã, às 10h, de mandar o preço da ureia para a Fazenda Boa Esperança. | O lembrete é agendado |
| M8 Mudar o lembrete | Mude o horário desse lembrete para as 15h. | O horário é alterado |
| M9 Cancelar o lembrete | Cancele esse lembrete. | O lembrete é cancelado |

Se o participante pular a M7, a Cibele já mostra o lembrete agendado no começo da M8, para que as missões 8 e 9 possam ser feitas mesmo assim. Nos dados, as missões aparecem como T1 a T9.

## Como a Cibele entende as mensagens

As respostas são roteirizadas. A Cibele reconhece palavras-chave como carteira, faturar, boleto, 2ª via, nota, lembrete, nomes dos clientes e das cidades, os números de pedido e expressões de dia e horário. O que ela não reconhece recebe a resposta "Não entendi…". Essas mensagens são contadas e aparecem na página de resultados, porque mostram jeitos de pedir que o agente real precisa entender.

Os dados do teste são fictícios, inventados só para dar contexto às tarefas:

| Cliente | Pedido | Produto | Volume | Valor | Situação |
| --- | --- | --- | --- | --- | --- |
| Fazenda Boa Esperança · Rio Verde (GO) | 4521 | Ureia | 120 t | R$ 384.000,00 | Faturado, vence 15/01 |
| Fazenda Boa Esperança · Rio Verde (GO) | 4522 | MAP 11-52 | 80 t | R$ 296.000,00 | A faturar |
| Fazenda Boa Esperança · Rio Verde (GO) | 4530 | KCl | 60 t | R$ 132.000,00 | Faturado, vence 30/01 |
| Fazenda Boa Esperança · Sorriso (MT) | 4610 | NPK 04-14-08 | 200 t | R$ 520.000,00 | A faturar |
| Fazenda Boa Esperança · Sorriso (MT) | 4615 | Ureia | 90 t | R$ 288.000,00 | Faturado, vence 22/01 |
| Agro Serra Azul · Jataí (GO) | 4588 | MAP 11-52 | 50 t | R$ 185.000,00 | Faturado, título cedido |

Lista de preço (US$/t, anterior → atual): Ureia 520 → 535; MAP 11-52 690 → 702; KCl 365 → 358; NPK 04-14-08 410 → 410; Superfosfato simples 295 → 295. As datas da lista são a de hoje e a de 7 dias atrás. A mensagem do aviso traz só os produtos que mudaram, cada um com preço anterior, atual, diferença em US$ e variação em %. Logo depois, o arquivo da lista completa chega numa mensagem própria, como anexo do WhatsApp (ícone de planilha, nome, tamanho e botão de baixar). Ao abrir, aparece com cara de planilha, com os que mudaram destacados.
