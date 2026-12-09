# [Segurança] Base de perfis pública: decidir se ranking e perfis exigem login

**Labels sugeridas:** security, severity: info
**Achados:** F4

## Descrição
A base inteira de perfis (nome, anel, XP, cidade, data do último acesso e histórico de missões) pode ser listada sem login. É uma escolha de produto: ranking, perfis e estatísticas da página inicial são abertos a visitantes. O e-mail não fica no perfil.

**Por que importa:** qualquer pessoa coleta todos os perfis de uma vez, o que facilita spam e engenharia social.

## Evidência
- `firestore.rules:193-195` (`allow read: if true`)
- `src/lib/servicos.js:310-339`: ranking e times leem até 1000 perfis no navegador

## Sugestão de correção
- Se visitantes não precisarem ver ranking e perfis: `allow read: if logado()` em `usuarios/{uid}` e pedir login nessas telas.
- Se precisarem: manter público e não guardar no perfil nada além do que a tela mostra.

## Critérios de aceite
- [ ] Decisão de produto registrada (ranking e perfis públicos ou só com login).
- [ ] Se for só com login: listar `usuarios` sem token é recusado e as telas pedem login.

_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_
