// Datas no fuso de Brasília, no formato AAAA-MM-DD (usado pelo foguinho).
const FORMATO = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  
  // "agora", "há 5 min", "há 3 h", "há 2 d" ou a data (publicações e comentários).
  export function tempoRelativo(iso, agora = Date.now()) {
    const data = new Date(iso);
    if (Number.isNaN(data.getTime())) return '';
    const minutos = Math.floor((agora - data.getTime()) / 60000);
    if (minutos < 1) return 'agora';
    if (minutos < 60) return `há ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `há ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias < 7) return `há ${dias} d`;
    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  }

  export function hoje() {
    return FORMATO.format(new Date());
  }
  
  export function diaAnterior(dia) {
    const data = new Date(`${dia}T12:00:00Z`);
    data.setUTCDate(data.getUTCDate() - 1);
    return data.toISOString().slice(0, 10);
  }
  
  // Quantos dias a pessoa está na plataforma (o dia do cadastro conta como 1).
  export function diasDesde(iso) {
    if (!iso) return 0;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return 0;
    const inicio = new Date(`${FORMATO.format(parsed)}T12:00:00Z`);
    const agora = new Date(`${hoje()}T12:00:00Z`);
    return Math.max(1, Math.round((agora - inicio) / 86400000) + 1);
  }
  
  // A sequência só vale se o último acesso foi hoje ou ontem; senão, a chama apagou.
  export function sequenciaAtual(perfil) {
    if (!perfil) return 0;
    const dia = hoje();
    if (perfil.ultimoAcesso === dia || perfil.ultimoAcesso === diaAnterior(dia)) {
      return perfil.sequencia || 0;
    }
    return 0;
  }
  
  // Chave da semana (ISO, começa na segunda) para o ranking semanal. Ex.: "s2026_45".
  export function chaveSemana(dia = hoje()) {
    const data = new Date(`${dia}T12:00:00Z`);
    data.setUTCDate(data.getUTCDate() - ((data.getUTCDay() + 6) % 7) + 3); // quinta-feira da semana
    const ano = data.getUTCFullYear();
    const quatroDeJaneiro = new Date(Date.UTC(ano, 0, 4, 12));
    const semana =
      1 + Math.round(((data - quatroDeJaneiro) / 86400000 - 3 + ((quatroDeJaneiro.getUTCDay() + 6) % 7)) / 7);
    return `s${ano}_${String(semana).padStart(2, '0')}`;
  }
  
  // Chave do mês para o ranking mensal. Ex.: "m2026_11".
  export const chaveMes = (dia = hoje()) => `m${dia.slice(0, 4)}_${dia.slice(5, 7)}`;