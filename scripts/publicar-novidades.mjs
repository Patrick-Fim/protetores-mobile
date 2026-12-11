// Publica as novidades de scripts/novidades.json na coleção "novidades" do Firestore
// (uma por versão; o painel do Início mostra as dos últimos 14 dias).
//
// Uso:  npm run novidades
//
// Usa o login do Firebase CLI desta máquina (firebase login). As regras do banco não deixam
// ninguém gravar novidades pelo app; só essa credencial da equipe do projeto consegue.
// Publicar de novo a mesma versão só atualiza o texto (o id do documento é a versão).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJETO = 'protetores-da-terra-c5f97';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const novidades = JSON.parse(fs.readFileSync(path.join(raiz, 'scripts/novidades.json'), 'utf8'));
const versaoApp = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')).version;

// ---- Conferência do arquivo ----
const SEMVER = /^\d+\.\d+\.\d+$/;
const vistas = new Set();
for (const n of novidades) {
  const onde = `novidade ${n.versao || '(sem versão)'}`;
  if (!SEMVER.test(n.versao || '')) throw new Error(`${onde}: versão precisa ser no formato 1.2.3`);
  if (vistas.has(n.versao)) throw new Error(`${onde}: versão repetida`);
  vistas.add(n.versao);
  if (Number.isNaN(Date.parse(n.data))) throw new Error(`${onde}: data inválida`);
  if (typeof n.titulo !== 'string' || !n.titulo.trim() || n.titulo.length > 80) throw new Error(`${onde}: título de 1 a 80 letras`);
  if (!Array.isArray(n.itens) || n.itens.length < 1 || n.itens.length > 12) throw new Error(`${onde}: de 1 a 12 itens`);
  for (const item of n.itens) {
    if (typeof item.texto !== 'string' || !item.texto.trim() || item.texto.length > 200) throw new Error(`${onde}: cada item precisa de texto (até 200 letras)`);
    if (item.emoji !== undefined && (typeof item.emoji !== 'string' || item.emoji.length > 8)) throw new Error(`${onde}: emoji inválido`);
  }
}
if (!vistas.has(versaoApp)) {
  console.warn(`Aviso: a versão do package.json (${versaoApp}) não tem novidade em scripts/novidades.json.`);
}

// ---- Credencial do Firebase CLI ----
const arquivoLogin = path.join(os.homedir(), '.config/configstore/firebase-tools.json');
const lerToken = () => {
  const t = JSON.parse(fs.readFileSync(arquivoLogin, 'utf8')).tokens || {};
  return t.expires_at > Date.now() + 60_000 ? t.access_token : null;
};
let token = fs.existsSync(arquivoLogin) ? lerToken() : null;
if (!token) {
  // Qualquer comando do CLI renova o token salvo.
  execSync('npx --yes firebase-tools@latest projects:list', { stdio: 'ignore', cwd: raiz });
  token = lerToken();
}
if (!token) throw new Error('Sem login no Firebase CLI. Rode: npx firebase-tools login');

// ---- Envio (API REST do Firestore) ----
const valor = (v) => {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor) } };
  if (v && typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } };
  return { stringValue: String(v) };
};

for (const n of novidades) {
  const doc = {
    versao: n.versao,
    titulo: n.titulo.trim(),
    data: new Date(n.data),
    itens: n.itens.map((i) => (i.emoji ? { emoji: i.emoji, texto: i.texto.trim() } : { texto: i.texto.trim() })),
  };
  const url = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents/novidades/${n.versao}`;
  const resposta = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'x-goog-user-project': PROJETO },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, valor(v)])) }),
  });
  if (!resposta.ok) throw new Error(`Falha ao publicar ${n.versao}: ${resposta.status} ${await resposta.text()}`);
  console.log(`publicada ${n.versao} · ${n.titulo}`);
}
