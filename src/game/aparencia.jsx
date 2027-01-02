/** Quem a pessoa é na mesa: capitão, navio e dado escolhidos na mesma tela, com a cena de tudo junto. É só aparência. */
import { useEffect, useId, useRef, useState } from 'react';
import { BANDEIRAS, CONQUISTAS, DADOS, VELAS, liberado } from '../engine/premios.js';
import { Figura, Praia } from './capa.jsx';
import { NAVIOS } from './navios.js';
import { Janela, NOME_ROSTO } from './pecas.jsx';
import { Amostra, AmostraDado, Bandeira, bandeiraDe, Busto, NavioFigura } from './visuais.jsx';
import '../aparencia.css';

const COR_FUNCAO = { nome: 'Cor da função' };
const TODOS_DADOS = { '': COR_FUNCAO, ...DADOS };
const nomeDado = (visual) => (DADOS[visual?.dado] || COR_FUNCAO).nome;
/** Sem casco escolhido vale o lugar na mesa; fora de uma mesa ainda não há lugar, e a resposta é `undefined`. */
const cascoDo = (visual, lugar) => visual?.casco ?? (lugar == null ? undefined : lugar % NAVIOS.length);

/** A cena: o capitão na areia, o navio dele ao largo, a bandeira fincada e o dado. Cada troca faz só a peça nova entrar. */
export function Retrato({ avatar = 0, visual, lugar, cor = '#a1232b' }) {
  const casco = cascoDo(visual, lugar) ?? 0;
  return (
    <div className="retrato-mar" role="img" aria-label={`${NOME_ROSTO[avatar]}, navio ${NAVIOS[casco].nome}, dado ${nomeDado(visual)}, bandeira ${bandeiraDe(visual).nome}`}>
      <NavioFigura key={`n${casco}`} casco={casco} />
      <Praia />
      <span className="mastro" key={`b${visual?.bandeira}`}><Bandeira visual={visual} cor={cor} t={96} /></span>
      <Figura key={`c${avatar}`} n={avatar} />
      <span className="dado-areia" key={`d${visual?.dado}`}><AmostraDado dado={visual?.dado} t={60} /></span>
    </div>
  );
}

/** Navio e dado de alguém, em miniatura, para pôr ao lado do retrato. */
export const Pertences = ({ visual, lugar = 0 }) => <span className="pertences" aria-hidden="true"><NavioFigura casco={cascoDo(visual, lugar)} /><AmostraDado dado={visual?.dado} t={34} /></span>;

/** Grade de figuras. São `radio` do navegador: setas, foco e anúncio do escolhido vêm de graça. */
function Grade({ titulo, itens, atual, escolher, className = '' }) {
  const nome = useId();
  const caixa = useRef(null);
  // no celular a grade corre para o lado: o escolhido começa à vista, sem mexer na rolagem da página
  useEffect(() => { const c = caixa.current; const o = c.querySelector(':checked')?.parentElement; if (o) c.scrollLeft = o.offsetLeft - (c.clientWidth - o.clientWidth) / 2; }, []);
  return (
    <div ref={caixa} className={`prateleira ${className}`} role="radiogroup" aria-label={titulo}>{itens.map(({ id, nome: rotulo, desenho, falta }) => (
      <label key={id} className={falta ? 'trancada' : ''}>
        <input type="radio" name={nome} checked={atual === id} disabled={Boolean(falta)} onChange={() => escolher(id)} />
        <span aria-hidden="true">{desenho}</span><b>{rotulo}</b>{falta && <small>Ganhe “{falta}”</small>}
      </label>
    ))}</div>
  );
}

const premios = (lista, feitos, desenhar) => Object.entries(lista).map(([id, x]) => ({ id, nome: x.nome, desenho: desenhar(id), falta: liberado(x, feitos) ? null : CONQUISTAS.find((c) => c.id === x.pede).nome }));

/** A escolha completa. `mudar` recebe só o que mudou: { avatar } ou { visual }. `lugar` é a cadeira na mesa, se houver. */
export default function Aparencia({ avatar = 0, visual = {}, feitos, mudar, lugar, cor }) {
  const [aba, setAba] = useState('capitao');
  const id = useId();
  const casco = cascoDo(visual, lugar);
  const veste = (x) => mudar({ visual: { ...visual, ...x } });
  const abas = [
    ['capitao', 'Capitão', NOME_ROSTO[avatar], <Busto n={avatar} />],
    ['navio', 'Navio', NAVIOS[casco]?.nome || 'Conforme o lugar', <NavioFigura casco={casco ?? 0} />],
    ['dado', 'Dado', nomeDado(visual), <AmostraDado dado={visual.dado} t={44} />],
  ];
  return (
    <div className="aparencia"><div>
      <div className="aparencia-cena"><Retrato avatar={avatar} visual={visual} lugar={lugar} cor={cor} />
        <p className="nota">Não muda a força do navio nem a sorte.</p></div>
      <div className="aparencia-escolha">
        <div className="trio" role="group" aria-label="O que você quer trocar">{abas.map(([k, nome, qual, figura]) => (
          <button key={k} type="button" aria-pressed={aba === k} aria-controls={id} onClick={() => setAba(k)}><span aria-hidden="true">{figura}</span><b>{nome}</b><small>{qual}</small></button>
        ))}</div>
        <div id={id}>
          {aba === 'capitao' && <Grade titulo="Capitão" atual={avatar} escolher={(n) => mudar({ avatar: n })} itens={NOME_ROSTO.map((nome, n) => ({ id: n, nome, desenho: <Busto n={n} /> }))} />}
          {aba === 'navio' && (
            <>
              <Grade titulo="Navio" className="esquadra" atual={casco} escolher={(n) => veste({ casco: n })} itens={NAVIOS.map((x, n) => ({ id: n, nome: x.nome, desenho: <NavioFigura casco={n} /> }))} />
              <h3>Bandeira</h3>
              <Grade titulo="Bandeira" className="fila" atual={bandeiraDe(visual) === BANDEIRAS[visual.bandeira] ? visual.bandeira : 'caveira'} escolher={(bandeira) => veste({ bandeira })} itens={premios(BANDEIRAS, feitos, (bandeira) => <Bandeira visual={{ bandeira }} cor={cor} t={44} />)} />
              <h3>Vela</h3>
              <p className="nota">No mapa, ela tinge o pano do seu navio.</p>
              <Grade titulo="Vela" className="fila" atual={visual.vela || 'lona'} escolher={(vela) => veste({ vela })} itens={premios(VELAS, feitos, (vela) => <Amostra visual={{ ...visual, vela }} cor={cor} t={62} />)} />
            </>
          )}
          {aba === 'dado' && (
            <>
              <Grade titulo="Dado" atual={visual.dado || ''} escolher={(dado) => veste({ dado })} itens={Object.entries(TODOS_DADOS).map(([k, x]) => ({ id: k, nome: x.nome, desenho: <AmostraDado dado={k} t={64} /> }))} />
              <p className="nota">“Cor da função” troca sozinho: pérola navega, sangue ataca e obsidiana defende.</p>
            </>
          )}
        </div>
      </div>
    </div></div>
  );
}

/** A mesma escolha em uma janela. Nada muda até confirmar; `salvar` recebe { avatar, visual } e, se falhar, o motivo aparece aqui. */
export function JanelaAparencia({ titulo = 'Capitão, navio e dado', avatar, visual, salvar, fechar, nota, ...resto }) {
  const [v, setV] = useState({ avatar, visual });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const pronto = async () => {
    setErro(''); setOcupado(true);
    try { await salvar(v); fechar(); } catch (e) { setErro(e.message); setOcupado(false); }
  };
  return (
    <Janela titulo={titulo} className="larga vestiario" fechar={fechar}>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <Aparencia {...v} {...resto} mudar={(x) => setV({ ...v, ...x })} />
      {nota && <p className="nota">{nota}</p>}
      <div className="botoes"><button type="button" onClick={fechar}>Cancelar</button><button type="button" className="forte" disabled={ocupado} onClick={pronto}>{ocupado ? 'Salvando…' : 'Usar este visual'}</button></div>
    </Janela>
  );
}
