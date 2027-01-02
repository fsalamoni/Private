/** Sala de espera e conversa da mesa. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { compartilhar, useAcao, useAmigos } from '../core/amigos.jsx';
import { lembrado, lembrar } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { CORES, MODOS } from '../engine/data.js';
import { visualValido } from '../engine/premios.js';
import { JanelaAparencia, Pertences } from '../game/aparencia.jsx';
import { Janela, Traco } from '../game/pecas.jsx';
import { comoVence } from '../engine/modos.js';
import { EscolhaCapitao, FichaCapitao, resumoVariedade } from '../game/Variedade.jsx';
import { Bandeira, Busto } from '../game/visuais.jsx';
import { Denunciar } from './Capitao.jsx';
import { NIVEIS, Opcoes } from './Local.jsx';

const HEX = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));
const PRONTAS = ['Boa sorte a todos!', 'Bom jogo!', 'Aceita uma troca?', 'Trégua?', 'Já volto.', 'Que azar!'];
const ritmo = (p) => (p.tempoTurno >= 86400 ? 'por turnos, 1 dia por jogada' : `${Math.round(p.tempoTurno / 60) || 1} min por jogada`);

/** As regras da sala em uma linha, iguais na lista e na espera. */
export const regrasDaSala = (p) => `${MODOS[p.modo].nome}, ${comoVence(p.regras?.vitoria, p.meta)}, ${ritmo(p)}${p.minutos ? `, partida de ${p.minutos} minutos` : ''}${resumoVariedade(p) && `, com ${resumoVariedade(p)}`}`;

/** O código da sala ou do torneio em uma folha, com o botão de chamar gente. */
export const Codigo = ({ codigo, copiou, enviar }) => <div className="codigo folha graduada"><span>Código</span><b>{codigo}</b><button type="button" onClick={enviar}>{copiou ? 'Convite copiado' : 'Enviar convite'}</button></div>;

/** A tripulação sentada, sem os comandos: para quem ainda não entrou. */
export const Assentos = ({ p }) => (
  <ol className="lugares embarcados">{Array.from({ length: p.vagas }, (_, i) => p.assentos[i]).map((a, i) => (a
    ? <li key={a.id} style={{ '--cor': HEX[a.cor] }}><span className="cadeira"><Pertences visual={a.visual} lugar={i} /><Busto n={a.avatar} /></span><span className="cracha"><b>{a.nome}</b></span></li>
    : <li key={i} className="vago"><span className="cadeira"><Traco nome="chapeu" t={56} /></span><span className="cracha">Lugar vago</span></li>))}</ol>
);

// ------------------------------------------------------------ conversa

/** Recados da mesa, do mais novo ao mais antigo, e quantos chegaram desde a última vez que a conversa foi aberta. */
export function useRecados(id, dentro) {
  const { fb, uid } = useConta();
  const [lista, setLista] = useState([]);
  const [lido, setLido] = useState(null);
  const [mudos, setMudos] = useState(() => lembrado('mudos') || []);
  const col = useMemo(() => fb.F.collection(fb.db, 'partidas', id, 'recados'), [fb, id]);
  // Só membro lê os recados: abrir antes de entrar faz a regra negar e a escuta morrer de vez.
  useEffect(() => (dentro ? fb.F.onSnapshot(fb.F.query(col, fb.F.orderBy('em', 'desc'), fb.F.limit(50)), (s) => {
    const l = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    setLista(l);
    setLido((x) => x ?? l[0]?.id ?? ''); // o que já estava lá quando a tela abriu não conta como novo
  }, () => {}) : undefined), [col, fb, dentro]);
  const visiveis = lista.filter((r) => !mudos.includes(r.uid));
  const corte = visiveis.findIndex((r) => r.id === lido);
  const novos = lido == null ? 0 : (corte < 0 ? visiveis : visiveis.slice(0, corte)).filter((r) => r.uid !== uid).length;
  const ler = useCallback(() => setLido(lista[0]?.id ?? ''), [lista]);
  const silenciar = (quem) => { const m = mudos.includes(quem) ? mudos.filter((x) => x !== quem) : [...mudos, quem].slice(-200); lembrar('mudos', m); setMudos(m); };
  return { col, lista: visiveis, novos, ler, mudos, silenciar };
}

export function Conversa({ id, assentos, recados }) {
  const { fb, uid, perfil } = useConta();
  const { col, lista, ler, mudos, silenciar } = recados;
  const [texto, setTexto] = useState('');
  const [alvo, setAlvo] = useState(null);
  const { erro, fazer, ocupado } = useAcao();
  useEffect(ler, [ler]);
  const mandar = (t) => fazer(async () => { await fb.F.addDoc(col, { uid, nome: perfil.nome, texto: t, em: fb.F.serverTimestamp() }); setTexto(''); });
  const outros = assentos.filter((a) => !a.ia && a.id !== uid);
  return (
    <div className="conversa">
      <form onSubmit={(e) => { e.preventDefault(); if (texto.trim()) mandar(texto.trim()); }}><label className="sr" htmlFor="recado">Recado</label><input id="recado" value={texto} maxLength={200} autoComplete="off" enterKeyHint="send" placeholder="Escreva para a mesa" onChange={(e) => setTexto(e.target.value)} /><button type="submit" disabled={ocupado || !texto.trim()}>Enviar</button></form>
      <div className="fileira prontos" role="group" aria-label="Recados prontos">{PRONTAS.map((t) => <button key={t} type="button" disabled={ocupado} onClick={() => mandar(t)}>{t}</button>)}</div>
      {erro && <p className="aviso" role="alert">Não foi possível enviar. Tente de novo.</p>}
      <ol aria-live="polite">{lista.map((r) => <li key={r.id}><b>{r.uid === uid ? 'Você' : r.nome}</b> {r.texto}</li>)}</ol>
      {!lista.length && <p className="nota">Ninguém escreveu ainda.</p>}
      {outros.length > 0 && <details><summary>Silenciar ou denunciar</summary><ul className="salas">{outros.map((a) => (
        <li key={a.id}><div><b>{a.nome}</b></div><button type="button" aria-pressed={mudos.includes(a.id)} onClick={() => silenciar(a.id)}>{mudos.includes(a.id) ? 'Voltar a ouvir' : 'Silenciar'}</button><button type="button" onClick={() => setAlvo(a)}>Denunciar</button></li>))}</ul>
        <p className="nota">Silenciar esconde os recados da pessoa só neste aparelho. Ela não fica sabendo.</p></details>}
      {alvo && <Denunciar alvo={alvo} partida={id} fechar={() => setAlvo(null)} />}
    </div>
  );
}

// ------------------------------------------------------------ espera

/** Amigos que ainda não estão na sala, com um toque para chamar. */
function Chamar({ p, id }) {
  const { fb } = useConta();
  const { ocupado, erro, fazer } = useAcao();
  const livres = useAmigos()?.filter((a) => a.estado === 'amigos' && !p.membros.includes(a.uid));
  if (!livres) return null;
  return (
    <>
      <h2>Chamar amigos</h2>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {livres.length ? (
        <ul className="postos">{livres.map((a) => (
          <li key={a.uid}><Busto n={a.perfil.avatar} /><div><b>{a.perfil.nome}</b></div><Bandeira visual={a.perfil.visual} t={24} />
            {p.convidados?.includes(a.uid) ? <small>Convite enviado</small> : <button type="button" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'convidar', id, uid: a.uid }))}>Chamar</button>}</li>
        ))}</ul>
      ) : <p>Nenhum amigo livre para chamar. <Link to="/amigos">Adicione amigos</Link> e eles aparecem aqui.</p>}
    </>
  );
}

function MudarRegras({ p, op, ocupado, erro, fechar }) {
  const [v, setV] = useState(p);
  return (
    <Janela titulo="Mudar as regras da sala" fechar={fechar}>
      <form onSubmit={(e) => { e.preventDefault(); const { visao: _v, criadaEm: _c, atualizadaEm: _a, assentos: _s, ...x } = v; op('ajustar', x).then((r) => r && fechar()); }}>
        <label>Nome da sala<input value={v.nome} maxLength={40} required onChange={(e) => setV({ ...v, nome: e.target.value })} /></label>
        <Opcoes v={v} mudar={setV} turno />
        <label className="marcar"><input type="checkbox" checked={v.publica} onChange={(e) => setV({ ...v, publica: e.target.checked })} /> Mostrar na lista e deixar qualquer pessoa entrar ou assistir</label>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <div className="botoes"><button type="button" onClick={fechar}>Cancelar</button><button type="submit" className="forte" disabled={ocupado}>Salvar regras</button></div>
      </form>
    </Janela>
  );
}

/** O que dá para fazer com outra pessoa da sala. Só quem criou vê o comando e a saída. */
function OpcoesDe({ a, p, id, dono, op, ocupado, fechar }) {
  const [denunciando, setDenunciando] = useState(false);
  if (denunciando) return <Denunciar alvo={a} partida={id} fechar={fechar} />;
  const fazer = (nome, x) => op(nome, x).then(fechar);
  return (
    <Janela titulo={a.nome} fechar={fechar}>
      <div className="pilha">
        <Link className="botao" to={`/capitao/${a.id}`}>Ver perfil e adicionar</Link>
        {dono && <button type="button" disabled={ocupado} onClick={() => fazer('passarComando', { pessoa: a.id })}>Passar o comando da sala</button>}
        <button type="button" onClick={() => setDenunciando(true)}>Denunciar</button>
        {dono && <button type="button" className="perigo" disabled={ocupado} onClick={() => fazer('robo', { remover: a.id })}>Tirar da sala</button>}
      </div>
      {dono && <p className="nota">Quem é tirado não volta para "{p.nome}", a não ser que você convide.</p>}
    </Janela>
  );
}

export function Espera({ p, id, recados }) {
  const { fb, uid, perfil, salvarPerfil, convidado } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const [copiou, setCopiou] = useState(false);
  const [lembrou, setLembrou] = useState(false);
  const [aberta, setAberta] = useState(null); // 'regras', 'visual' ou o lugar de alguém
  const dono = p.dono === uid;
  const { equipes, jogadores } = MODOS[p.modo];
  const op = (nome, x) => fazer(() => fb.partida({ op: nome, id, ...x }));
  const falta = p.vagas - p.assentos.length;
  const pronta = jogadores.includes(p.assentos.length);
  const minimo = (jogadores.find((n) => n > p.assentos.length) ?? p.vagas) - p.assentos.length; // quantos faltam para poder zarpar
  const nomeDono = p.assentos.find((a) => a.id === p.dono)?.nome;
  const minha = p.assentos.find((a) => a.id === uid)?.cor;
  // O servidor anota o visual ao sentar: trocar agora vale na próxima sala e na revanche.
  const assento = p.assentos.find((a) => a.id === uid);
  const meu = { avatar: perfil?.avatar, visual: visualValido(perfil?.visual, perfil?.feitos) };
  const trocou = assento && perfil && JSON.stringify([meu.avatar, visualValido(assento.visual, perfil.feitos)]) !== JSON.stringify([assento.avatar, meu.visual]);
  const copiar = async () => setCopiou(await compartilhar(`Vem jogar Maré de Saque! Código da sala: ${p.codigo}`, `${window.location.origin}/salas?codigo=${p.codigo}`));
  const completar = () => fazer(async () => { for (let i = 0; i < falta; i += 1) await fb.partida({ op: 'robo', id, nivel: 2 }); });
  return (
    <main className="pagina espera">
      <header><h1>{p.nome}</h1>
      <p>{regrasDaSala(p)}. {p.publica ? 'Sala aberta a todos.' : 'Sala privada, só com código ou convite.'} {dono && <button type="button" className="limpo link" onClick={() => setAberta('regras')}>Mudar regras</button>}</p></header>
      <Codigo codigo={p.codigo} copiou={copiou} enviar={copiar} />
      <div className="conves-espera">
      <ol className="lugares sala embarcados">
        {p.assentos.map((a, i) => (
          <li key={a.id} className={a.id === uid ? 'voce' : ''} style={{ '--cor': HEX[a.cor] }}><span className="cadeira"><Pertences visual={a.visual} lugar={i} /><Busto n={a.avatar} /></span>
            <span className="cracha"><b>{a.id === uid ? `${a.nome} (você)` : a.nome}</b><small>{[equipes && `Equipe ${(i % equipes) + 1}`, a.ia && `IA ${NIVEIS[a.nivel]}`, a.convidado && 'convidado', a.id === p.dono && 'comanda a sala'].filter(Boolean).join(', ')}</small></span>
            <span className="fileira canto">
              {dono && equipes > 0 && i > 0 && <button type="button" className="mini" aria-label={`Trocar ${a.nome} de equipe com ${p.assentos[i - 1].nome}`} title="Trocar de equipe" disabled={ocupado} onClick={() => op('subir', { pessoa: a.id })}>↑</button>}
              {a.ia ? dono && <button type="button" className="mini" aria-label={`Tirar ${a.nome}`} disabled={ocupado} onClick={() => op('robo', { remover: a.id })}>×</button>
                : a.id !== uid && <button type="button" className="mini" aria-label={`Opções de ${a.nome}`} onClick={() => setAberta(a)}>⋯</button>}
            </span>
            {a.id === uid && <div className="cores" role="radiogroup" aria-label="Cor do seu navio">{CORES.map((c) => { const de = p.assentos.find((x) => x.cor === c.id && x.id !== uid); return <button key={c.id} type="button" role="radio" aria-checked={minha === c.id} aria-label={de ? `${c.nome}, com ${de.nome}` : c.nome} title={c.nome} disabled={ocupado || Boolean(de)} style={{ '--cor': c.hex }} onClick={() => minha !== c.id && op('cor', { cor: c.id })} />; })}</div>}
            {a.id === uid && <div className="trocar-visual"><button type="button" onClick={() => setAberta('visual')}>Trocar capitão, navio e dado</button>{trocou && <small role="status">Visual novo salvo. Vale na revanche e na próxima sala.</small>}</div>}
            {p.capitaes && (a.id === uid ? <EscolhaCapitao de="você" valor={a.capitao} disabled={ocupado} mudar={(capitao) => op('capitao', { capitao })} />
              : <span className="capitao">{a.capitao ? <FichaCapitao id={a.capitao} /> : <small>Capitão sorteado na largada</small>}</span>)}</li>
        ))}
        {Array.from({ length: falta }, (_, i) => <li key={`v${i}`} className="vago">{dono && i === 0 ? null : <span className="cadeira"><Traco nome="chapeu" t={56} /></span>}<span className="cracha">{dono && i === 0 ? 'Lugar vago: chame alguém ou ponha uma IA' : 'Lugar vago'}</span>
          {dono && i === 0 && <span className="fileira">{Object.entries(NIVEIS).map(([n, t]) => <button key={n} type="button" disabled={ocupado} onClick={() => op('robo', { nivel: Number(n) })}>IA {t}</button>)}</span>}</li>)}
      </ol>
      {erro && !aberta && <p className="aviso" role="alert">{erro}</p>}
      <div className="acao-fixa">
        {dono ? (
          <>
            {!pronta && <p>{minimo === 1 ? 'Falta 1' : `Faltam ${minimo}`} para este modo. Chame alguém ou complete com a IA.</p>}
            {pronta && falta > 0 && <p>Já dá para zarpar com {p.assentos.length}, ou espere mais gente.</p>}
            <div className="botoes">
              <button type="button" disabled={ocupado} onClick={() => op('sair').then((r) => r && ir('/salas'))}>Sair</button>
              {!pronta && <button type="button" disabled={ocupado} onClick={completar}>Completar com IA</button>}
              <button type="button" className="forte" disabled={ocupado || !pronta} onClick={() => op('iniciar')}>Zarpar</button>
            </div>
          </>
        ) : (
          <>
            <p role="status">{pronta ? `Esperando ${nomeDono} zarpar.` : 'Esperando mais capitães.'} {convidado ? 'Fique nesta tela: a partida abre sozinha.' : 'Pode sair desta tela: o sino avisa quando for a sua vez.'}</p>
            <div className="botoes">
              <button type="button" disabled={ocupado} onClick={() => op('sair').then((r) => r && ir('/salas'))}>Sair</button>
              {pronta && <button type="button" disabled={ocupado || lembrou} onClick={() => op('lembrarDono').then((r) => r && setLembrou(true))}>{lembrou ? 'Lembrete enviado' : `Lembrar ${nomeDono}`}</button>}
            </div>
          </>
        )}
      </div>
      </div>
      <aside>{falta > 0 && !convidado && <Chamar p={p} id={id} />}
      <h2>Conversa</h2><Conversa id={id} assentos={p.assentos} recados={recados} /></aside>
      {aberta === 'regras' && <MudarRegras p={p} op={op} ocupado={ocupado} erro={erro} fechar={() => setAberta(null)} />}
      {aberta === 'visual' && <JanelaAparencia {...meu} feitos={perfil.feitos} cor={HEX[minha]} lugar={p.assentos.indexOf(assento)} nota="Nesta sala você segue como sentou. O visual novo vale na revanche e na próxima sala." salvar={(x) => salvarPerfil({ nome: perfil.nome, lema: perfil.lema || '', ...x })} fechar={() => setAberta(null)} />}
      {aberta?.id && <OpcoesDe a={aberta} p={p} id={id} dono={dono} op={op} ocupado={ocupado} fechar={() => setAberta(null)} />}
    </main>
  );
}
