/** Perfil público de um capitão: números, conquistas, amizade e denúncia. */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAcao, useAmigos } from '../core/amigos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { CONQUISTAS, conquistasDe, DADOS } from '../engine/premios.js';
import '../aparencia.css';
import { Carregando, Janela, Regua } from '../game/pecas.jsx';
import { NAVIOS } from '../game/navios.js';
import { AmostraDado, Bandeira, Cartaz, Cera, NavioFigura, Vazio } from '../game/visuais.jsx';

const MOTIVOS = ['Ofendeu alguém na conversa', 'Nome ou lema impróprio', 'Abandona partidas de propósito', 'Combina resultado com outra pessoa'];

/** Formulário de denúncia. Serve para a sala, com a conversa anexada, e para o perfil. */
export function Denunciar({ alvo, partida = '', fechar }) {
  const { fb, uid } = useConta();
  const { ocupado, erro, fazer } = useAcao();
  const [motivo, setMotivo] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [enviada, setEnviada] = useState(false);
  const [curto, setCurto] = useState(false);
  const enviar = (e) => {
    e.preventDefault();
    if (motivo === 'outro' && detalhe.trim().length < 5) { setCurto(true); return; }
    fazer(async () => {
      const texto = [motivo === 'outro' ? '' : motivo, detalhe.trim()].filter(Boolean).join('. ').slice(0, 300);
      await fb.F.addDoc(fb.F.collection(fb.db, 'denuncias'), { porUid: uid, alvo: alvo.id, alvoNome: alvo.nome, partida, motivo: texto, aberta: true, em: fb.F.serverTimestamp() });
      setEnviada(true);
    });
  };
  if (enviada) return <Janela titulo="Denúncia enviada" fechar={fechar}><p>A equipe vai analisar, e você recebe um aviso no sino quando terminar. {alvo.nome} não fica sabendo quem denunciou.</p><div className="botoes"><button type="button" className="forte" onClick={fechar}>Entendi</button></div></Janela>;
  return (
    <Janela titulo={`Denunciar ${alvo.nome}`} fechar={fechar}>
      <form onSubmit={enviar}>
        <fieldset className="opcoes"><legend>O que aconteceu?</legend>
          {[...MOTIVOS, 'outro'].map((m) => <label key={m} className="marcar"><input type="radio" name="motivo" required checked={motivo === m} onChange={() => setMotivo(m)} /> {m === 'outro' ? 'Outra coisa' : m}</label>)}</fieldset>
        <label>{motivo === 'outro' ? 'Conte o que houve' : 'Quer contar mais? (opcional)'}<textarea rows={3} maxLength={220} minLength={motivo === 'outro' ? 5 : undefined} required={motivo === 'outro'} value={detalhe} onChange={(e) => setDetalhe(e.target.value)} /></label>
        {partida && <p className="nota">A equipe poderá ler a conversa desta mesa.</p>}
        {curto && detalhe.trim().length < 5 && <p className="aviso" role="alert">Escreva pelo menos 5 letras.</p>}
        {erro && <p className="aviso" role="alert">Não foi possível enviar. Tente de novo.</p>}
        <div className="botoes"><button type="button" onClick={fechar}>Cancelar</button><button type="submit" className="perigo" disabled={ocupado}>Enviar denúncia</button></div>
      </form>
    </Janela>
  );
}

/** Números online de um perfil, iguais no perfil próprio e no público. A régua de cada um vai até a próxima conquista. */
export function Numeros({ p }) {
  const jogos = p.disputadas || 0;
  const parte = jogos ? (p.vitorias || 0) / jogos : 0;
  const linha = (nome, n, feito) => {
    const tem = p.feitos?.[feito] || 0;
    const alvos = CONQUISTAS.filter((c) => c.feito === feito);
    const c = alvos.find((x) => tem < x.alvo) || alvos.at(-1);
    return <div><dt>{nome}</dt><dd><b>{n}</b><Regua n={(tem / c.alvo) * 10} de={10} rotulo={`${Math.min(tem, c.alvo)} de ${c.alvo}`} /><small>{tem < c.alvo ? `${c.alvo - tem} para "${c.nome}"` : `Passou de "${c.nome}"`}</small></dd></div>;
  };
  return (
    <dl className="medidas">
      {linha('Partidas com pessoas', jogos, 'partidas')}
      {linha('Vitórias', p.vitorias || 0, 'vitorias')}
      <div><dt>Aproveitamento</dt><dd><b>{jogos ? `${Math.round(parte * 100)}%` : '–'}</b><Regua n={parte * 10} de={10} rotulo={`${Math.round(parte * 100)} de 100`} /><small>das partidas até o fim</small></dd></div>
      {linha('Navios afundados', p.feitos?.afundados || 0, 'afundados')}
      {linha('Ilhas conquistadas', p.feitos?.ilhas || 0, 'ilhas')}
    </dl>
  );
}

function Tela({ id }) {
  const { fb, uid } = useConta();
  const { ocupado, erro, fazer } = useAcao();
  const amigos = useAmigos();
  const [p, setP] = useState(undefined);
  const [denunciando, setDenunciando] = useState(false);
  useEffect(() => { fb.F.getDoc(fb.F.doc(fb.db, 'perfis', id)).then((d) => setP(d.data() || null), () => setP(null)); }, [fb, id]);
  if (p === undefined) return <main><Carregando>Procurando o capitão…</Carregando></main>;
  if (!p) return <main className="pagina estreita"><Vazio figura={9} como="h1" titulo="Capitão não encontrado"><p>A conta foi excluída ou o endereço está errado.</p><Link className="botao" to="/ranking">Ver ranking</Link></Vazio></main>;
  const r = amigos?.find((a) => a.uid === id);
  const feitas = conquistasDe(p.feitos);
  const pedir = (acao) => fazer(() => fb.partida({ op: 'amizade', uid: id, acao }));
  return (
    <main className="pagina com-cartaz">
      <section><Cartaz n={p.avatar} nome={p.nome} como="h1" premio={`${p.vitorias || 0} ${p.vitorias === 1 ? 'vitória' : 'vitórias'}`}>{p.lema && <p>“{p.lema}”</p>}<Bandeira visual={p.visual} t={44} /></Cartaz></section>
      <div>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {id === uid ? <p>É assim que os outros veem você. <Link to="/perfil">Mudar meu perfil</Link></p> : (
        <div className="botoes">
          {amigos && (r?.estado === 'amigos' ? <span className="etiqueta">Seu amigo</span> : r?.de === uid ? <span className="etiqueta">Pedido de amizade enviado</span>
            : <button type="button" className="forte" disabled={ocupado} onClick={() => pedir(r?.estado === 'pedido' ? 'aceitar' : 'pedir')}>{r?.estado === 'pedido' ? 'Aceitar amizade' : 'Adicionar aos amigos'}</button>)}
          <button type="button" onClick={() => setDenunciando(true)}>Denunciar</button>
        </div>
      )}
      {p.visual?.casco != null && <section className="ancorado"><NavioFigura casco={p.visual.casco} /><div><small>Navega com</small><b>{NAVIOS[p.visual.casco]?.nome}</b>{DADOS[p.visual.dado] && <p><AmostraDado dado={p.visual.dado} t={34} /> Dado {DADOS[p.visual.dado].nome}</p>}</div></section>}
      <h2>Números</h2>
      <Numeros p={p} />
      <h2>Conquistas</h2>
      {feitas.length ? <ul className="lacres">{feitas.map((c) => <li key={c.id}><Cera id={c.id} t={72} /><b>{c.nome}</b><small>{c.texto}</small></li>)}</ul> : <p>Nenhuma conquista online ainda.</p>}
      </div>
      {denunciando && <Denunciar alvo={{ id, nome: p.nome }} fechar={() => setDenunciando(false)} />}
    </main>
  );
}

export default function Capitao() { const { id } = useParams(); return <Exige><Tela key={id} id={id} /></Exige>; }
