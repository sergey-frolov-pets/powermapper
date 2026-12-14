!! Limpar os dados do site apaga a biblioteca: guarde um JSON ou ZIP fora do navegador.

# PowerMap Studio — guia

Editor de mapas de influência no navegador: [powermap.code2graph.ru](https://powermap.code2graph.ru).
Cartões e ligações movem-se com o rato. O documento fica no navegador e não vai para um servidor.

Esta página abre pelo ícone «?» ao lado da versão.

As imagens mostram a interface em inglês.

![Barra lateral em inglês](/guide/sidebar.png)

---

## Mapa

Botões do bloco Mapa.

- ![Mapa novo](/guide/btn-new.png) **Mapa novo.** Um documento vazio. Se a biblioteca estiver vazia, a tela oferece as mesmas ações e «Abrir exemplo».
- ![Importar](/guide/btn-import.png) **Importar.** Mermaid (texto `.mmd`), Excel ou CSV, pasta de fotos, JSON (`.powermap.json`), cópia ZIP da biblioteca.

![Menu de importação](/guide/menu-import.png)

- ![Exportar](/guide/btn-export.png) **Exportar.** Tamanho da imagem (automático, ou largura/altura e fundo transparente; o outro lado segue a proporção), SVG, PNG, `.mmd`, JSON, ZIP de toda a biblioteca com fotos.

![Menu de exportação](/guide/menu-export.png)

- ![Propriedades](/guide/btn-props.png) **Propriedades do mapa.** Nome, empresa, versão, tema e outros campos. As definições podem sair num JSON à parte.
- ![Texto Mermaid](/guide/btn-mermaid.png) **Texto Mermaid.** O código do diagrama numa janela.
- ![Desfazer](/guide/btn-undo.png) ![Refazer](/guide/btn-redo.png) **Desfazer e refazer.** Na barra lateral e, em ecrã largo, botões semitransparentes no canto superior direito da tela. A dica nomeia a última ação.
- ![SVG](/guide/btn-svg.png) ![PNG](/guide/btn-png.png) ![Copiar PNG](/guide/btn-copy.png) ![Tamanho](/guide/btn-size.png) **Imagem ao lado de desfazer.** Baixar SVG, baixar PNG, copiar PNG, abrir tamanho e transparência.

O mapa grava-se sozinho no IndexedDB deste navegador. Limpar os dados do site apaga a biblioteca: guarde um JSON ou ZIP fora.

---

## Biblioteca

Mapas guardados sob o bloco Mapa. Na imagem é o bloco Library.

- Pastas: criar, renomear, aninhar, apagar. Uma pasta pode ter senha: é preciso escrevê-la para expandir e ver os mapas. Depois de recolher, a senha é pedida de novo.
- Arraste um mapa para uma pasta. Vários mapas selecionam-se para mover ou apagar juntos.
- O nome muda no lugar. Abrir um mapa põe-no na tela.

---

## Tela

![Tela em inglês](/guide/canvas.png)

- Arraste um cartão ou um grupo. Ao mover, pode colar aos vizinhos: aparece um guia.
- Um pino fixa o cartão: a disposição automática que mantém pinos não o move.
- Um clique seleciona. Um clique a acrescentar (ou o modo vários em baixo à direita) forma um grupo.
- Uma moldura do rato seleciona vários cartões.
- Duplo clique ou o inspetor abre o painel: pessoa, foto, ligação, ponto na linha.
- Painel de botões: clique direito num cartão, numa ligação ou na tela vazia. No ecrã tátil, toque longo. Um toque curto só seleciona. Os seis pontos no topo são a pega: por eles se arrasta o painel. Nele: cartão novo, grupo, colar, ligação e propriedades da seleção.
- A ligação arrasta-se de cartão a cartão. A linha dobra-se, a legenda move-se, pontos entram e saem. O tipo de linha está em Ferramentas.
- A roda faz zoom. Espaço e o botão esquerdo, ou o botão do meio, deslocam. Setas movem 8 px; com Shift, 40 px.
- Barra em baixo à direita: cadeado, seleção múltipla, encaixar o mapa, zoom em percentagem, minimapa. O botão de vista abre um mapa pequeno; o texto segue o idioma da interface.

![Barra de zoom](/guide/canvas-tools.png)
- Delete ou Backspace apaga a seleção depois de confirmar. Enter confirma, Esc cancela.

Uma tela vazia oferece um mapa novo, a biblioteca ou um exemplo, e importar.

---

## Vista e ferramentas

- ![Cartões completos](/guide/btn-full.png) ![Compactos](/guide/btn-compact.png) **Cartões.** Completos (foto, cargo, faixas) ou linhas compactas.
- ![Legenda](/guide/btn-legend.png) **Legenda.** Na vista completa.
- ![Tabela](/guide/btn-comms.png) **Tabela de comunicações.** Uma tabela à parte das pessoas na tela.
- ![Alinhar](/guide/btn-align.png) **Alinhar.** Aperta a disposição sem tirar pinos.
- ![Auto](/guide/btn-layout.png) **Disposição automática** (`L`). Dispõe de novo; um segundo botão pode tirar os pinos.
- ![Faixas](/guide/btn-chips.png) **Faixas.** Construtor de chips (influência, ação, atitude e próprios).
- **Tipos de ligação.** Nome, cor, linha, seta. Criar, editar, apagar.

---

## Excel e fotos

1. Importar → Excel. Livro ou CSV. No mínimo a coluna **name** (ou **id** e **name**).
2. Associe os cabeçalhos. Nomes como «ФИО» e «влияние» preenchem-se sozinhos. A coluna de uma propriedade chama-se como o **id** da secção ou como a sua legenda (`role` ou `Роль`, `budget` ou `Бюджет`).
3. Estratégia: substituir o mapa, fundir por id ou fundir por nome.
4. Importar → Fotos. Pasta ou ZIP. JPG, PNG, WebP, HEIC (HEIC é convertido). O ficheiro deve coincidir com `photo` ou com o nome (`ivanov.jpg`). Fotos a mais ligam-se à mão.

| Coluna | Sentido |
|---|---|
| `id`, `name`, `title` | identificador, nome, cargo |
| `role`, `influence`, `action`, `attitude` | códigos de papel e faixas |
| `team`, `reports_to` | equipa e hierarquia |
| `link_to`, `link_type`, `link_label` | ligação de influência |
| `photo` | nome do ficheiro da foto |
| `notes`, `counterpart`, `gender` | notas, contraparte, género |

---

## Apresentação

Bloco Apresentação na barra lateral, com um mapa aberto.

- ![Início](/guide/btn-present.png) **Início** (`P`) monta cenas: vista geral, equipas, pessoas, ligações. Outro toque fecha o leitor.
- ![Editar](/guide/btn-present-edit.png) **Editar** abre as cenas para mudar, não só para ver.
- ![Reconstruir](/guide/btn-rebuild.png) **Cenas de novo** reconstrói a faixa. O mesmo botão está na tela durante a reprodução.
- ![GIF](/guide/btn-gif.png) ![HTML](/guide/btn-html.png) **GIF** e **HTML** aparecem quando já há faixa. HTML é um leitor autónomo com autocolantes e notas.
- Na tela: espaço inicia e pausa, setas esquerda e direita mudam o quadro, `F` é ecrã inteiro. Autocolantes, setas e legendas movem-se ao editar.
- As cenas ficam no documento e viajam com `.powermap.json`.

---

## Ficheiros

- **JSON** — o documento completo `.powermap.json`.
- **.mmd** — diagrama Mermaid. Perfil code2graph sem coordenadas, ou powermap com `x`, `y` e pino.
- **ZIP** — toda a biblioteca e as fotos. Restaurar substitui a biblioteca local pelo arquivo.
- **SVG e PNG** — imagem para imprimir e colar. Fundo transparente e tamanho definem-se na exportação.

Copiar: Ctrl+C põe os cartões selecionados (e as ligações entre eles) na área de transferência. Ctrl+V cola. Um toque no vazio oferece colar, um cartão novo, um grupo ou inserir `.mmd`.

---

## Atalhos

| Atalho | Ação |
|---|---|
| Ctrl+Z / Ctrl+Shift+Z ou Ctrl+Y | desfazer / refazer |
| Delete / Backspace | apagar a seleção |
| Enter / Esc | confirmar / cancelar uma exclusão |
| Ctrl+C / Ctrl+V | copiar / colar |
| `L` | disposição automática com pinos |
| `P` | apresentação |
| Esc | limpar a seleção, fechar uma janela ou sair da reprodução |
| setas / Shift+setas | mover 8 px / 40 px |
| espaço + botão esquerdo, botão do meio | deslocar |
| roda | zoom |
| na reprodução: espaço, ←/→, `F` | pausa, quadro, ecrã inteiro |

A mesma lista abre no fundo da barra lateral, em Atalhos. Num ecrã estreito, as legendas dos botões aparecem no toque longo.

![Atalhos em inglês](/guide/shortcuts.png)
