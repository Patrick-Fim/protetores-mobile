# [Segurança] Regras de missão só no app: entrar em missão encerrada, concluir sem foto e inscrever terceiros

**Labels sugeridas:** security, severity: low
**Achados:** F8, F9

## Descrição
Várias regras das missões só existem em JavaScript:
- entrar em missão encerrada ou vencida;
- o criador entrar na própria missão;
- concluir sem foto de comprovação;
- criar missão já com outras pessoas em `participantIds`, `aprovados` ou `concluidoPor`.

**Por que é explorável:** com gravações diretas no Firestore, a regra só confere que cada um entra/conclui por si mesmo (`soEuEntrei`/`soEuConclui`) e, na criação, apenas o `creatorUid`.

## Evidência
- `src/lib/servicos.js:453`, `:465`, `:473` e `src/lib/missoes.js:17`: checagens só no navegador.
- `firestore.rules:180-182`: a foto só é conferida se `comprovacoes` mudar.
- `firestore.rules:125-126`:
~~~
allow create: if logado() && request.resource.data.creatorUid == request.auth.uid;
~~~

## Impacto
Estatísticas e conquistas infladas (soma com a issue de XP). Pessoas aparecem inscritas e ganham acesso ao chat de missões em que nunca entraram.

## Sugestão de correção
- Ao entrar: `resource.data.get('status','') != 'Concluída'`, `request.auth.uid != resource.data.creatorUid` e prazo não vencido.
- Ao concluir: exigir `request.resource.data.comprovacoes[request.auth.uid].imagemId is string`.
- Na criação: `participantIds`, `aprovados`, `concluidoPor` e `pedidos` vazios, e `participants == 0`.

## Critérios de aceite
- [ ] Entrar em missão "Concluída" por script é recusado.
- [ ] Concluir sem `comprovacoes[uid]` é recusado.
- [ ] Criar missão com terceiros em `participantIds` é recusado.
- [ ] Criar, entrar e concluir pelo app continuam funcionando.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
