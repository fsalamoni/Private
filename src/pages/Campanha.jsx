/** Campanha contra a IA: a rota dos oito capítulos. */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useConta } from '../core/conta.jsx';
import { MODOS } from '../engine/data.js';
import { MAPAS } from '../engine/extras.js';
import { CAPITULOS, capitulosVencidos, configDe } from '../game/campanha.js';
import { comecar } from '../game/local.js';
import { Emblema, EscolhaCapitao, FichaCapitao } from '../game/Variedade.jsx';
import { NIVEIS } from './Local.jsx';

const GLIFO = { classico: 'navegador', arquipelago: 'mapa', gelo: 'calmaria', vulcao: 'tormenta', nevoa: 'ventos' };

export default function Campanha() {
  const ir = useNavigate();
  const { perfil } = useConta();
  const vencidos = capitulosVencidos();
  const [capitao, setCapitao] = useState('');
  const [erro, setErro] = useState('');
  const zarpar = (k) => {
    try { comecar(configDe(k, { nome: perfil?.nome, avatar: perfil?.avatar, capitao }), k); ir('/partida'); } catch (e) { setErro(e.message); }
  };
  return (
    <main className="pagina estreita campanha">
      <h1>Campanha</h1>
      <p>Oito capítulos contra a IA. Cada um traz um mapa ou uma regra nova, e o seguinte só abre quando você vence.</p>
      {vencidos >= CAPITULOS.length && <p className="lenda"><Emblema id="patrulha" t={28} /> Você venceu a campanha. Seu nome é lenda nos sete mares.</p>}
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <ol className="rota">
        {CAPITULOS.map((c, k) => {
          const estado = k < vencidos ? 'vencido' : k === vencidos ? 'aberto' : 'trancado';
          const extras = [c.capitaes && 'capitães', c.eventos && 'eventos', c.missoes && 'missões'].filter(Boolean);
          return (
            <li key={c.titulo} className={estado}>
              <span className="marco" aria-hidden="true">{estado === 'vencido' ? '✓' : <Emblema id={GLIFO[c.mapa]} t={24} />}</span>
              <div>
                <h2><small>Capítulo {k + 1}{estado === 'vencido' ? ', vencido' : estado === 'trancado' ? ', trancado' : ''}</small>{c.titulo}</h2>
                {estado !== 'trancado' && (
                  <>
                    <p>{c.historia}</p>
                    <p className="nota">{MAPAS[c.mapa].nome}{c.modo ? `, ${MODOS[c.modo].nome.toLowerCase()}` : ''}, até {c.meta} pontos{extras.length ? `, com ${extras.join(', ')}` : ''}.</p>
                    <ul className="rivais">{c.rivais.map((r, i) => (
                      <li key={r.nome + i}><b>{r.nome}</b><small>{c.modo && i === 1 ? 'aliado, ' : ''}IA {NIVEIS[r.nivel]}</small>{r.capitao && <FichaCapitao id={r.capitao} />}</li>
                    ))}</ul>
                    {estado === 'aberto' && c.capitaes && <EscolhaCapitao de="você" valor={capitao} mudar={setCapitao} />}
                    <button type="button" className={estado === 'aberto' ? 'forte' : ''} onClick={() => zarpar(k)}>{estado === 'aberto' ? 'Zarpar' : 'Jogar de novo'}</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="nota">O progresso fica guardado neste aparelho. Começar um capítulo substitui a partida local em andamento. <Link to="/nova">Montar uma partida livre</Link></p>
    </main>
  );
}
