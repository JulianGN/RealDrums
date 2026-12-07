# Roadmap de Desenvolvimento: RealDrums

App web híbrido (PWA) focado em **leitura real de partitura de bateria** com avaliação rítmica via **MIDI (USB)** para PC e Android (via USB OTG).

## 1. Visão Geral e Princípios Centrais

1. **Leitura de partitura em primeiro plano:** A partitura notada é o elemento central da tela. Não há esteira estilo jogo; o tempo avança sobre a partitura e as notas recebem destaque visual conforme o andamento e a precisão do golpe.
2. **Avaliação precisa via MIDI (USB):** Captura eventos `Note On` da bateria eletrônica (e controlador de pedal de chimbal quando disponível) para medir o desvio temporal (`deltaMs`) em relação à nota esperada na partitura.
3. **Retorno automático opcional por erro:** Quando ativado pelo usuário, um erro fora da tolerância ou uma nota perdida (*miss*) pode acionar o retorno automático para o início do compasso atual ou de um trecho maior (recuo de *N* compassos ou *loop* A/B), com contagem inicial (*count-in*) opcional.
4. **Áudio da bateria com latência zero:** O fone permanece conectado diretamente ao módulo da bateria eletrônica para retorno imediato do som dos pads, enquanto o app gerencia o relógio mestre, o metrônomo e, em etapa futura, o *playback* de apoio das demais faixas.

---

## 2. Stack, Ferramentas e Padrões de Engenharia

- **Front-end:** React + TypeScript (`strict: true`) + Tailwind CSS + Vite + PWA.
- **Renderização e parsing de partitura:** `@coderline/alphatab` (suporte a `.gp`, `.gp3` a `.gp5`, `.musicxml` e `.mxl`).
- **Relógio e áudio (MVP):** Web Audio API (`AudioContext.currentTime` com ponte de sincronização para `performance.now()`).
- **Entrada da bateria:** Web MIDI API (`navigator.requestMIDIAccess()`), acompanhada de simulador por teclado e botões de tela para desenvolvimento e testes sem hardware plugado.
- **Validação de schemas e persistência:** Zod + `localStorage` (e `IndexedDB` quando necessário para arquivos recentes ou perfis extensos).
- **Testes e qualidade:** Vitest (testes unitários do núcleo de domínio), ESLint e Prettier configurados desde a Etapa 1.
- **Restrição conhecida de plataforma:** A Web MIDI API é suportada no Chrome/Edge (Desktop) e no Chrome para Android via USB OTG (exigindo HTTPS em produção ou `localhost` em desenvolvimento), mas não possui suporte nativo no Safari/iOS.

---

## 3. Arquitetura em Camadas

O código será organizado em `src/` separando regras puras de negócio das APIs de navegador:

- `src/domain/`: **Domínio Rico** (100% puro, sem dependências de DOM, React ou Web APIs, testável com Vitest):
  - `DrumPiece`: catálogo canônico de peças de bateria (bumbo, caixa, aro/rimshot, chimbal fechado, chimbal aberto, chimbal pedal, tons, surdo, crash, ride, etc.).
  - `DrumHit` e `ExpectedDrumNote`: entidades e Value Objects que encapsulam invariantes de tempo, velocity e peça.
  - `ScoreTimeline`: linha do tempo normalizada com compassos, fórmulas de compasso, mudanças de BPM e notas simultâneas agrupadas.
  - `TimingEvaluator`: algoritmo de correspondência 1-para-1 por peça e classificação de precisão (`perfect`, `early`, `late`, `miss`).
  - `RewindPolicy`: máquina de estados de retorno automático com *cooldown*, limite de repetições e *count-in*.
  - `PadMapping`: regras de tradução entre códigos MIDI físicos (incluindo estado de pedal de chimbal `CC4`) e `DrumPiece`, além de filtro anti-retrigger (*crosstalk*).
- `src/infrastructure/`: adaptadores externos:
  - `midi/`: `MidiService` (Web MIDI API) e `MockHitEmitter` (teclado/UI).
  - `audio/`: `ClockBridge`, `MasterClock` e `MetronomeEngine` (Web Audio API).
  - `score/`: `AlphaTabAdapter` e `ScorePercussionMapper` (partitura -> `ScoreTimeline`).
  - `storage/`: repositórios de configurações e perfis validados com Zod.
- `src/application/`: casos de uso, coordenação da sessão de treino (`PracticeSessionController`) e integração entre relógio, MIDI, avaliador e política de retorno.
- `src/ui/`: componentes React, camada de sobreposição visual sobre a partitura (`ScoreOverlayRenderer`) e telas de controle/calibração.

---

## 4. Etapas de Execução

> **Regra de encerramento por etapa:** Concluir uma etapa por vez, executar `typecheck`, `lint`, `test` e `build` sem erros ou avisos, validar o critério de aceite e só então avançar para a próxima etapa.

### Etapa 1: Fundação do Projeto, Domínio Base e Entrada MIDI/Simulador
**Objetivo:** Criar a estrutura base com qualidade automatizada, modelar o domínio inicial de peças de bateria e entregar a camada unificada de entrada (MIDI real + simulador).

**Entregas:**
1. Inicializar o projeto Vite + React + TypeScript (`strict: true`) + Tailwind CSS.
2. Configurar ESLint, Prettier, Vitest e Zod, além dos scripts `dev`, `build`, `lint`, `typecheck` e `test`.
3. Criar a estrutura de camadas em `src/` (`domain/`, `infrastructure/`, `application/`, `ui/`).
4. Implementar no domínio o catálogo canônico `DrumPiece`, `DrumHit`, mapa padrão General MIDI (`DefaultGmPadMap`) e filtro configurável contra disparo duplo (*retrigger* em ms).
5. Implementar `MidiService` (Web MIDI API) com detecção hot-plug de dispositivos, leitura de `Note On` (`velocity > 0`), captura inicial de `CC4` (pedal de chimbal) e registro de timestamp de alta precisão.
6. Implementar `MockHitEmitter` com atalhos de teclado e pads clicáveis na tela para disparar golpes simulados usando exatamente o mesmo contrato de saída do `MidiService`.
7. Criar tela inicial de diagnóstico exibindo status Web MIDI, dispositivos conectados e feed ao vivo dos golpes recebidos (peça normalizada, nota MIDI, velocity e timestamp).
8. Escrever testes unitários para mapeamento padrão de peças e filtro anti-retrigger.

**Critério de aceite:**
- `typecheck`, `lint`, `test` e `build` passam sem erros.
- Dispositivos MIDI conectados aparecem automaticamente e o simulador dispara golpes normalizados no mesmo fluxo de eventos.

---

### Etapa 2: Importação, Renderização e Extração da Partitura Real
**Objetivo:** Permitir a importação de arquivos `.gp` e `.musicxml`/`.mxl`, renderizar a partitura limpa para leitura e extrair a `ScoreTimeline` normalizada.

**Entregas:**
1. Integrar `@coderline/alphatab` com importação de arquivos locais via seletor de arquivo e arrastar/soltar (*drag-and-drop*).
2. Detectar e selecionar automaticamente a faixa de bateria/percussão em arquivos multipista, permitindo ao usuário trocar de faixa manualmente se desejar.
3. Configurar visualização limpa da partitura (sem elementos de jogo), com alternância entre modo página e rolagem contínua (horizontal ou vertical) e controle de zoom.
4. Implementar `ScorePercussionMapper` e construtor da `ScoreTimeline`, extraindo:
   - Lista ordenada de compassos (`measureIndex`, fórmula de compasso, andamento e mudanças de BPM).
   - Lista ordenada de `ExpectedDrumNote` com `targetTimeMs`, posição rítmica e `DrumPiece` normalizado (com suporte a modo agrupado, ex.: caixa 38/40, e modo estrito).
   - Agrupamento de notas simultâneas (ex.: bumbo + chimbal no mesmo pulso).
5. Escrever testes unitários para construção da `ScoreTimeline`, notas simultâneas e mudanças de andamento.

**Critério de aceite:**
- Arquivos `.gp`, `.gp3` a `.gp5`, `.musicxml` e `.mxl` carregam e renderizam corretamente a notação de bateria.
- A estrutura `ScoreTimeline` expõe compassos numerados e todas as notas esperadas com `targetTimeMs` consistente.

---

### Etapa 3: Relógio Mestre, Metrônomo, Overlay Visual e Avaliação de Precisão
**Objetivo:** Sincronizar a leitura da partitura com o tempo real e destacar visualmente o cursor e o resultado de cada nota sem degradar a fluidez da renderização.

**Entregas:**
1. Implementar `ClockBridge` para alinhar `AudioContext.currentTime` com `performance.now()` / `MIDIMessageEvent.timeStamp` usando `getOutputTimestamp()` (com fallback calibrado), evitando deriva temporal em músicas longas.
2. Implementar `MasterClock` com controles de Play, Pause, Stop, busca por compasso (*seek*), velocidade percentual (ex.: 40% a 120%), BPM manual e `offsetMs` de calibração.
3. Implementar `MetronomeEngine` em Web Audio API com agendamento antecipado (*lookahead scheduler*), clique acentuado na cabeça do compasso e controle de volume/mute.
4. Implementar `TimingEvaluator` no domínio puro:
   - Correspondência 1-para-1 entre `DrumHit` e a `ExpectedDrumNote` pendente mais próxima da mesma peça dentro da janela de captura.
   - Cálculo de `deltaMs = hitTimeMs - targetTimeMs`.
   - Classificação configurável (`perfect`, `early`, `late`, `miss`) e tratamento seguro de golpes simultâneos ou extras.
5. Implementar `ScoreOverlayRenderer` usando as coordenadas de `boundsLookup` do alphaTab para desenhar em camada sobreposta sincronizada com `requestAnimationFrame`:
   - Cursor de andamento em tempo real.
   - Destaque por estado da nota (em foco, no tempo, adiantada/atrasada e perdida).
6. Escrever testes unitários cobrindo precisão, notas simultâneas, golpes extras, antecipações, atrasos e detecção de *miss*.

**Critério de aceite:**
- O cursor e o metrônomo avançam sincronizados conforme o andamento e a velocidade escolhida.
- Golpes via MIDI ou simulador marcam instantaneamente a nota correspondente na partitura sem travamentos visuais.

---

### Etapa 4: Retorno Automático Opcional por Erro (`RewindPolicy`)
**Objetivo:** Permitir que o app retorne automaticamente ao início do compasso atual ou de um trecho maior ao detectar um erro acima da tolerância.

**Entregas:**
1. Implementar `RewindPolicy` no domínio (desativada por padrão e alternável em 1 clique na barra de treino):
   - **Modo `measure`:** retorna ao início do compasso atual (ou ao compasso anterior caso o erro ocorra muito próximo da cabeça do compasso).
   - **Modo `passage`:** recua *N* compassos configuráveis (ex.: 2 ou 4 compassos) ou retorna ao início de um trecho A/B selecionado pelo usuário.
   - **Gatilhos configuráveis:** desvio fora da tolerância (`|deltaMs| > toleranceMs`) e/ou nota perdida (`miss`).
   - **Proteção contra travamento:** *cooldown* entre disparos e limite máximo de repetições consecutivas (com escolha entre pausar ou avançar ao atingir o limite).
   - **Contagem inicial (*count-in*) opcional:** 1 compasso ou *N* cliques de metrônomo antes de retomar a leitura e avaliação.
2. Integrar `RewindPolicy` ao `PracticeSessionController`, `MasterClock`, `MetronomeEngine` e `ScoreOverlayRenderer`, limpando o estado visual apenas das notas do trecho que será repetido.
3. Escrever testes unitários para todas as transições de estado, bordas de início de compasso, *cooldown*, limite de repetições e *count-in*.

**Critério de aceite:**
- Com o recurso desligado, erros apenas destacam a nota e a leitura segue normalmente.
- Com o recurso ligado em modo compasso ou trecho, erros reposicionam o andamento com *count-in* (se ativo) mantendo o sincronismo do metrônomo e do cursor.

---

### Etapa 5: Mapeamento Personalizado de Pads, Perfis e Calibração
**Objetivo:** Garantir compatibilidade prática com qualquer módulo de bateria eletrônica e persistir todas as preferências de treino.

**Entregas:**
1. Criar tela/modal de **Mapeamento de Pads** com modo "Aprendizado": o usuário seleciona a peça na tela, bate no pad físico correspondente e o app registra o código MIDI (suportando múltiplas notas MIDI mapeadas para a mesma peça).
2. Adicionar calibração de limiar do pedal de chimbal (`CC4`) para distinguir aberto/fechado quando o módulo usar a mesma nota MIDI para ambos.
3. Criar controles de calibração para `offsetMs`, faixas de tolerância (`perfectMs`, `toleranceMs`), filtro anti-retrigger e presets de retorno automático.
4. Persistir perfis de bateria e preferências no `localStorage` com validação de schema via **Zod**, além de opção para exportar/importar perfil em JSON.
5. Escrever testes unitários para validação de schemas Zod, fallback seguro em caso de dados corrompidos e resolução de mapeamentos customizados.

**Critério de aceite:**
- O usuário consegue mapear seus pads físicos, ajustar tolerância/offset e recarregar a página mantendo todas as configurações intactas.

---

### Etapa 6: Experiência Híbrida (PC + Android USB OTG / PWA) e Refinamento de UX
**Objetivo:** Otimizar layout, desempenho e uso em campo tanto no computador quanto no celular ou tablet conectado à bateria.

**Entregas:**
1. Refinar a responsividade para telas móveis (paisagem e retrato), tablet e desktop, mantendo a área de leitura da partitura e mantendo controles de transporte, tolerância e retorno automático acessíveis ao toque.
2. Configurar manifesto PWA, ícones e Service Worker com cache offline para abrir e usar o app sem depender de internet perto da bateria.
3. Adicionar tela/banner de orientação para permissão Web MIDI e detecção de navegadores sem suporte (ex.: aviso claro no Safari/iOS).
4. Validar o fluxo completo com bateria eletrônica plugada via USB no PC e via USB OTG no Android.

**Critério de aceite:**
- O app é instalável como PWA, funciona offline após o primeiro carregamento e mantém leitura fluida e resposta consistente aos eventos MIDI no PC e no Android.

---

### Etapa 7 (Pós-MVP): Playback Multipista de Apoio (`alphaSynth`)
**Objetivo:** Permitir tocar junto com as demais faixas musicais presentes nos arquivos Guitar Pro (baixo, guitarra, teclados, voz) mantendo a bateria mutada por padrão.

**Entregas:**
1. Integrar o sintetizador embutido do alphaTab (`alphaSynth`) com carregamento sob demanda de SoundFont.
2. Adicionar mixer simplificado por faixa (volume, mute e solo), com a faixa de bateria mutada por padrão para não conflitar com o som do módulo físico.
3. Unificar a sincronização entre `alphaSynth`, `MasterClock`, `offsetMs`, metrônomo e `RewindPolicy`.

**Critério de aceite:**
- O usuário consegue praticar acompanhando as demais faixas da partitura com a faixa de bateria silenciada e retorno automático funcional.

---

### Etapa 8 (Planejada): Expansão de Repetições e Ritornelos
**Objetivo:** Expandir a leitura da `ScoreTimeline` para seguir a ordem real de execução quando o arquivo Guitar Pro possuir barras de repetição (ritornelos) e casas de 1ª/2ª vez, mantendo avaliação, retorno automático e loop A/B alinhados à passagem atual.

---

## 5. Checklist de Validação Contínua

- [ ] A interface prioriza a leitura limpa da partitura, sem distrações de jogo.
- [ ] O destaque das notas reflete o tempo e a precisão do golpe em tempo real sem engasgos.
- [ ] O retorno automático por erro funciona tanto para **1 compasso** quanto para **um trecho maior**, podendo ser ligado/desligado em 1 clique.
- [ ] O som da bateria continua vindo diretamente do módulo/fone sem latência adicionada pelo app.
- [ ] Todas as etapas finalizadas mantêm `typecheck`, `lint`, `test` e `build` 100% verdes.
