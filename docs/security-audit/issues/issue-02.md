# [Segurança] Presença, stories vencidos e perfis expostos além do que o app promete

**Labels sugeridas:** security, severity: low
**Achados:** F2, F3, F4

## Descrição
- `presenca/{uid}` (online, visto por último, não perturbe) é legível por qualquer conta. O app diz que é "visível para os amigos".
- Stories vencidos não são apagados e a coleção pode ser listada sem login. O "some em 24 h" é só um filtro do app.
- A base inteira de perfis (cidade, último acesso, histórico) pode ser baixada sem login.

**Por que é explorável:** as regras usam `allow read: if logado()` e `allow read: if true` sem restringir a listagem.

## Evidência
- `firestore.rules:617-618` e `src/lib/presenca.js:66`
- `firestore.rules:736-738` e `src/lib/stories.js:43`
- `firestore.rules:142-144`

## Impacto
Acompanhamento da rotina de qualquer pessoa, recuperação de stories que deveriam ter sumido e coleta em massa de perfis.

## Sugestão de correção
- Presença: `allow read: if request.auth.uid == uid || get(/amizades/$(par)).data.status == 'aceita'`, montando o par ordenado nas regras.
- Stories: política de TTL (ou limpeza periódica) e listagem só com `resource.data.expiraEm > request.time.toMillis()`.
- Perfis: mover cidade e último acesso para um documento com leitura restrita.

## Critérios de aceite
- [ ] Quem não é amigo não lê `presenca/{uid}`.
- [ ] Stories vencidos não aparecem em consulta direta.
- [ ] Ranking e perfis públicos continuam funcionando.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
