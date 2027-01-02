/** Amigos: pedidos, busca por nome e convite por link. */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { compartilhar, useAcao, useAmigos } from '../core/amigos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { Carregando } from '../game/pecas.jsx';
import { Bandeira, Busto, Vazio } from '../game/visuais.jsx';

const Pessoa = ({ p, id, children }) => (
  <li><Busto n={p.avatar} /><div><b><Link to={`/capitao/${id}`}>{p.nome}</Link></b><small>{p.lema || `${p.vitorias || 0} ${p.vitorias === 1 ? 'vitória' : 'vitórias'} online`}</small></div><Bandeira visual={p.visual} t={30} /><span className="fileira">{children}</span></li>
);

/** Sem título nem moldura: a página e a aba Tripulação dão os seus. */
export function ListaDeAmigos() {
  const { fb, uid, perfil } = useConta();
  const [q, setQ] = useSearchParams();
  const amigos = useAmigos();
  const { ocupado, erro, fazer } = useAcao();
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState(null);
  const [convite, setConvite] = useState(null);
  const [copiou, setCopiou] = useState(false);
  const op = (acao, outro) => fazer(() => fb.partida({ op: 'amizade', uid: outro, acao }));

  const com = q.get('com');
  useEffect(() => {
    if (!com || com === uid || com.includes('/')) return;
    fb.F.getDoc(fb.F.doc(fb.db, 'perfis', com)).then((d) => d.exists() && setConvite({ uid: com, ...d.data() }), () => {});
  }, [com, fb, uid]);

  const procurar = (e) => {
    e.preventDefault();
    const t = busca.trim().toLowerCase();
    const { collection, endAt, getDocs, limit, orderBy, query, startAt } = fb.F;
    fazer(async () => {
      const s = await getDocs(query(collection(fb.db, 'perfis'), orderBy('nomeBusca'), startAt(t), endAt(`${t}\uf8ff`), limit(20)));
      setAchados(s.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.uid !== uid));
    });
  };
  const relacao = (id) => amigos?.find((a) => a.uid === id);
  const adicionar = (p) => {
    const r = relacao(p.uid);
    if (r?.estado === 'amigos') return <small>Já é seu amigo</small>;
    if (r?.de === uid) return <small>Pedido enviado</small>;
    return <button type="button" disabled={ocupado} onClick={() => op('pedir', p.uid)}>Adicionar</button>;
  };
  const de = (f) => amigos?.filter(f) || [];
  const pedidos = de((a) => a.estado === 'pedido' && a.de !== uid);
  const enviados = de((a) => a.de === uid && a.estado !== 'amigos');
  const ja = de((a) => a.estado === 'amigos');

  return (
    <>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {convite && relacao(convite.uid)?.estado !== 'amigos' && (
        <ul className="postos"><Pessoa p={convite} id={convite.uid}>{adicionar(convite)}<button type="button" onClick={() => { setConvite(null); setQ({}); }}>Agora não</button></Pessoa></ul>
      )}
      {pedidos.length > 0 && <><h2>Querem ser seus amigos</h2><ul className="postos">{pedidos.map((a) => (
        <Pessoa key={a.uid} id={a.uid} p={a.perfil}><button type="button" disabled={ocupado} onClick={() => op('aceitar', a.uid)}>Aceitar</button><button type="button" disabled={ocupado} onClick={() => op('recusar', a.uid)}>Recusar</button></Pessoa>
      ))}</ul></>}

      {!amigos ? <Carregando>Procurando a tripulação…</Carregando> : ja.length ? <ul className="postos">{ja.map((a) => <Pessoa key={a.uid} id={a.uid} p={a.perfil}><button type="button" disabled={ocupado} onClick={() => op('desfazer', a.uid)}>Desfazer amizade</button></Pessoa>)}</ul>
        : <Vazio figura={3} titulo="Falta gente nesta tripulação"><p>Mande seu link para alguém ou procure pelo nome. Com amigos aqui, você chama para a sala com um toque.</p></Vazio>}
      <button type="button" className="forte" onClick={async () => setCopiou(await compartilhar(`${perfil.nome} quer jogar Maré de Saque com você.`, `${window.location.origin}/amigos?com=${uid}`))}>{copiou ? 'Link copiado' : 'Mandar meu link'}</button>

      <h2>Procurar capitão</h2>
      <form className="linha" onSubmit={procurar}>
        <label className="sr" htmlFor="busca">Nome do capitão</label>
        <input id="busca" value={busca} minLength={2} maxLength={24} required placeholder="Começo do nome" onChange={(e) => setBusca(e.target.value)} />
        <button type="submit" disabled={ocupado}>Procurar</button>
      </form>
      {achados && (achados.length ? <ul className="postos">{achados.map((p) => <Pessoa key={p.uid} id={p.uid} p={p}>{adicionar(p)}</Pessoa>)}</ul> : <p>Ninguém com esse nome.</p>)}
      {enviados.length > 0 && <><h2>Pedidos enviados</h2><ul className="postos">{enviados.map((a) => <Pessoa key={a.uid} id={a.uid} p={a.perfil}><small>Esperando resposta</small></Pessoa>)}</ul></>}
    </>
  );
}

export default function Amigos() { return <Exige conta><main className="pagina estreita"><h1>Amigos</h1><ListaDeAmigos /></main></Exige>; }
