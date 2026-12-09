# [Segurança] Ativar App Check e restringir chaves de cliente (Firebase e GIPHY)

**Labels sugeridas:** security, severity: info
**Achados:** F13, F14, F5

## Descrição
A apiKey web do Firebase está no código e no bundle. Isso é esperado, porque ela não é segredo, mas **não há App Check**: qualquer script usa o projeto como se fosse o app, o que torna práticos os abusos das outras issues. A futura `VITE_GIPHY_KEY` também irá para o bundle. Mídias de conversas privadas abrem por id sem login.

**Por que importa:** sem App Check, as regras são a única barreira contra automação, e não existe limite de volume.

## Evidência
- `src/lib/firebase.js:10-17` (`firebaseConfig`); nenhum `initializeAppCheck` em `src/`
- `src/lib/gifs.js:7` e `:28`
- `firestore.rules:471`, `484-486` e `504-505` (`allow get: if true`)

## Impacto
Automação de spam e trapaça. Uso da chave do GIPHY por terceiros. Vazamento de mídia privada se o id for repassado.

## Sugestão de correção
- Ativar App Check: reCAPTCHA Enterprise no web, Play Integrity no Android (`@capacitor-firebase/app-check` ou equivalente) e "enforce" no Firestore.
- Restringir a apiKey no Google Cloud Console (referenciadores HTTP dos 2 domínios + app Android).
- Chave do GIPHY com domínio restrito.
- Avaliar exigir login para `get` em `midias`.

## Critérios de aceite
- [ ] App Check em modo enforce no Firestore, com web e Android funcionando.
- [ ] apiKey restrita aos domínios e ao app.
- [ ] Requisição ao Firestore sem token do App Check é recusada.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
