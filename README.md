# POÇO

Extensão para o visualizador 3D do Trimble Connect. No Trimble Connect o nome é **POÇO**, com o subtítulo «Consultar objetos». Mostra as propriedades dos objetos selecionados, coloca etiquetas no modelo e exporta uma tabela para o Excel. Serve para consultar peças em obra e em aprovisionamento, no computador.

Funciona dentro do Trimble Connect, no menu do projeto e no visualizador 3D, e fora dele num modo de demonstração.

Manifesto: <https://eduardopoco.github.io/tc-consultar-objetos/manifest.json>

O manifesto declara `extensionType: ["project", "3dviewer"]`. No projeto, a extensão regista-se no menu da esquerda (`ui.setMenu`), com o ícone e os atalhos Projeto, Relatório Produção e Como usar. Modelos e Ligações ficam no código, desligados. No visualizador 3D o painel de consulta mantém-se.

A mesma página decide o contexto ao arrancar. `ui.setMenu` corre logo depois de `connect`, antes de qualquer token ou leitura de ficheiros, com título, comando, ícone PNG e submenus. O evento `extension.command` traz o comando em `data`. Se `extension.getHost` disser `3dviewer`, abre o painel 3D. A página do projeto abre quando o anfitrião diz `project` e o painel do visualizador (`ui.getUI`) não está presente. Se a deteção falhar, fica o painel 3D. O separador **Acerca** mostra o contexto detetado, a versão da API e os erros de menu.

Se o menu da esquerda continuar vazio, há um segundo manifesto só de projeto: <https://eduardopoco.github.io/tc-consultar-objetos/manifest-projeto.json>.

## Como usar

Abra o modelo no visualizador 3D e escolha **POÇO** nas extensões. Fora do Trimble Connect, abra a página da extensão: o painel é o mesmo e a planta da direita substitui o visualizador.

### 1. Painel sem seleção

Por omissão a lista usa as propriedades encontradas nos objetos. Em Definições pode escolher um conjunto de colunas da Tabela de dados; essa escolha fica gravada. Enquanto não houver seleção, os botões de etiquetas e de isolamento ficam inativos.

![Painel sem objetos selecionados, com a lista do conjunto Aprovisionamento e a planta do Pavilhão A](docs/imagens/01-painel-vazio.png)

### 2. Seleção e propriedades

No modo de demonstração, clique na planta; Ctrl+clique adiciona à seleção. Com um único objeto, o valor de cada propriedade aparece à direita.

**Pesquisar** no separador Consultar procura o valor numa propriedade, em todo o modelo e não só na seleção. A comparação ignora maiúsculas e espaços nas pontas. **O valor contém o texto** alarga a procura. **Selecionar no modelo** marca as peças encontradas; **Isolar** esconde as outras. A leitura faz-se em lotes, com progresso e Cancelar, e fica em cache para a pesquisa seguinte. O grupo **Produto** (nome, descrição, tipo e classe) fica no topo: são os atributos que o Trimble Connect mostra fora dos conjuntos de propriedades. Um nome repetido noutro grupo continua a ser outra linha.

![Pesquisa de HEA200 no perfil, com duas peças encontradas](docs/imagens/16-pesquisa-pecas.png)

![Viga V1 selecionada, com perfil HEA200, grau S275JR, comprimento e peso](docs/imagens/02-selecao-com-propriedades.png)

A tabela, o total e as etiquetas incluem todos os objetos selecionados. Não há limite. Numa seleção grande, as propriedades e as etiquetas são pedidas ao visualizador em lotes, com progresso e um botão para cancelar, para o modelo não bloquear.

### 3. Escolher o que mostrar

Marque as propriedades que quer ver nas etiquetas e na tabela. **A–Z** / **Z–A** muda a ordem. **Marcar todas** e **Desmarcar** atuam sobre a lista visível.

![Três propriedades marcadas na viga: perfil, grau do material e peso](docs/imagens/03-escolher-propriedades.png)

A lista vem do conjunto de colunas da Tabela de dados (`dataTable.getColumnSets`). Se a Tabela de dados não estiver disponível, a lista é construída a partir das propriedades encontradas nos objetos. Em **Definições** pode trocar o conjunto ou escolher **Propriedades encontradas**, e carregar de novo com **Atualizar**.

### 4. Etiquetas no modelo

**Mostrar etiquetas** coloca, junto de cada objeto selecionado, só os valores das propriedades marcadas. Vários valores ficam na mesma linha, com o separador escolhido, ou um por linha. Em **Definições** pode incluir o nome da propriedade e o nome do objeto; as duas opções começam desligadas. A cor, as unidades (mm, m², m³, kg, °) e a posição da etiqueta também se ajustam aí. As marcações são criadas em lotes. Enquanto isso, o painel mostra o progresso e **Cancelar** interrompe a colocação.

![Definições das etiquetas e textos horizontais junto da viga e da laje](docs/imagens/04-etiquetas-no-modelo.png)

**Limpar etiquetas** remove todas as etiquetas criadas por esta extensão, mesmo que a colocação tenha sido cancelada a meio. As outras marcações do visualizador mantêm-se.

Dica: as etiquetas são marcações do visualizador. Guarde uma **Vista** (menu Views) para as conservar.

### 5. Áreas em planta

O separador **Áreas** calcula a área em planta das peças selecionadas (grelhas, chapas de piso, revestimentos). A largura útil é, por omissão, o maior valor entre `WIDTH` e `HEIGHT`; o comprimento vem de `LENGTH_NET` (ou `LENGTH_GROSS` se faltar). Peças com o mesmo `Assembly_POS`, a mesma largura e o mesmo comprimento (comparados em milímetros, a 0,001 mm) ficam numa linha. A tabela mostra `Assembly_POS`, `Qt`, `Width`, `Length`, `Área` (unitária), `Área total`, `Peso` (unitário) e `Peso total`. A linha de total soma a quantidade de peças, a área total e o peso total. **Exportar CSV** grava as mesmas colunas, com `Quantidade` no cabeçalho, e a linha de total. Se mudar a origem da largura, do comprimento ou do peso, a tabela volta a agrupar com os valores ativos.

### 6. Comprimentos (metros lineares)

O separador **Comprimentos** mede os metros lineares das peças e dos conjuntos selecionados, incluindo guarda-corpos como `BOCE13` que não têm `LENGTH_NET` nem `LENGTH_GROSS` ao nível do conjunto. A caixa delimitadora vem de `viewer.getObjectBoundingBoxes(modelId, objectRuntimeIds)`: cada resultado traz `id` e `boundingBox.min` / `boundingBox.max` com `x`, `y` e `z`. A posição do objeto está em metros; a API 0.3.40 documenta a caixa também em metros. A extensão converte para milímetros e, se a caixa já vier em milímetros (lado maior que 300, ou coordenadas de obra), deixa-a como está. Uma caixa sintética feita só a partir da posição do objeto não entra na medida.

Por omissão a origem é automática: `LENGTH_NET`, senão `LENGTH_GROSS`, senão a maior dimensão em planta da caixa (`máx. ΔX, ΔY`). Também pode escolher a diagonal em planta (`√(ΔX² + ΔY²)`), a maior dimensão 3D, só `ΔX` / `ΔY` / `ΔZ`, ou `LENGTH_NET` / `LENGTH_GROSS` com recurso à caixa. As dimensões `ΔX`, `ΔY` e `ΔZ` aparecem para validar a medida. Peças com o mesmo `Assembly_POS` e o mesmo comprimento ficam numa linha. Os cartões mostram peças, comprimento total em metros e peso total. **Exportar CSV** grava as mesmas colunas e a linha de total.

![Conjunto BOCE13 selecionado, com 3,5 m de comprimento pela caixa delimitadora](docs/imagens/17-comprimentos-boce13.png)

### 7. Tabela e CSV

O separador **Tabela** agrupa as peças da mesma referência numa linha e põe cada propriedade marcada numa coluna. A primeira coluna identifica a peça (nome e, se existir, a marca de conjunto) e a segunda, `Qt`, mostra quantas peças dessa referência estão selecionadas. Os valores da linha são os de cada peça; se a mesma referência tiver valores diferentes, fica em linhas separadas. De início, a tabela está ordenada pela primeira propriedade. A última linha soma pesos, áreas e comprimentos de todos os objetos selecionados, com a unidade; nas colunas de texto mostra o número de peças. A pesquisa filtra as colunas. Um clique no cabeçalho ordena. Não há limite de objetos na tabela: as propriedades são lidas em lotes, com progresso e um botão para cancelar. **Exportar CSV** segue esta disposição, com `Quantidade` no cabeçalho, a linha de total, separador `;` e BOM UTF-8.

![Tabela filtrada por «peso», com uma linha por peça e o total em quilogramas](docs/imagens/05-tabela-pesquisa-csv.png)

### 8. Isolar e colorir

**Isolar e colorir** deixa visíveis só os objetos da consulta e pinta-os com a cor de realce. **Repor** devolve a visibilidade e as cores do modelo, sem apagar as etiquetas.

![Viga e dois pilares isolados a laranja e o resto da planta esbatido](docs/imagens/06-isolar-e-colorir.png)

### 9. Cores

No separador **Cores**, escolha uma propriedade do modelo, por exemplo o grau do material. As percentagens e as datas recebem um gradiente, do vermelho ao verde; os textos recebem uma cor por categoria. A legenda fica no painel. **Repor** devolve as cores do modelo.

![Modelo colorido pelo grau do material, com a legenda das categorias](docs/imagens/10-cores-legenda.png)

## Página do projeto

Abra `?projeto=1` para ver a página sem um projeto Trimble Connect. O projeto de demonstração chama-se `OB3270-SNF-BC Metalnord`.

### Informação

Nome, identificador, região e utilizador atual (`project.getProject` e `user.getUser`).

![Página do projeto com o nome OB3270, a região Europa e o utilizador de demonstração](docs/imagens/11-pagina-projeto.png)

### Relatório de produção

O número da obra são os quatro dígitos a seguir a `OB` no nome do projeto (`OB3270-SNF-BC Metalnord` → 3270, também `ob3228 …`). Se o nome não começar assim, há um campo para o escrever; fica guardado nesse projeto.

O atalho chama-se **Relatório de produção — Obra 3270** e abre noutro separador. O endereço do portal e o parâmetro `NObra` estão fixos no código. O separador chama-se **Relatório Produção**.

O relatório está em HTTP na rede interna (`192.168.1.9`). A extensão está em HTTPS no GitHub Pages. O browser não deixa meter essa página dentro da extensão (conteúdo misto), por isso o atalho tem de abrir num separador novo e só funciona na rede da empresa.

![Relatório Produção da obra 3270, sem o formulário de endereço](docs/imagens/14-relatorio-producao.png)

### Como usar o visualizador

A página resume os passos do painel 3D: abrir o modelo, escolher a extensão, etiquetas, tabela, CSV e cores.

![Passos para consultar objetos no visualizador 3D](docs/imagens/15-como-usar.png)

## Instalar no Trimble Connect

É preciso um **plano pago** do Trimble Connect e ser **administrador do projeto**. Numa conta gratuita, a opção de extensões personalizadas não aparece.

1. Abra o projeto no Trimble Connect for Browser.
2. No painel esquerdo, abra **Settings** (definições do projeto).
3. Abra **Apps & Capabilities**.
4. Escolha **+ Add Custom**.
5. No campo **Capability Manifest URL**, cole:

   `https://eduardopoco.github.io/tc-consultar-objetos/manifest.json`

6. Confirme com **Add**.
7. Abra um modelo no visualizador 3D.
8. Abra a extensão **POÇO** no painel de extensões do visualizador. No projeto, o mesmo nome aparece no menu da esquerda.

Se a extensão já estava instalada só como visualizador 3D, retire-a em **Apps & Capabilities** e volte a adicioná-la com o mesmo manifesto. O Trimble Connect guarda o tipo da extensão no momento em que ela é adicionada; um simples recarregar pode não criar a entrada do menu do projeto. Depois, recarregue o separador sem cache (o Pages guarda a página durante 10 minutos).

O manifesto declara `extensionType: ["3dviewer"]`, por isso a extensão entra no visualizador 3D e não na interface geral do projeto. O ícone e o endereço da aplicação vêm do mesmo sítio:

- aplicação: <https://eduardopoco.github.io/tc-consultar-objetos/>
- ícone: <https://eduardopoco.github.io/tc-consultar-objetos/icon.svg>

O Trimble Connect transfere o manifesto a partir do browser, por isso o endereço tem de responder com CORS. O GitHub Pages envia `Access-Control-Allow-Origin: *`.

Para a lista seguir os seus presets, crie primeiro um conjunto de colunas na **Tabela de dados** do visualizador e escolha-o em **Definições**.

## O que só se confirma dentro do Trimble Connect

O modo de demonstração cobre o painel, a seleção, as etiquetas, a tabela, o CSV, o isolamento e as cores. Estes pontos dependem do visualizador real e não ficam provados pelos testes automáticos:

- o carregamento do manifesto em **Apps & Capabilities** (plano, permissões e CORS visto pelo domínio do Trimble Connect) e a entrada no menu do projeto (`ui.setMenu`);
- o token de acesso e a lista real de ficheiros (`extension.requestPermission("accesstoken")` e a API da região). Sem uma aplicação na Developer Console, a lista pode falhar e a página mostra o motivo;
- abrir um modelo com `extension.goTo("3dviewer")`;
- o relatório interno em HTTP, a partir de um computador na rede da empresa;
- o evento `viewer.onSelectionChanged` e `viewer.getObjectProperties` com um modelo IFC ou Tekla;
- os conjuntos de colunas reais da Tabela de dados (`API.dataTable`); se a API recusar, a extensão passa a usar as propriedades dos objetos;
- a posição das etiquetas (`markup.addTextMarkup`). A caixa vem de `viewer.getObjectBoundingBoxes` (a posição do objeto, em metros, só serve de recurso). A marcação pede milímetros: uma caixa maior que 300, uma coordenada acima de 2000, ou uma caixa minúscula longe da origem fica como está; o resto passa de metros para milímetros. A folga é de 600 mm em X e 400 mm em Z. O separador **Acerca** mostra o último erro e quantas etiquetas foram criadas;
- as caixas reais da seleção (`viewer.getObjectBoundingBoxes`) usadas no separador **Comprimentos**. No Trimble Connect, um conjunto (`IfcElementAssembly`) devolve a caixa do conjunto; cada modelo pede-se à parte. A caixa da API 0.3.40 está documentada em metros;
- `isolateEntities` e `setObjectState` (cor e `visible: "reset"` / `color: "reset"`). **Repor** não mexe na câmara;
- guardar uma Vista e voltar a abri-la com as etiquetas;
- o comportamento do iframe da extensão (armazenamento local no domínio `github.io`).

## Desenvolvimento

Requisitos: Node.js 22.

```bash
npm install
npx playwright install chromium
npm run dev
```

Abra <http://127.0.0.1:5173/?demo=1> para o visualizador e <http://127.0.0.1:5173/?projeto=1> para a página do projeto. `?projeto=1&nome=Armazem` simula um projeto sem número de obra. `?semTabela=1` simula a Tabela de dados indisponível. Dentro de um iframe, a página liga-se ao Trimble Connect e escolhe o painel 3D ou a página do projeto conforme `extension.getHost()`.

Os separadores **Conjuntos** e **Fabrico** estão desligados em `src/features.ts` (`FEATURES.conjuntos` e `FEATURES.fabrico`). Na página do projeto, **Modelos** e **Ligações** estão desligados da mesma forma (`FEATURES.modelos` e `FEATURES.ligacoes`). O código permanece; para os voltar a mostrar basta pôr o respetivo valor a `true`. Com os dois separadores do visualizador desligados, a ordem é Consultar, Tabela, Áreas, Comprimentos, Cores, Definições, Acerca.

```bash
npm test
npm run test:e2e
npm run build
```

`npm test` corre a formatação, o texto das etiquetas, a criação das marcações em lotes, o CSV, as áreas em planta, os metros lineares, os atributos de produto, a leitura da seleção e o endereço do relatório. `npm run test:e2e` abre os modos de demonstração no Chromium. Para voltar a gerar as imagens de `docs/imagens/`:

```bash
npx playwright test tests/e2e/screenshots.spec.ts tests/e2e/projeto-screenshots.spec.ts
```

A publicação está em `.github/workflows/pages.yml`. Corre em cada push para `main` e para ramos `cursor/*`, e também com **workflow_dispatch**. O botão de execução manual no separador Actions só aparece quando o fluxo já está no ramo predefinido (`main`); até lá, um push para o ramo da extensão volta a lançar a publicação. O site é compilado com a base `/tc-consultar-objetos/`.

Nas definições do repositório, **Settings → Pages → Build and deployment → Source** tem de ser **GitHub Actions**. Sem isso o fluxo falha com «Get Pages site failed» e o manifesto ainda não existe. Quem ativar o Pages pode ter de permitir o ramo `cursor/consultar-objetos-b8f8` em **Settings → Environments → github-pages → Deployment branches**, para a publicação deste ramo funcionar antes do merge. Depois de ativar, use **Re-run** no fluxo falhado. O token usado para abrir este pedido de integração não tem permissão de administração do repositório, por isso não consegue ligar o Pages sozinho.

## Versão

1.4.0
