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

1. HU-02.x: modelo de dados (base de tudo)
2. HU-08.x: autenticação e papéis. As rotas protegidas dependem disso.
3. HU-05.x e HU-06: carga do cnpj.ws e segmentos
4. HU-10, HU-11 e HU-12: reivindicação, perfil e opt-in
5. HU-14 e HU-15: localização e busca textual
6. HU-17, HU-18 e HU-19: IA, voz e ranking
7. HU-20, HU-24 e HU-25: analytics, painel e custo da IA
8. HU-30 e HU-31: telas

## Itens que não servem para o loop

São itens sem nota automática: HU-04 (escopo e LGPD), HU-21 (roteiro de qualidade da IA), HU-28 (documentação) e HU-29 (demo). Faça-os com um prompt comum, não com a skill `build`.
