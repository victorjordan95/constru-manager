# Cantrus
## Manual de identidade visual · v1.0 · 12/10/2026

**Promessa:** você sabe quanto cada obra vai deixar no caixa enquanto ela sobe, não depois da entrega.

**Headline de marca:** Pare de perder dinheiro no ~~achismo~~.

**Fonte da verdade usada:** `PRODUCT.md`, `DESIGN.md`, `brand.css`, `tokens.scss`, `ui.css`, `cantrus-simbolo.svg`, o design system de 11 páginas e todas as telas de landing, acesso, app, portal e orçamento público anexadas.

---

## 1. Conceito da marca

### A obra sobe. O caixa acompanha.

Cantrus transforma o trabalho invisível da gestão — orçamento, etapas, custos previstos e realizados, recebimentos e margem — em blocos que podem ser vistos enquanto a obra acontece. O símbolo é um canto de parede: a parte sólida é o que já foi feito; os blocos pontilhados são o próximo avanço. A marca termina com o achismo porque troca improviso por leitura contínua do dinheiro.

Essa ideia é fiel ao produto real: o portal mostra o progresso para o cliente; o app mostra o previsto contra o realizado; o financeiro transforma cada lançamento em uma decisão antes do fim da obra.

### Os dois registros

| Registro | Onde aparece | Comportamento visual |
|---|---|---|
| Marca | landing, login, cadastro, portal, orçamento público | tijolo como superfície, juntas de alvenaria, Archivo condensada, ritmo amplo e mensagem única por dobra |
| Produto | painel, orçamentos, obras, financeiro, administração | concreto e papel, navy apenas para ação/seleção/foco, tijolo como sinal de marca e progresso |

Regra-mãe: **o tijolo conta a história; o navy diz onde clicar.**

---

## 2. Símbolo e logotipo

### Avaliação do símbolo atual

O “L” é forte, proprietário e reconhecível: pode ser canto de parede, esquadro e começo de uma planta. Os cinco blocos menores comunicam continuação sem desenhar uma casa literal. A estrutura deve permanecer.

Ponto de refinamento: em 16px os blocos secundários quase desaparecem e o espaço entre o “L” e a linha pontilhada fica irregular. A solução é alinhar tudo a uma grade de 8 unidades, reduzir a quantidade de decisões óticas e preservar um único peso visual no bloco principal.

### Três direções de refinamento

**Direção 1 — Esquadro essencial.** Mantém apenas o “L” e três blocos, com todos os módulos de 4×4. É a mais legível em favicon, mas perde a ideia de obra ainda em construção.

**Direção 2 — Parede que sobe, recomendada.** Mantém o “L” e cinco blocos: três na horizontal e dois na segunda fiada. O “L” usa 5 unidades de largura, cada bloco usa 2, e o espaçamento é 2. A opacidade dos blocos passa a ser substituída por contraste de cor em aplicações monocromáticas. É a melhor síntese entre origem e futuro.

**Direção 3 — Planta modular.** Enquadra o “L” num módulo de 24×24 e distribui os blocos na diagonal ascendente. Funciona bem em motion e padrões, mas perde a leitura imediata do canto de parede quando reduzida.

**Recomendação:** adotar a Direção 2 como símbolo oficial; usar a Direção 1 apenas em favicon de 16px e ambientes de baixa resolução. A Direção 3 fica como grafismo de campanha, não como assinatura.

### Construção recomendada

- Grid-base: 24×24u para símbolo; unidade de desenho: 1u.
- “L” principal: começa em 3u, termina em 21u, espessura 5u.
- Cinco blocos: 2×2u, espaçamento 2u, alinhados ao topo e à perna direita.
- Cantos: retos no símbolo; o raio pertence à interface, não ao sinal.
- Área de proteção: 1× a altura do traço principal em todos os lados. Em lockup horizontal, medir a partir do topo do “L”.
- Tamanho mínimo: símbolo 12px digital; logo horizontal 96px de largura digital; símbolo 8mm impresso; logo horizontal 28mm impresso.
- Não aplicar contorno, sombra, gradiente, perspectiva, textura dentro do símbolo ou opacidade diferente entre blocos quando a versão for monocromática.

### Composições

1. **Horizontal:** símbolo à esquerda, wordmark “Cantrus” à direita, gap de 12u; uso padrão em cabeçalho e assinatura.
2. **Vertical:** símbolo centralizado acima do wordmark; gap de 8u; uso em avatar, placa e capa.
3. **Só símbolo:** favicon, app icon, avatar e assinatura compacta.
4. **Só wordmark:** quando o símbolo já estiver presente na mesma peça; nunca em favicon.

### Variações aprovadas

- Tijolo sobre papel/concreto: assinatura padrão em superfícies claras.
- Creme sobre tijolo: assinatura de alto impacto em hero, portal e placa.
- Navy sobre papel: documentos e peças corporativas.
- Branco sobre navy: app icon alternativo e peças de produto.
- Monocromática 100%: gravação, carimbo, bordado e impressão de uma cor.

### Usos proibidos

- usar o tijolo como botão de ação no app logado;
- esticar, inclinar ou mudar a proporção do lockup;
- substituir Archivo por fonte editorial, monoespaçada ou manuscrita;
- desenhar um telhado ou usar capacete, cone, martelo ou engrenagem como extensão do símbolo;
- reduzir o wordmark a ponto de perder o contraforma do “a”;
- colocar a marca sobre foto sem uma faixa de contraste;
- adicionar sombra dramática, brilho, glassmorphism ou moldura ornamental.

---

## 3. Favicon, ícone de app e avatar

### Entrega técnica

| Ativo | Tamanho | Composição | Uso |
|---|---:|---|---|
| Favicon | 16×16 e 32×32 | símbolo Direção 1, tijolo sobre creme | aba do navegador |
| App icon | 180×180, 192×192 e 512×512 | símbolo Direção 2, creme sobre navy, área segura 14% | PWA, homescreen, atalho |
| Avatar | 1080×1080 | círculo tijolo, símbolo creme, sem wordmark | Instagram e redes |

Em 16px, manter somente o “L” e dois pontos da continuação. O desenho não deve depender de opacidade para ser entendido. Os SVGs finais estão em `brand-assets/`.

---

## 4. Paleta

### Cores de marca e conversões

CMYK abaixo é aproximação para pré-impressão a partir do sRGB; Pantone é referência visual próxima, não prova de cor. Validar com prova física antes de uma tiragem.

| Papel | HEX | RGB | CMYK aprox. | Pantone próximo |
|---|---|---|---|---|
| Tijolo | `#8C2F1B` | 140, 47, 27 | 0, 66, 81, 45 | 7623 C |
| Tijolo escuro | `#732414` | 115, 36, 20 | 0, 69, 83, 55 | 7624 C |
| Tijolo texto | `#9D300F` | 157, 48, 15 | 0, 69, 90, 38 | 7623 C |
| Tinta navy | `#0E1F39` | 14, 31, 57 | 75, 46, 0, 78 | 289 C |
| Navy de ação | `#1B3356` | 27, 51, 86 | 69, 41, 0, 66 | 534 C |
| Creme | `#FCF3ED` | 252, 243, 237 | 0, 4, 6, 1 | 663 C |
| Creme apagado | `#EFD9CC` | 239, 217, 204 | 0, 9, 15, 6 | 4755 C |
| Âmbar | `#FCBA43` | 252, 186, 67 | 0, 26, 73, 1 | 1235 C |
| Papel | `#F4F6F8` | 244, 246, 248 | 2, 1, 0, 3 | Cool Gray 1 C |
| Concreto | `#E4E8ED` | 228, 232, 237 | 4, 2, 0, 7 | 656 C |
| Linha | `#CCD2D7` | 204, 210, 215 | 5, 2, 0, 16 | Cool Gray 3 C |
| Cinza texto | `#424E5E` | 66, 78, 94 | 30, 17, 0, 63 | 431 C |
| Verde dinheiro | `#036639` | 3, 102, 57 | 97, 0, 44, 60 | 7733 C |
| Vermelho estouro | `#A1281B` | 161, 40, 27 | 0, 75, 83, 37 | 7621 C |
| Âmbar escuro | `#6C4302` | 108, 67, 2 | 0, 38, 98, 58 | 1265 C |

### Proporção de uso

60% papel/concreto, 25% navy/tinta, 10% tijolo e 5% âmbar + estados. Em uma peça de marca cheia, o tijolo pode ocupar a superfície inteira; essa exceção não muda a regra do app logado.

### Contraste e aplicação

- `#0E1F39` sobre `#F4F6F8`: AAA, texto principal.
- `#424E5E` sobre `#F4F6F8`: alvo AAA para corpo e meta.
- `#FCF3ED` sobre `#8C2F1B`: AAA, headline e botão claro.
- `#FCF3ED` sobre `#0E1F39`: AAA, botão navy e assinatura reversa.
- `#036639` sobre fundo verde claro: AA, sempre acompanhado de “Pago”, “Recebido” ou “Margem positiva”.
- `#A1281B` sobre fundo vermelho claro: AA, sempre acompanhado de “Vencida”, “Acima do previsto” ou motivo escrito.

Texto corrido deve buscar 7:1; nenhum estado pode ser comunicado só por cor. Ícone, rótulo, padrão sólido/tracejado e texto devem trabalhar juntos.

**Regra incontornável:** no app, tijolo é marca, progresso e orgulho. Navy é botão, link, seleção e foco. Verde e vermelho são exclusivamente dinheiro/estado.

---

## 5. Tipografia

Archivo variável é a única família. O contraste vem de peso e largura, não de trocar de família.

| Nível | Peso | `wdth` | Tamanho | Entrelinha | Tracking | Uso |
|---|---:|---:|---:|---:|---:|---|
| Display hero | 860 | 62 | `clamp(3,5rem, 12,6vw, 12,5rem)` | 0,84 | -0,035em | headline e manifesto |
| Título seção | 800 | 72 | `clamp(2rem, 4,2vw, 3,5rem)` | 0,98 | -0,025em | seções de landing |
| Título bloco | 800 | 72 | `clamp(1,75rem, 2,6vw, 2,375rem)` | 1,02 | -0,02em | chamadas e cards |
| Lead | 400 | 100 | `clamp(1,125rem, 1,6vw, 1,375rem)` | 1,5 | 0 | promessa e apoio |
| Corpo | 400–500 | 100 | 1,0625rem | 1,55 | 0 | leitura |
| Rótulo | 700 | 100 | 0,9375rem | 1,2 | 0,01em | campos e CTA |
| Meta | 600 | 100 | 0,8125rem | 1,35 | 0,01em | datas e legenda |
| Figura | 860 | 62–75 | 1,125rem a 4rem | 1 | -0,02em | R$ e percentuais |
| App h1 | 800 | 75 | 2rem | 1,05 | -0,015em | título de página |
| App corpo | 400 | 100 | 1rem | 1,5 | 0 | tabelas e campos |

### Números e dinheiro

- sempre `font-variant-numeric: tabular-nums`;
- colunas financeiras alinhadas à direita;
- usar `R$ 1.234,56`, nunca `R$1,234.56`;
- o rótulo explica o que o número significa; a cor não substitui o rótulo;
- valores de impacto usam Archivo condensada, peso 860;
- percentuais e contagens podem usar 62–75 de largura; texto de apoio fica em 100;
- datas seguem `DD/MM/AAAA`, por exemplo `11/10/2026`.

---

## 6. Grafismos

### Juntas de tijolo

Padrão 64×32px, linha branca de 1px a 7% de opacidade, fiadas alternadas com meia junta. Usar em hero, portal, login e peças manifesto. Não usar como textura permanente no app inteiro nem atrás de tabelas densas.

### Grade de planta

Grade navy a 5% sobre concreto/papel, módulo de 32px. Usar em seções de produto, portal, aplicações e templates educativos. Não usar com texto pequeno sem superfície opaca.

### Previsto vira realizado

| Estado | Forma | Texto complementar |
|---|---|---|
| Planejado | bloco 1,5–2px tracejado, neutro | “A fazer” ou “Prevista para…” |
| Em andamento | contorno tijolo + metade âmbar | “Em andamento” + data/percentual |
| Concluído | bloco sólido tijolo | “Concluída em…” |

O padrão tem semântica, não decoração. Nunca deixar que uma pessoa dependa só da cor para diferenciar estados.

### Cotas de nível

Usar linhas horizontais e rótulos `+0,00`, `+3,00`, `+6,00` em desenhos de casa ou planta. A cota é uma metáfora de avanço; não deve aparecer em um post sobre caixa sem relação com crescimento da obra.

### Marca-texto âmbar

Traço de 6–8px, com extremidades retas ou levemente orgânicas, por baixo da palavra-problema. Uma ocorrência por tela/arte. Exemplo: “Pare de perder dinheiro no **achismo**”. Não aplicar âmbar como cor de fundo de CTA.

### Numeração de etapa

`01`, `02`, `03` em tijolo texto, Archivo 860, `wdth 62–75`. O número organiza a sequência e não é apenas um ornamento de poster.

---

## 7. Iconografia

Traço linear de 2px, cantos e terminações arredondados, área 24×24, sem preenchimentos decorativos. Peso visual consistente com o símbolo; nenhum ícone deve parecer clipart.

### Conjunto base de 24 ícones

**Obra:** obra/casa, fundação, estrutura, alvenaria, cobertura, instalação, acabamento, diário, etapa, cronograma, progresso, foto.

**Financeiro:** caixa, recebimento, pagamento, Pix, orçamento, parcela, DRE, despesa, margem, alerta financeiro, cliente, relatório.

Em telas de produto, ícone acompanha rótulo. Em telas públicas, o ícone pode iniciar uma explicação, mas nunca substitui texto. Ações só com ícone exigem `aria-label` e alvo mínimo de 44px.

---

## 8. Direção de imagem

### Fotografia

Real brasileira, luz natural, câmera na altura dos olhos ou detalhe de mãos trabalhando. Mostrar tijolo, concreto, madeira, poeira, caderno usado e celular com informação; não transformar o canteiro em cenário genérico. Pessoas aparecem em situação de trabalho, não em pose de banco de imagem.

**Prompt-base:**

> Fotografia editorial documental de um pequeno canteiro brasileiro no fim da manhã, mãos de um empreiteiro conferindo uma anotação de custo ao lado de tijolos e concreto, luz natural lateral, textura real, composição horizontal com espaço negativo para texto, paleta controlada em `#8C2F1B`, `#0E1F39`, `#FCF3ED` e `#FCBA43`, sensação de competência prática e progresso. Sem capacete amarelo genérico em destaque, sem cone, sem engrenagem, sem aperto de mão, sem pose corporativa, sem texto ou logotipo na imagem.

### Ilustração

> Ilustração vetorial editorial de uma planta de casa brasileira em linha tracejada navy sobre concreto, três níveis `+0,00`, `+3,00`, `+6,00`, blocos de alvenaria tijolo preenchendo progressivamente a base, um único destaque âmbar, geometria simples, Archivo condensada apenas se houver texto, composição limpa, sem telhado clichê isolado, sem capacete, sem martelo, sem gradiente, sem sombra dramática.

### Produto em contexto

Quando usar captura de tela, preservar a tela real anexada, aplicar moldura navy de 1px, etiqueta de etapa e uma frase objetiva. Não recriar números fictícios em um print real.

---

## 9. Voz e tom

### Cinco princípios

1. Fale de dinheiro e prazo sem rodeio.
2. Seja colega competente, não palestrante.
3. Diga o que aconteceu e o que fazer.
4. Prefira substantivos da obra a jargão de software.
5. Mostre segurança sem prometer mágica.

### Glossário

| Preferir | Evitar |
|---|---|
| obra | projeto, quando significar uma obra em execução |
| etapa | task, fase genérica |
| orçamento | proposta, salvo quando o documento for juridicamente uma proposta |
| caixa | fluxo financeiro abstrato |
| previsto e realizado | planejado e atual, quando o usuário precisa comparar custo |
| cliente | usuário final, em comunicação externa |
| começar o teste | experimente a revolução |

### Faz / não faz

| Faz | Não faz |
|---|---|
| “Estrutura passou 4,9% do previsto.” | “Sua obra está performando abaixo do esperado.” |
| “Registrar despesa” | “Otimizar lançamento” |
| “Pagar com Pix” | “Revolucione sua jornada de pagamentos” |
| “Veja o caixa antes da entrega.” | “Tenha visibilidade 360° em tempo real.” |
| “Começar o teste de 7 dias” | “Desbloqueie o potencial da sua construtora.” |

Não usar travessão como pontuação de interface; preferir ponto, vírgula, dois-pontos ou parênteses, conforme a fonte da verdade de voz.

---

## 10. Movimento

Curva única: `cubic-bezier(0.22, 1, 0.36, 1)`. A sensação é de um bloco que sobe e assenta na argamassa: entra rápido, desacelera, não quica.

| Ação | Duração | Aplicação |
|---|---:|---|
| Subir | 0,9s | entrada de títulos, blocos e cotas na marca |
| Riscar | 0,7s | traço âmbar sob “achismo” |
| Encher | 1,1s | progresso e contagem de percentual |
| Assentar | 0,5s + 14ms/bloco | parede do login e sequência de etapas |
| Produto | 150–250ms | hover, foco, filtro e troca de estado |

Animar apenas `transform` e `opacity` quando possível. Em `prefers-reduced-motion: reduce`, renderizar direto no estado final, sem atraso, contagem ou transição essencial.

---

## 11. Aplicações

### Cartão de visita

Frente navy `#0E1F39`, símbolo tijolo e wordmark creme; verso papel com nome em Archivo 700, função, telefone, e-mail e QR code. Margem mínima 4mm; nenhuma textura atrás do texto de contato.

### Assinatura de e-mail

Logo horizontal de 120px de largura, nome em navy, função em cinza texto, linha de 1px, telefone e CTA “Ver a obra subir”. Não usar banner pesado nem foto de banco de imagem.

### Papel timbrado

Cabeçalho com símbolo de 18mm e linha tijolo de 2px. Rodapé com CNPJ, contato e URL em cinza. Área de texto branca/papel; grade de planta pode aparecer a 3% em uma faixa lateral.

### Capa de orçamento em PDF

Faixa superior tijolo com juntas; símbolo creme; título `Orçamento` em Archivo display; nome da obra, cliente, data `DD/MM/AAAA`; bloco de resumo com valor e validade. A página interna usa papel, navy e tabelas de 1px.

### Placa de obra

Formato horizontal 120×80cm. Fundo navy ou tijolo, símbolo de grande leitura, nome da construtora em área creme, QR code para portal/orçamento. Mensagem curta: “Esta obra sobe com Cantrus”. Evitar excesso de telefones e logos parceiros.

### Adesivo de capacete/veículo

Usar só símbolo em tijolo sobre branco ou creme sobre navy. No veículo, wordmark horizontal com área de proteção igual a 1× a haste do “L”.

### Camiseta e colete

Frente: só símbolo pequeno no peito. Costas: `A obra sobe. O caixa acompanha.` em Archivo condensada, uma linha âmbar no termo-chave. Colete usa marca em área limpa, sem simular sinalização de segurança.

### Apresentação comercial

1. Capa: `Pare de perder dinheiro no achismo.` em tijolo com juntas.
2. Slide de problema: três números grandes, um para orçamento, um para custo, um para caixa.
3. Slide de solução: fluxo `orçamento → obra → caixa`, com tracejado virando sólido.
4. Slide de decisão: preço `R$ 149/mês`, 3 usuários, 7 dias grátis, sem fidelidade.

### E-mail transacional

Cabeçalho branco/papel, logo navy/tijolo; assunto direto; uma ação navy; estados com texto. Exemplo: `Parcela 2 de 6 vence em 08/10/2026`. Não usar tom promocional em cobrança ou alerta.

---

## Checklist de produção

- [ ] Registro correto escolhido: marca ou produto.
- [ ] Tijolo não virou CTA no app.
- [ ] Texto em Archivo com `wdth` e peso adequados.
- [ ] Valores em R$ brasileiro e datas em DD/MM/AAAA.
- [ ] Estado escrito, não apenas colorido.
- [ ] Contraste mínimo 4,5:1; meta 7:1.
- [ ] Área de toque mínima de 44px.
- [ ] Juntas/grade usadas como sistema, não como decoração aleatória.
- [ ] Sem clichês de construção.
- [ ] Redução de movimento respeitada.
