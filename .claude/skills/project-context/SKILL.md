---
name: project-context
description: Memória do projeto Caninde. Domínio (municípios, empresas, opt-in LGPD, cnpj.ws), mapa dos módulos, estado das histórias HU-xx e armadilhas conhecidas. Use antes de planejar ou implementar qualquer história, e para saber o que já existe.
---

# Contexto do projeto Caninde

O `CLAUDE.md` traz a stack e as convenções, e os ADRs em `docs/adr/` trazem as decisões. Esta skill guarda o resto, ou seja, o que muda conforme o app cresce. Leia só o arquivo de que precisar:

| Arquivo                                            | Conteúdo                                                  |
| -------------------------------------------------- | --------------------------------------------------------- |
| [reference/dominio.md](reference/dominio.md)       | Glossário, papéis, regras de negócio e decisões de escopo |
| [reference/modulos.md](reference/modulos.md)       | O que cada módulo da API já tem e o que falta             |
| [reference/historias.md](reference/historias.md)   | Como ler o quadro do GitHub e a ordem das histórias       |
| [reference/armadilhas.md](reference/armadilhas.md) | Erros já cometidos e como evitá-los                       |

## Como manter

Esta skill cresce com o app. Ao terminar uma história (skill `build`) ou ao descobrir algo que não está escrito:

- Atualize `modulos.md` com o que passou a existir.
- Registre em `armadilhas.md` todo erro que custou uma rodada. Escreva uma linha com o sintoma e a correção.
- Registre em `dominio.md` toda regra de negócio nova que saiu de uma conversa ou de uma issue.

Não copie para cá o que já está no `CLAUDE.md`, nos ADRs ou no código. Aponte para o arquivo.
