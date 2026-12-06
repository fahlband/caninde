# Histórias (quadro do GitHub)

O quadro é a lista de funcionalidades: https://github.com/orgs/fahlband/projects/1. O número da issue é igual ao da linha do quadro (por exemplo, issue #48 = HU-15.2).

## Como ler

```bash
# Lista com status
gh project item-list 1 --owner fahlband --format json --limit 200 \
  | jq -r '.items[] | "\(.content.number)\t\(.status)\t\(.content.title)"'

# Uma história: descrição, critérios de aceitação e a história-mãe
gh issue view <n> --json title,body,parent
```

As sub-tarefas (HU-xx.y) costumam vir sem corpo. Nesse caso, os critérios de aceitação estão na história-mãe (`parent`).

## Ordem sugerida (dependências)

A experiência do consumidor vem antes da fonte real de dados (ADR-0005). Até a HU-05, tudo roda sobre o seed fictício (`db:seed`).

1. Sprint 1. HU-02.x: modelo de dados. HU-02.7: porta `FonteEmpresas` e seed fictício. HU-06: segmentos.
2. Sprint 2: fatia vertical do consumidor. HU-08.x (autenticação), HU-15 (busca textual), HU-30 (tela de busca), HU-22 e HU-31 (lista, mapa e ficha).
3. Sprint 3: lado da empresa e IA. HU-09 a HU-13 (reivindicação, perfil, opt-in e gestão), HU-17, HU-18, HU-19 e HU-21.
4. Sprint 4: fonte real e operação. HU-05 (adaptador da fonte escolhida com a prefeitura), HU-07 (cron), HU-14 (geocodificação), HU-20 e HU-24 (analytics e painel), HU-25 a HU-29.

## Itens que não servem para o loop

São itens sem nota automática: HU-04 (escopo e LGPD), HU-21 (roteiro de qualidade da IA), HU-28 (documentação) e HU-29 (demo). Faça-os com um prompt comum, não com a skill `build`.
