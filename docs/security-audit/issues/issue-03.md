# [Segurança] Mensagens aceitam "publicação compartilhada" e citação forjadas em nome de outra pessoa

**Labels sugeridas:** security, severity: low
**Achados:** F10, F11

## Descrição
O cartão de "publicação compartilhada" (`post`) e a citação de resposta (`resposta`) de uma mensagem são desenhados com dados escritos pelo próprio remetente. Dá para mostrar "Fulano publicou X", com nome e foto de outra pessoa, sem esse post existir. O id do post também entra no link sem `encodeURIComponent`.

**Por que é explorável:** as regras de mensagem (conversa, time e missão) não validam `post` nem `resposta`.

## Evidência
- `firestore.rules:257-262` (conversas), `214-218` (missão) e `272-276` (time): `post`/`resposta` sem validação.
- `src/components/BolhaMensagem.jsx:182`:
~~~
to={`/post?id=${mensagem.post.id}`}
~~~
- `src/components/BolhaMensagem.jsx:197-200`: nome, foto e texto vêm da mensagem.

## Impacto
Desinformação e falsificação de autoria dentro dos chats.

## Sugestão de correção
- Guardar só `post.id` e `resposta.id` e desenhar o cartão a partir do documento real. Ou validar nas regras com `get(/posts/$(post.id))` que `autorUid` e `texto` batem.
- `encodeURIComponent(mensagem.post.id)` no link.

## Critérios de aceite
- [ ] Mensagem com `post` de um post inexistente (ou com autor diferente) é recusada ou não é exibida como publicação.
- [ ] Link do cartão usa o id codificado.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
