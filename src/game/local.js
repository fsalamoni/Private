/** Partida no próprio aparelho: contra IA ou várias pessoas passando o celular. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { aplicar, jogador, novaPartida, quemDecide, visao } from '../engine/engine.js';
import { decidir } from '../engine/ai.js';
import { CORES } from '../engine/data.js';
import { lembrado, lembrar, registrarPartida, rostoLocal, visualLocal } from '../core/aparelho.js';
import { estreou, medir } from '../core/medir.js';
import { NAVIOS } from './navios.js';
import { gravarQuadro, iniciarFita, retomarFita } from './fita.js';

const CHAVE = 'mare:partida:v1';
let naMemoria = null; // sem localStorage (janela anônima, por exemplo) a partida vive só aqui
const guardar = (s) => { naMemoria = s.fim ? null : s; try { if (!s.fim) localStorage.setItem(CHAVE, JSON.stringify(s)); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: joga sem salvar */ } };
export const partidaSalva = () => { try { return naMemoria || JSON.parse(localStorage.getItem(CHAVE)); } catch { return null; } };
/**
 * `capitulo` marca a partida como um capítulo da campanha; partida comum apaga a marca.
 * Valem as regras que o admin deixou, a não ser que a partida traga as suas (a de teste do painel).
 */
export function comecar(config, capitulo = null) {
  const r = lembrado('regras');
  const daCampanha = r && { ...r, vitoria: undefined, regioes: undefined, frotas: undefined }; // cada capítulo já tem o objetivo dele
  const s = novaPartida({ ...config, regras: config.regras ?? (capitulo == null ? r : daCampanha) }); lembrar('config', config); lembrar('capitulo', capitulo); guardar(s); iniciarFita(s); medir('partida'); estreou(); return s;
}
export const capituloEmJogo = () => lembrado('capitulo') ?? null;
/** Passa a jogar um estado pronto, como o que sobra do tutorial. */
export function adotar(s, config) { lembrar('config', config); lembrar('capitulo', null); guardar(s); iniciarFita(s); medir('partida'); estreou(); }
/** Dá a quem não escolheu navio um que ninguém na mesa tenha. */
export function cadaUmSeuNavio(jogadores) {
  const usados = jogadores.map((j) => j.visual?.casco);
  return jogadores.map((j, i) => {
    if (usados[i] != null) return j;
    usados[i] = NAVIOS.findIndex((_, n) => !usados.includes(n));
    return { ...j, visual: { ...j.visual, casco: usados[i] } };
  });
}
/** A última mesa, com o visual que está salvo agora no primeiro lugar. */
const deNovo = (config) => ({ ...config, jogadores: config.jogadores.map((j, i) => (i || j.ia ? j : { ...j, visual: { casco: j.visual?.casco, ...visualLocal() } })) });
/** Mesma mesa, mapa novo. Num capítulo da campanha, o mesmo capítulo. */
export const revancheLocal = () => comecar(deNovo(lembrado('config')), capituloEmJogo());

export const IAS = ['Bento Sem-Dente', 'Zefa Navalha', 'Tonho Maresia', 'Rosa Pólvora', 'Gaspar Torto'];
/** Um toque e a partida começa: repete a última mesa contra a IA ou abre uma fácil, com três rivais. */
export function jogarJa(perfil) {
  const ultima = lembrado('config');
  if (capituloEmJogo() == null && ultima?.jogadores?.filter((j) => !j.ia).length === 1) return comecar(deNovo({ ...ultima, regras: undefined })); // partida de teste do painel não vira a regra de quem só quer jogar
  return comecar(mesaRapida(perfil, 1));
}
/** Partida de teste do painel, com as regras que o admin está experimentando. Não vira a regra de ninguém. */
export const jogarTeste = (perfil, regras) => comecar({ ...mesaRapida(perfil, 2), regras });
function mesaRapida(perfil, nivel) {
  const eu = { id: 'j0', nome: perfil?.nome || 'Você', avatar: perfil?.avatar ?? rostoLocal(), visual: visualLocal(), cor: CORES[0].id, ia: false };
  return { modo: 'livre', meta: 10, minutos: 0, jogadores: cadaUmSeuNavio([eu, ...IAS.slice(0, 3).map((nome, i) => ({ id: `j${i + 1}`, nome, avatar: (eu.avatar + i + 1) % 16, cor: CORES[i + 1].id, ia: true, nivel }))]) };
}

// A IA espera as animações da mesa terminarem (ver DURA em Mesa.jsx).
export const PAUSA = { batalha: 3700, tesouro: 3700, tempestade: 1800, sorte: 1800, evento: 2700, missao: 1800, erupcao: 1800, kraken: 1800, dado: 1500, turno: 900, construiu: 950, enterrou: 2600, tratado: 1300, troca: 1300, roubo: 1100, pedagio: 700 };

export function useLocal(inicial, ritmo = 1, pausa = false) {
  const [s, setS] = useState(inicial);
  const atual = useRef(inicial);
  const lido = useRef(0);
  const andando = useRef(false);
  const humanos = inicial.jogadores.filter((j) => !j.ia).map((j) => j.id);
  const [eu, setEu] = useState(() => { const q = quemDecide(inicial); return humanos.includes(q) ? q : humanos[0]; });
  const [cortina, setCortina] = useState(humanos.length > 1);

  const [novas, setNovas] = useState([]); // conquistas ganhas nesta partida
  useEffect(() => retomarFita(inicial), [inicial]);

  const por = useCallback((n) => {
    atual.current = n; guardar(n); gravarQuadro(n); setS(n);
    if (n.fim) { medir('fim'); setNovas(registrarPartida(n)); }
  }, []);

  /** Aplica a ação. Movimentos saem casa a casa, para o navio contornar as ilhas na tela. */
  const agir = useCallback(async (quem, a) => {
    if (andando.current) return; // o navio ainda está no caminho: toque no meio do trajeto não conta
    if (a.tipo !== 'mover') { por(aplicar(atual.current, quem, a)); return; }
    andando.current = true;
    try {
      for (const c of a.caminho) {
        por(aplicar(atual.current, quem, { ...a, caminho: [c] }));
        await new Promise((r) => { setTimeout(r, 170 * ritmo); });
      }
    } finally { andando.current = false; }
  }, [por, ritmo]);

  const decide = quemDecide(s);
  const ehIA = Boolean(decide && jogador(s, decide).ia);
  useEffect(() => {
    if (!ehIA || pausa) return undefined;
    let vivo = true;
    // Só espera pelo que é novo no diário; passo de navio sai rápido.
    const novos = s.diario.filter((d) => d.seq > lido.current);
    lido.current = s.seq;
    const espera = Math.min(3700,Math.max(novos.length ? 420 : 190, ...novos.map((d) => PAUSA[d.tipo] || 420))) * ritmo;
    const t = setTimeout(async () => {
      if (!vivo) return;
      const e = atual.current;
      const id = quemDecide(e);
      if (!id || !jogador(e, id).ia) return;
      const a = decidir(visao(e, id), id);
      // Uma casa por vez: cada passo redispara este efeito.
      por(aplicar(e, id, a.tipo === 'mover' ? { ...a, caminho: a.caminho.slice(0, 1) } : a));
    }, espera);
    return () => { vivo = false; clearTimeout(t); };
  }, [s, ehIA, por, ritmo, pausa]);

  useEffect(() => {
    if (decide && humanos.includes(decide) && decide !== eu) { setEu(decide); setCortina(true); }
  }, [decide]); // eslint-disable-line react-hooks/exhaustive-deps

  return { s: visao(s, eu), eu, novas, agir: (a) => agir(eu, a), cortina: cortina && !s.fim, abrir: () => setCortina(false) };
}
