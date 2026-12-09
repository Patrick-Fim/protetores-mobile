# [Segurança] XP, ranking, conquistas e loja podem ser manipulados pelo próprio usuário

**Labels sugeridas:** security, severity: medium
**Achados:** F6

## Descrição
XP, conquistas e compras da loja são calculados no navegador. A regra do perfil limita cada gravação a +50 XP, mas não a frequência, e aceita qualquer valor nos campos de conquista e na lista de itens.

**Por que é explorável:** gravando direto no Firestore, uma conta repete +50 XP em laço (topo dos rankings geral, semanal e mensal), escreve conquistas que não tem (`concluidas`, `aneisConcluidos`, `missoesCriadas`...) e adiciona itens da loja sem aumentar `xpGasto`.

## Evidência
- `firestore.rules:105-118`
~~~
allow update: if logado() && request.auth.uid == uid
  && request.resource.data.get('xp', 0) - resource.data.get('xp', 0) <= 50
  ...
  && request.resource.data.get('itens', []).size() <= 40
~~~
- `src/lib/loja.js:54-58`: preço e nível conferidos só no app.
- `src/lib/servicos.js:81-86`: `aplicarXp` roda no navegador.

## Impacto
Ranking e gamificação sem valor de verdade. Itens pagos com XP saem de graça.

## Sugestão de correção
- Ideal: Cloud Functions (plano Blaze) concedem XP e conquistas a partir das ações reais. As regras passam a recusar esses campos vindos do cliente.
- No plano gratuito:
  - tabela de preços nas regras: o item novo de `itens` exige que `xpGasto` suba exatamente o preço dele;
  - limite de frequência: `xpEm == request.time` e `request.time > resource.data.xpEm + duration.value(5, 's')` quando o XP muda;
  - campos de conquista só mudam junto com a ação correspondente (ex.: `concluidas` só cresce no mesmo lote em que `missoes/{id}.concluidoPor` recebe o uid, via `getAfter`).

## Critérios de aceite
- [ ] Gravar +50 XP duas vezes seguidas por script é recusado.
- [ ] Adicionar item à loja sem o aumento correspondente de `xpGasto` é recusado.
- [ ] Alterar `concluidas`/`aneisConcluidos` sem concluir a missão é recusado.
- [ ] Os fluxos normais (publicar, check-in, missões, loja) continuam dando XP.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
