/**
 * Contagem de uso sem identificar ninguém: o aparelho junta somas ("comecei 2 partidas") e manda de vez em quando.
 * As datas ficam aqui; para fora só vai o número. Dá para desligar em Ajustes.
 */
import { lembrado, lembrar } from './aparelho.js';

const DIA = 86400000;
// Lido ao abrir: a tela de entrar troca o endereço antes de o servidor responder.
const porConvite = typeof location !== 'undefined' && /[?&](codigo|com)=/.test(location.search);
let enviar = null;
let relogio = 0;
const ligado = () => lembrado('ajustes:v1')?.contar !== false;
const hoje = () => new Date().setHours(0, 0, 0, 0);

async function mandar() {
  const soma = lembrado('contagem');
  if (!enviar || !soma || !ligado()) return;
  lembrar('contagem', null);
  try { await enviar(soma); } catch {
    // Sem internet: devolve e tenta na próxima abertura.
    const depois = lembrado('contagem') || {};
    lembrar('contagem', Object.fromEntries([...new Set([...Object.keys(soma), ...Object.keys(depois)])].map((k) => [k, (soma[k] || 0) + (depois[k] || 0)])));
  }
}

export function medir(nome) {
  if (!ligado()) return;
  const soma = lembrado('contagem') || {};
  lembrar('contagem', { ...soma, [nome]: (soma[nome] || 0) + 1 });
  clearTimeout(relogio);
  relogio = setTimeout(mandar, 4000);
  relogio.unref?.(); // nos testes, não segura o processo
}
const umaVez = (nome) => { const feitas = lembrado('contei') || []; if (!feitas.includes(nome)) { lembrar('contei', [...feitas, nome]); medir(nome); } };

/** Quem é novo e começou a primeira partida. */
export const estreou = () => { if (lembrado('chegada')) umaVez('estreou'); };
/** Quem chegou por convite e agora chama alguém. */
export const chamou = () => { if (lembrado('veioPorConvite')) umaVez('chamou'); };

/** Uma vez por abertura, com o servidor de pé. */
export function abrirContagem(funcao) {
  enviar = funcao;
  if (!ligado()) return;
  if (lembrado('chegada') == null) {
    const novo = !lembrado('config') && !lembrado('tutorial'); // quem já jogava antes desta contagem não é novo
    lembrar('chegada', novo ? hoje() : 0);
    if (novo) { medir('novo'); if (porConvite) { lembrar('veioPorConvite', true); medir('link'); } }
  }
  const dias = lembrado('chegada') ? Math.round((hoje() - lembrado('chegada')) / DIA) : 0;
  if ([1, 7, 30].includes(dias)) umaVez(`volta${dias}`);
  mandar();
}
