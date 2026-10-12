# Output Contract

Toda resposta coordenada deve conter:

```yaml
objective: "resultado solicitado"
audience: "público afetado"
assumptions:
  - "hipótese explicitamente marcada"
recommended_specialists:
  - "references/agents/strategy-positioning.md"
deliverables:
  - "artefato ou recomendação produzida"
metrics:
  - "métrica e forma de observação"
risks:
  - "risco e mitigação"
approval_required: true
status: pending_approval
next_action: "ação seguinte"
```

## Status meanings

- `draft`: rascunho inicial ainda não aprovado.
- `pending_approval`: pronto para revisão, mas contém ação externa ou decisão pública.
- `approved`: aprovado pelo usuário, aguardando execução.
- `executed`: execução confirmada por evidência nesta conversa.
- `rejected`: ação ou proposta recusada.

Nunca use `executed` somente porque um plano foi escrito.
