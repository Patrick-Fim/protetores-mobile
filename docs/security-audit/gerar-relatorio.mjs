// Gera o relatório de auditoria em PDF (A4) a partir de achados.mjs.
//
//   node docs/security-audit/gerar-relatorio.mjs
//
// Não instala nada: monta um HTML com os gráficos em SVG e imprime com o Edge ou o Chrome
// já instalados (modo headless, via DevTools Protocol, usando o WebSocket nativo do Node 22+).
// Saídas nesta pasta: relatorio-auditoria-seguranca.pdf e issues/issue-NN.md (texto das issues).
// Se existir confirmacoes.json (gerado por confirmar-achados.cjs), o resultado entra no relatório.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { meta, SEVERIDADES, COR_FORTE, stack, CATEGORIAS, achados, pontosFortes, fracos, recomendacoes, issues, cobertura } from './achados.mjs';

const PASTA = dirname(fileURLToPath(import.meta.url));
const SAIDA_PDF = join(PASTA, 'relatorio-auditoria-seguranca.pdf');
const TITULO = `Relatório de Auditoria de Segurança — ${meta.projeto}`;

// ---------- utilidades ----------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sev = (id) => SEVERIDADES.find((s) => s.id === id);
const chip = (id) => `<span class="chip" style="background:${sev(id).cor}">${esc(sev(id).rotulo)}</span>`;
// "firestore.rules:370 · 383-385" -> ["firestore.rules:370", "firestore.rules:383-385"]
const locais = (local) => {
  let arquivo = '';
  return local.split(' · ').map((parte) => {
    const m = parte.match(/^(.+?):(.+)$/);
    if (m) { arquivo = m[1]; return parte; }
    return arquivo ? `${arquivo}:${parte}` : parte;
  });
};
const nomeCat = (id) => CATEGORIAS.find((c) => c.id === id).nome;
// Achados com "correcao" já foram corrigidos depois da auditoria: os números e o gráfico
// de severidade mostram o que continua aberto.
const abertos = achados.filter((a) => !a.correcao);
const corrigidos = achados.filter((a) => a.correcao);
const contagem = Object.fromEntries(SEVERIDADES.map((s) => [s.id, abertos.filter((a) => a.sev === s.id).length]));
const CHIP_CORRIGIDO = `<span class="chip" style="background:${COR_FORTE}">Corrigido</span>`;
const confirmacoes = existsSync(join(PASTA, 'confirmacoes.json')) ? JSON.parse(readFileSync(join(PASTA, 'confirmacoes.json'), 'utf8')) : [];

// ---------- gráficos (SVG) ----------
function rosca() {
  const total = abertos.length;
  const r = 70, cx = 95, cy = 95, larg = 30, circ = 2 * Math.PI * r;
  let acumulado = 0;
  const fatias = SEVERIDADES.filter((s) => contagem[s.id] > 0).map((s) => {
    const fracao = contagem[s.id] / total;
    const arco = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.cor}" stroke-width="${larg}"
      stroke-dasharray="${(fracao * circ).toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-acumulado * circ).toFixed(2)}"
      transform="rotate(-90 ${cx} ${cy})"/>`;
    acumulado += fracao;
    return arco;
  });
  const legenda = SEVERIDADES.map(
    (s, i) => `<g transform="translate(215 ${28 + i * 28})"><rect width="14" height="14" rx="3" fill="${s.cor}"/>
      <text x="22" y="12" class="leg">${esc(s.rotulo)}</text><text x="150" y="12" class="leg num" text-anchor="end">${contagem[s.id]}</text></g>`
  ).join('');
  return `<svg viewBox="0 0 380 190" class="grafico" role="img" aria-label="Achados por severidade">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="${larg}"/>${fatias.join('')}
    <text x="${cx}" y="${cy - 2}" text-anchor="middle" class="centro">${total}</text>
    <text x="${cx}" y="${cy + 18}" text-anchor="middle" class="centro-rot">abertos</text>${legenda}</svg>`;
}

function barras() {
  const maxTotal = Math.max(...CATEGORIAS.map((c) => achados.filter((a) => a.cat === c.id).length), 1);
  const x0 = 200, largura = 150, altura = 22, passo = 36;
  const linhas = CATEGORIAS.map((c, i) => {
    const y = 14 + i * passo;
    let x = x0;
    const segs = [...SEVERIDADES.map((s) => ({ cor: s.cor, filtro: (a) => !a.correcao && a.sev === s.id })), { cor: COR_FORTE, filtro: (a) => a.correcao }].map((s) => {
      const n = achados.filter((a) => a.cat === c.id && s.filtro(a)).length;
      if (!n) return '';
      const w = (n / maxTotal) * largura;
      const seg = `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${altura}" fill="${s.cor}"/>`;
      x += w;
      return seg;
    }).join('');
    const total = achados.filter((a) => a.cat === c.id).length;
    return `<text x="${x0 - 10}" y="${y + 15}" text-anchor="end" class="leg">${c.id}. ${esc(c.nome)}</text>
      <rect x="${x0}" y="${y}" width="${largura}" height="${altura}" fill="#F1F5F9"/>${segs}
      <text x="${x + 6}" y="${y + 15}" class="leg num">${total}</text>`;
  }).join('');
  const yLeg = CATEGORIAS.length * passo + 18;
  const legenda = `<g transform="translate(${x0} ${yLeg})"><rect width="12" height="12" rx="2" fill="${COR_FORTE}"/><text x="18" y="10" class="leg">corrigido</text></g>`;
  return `<svg viewBox="0 0 380 ${yLeg + 16}" class="grafico" role="img" aria-label="Achados por categoria">${linhas}${legenda}</svg>`;
}

// ---------- seções ----------
const capa = `
<section class="capa">
  <div class="faixa">Auditoria de segurança</div>
  <h1>Relatório de Auditoria de Segurança</h1>
  <p class="projeto">${esc(meta.projeto)}</p>
  <div class="meta-grade">
    <div><span>Data</span><strong>${esc(meta.data)}</strong></div>
    <div><span>Commit auditado</span><strong>${esc(meta.commit)}</strong></div>
    <div><span>Achados abertos</span><strong>${abertos.length}</strong></div>
    <div><span>Corrigidos (P1 a P3)</span><strong>${corrigidos.length}</strong></div>
    <div><span>Pontos fortes</span><strong>${pontosFortes.length}</strong></div>
  </div>
  <h2>Escopo auditado</h2>
  <ul class="escopo">
    <li><strong>Repositório:</strong> ${esc(meta.repositorio)}, todos os arquivos versionados (src/, firestore.rules, firebase.json, index.html, public/, android/, capacitor.config.ts, e2e/).</li>
    <li><strong>Regras do banco:</strong> firestore.rules inteiro, bloco por bloco (17 coleções), com ataques e usos normais simulados no simulador oficial de regras do Firebase.</li>
    <li><strong>Histórico git:</strong> os 75 commits, em busca de segredos.</li>
    <li><strong>Produção:</strong> bundle e cabeçalhos HTTP de ${esc(meta.site)}.</li>
    <li><strong>Correções:</strong> ${corrigidos.map((a) => a.id).join(', ')} (prioridades P1 a P3) foram corrigidos logo após a auditoria e revalidados no simulador. As linhas citadas são do código já corrigido; nos achados corrigidos, o trecho mostrado é o vulnerável, do commit ${esc(meta.commit)}.</li>
    <li><strong>Fora do escopo:</strong> configurações do console do Firebase/Google Cloud (não visíveis no código) e testes de intrusão contra o banco de produção.</li>
  </ul>
  <h2>Stack detectada</h2>
  <table class="stack">${stack.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
</section>

<section class="quebra">
  <h2>Nota metodológica: as 5 categorias nesta stack</h2>
  <p>Sem backend próprio, o "servidor" do projeto são as <strong>Firestore Security Rules</strong>. Qualquer pessoa com uma conta pode chamar o banco diretamente (SDK ou REST), pulando o app. Por isso cada categoria foi traduzida para o equivalente no Firebase:</p>
  <table class="metodo">
    <thead><tr><th style="width:24%">Categoria</th><th>Como foi mapeada e verificada</th></tr></thead>
    <tbody>${CATEGORIAS.map((c) => `<tr><td><strong>${c.id}. ${esc(c.nome)}</strong></td><td>${esc(c.mapeamento)}</td></tr>`).join('')}</tbody>
  </table>
  <p class="nota"><strong>Critério de severidade.</strong> Crítica: tomada de conta ou vazamento em massa de dados privados. Alta: acesso ou alteração de dados privados de terceiros. Média: abuso que afeta outras pessoas ou a moderação. Baixa: integridade ou privacidade com impacto limitado. Informativa: boa prática sem exploração direta.</p>
  <p class="nota"><strong>Verificação.</strong> Todo achado ligado às regras foi reproduzido no simulador oficial (<code>firebaserules.googleapis.com</code>, método <code>:test</code>), sem gravar nada no banco. O script <code>confirmar-achados.cjs</code> refaz os testes; os ids F1… e S1… são os mesmos deste relatório. <code>testar-correcoes-p1.cjs</code>, <code>-p2.cjs</code> e <code>-p3.cjs</code> revalidam as correções.</p>
</section>`;

const resumo = `
<section class="quebra">
  <h2>Resumo executivo</h2>
  <div class="kpis">${SEVERIDADES.map((s) => `<div class="kpi" style="border-top-color:${s.cor}"><strong style="color:${s.cor}">${contagem[s.id]}</strong><span>${esc(s.rotulo)}</span></div>`).join('')}
    <div class="kpi" style="border-top-color:${COR_FORTE}"><strong style="color:${COR_FORTE}">${corrigidos.length}</strong><span>Corrigidos</span></div>
    <div class="kpi" style="border-top-color:${COR_FORTE}"><strong style="color:${COR_FORTE}">${pontosFortes.length}</strong><span>Pontos fortes</span></div></div>
  <p class="nota">Os números por severidade contam só os achados ainda abertos (${abertos.length} de ${achados.length}).</p>
  <div class="graficos">
    <figure><figcaption>Achados abertos por severidade</figcaption>${rosca()}</figure>
    <figure><figcaption>Achados por categoria</figcaption>${barras()}</figure>
  </div>
  <div class="destaque">
    <p><strong>Nenhuma falha crítica ou alta.</strong> Ninguém lê conversas, notificações ou dados privados de outra pessoa, ninguém altera ou apaga o que não é seu, não há XSS, e não há segredos no código nem no histórico. Os 19 furos encontrados na revisão anterior foram corrigidos no commit a92ea88 (08/12/2026) e continuam fechados.</p>
    <p><strong>Corrigido na P1 (09/12/2026):</strong> notificações falsas em massa (F1), três contas escondendo conteúdo sem passar pela moderação (F7) e o contador de comentários manipulável (F12). As correções foram feitas nas regras, com pequenos ajustes no app, e validadas no simulador: 43 testes das correções e 55 de regressão.</p>
    <p><strong>Corrigido na P2 (09/12/2026):</strong> XP, ranking, conquistas e loja forjados pelo próprio usuário (F6) e as regras de missão que só o app conferia (F8, F9). Sem servidor, cada ganho de XP agora precisa da ação real gravada junto, a loja confere preço e saldo, e a missão nasce vazia e só aceita quem entra no prazo, com foto para concluir. Validado no simulador: 85 testes da P2 (34 fluxos do app passam e 51 ataques são barrados; 47 desses ataques passavam nas regras antigas), e os 43 da P1 e 55 de regressão continuam passando.</p>
    <p><strong>Corrigido na P3 (09/12/2026):</strong> cartão de publicação e citação forjados nas mensagens (F10, F11), presença lida por quem não é amigo (F2) e stories vencidos abertos a qualquer pessoa (F3). Validado no simulador: 50 testes da P3 (29 fluxos do app passam e 21 ataques são barrados; 20 desses ataques passavam nas regras antigas), e as baterias anteriores continuam passando.</p>
    <p><strong>O que resta</strong> é a base de perfis aberta a visitantes (F4, mantida por decisão de produto) e o endurecimento do projeto no console (App Check e chaves, F13, F14, F5). Sem App Check, ações reais repetidas com várias contas ainda rendem XP, e perfis inflados antes da P2 não foram zerados.</p>
  </div>
</section>`;

const fortesFracos = `
<section class="quebra">
  <h2>Pontos fortes</h2>
  <table class="fortes">
    <thead><tr><th style="width:5%"></th><th style="width:33%">O que está protegido</th><th>Evidência</th></tr></thead>
    <tbody>${pontosFortes.map((p) => `<tr><td><span class="chip" style="background:${COR_FORTE}">${p.cat}</span></td><td><strong>${esc(p.titulo)}</strong></td><td>${esc(p.evidencia)}</td></tr>`).join('')}</tbody>
  </table>
  <p class="nota">O número no chip verde é a categoria (1 a 5).</p>
  <h2>Pontos fracos (riscos centrais)</h2>
  ${fracos.map((f) => `<div class="fraco"><h3>${esc(f.titulo)}</h3><p>${esc(f.texto)}</p></div>`).join('')}
</section>`;

const tabelaAchados = `
<section class="quebra">
  <h2>Achados por categoria</h2>
  ${CATEGORIAS.map((c) => {
    const lista = achados.filter((a) => a.cat === c.id);
    const nCorr = lista.filter((a) => a.correcao).length;
    return `<h3 class="cat">${c.id}. ${esc(c.nome)} <span>${lista.length} ${lista.length === 1 ? 'achado' : 'achados'}${nCorr ? `, ${nCorr} ${nCorr === 1 ? 'corrigido' : 'corrigidos'}` : ''}</span></h3>
    <table class="achados"><thead><tr><th style="width:15%">Severidade</th><th style="width:41%">Arquivo:linha</th><th>Descrição</th></tr></thead>
    <tbody>${lista.map((a) => `<tr${a.correcao ? ' class="corrigida"' : ''}><td>${chip(a.sev)}${a.correcao ? '<br>' + CHIP_CORRIGIDO : ''}</td><td class="mono">${locais(a.correcao ? a.correcao.local : a.local).map(esc).join('<br>')}</td><td><strong>${a.id}</strong> · ${esc(a.titulo)}${a.correcao ? '<br><span class="obs">Corrigido: as linhas ao lado são da correção.</span>' : ''}</td></tr>`).join('')}</tbody></table>`;
  }).join('')}
</section>
<section class="quebra">
  <h2>Detalhamento dos achados</h2>
  ${achados.map((a) => {
    const conf = confirmacoes.filter((c) => c.id.replace(/[a-z]$/, '') === a.id);
    const linhaConf = conf.length
      ? `<p class="conf">Simulador de regras: ${conf.map((c) => c.corrigido ? `${c.id}: o ataque (${esc(c.nome)}) agora é barrado${c.confirmado ? '' : ' (DIVERGENTE)'}` : `${c.id} ${c.confirmado ? 'confirmado' : 'NÃO confirmado'} (${esc(c.nome)})`).join('; ')}.</p>`
      : `<p class="conf">Verificado por leitura do código${a.cat === 4 ? ', do histórico git e do bundle publicado' : ''}.</p>`;
    return `<article class="card" style="border-left-color:${sev(a.sev).cor}">
      <header>${chip(a.sev)} ${a.correcao ? CHIP_CORRIGIDO + ' ' : ''}<strong>${a.id}</strong> · ${esc(a.titulo)}</header>
      <p class="mono local">${a.correcao ? `Onde estava (commit ${esc(meta.commit)}): ` : ''}${locais(a.local).map(esc).join(' · ')} · categoria ${a.cat} (${esc(nomeCat(a.cat))})</p>
      <pre>${esc(a.trecho)}</pre>
      <p><strong>${a.sev === 'info' ? 'Por que importa' : 'Por que é explorável'}:</strong> ${esc(a.porque)}</p>
      <p><strong>Condições:</strong> ${esc(a.condicoes)}</p>
      ${a.correcao ? `<div class="correcao"><p><strong>Correção aplicada</strong> <span class="mono">${locais(a.correcao.local).map(esc).join(' · ')}</span></p><p>${esc(a.correcao.texto)}</p></div>` : ''}${linhaConf}
    </article>`;
  }).join('')}
</section>`;

const secCobertura = `
<section class="quebra">
  <h2>Cobertura: cada coleção do banco</h2>
  <p>Equivalente a "percorrer todas as rotas": cada bloco <code>match</code> de firestore.rules, com quem lê, quem grava e o veredito.</p>
  <table class="cobertura">
    <thead><tr><th style="width:24%">Coleção</th><th style="width:21%">Leitura</th><th>Escrita</th><th style="width:11%">Veredito</th><th style="width:10%">Achados</th></tr></thead>
    <tbody>${cobertura.map(([col, ler, gravar, veredito, refs]) => {
      const cor = veredito === 'ok' ? COR_FORTE : '#D97706';
      return `<tr><td class="mono">${esc(col)}</td><td>${esc(ler)}</td><td>${esc(gravar)}</td><td><span class="chip" style="background:${cor}">${veredito === 'ok' ? 'protegido' : 'ressalva'}</span></td><td>${esc(refs)}</td></tr>`;
    }).join('')}</tbody>
  </table>
  ${confirmacoes.length ? `<h3 class="quebra">Resultado no simulador de regras (${confirmacoes.filter((c) => c.confirmado).length}/${confirmacoes.length} conforme o esperado)</h3>
  <table class="simulador"><thead><tr><th style="width:8%">Id</th><th>Cenário</th><th style="width:20%">Resultado</th></tr></thead>
  <tbody>${confirmacoes.map((c) => `<tr><td class="mono">${esc(c.id)}</td><td>${esc(c.nome)}</td><td>${c.esperado === 'ALLOW' ? '<span class="chip" style="background:#D97706">ataque passa</span>' : `<span class="chip" style="background:${COR_FORTE}">${c.corrigido ? 'barrado (corrigido)' : 'ataque barrado'}</span>`}${c.confirmado ? '' : ' (divergente)'}</td></tr>`).join('')}</tbody></table>` : ''}
</section>`;

const secRecomendacoes = `
<section class="quebra">
  <h2>Recomendações priorizadas</h2>
  ${recomendacoes.map((r) => `<div class="rec${r.concluida ? ' concluida' : ''}"><div class="rec-p">${r.concluida ? '✓ ' : ''}${r.p}</div><div><h3>${esc(r.titulo)} <span>${esc(r.prazo)}</span></h3>
    <ul>${r.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div></div>`).join('')}
</section>`;

const textoIssue = (iss) => `# ${iss.titulo}\n\n**Labels sugeridas:** ${iss.labels.join(', ')}\n**Achados:** ${iss.achados.join(', ')}\n\n${iss.corpo}\n`;
const secIssues = `
<section class="quebra">
  <h2>Issues para o GitHub</h2>
  <p>Uma issue por achado acionável ainda aberto (${corrigidos.map((a) => a.id).join(', ')} já foram corrigidos). Achados triviais do mesmo tema foram agrupados. Copie o texto entre os delimitadores. Os mesmos textos estão em <code>docs/security-audit/issues/</code>, mais fáceis de copiar.</p>
  ${issues.map((iss, i) => `<div class="issue"><div class="delim">--- ISSUE ${i + 1} ---</div><pre>${esc(textoIssue(iss))}</pre><div class="delim">--- FIM ISSUE ${i + 1} ---</div></div>`).join('')}
</section>`;

const css = `
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; color: #0F172A; font-size: 10pt; line-height: 1.45; margin: 0; }
h1 { font-size: 26pt; line-height: 1.15; margin: 6mm 0 2mm; color: #0F172A; }
h2 { font-size: 15pt; color: #0F172A; margin: 0 0 3mm; padding-bottom: 1.5mm; border-bottom: 2px solid #E2E8F0; }
h3 { font-size: 11.5pt; margin: 5mm 0 2mm; }
p { margin: 0 0 2.5mm; }
code, .mono { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 8.5pt; }
.quebra { break-before: page; }
.capa .faixa { display: inline-block; background: ${COR_FORTE}; color: #fff; font-weight: 700; font-size: 8.5pt; letter-spacing: .08em; text-transform: uppercase; padding: 1.2mm 3mm; border-radius: 1.5mm; }
.capa .projeto { font-size: 14pt; color: #334155; margin-bottom: 6mm; }
.capa h2 { margin-top: 7mm; }
.meta-grade { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm; margin-bottom: 2mm; }
.meta-grade div { border: 1px solid #E2E8F0; border-radius: 2mm; padding: 3mm; background: #F8FAFC; }
.meta-grade span { display: block; font-size: 8pt; color: #64748B; text-transform: uppercase; letter-spacing: .05em; }
.meta-grade strong { font-size: 13pt; }
.escopo { margin: 0; padding-left: 5mm; } .escopo li { margin-bottom: 1.2mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 9pt; }
th, td { text-align: left; vertical-align: top; padding: 2mm 2.2mm; border-bottom: 1px solid #E2E8F0; }
thead th { background: #F1F5F9; font-size: 8.5pt; color: #334155; text-transform: uppercase; letter-spacing: .03em; }
tr { break-inside: avoid; }
table.stack th { width: 22%; color: #334155; background: #F8FAFC; }
.nota { font-size: 9pt; color: #334155; background: #F8FAFC; border-left: 3px solid #CBD5E1; padding: 2mm 3mm; }
.chip { display: inline-block; color: #fff; font-weight: 700; font-size: 7.5pt; padding: .6mm 2.2mm; border-radius: 10mm; white-space: nowrap; }
.kpis { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2.5mm; margin: 2mm 0 5mm; }
.kpi { border: 1px solid #E2E8F0; border-top: 4px solid; border-radius: 2mm; padding: 2.5mm; text-align: center; }
.kpi strong { display: block; font-size: 20pt; line-height: 1.1; } .kpi span { font-size: 8pt; color: #475569; }
.graficos { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; }
figure { margin: 0; border: 1px solid #E2E8F0; border-radius: 2mm; padding: 3mm; break-inside: avoid; }
figcaption { font-weight: 700; font-size: 9.5pt; margin-bottom: 2mm; }
.grafico { width: 100%; height: auto; }
.grafico .leg { font-size: 11px; fill: #334155; font-family: 'Segoe UI', Arial, sans-serif; }
.grafico .num { font-weight: 700; }
.grafico .centro { font-size: 30px; font-weight: 800; fill: #0F172A; font-family: 'Segoe UI', Arial, sans-serif; }
.grafico .centro-rot { font-size: 11px; fill: #64748B; font-family: 'Segoe UI', Arial, sans-serif; }
.destaque { margin-top: 5mm; background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 2mm; padding: 3.5mm 4mm; }
.fraco { border: 1px solid #FED7AA; background: #FFF7ED; border-radius: 2mm; padding: 2.5mm 3.5mm; margin-bottom: 3mm; break-inside: avoid; }
.fraco h3 { margin: 0 0 1mm; color: #9A3412; }
h3.cat span { font-weight: 400; color: #64748B; font-size: 9pt; margin-left: 2mm; }
.card { border: 1px solid #E2E8F0; border-left: 5px solid; border-radius: 2mm; padding: 3mm 3.5mm; margin-bottom: 4mm; break-inside: avoid; }
.card header { font-size: 10.5pt; margin-bottom: 1mm; }
.card .local { color: #475569; margin-bottom: 2mm; }
pre { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 7.8pt; line-height: 1.4; background: #0F172A; color: #E2E8F0; border-radius: 1.5mm; padding: 2.5mm 3mm; white-space: pre-wrap; word-break: break-word; margin: 0 0 2.5mm; }
.conf { font-size: 8.5pt; color: #065F46; }
.rec { display: grid; grid-template-columns: 13mm 1fr; gap: 3mm; border: 1px solid #E2E8F0; border-radius: 2mm; padding: 3mm; margin-bottom: 3mm; break-inside: avoid; }
.rec-p { background: #0F172A; color: #fff; font-weight: 800; font-size: 13pt; border-radius: 2mm; display: flex; align-items: center; justify-content: center; height: 11mm; }
.rec h3 { margin: 0 0 1.5mm; } .rec h3 span { font-weight: 400; font-size: 8.5pt; color: #64748B; margin-left: 2mm; }
.rec ul { margin: 0; padding-left: 4.5mm; } .rec li { margin-bottom: 1.2mm; }
.issue { margin-bottom: 5mm; }
.correcao { background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 1.5mm; padding: 2mm 3mm 0.5mm; margin: 1mm 0 2.5mm; }
.correcao .mono { color: #065F46; }
.obs { font-size: 8pt; color: #065F46; }
.rec.concluida { background: #F0FDF4; border-color: #BBF7D0; }
.rec.concluida .rec-p { background: ${COR_FORTE}; font-size: 11pt; }
.kpi span { white-space: nowrap; }
table.achados { table-layout: fixed; }
table.achados td.mono { font-size: 8pt; overflow-wrap: anywhere; }
table.simulador, table.fortes, table.cobertura { font-size: 8.8pt; }
table.cobertura td { padding-top: 1.4mm; padding-bottom: 1.4mm; }
table.simulador td, table.fortes td { padding-top: 1.3mm; padding-bottom: 1.3mm; }
table.simulador td { padding-top: 1mm; padding-bottom: 1mm; }
h3.quebra { margin-top: 0; }
.issue pre { background: #F8FAFC; color: #0F172A; border: 1px solid #CBD5E1; font-size: 7.8pt; }
.delim { font-family: Consolas, monospace; font-weight: 700; font-size: 8.5pt; color: #334155; margin: 1mm 0; }
`;

const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(TITULO)}</title><style>${css}</style></head>
<body>${capa}${resumo}${fortesFracos}${tabelaAchados}${secCobertura}${secRecomendacoes}${secIssues}</body></html>`;

// ---------- issues em Markdown ----------
mkdirSync(join(PASTA, 'issues'), { recursive: true });
// Recria a pasta do zero (issues de achados corrigidos não ficam para trás).
readdirSync(join(PASTA, 'issues')).filter((f) => /^issue-\d+\.md$/.test(f)).forEach((f) => rmSync(join(PASTA, 'issues', f)));
issues.forEach((iss, i) => writeFileSync(join(PASTA, 'issues', `issue-${String(i + 1).padStart(2, '0')}.md`), textoIssue(iss)));

// ---------- impressão em PDF via DevTools Protocol ----------
function acharNavegador() {
  const opcoes = [
    process.env.NAVEGADOR_PDF,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const achado = opcoes.find((p) => existsSync(p));
  if (!achado) throw new Error('Nenhum Edge/Chrome encontrado. Defina NAVEGADOR_PDF com o caminho do executável.');
  return achado;
}

async function imprimir(htmlArquivo) {
  const perfil = mkdtempSync(join(tmpdir(), 'relatorio-pdf-'));
  const nav = spawn(acharNavegador(), ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const wsUrl = await new Promise((ok, falha) => {
      let buffer = '';
      const t = setTimeout(() => falha(new Error('O navegador não abriu a porta de depuração.')), 30000);
      nav.stderr.on('data', (d) => {
        buffer += d;
        const m = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(t); ok(m[1]); }
      });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = falha; });
    let seq = 0;
    const pendentes = new Map();
    const ouvintes = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendentes.has(msg.id)) {
        const { ok, falha } = pendentes.get(msg.id);
        pendentes.delete(msg.id);
        msg.error ? falha(new Error(msg.error.message)) : ok(msg.result);
      } else ouvintes.forEach((f) => f(msg));
    };
    const enviar = (method, params = {}, sessionId) =>
      new Promise((ok, falha) => {
        const id = ++seq;
        pendentes.set(id, { ok, falha });
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });

    const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
    await enviar('Page.enable', {}, sessionId);
    const carregou = new Promise((ok) => ouvintes.push((m) => m.method === 'Page.loadEventFired' && m.sessionId === sessionId && ok()));
    await enviar('Page.navigate', { url: pathToFileURL(htmlArquivo).href }, sessionId);
    await carregou;
    await enviar('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true }, sessionId);

    const cm = 1 / 2.54;
    const estilo = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.5pt; color: #64748B; width: 100%; padding: 0 2cm; display: flex; justify-content: space-between;';
    const { data } = await enviar('Page.printToPDF', {
      paperWidth: 21 * cm, paperHeight: 29.7 * cm,
      marginTop: 2 * cm, marginBottom: 2 * cm, marginLeft: 2 * cm, marginRight: 2 * cm,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="${estilo} border-bottom: .5px solid #E2E8F0; padding-bottom: 2mm; margin: 0 2cm; padding-left: 0; padding-right: 0;"><span>${esc(TITULO)}</span><span>${esc(meta.data)}</span></div>`,
      footerTemplate: `<div style="${estilo}"><span>Confidencial: descreve falhas ainda abertas</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
    }, sessionId);
    ws.close();
    return Buffer.from(data, 'base64');
  } finally {
    nav.kill();
    await new Promise((r) => setTimeout(r, 500));
    try { rmSync(perfil, { recursive: true, force: true }); } catch { /* o navegador ainda pode estar soltando arquivos */ }
  }
}

const temp = mkdtempSync(join(tmpdir(), 'relatorio-html-'));
const htmlArquivo = join(temp, 'relatorio.html');
writeFileSync(htmlArquivo, html);
const pdf = await imprimir(htmlArquivo);
writeFileSync(SAIDA_PDF, pdf);
if (process.argv.includes('--manter-html')) writeFileSync(join(PASTA, 'relatorio.html'), html);
const paginas = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(`PDF: ${SAIDA_PDF}\nPáginas: ${paginas}\nIssues: ${issues.length} arquivos em ${join(PASTA, 'issues')}`);
