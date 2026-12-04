# Rummy – Regras do jogo

> Idioma: português (rascunho, tradução não revisada) · Original em alemão: [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Status: rascunho v0.6 – regras da casa definidas pelo responsável do projeto. Não são regras “oficiais”. Em caso de dúvida, vale a versão alemã.

## 1. Material e jogadores

- 2 a 8 jogadores, **recomendado de 2 a 6**.
- 2 baralhos de rummy de 55 cartas = **110 cartas**: 2 × 52 cartas (paus, espadas, copas, ouros; 2–10, Valete, Dama, Rei, Ás) + **6 curingas**.
- **Atenção a partir de 7 jogadores:** sobram poucas cartas no monte.

| Jogadores | distribuídas (n × 12 + 1) | restantes no monte |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Ordem dos naipes:** paus ♣ > espadas ♠ > copas ♥ > ouros ♦.
  Usada para ordenar a mão e para baixar um grupo (mesmo valor), para que fique claro qual carta um curinga representa.

## 2. Distribuição e ordem de jogo

- Os jogadores escolhem livremente quem dá as cartas primeiro (por exemplo, o mais velho ou o mais novo); o app pergunta. **No multijogador** quem dá as cartas é sorteado.
- Quem dá as cartas muda a cada rodada no **sentido horário**.
- Cada jogador recebe **12 cartas**. O jogador **à esquerda de quem deu as cartas** recebe **13 cartas**, começa e primeiro descarta uma carta. **Esse primeiro descarte conta como a primeira jogada dele.**
- O jogo segue no **sentido horário**.
- As cartas restantes formam o **monte** virado para baixo; as cartas descartadas formam a **pilha de descarte** virada para cima.

## 3. As 8 rodadas (contratos da rodada)

| Rodada | Contrato | Significado |
|---|---|---|
| 1 | Sequência de 3 | uma sequência de pelo menos 3 cartas |
| 2 | Grupo de 3 | um grupo de 3 cartas |
| 3 | 3/3 | uma sequência de pelo menos 3 **e** um grupo de 3 |
| 4 | Sequência de 4 | uma sequência de pelo menos 4 cartas |
| 5 | Grupo de 4 | um grupo de 4 cartas |
| 6 | 4/4 | uma sequência de pelo menos 4 **e** um grupo de 4 |
| 7 | Sequência de 7 | uma sequência de pelo menos 7 cartas |
| 8 | Mão | depois de comprar, 13 cartas: baixar 12 cartas de uma vez em quaisquer combinações válidas e descartar a 13ª |

Combinações mais longas do que o exigido são permitidas (a opção 9.5 pode restringir isso).
A lista de rodadas pode ser editada livremente pela opção 9.13.

## 4. Uma jogada

1. **Comprar:** a carta de cima do monte **ou** a carta de cima da pilha de descarte.
   - Uma carta comprada do descarte não precisa ser usada imediatamente (opção 9.7).
   - Ela **não pode ser descartada de novo na mesma jogada**.
2. **Baixar / encaixar** (opcional, ver seção 5).
3. **Descartar:** toda jogada termina com o descarte de exatamente uma carta – **também ao bater**.
   Consequência: o jogador sempre precisa guardar uma carta para descartar.

Se o monte acabar, a pilha de descarte **exceto a carta de cima** é embaralhada e vira o novo monte; a carta de cima continua virada para cima.

**Rodada sem vencedor:** quando o monte acabar **pela sexta vez**, a rodada termina sem que ninguém tenha batido. Todos os jogadores contam as cartas que sobraram (seção 8).

### 4.1 Tempo da jogada esgotado
Se o cronômetro (opção 9.3) zerar, o app termina a jogada automaticamente:
1. Se o jogador ainda não comprou: compra do **monte**.
2. Descarta uma carta **aleatória** da mão. Qualquer carta é possível, mas com pesos:

| Carta | Peso |
|---|---|
| carta solta que não se encaixa em nenhuma combinação | 4 |
| carta que faz parte de uma combinação possível | 2 |
| curinga | 1 |

## 5. Abrir (baixar) e encaixar

- Durante a **primeira volta** (a primeira jogada de cada jogador numa rodada) **ninguém pode abrir** (pode ser desativado pela opção 9.12).
- O **contrato da rodada precisa ser baixado de uma vez**.
- Depois de abrir, o jogador pode – **já na mesma jogada** e nas seguintes – **baixar outras combinações** e **encaixar cartas nas combinações dos outros jogadores**, também com curingas.
- O jogador pode **trocar curingas** já na jogada em que abre.
- **Mão:** nas rodadas 1–7 o jogador pode, a partir da segunda volta, abrir e bater na mesma jogada (ver opção 9.2).
- Cartas baixadas ou encaixadas de forma válida **não podem ser retiradas**.

## 6. Combinações

### 6.1 Sequência
- Cartas de **um mesmo naipe** em ordem contínua.
- O Ás pode ser **baixo** (A-2-3), **alto** (Q-K-A) e **dar a volta** (K-A-2).
- O comprimento é **ilimitado**. Uma sequência pode passar de 13 cartas e se repetir (por exemplo, … K-A-2 … K-A), o que é possível com 2 baralhos. A opção 9.6 limita isso.

### 6.2 Grupo
- Cartas do **mesmo valor**, **cada naipe no máximo uma vez**.
- Um grupo de 4, portanto, contém os quatro naipes.
- Baixado na ordem dos naipes ♣ ♠ ♥ ♦; um curinga fica na posição do naipe que representa.

### 6.3 Curingas
- Um curinga pode representar qualquer carta. O jogador decide qual ao baixar; um curinga na ponta de uma sequência representa exatamente a carta daquela ponta (por exemplo, o 4 em curinga-5-6-7).
- **Curingas nunca podem ficar diretamente lado a lado** – nem em sequências nem em grupos. No início ou no fim de uma combinação eles são permitidos.
- Grupo de 3: **no máximo 1 curinga**. Grupo de 4: **no máximo 2 curingas**. Se um grupo de 3 passa a ter 4 cartas por encaixe, vale o limite para 4 (no máximo 2 curingas, não lado a lado).
- Em sequências (inclusive na rodada 7) a quantidade é limitada apenas pela regra de não ficarem lado a lado.
- **Trocar um curinga:** só pode quem **já abriu** (também na mesma jogada), e apenas pela **carta exata que o curinga representa** – nas próprias combinações e nas dos outros jogadores. O curinga trocado não precisa ser baixado imediatamente (opção 9.4).
- Curingas podem ser **descartados** e **comprados** da pilha de descarte (opção 9.8).

## 7. Verificação e contestação

- **Padrão:** o app permite combinações inválidas. Uma jogada só é verificada quando um jogador toca em **“Contestar”**.
- É possível contestar **até o próximo jogador comprar uma carta**. Depois disso a jogada vale, mesmo que tenha sido inválida.
- **Jogada inválida contestada:** a jogada é **desfeita sem penalidade**. O jogador **fica com a carta que comprou** e faz sua jogada de novo.
- **Jogada válida contestada (contestação indevida):** registrada no histórico da partida, sem consequência por padrão (opção 9.10).
- **Opção 9.9:** verificação automática – combinações inválidas ficam impossíveis.

## 8. Pontuação

- A rodada termina assim que um jogador bate.
- **Quem bate: 0 pontos.**
- Todos os outros marcam a soma das cartas que sobraram como **pontos positivos**:

| Carta | Pontos |
|---|---|
| 2–10 | valor da carta |
| Valete, Dama, Rei | 10 |
| Ás | 11 |
| curinga | 50 |

- Depois de 8 rodadas vence o jogador com **menos pontos**.
- **Empate:** pontos iguais = mesma colocação.

### 8.1 Um jogador sai da partida

**Ao jogar no app (local e multijogador):**
- Sair conta como jogo desleal.
- No fim da partida o jogador recebe **500 pontos a mais do que a pontuação total do pior jogador ainda na partida** e, assim, fica em último lugar.
- A saída é registrada na conta do jogador. **Mais de 6 partidas online abandonadas nos últimos 3 meses** → marca visível (⚠ ao lado do nome), sem outra consequência. Só conta o jogo online, porque ali o próprio servidor detecta a saída (sair, 5 minutos ausente, 3 jogadas perdidas); partidas locais são registradas, mas não contam para a marca.
- Os outros jogadores continuam. Se restar **apenas um jogador**, a partida termina imediatamente.
- Jogadores convidados: nada é salvo no servidor.

**Ao marcar os pontos de uma partida real (marcador de pontos):**
- Botão **“Jogador saiu”**.
- Sem pontos de penalidade, sem salvamento, sem marca.
- O jogador **não aparece na classificação final**, pois desistiu.

## 9. Regras opcionais

Cada opção pode ser ativada individualmente.

| Nº | Opção | Padrão |
|---|---|---|
| 9.1 | **Rummy ladrão:** combinações baixadas – inclusive as dos outros jogadores – podem ser reorganizadas; sequências podem ser divididas ou cartas avulsas retiradas para as próprias combinações. Toda combinação ainda precisa ter depois pelo menos 3 cartas ligadas. Um curinga não pode ser movido (mantém sua carta), apenas trocado. Detalhes abaixo. | desativada |
| 9.2 | **Bônus de mão:** se um jogador baixar tudo de uma vez e bater nas rodadas 1–7, **as cartas restantes de todos os outros jogadores valem o dobro**. Não na rodada 8. | desativada |
| 9.3 | **Cronômetro da jogada:** tempo limite por jogada, ajustável (padrão **60 segundos**). Opcional no local, obrigatório no multijogador. Ao esgotar, ver 4.1. | local desativada / online ativada |
| 9.4 | Um curinga trocado precisa ser baixado na mesma jogada. | desativada |
| 9.5 | Ao abrir, as combinações precisam ter exatamente o comprimento exigido. | desativada |
| 9.6 | **Comprimento de sequência limitado:** no máximo 13 cartas, nenhuma carta duas vezes na mesma sequência. | desativada |
| 9.7 | Uma carta comprada da pilha de descarte precisa ser usada na mesma jogada. | desativada |
| 9.8 | Curingas não podem ser descartados / não podem ser comprados da pilha de descarte. | desativada |
| 9.9 | Verificação automática de cada jogada em vez de “Contestar”. | desativada |
| 9.10 | Pontos de penalidade por contestação indevida (padrão 5, ajustável), somados à pontuação daquela rodada. | desativada |
| 9.11 | **Regras especiais para a rodada 8**, cada uma ativável: **(a)** pontos em dobro na rodada 8; **(b)** proibido comprar da pilha de descarte na rodada 8; **(c)** permitido abrir já na primeira volta na rodada 8. | todas desativadas |
| 9.12 | **Permitir abrir na primeira volta.** | desativada (= proibição vale) |
| 9.13 | **Lista de rodadas livremente editável:** definir contratos, quantidade e ordem das rodadas (variantes próprias). | desativada (= 8 rodadas padrão) |
| 9.14 | **Modo de treino:** cartas abertas e dicas para iniciantes. Não conta nas estatísticas. Detalhes abaixo. | desativada |

### 9.1 Rummy ladrão em detalhe

- Só pode reorganizar quem **já abriu** (também na mesma jogada).
- O **contrato da rodada** precisa ser baixado ao abrir com **cartas da própria mão**; cartas da mesa não contam para isso.
- Cartas retiradas da mesa precisam **voltar para a mesa na mesma jogada** – em combinações novas ou existentes. Levá-las para a mão não é permitido.
- No fim da jogada **toda combinação na mesa precisa ser válida**. Uma combinação também pode ser **desfeita por completo** se todas as suas cartas acabarem em outras combinações.
- Exemplos: dividir uma sequência (3-4-5-6-7-8 → 3-4-5 e 6-7-8), retirar cartas das pontas de uma sequência desde que restem 3 cartas ligadas, retirar uma carta de um grupo de 4.
- Um **curinga não é movido**: ele não pode ser retirado da mesa nem levado para outra combinação, e **mantém sua carta**. As cartas ao redor dele podem ser reorganizadas desde que depois ele continue representando a mesma carta (por exemplo, 5♥ 6♥ ★ 8♥ 9♥ 10♥ com ★ = 7♥ → 5♥ 6♥ ★ e 8♥ 9♥ 10♥). Ele só sai da mesa ao ser trocado (6.3).
- Combinações recém-formadas pertencem a quem as monta; as alteradas mantêm seu dono.
- Quem **bate** dessa forma vence a rodada normalmente – desde que reste uma carta para descartar.

### 9.14 Modo de treino em detalhe

- **Cartas abertas:** todas as mãos ficam visíveis para todos; o aparelho não precisa ser passado com as cartas viradas para baixo.
- **Dicas:** as combinações na mão são destacadas; o app mostra se você pode abrir ou o que ainda falta; jogadas erradas são explicadas na hora (verificação automática como em 9.9); uma dica de descarte; ao encaixar, as combinações adequadas na mesa são destacadas.
- A partida é pontuada normalmente, mas **não conta para estatísticas e classificação**, e aparece marcada como “treino” na lista.
