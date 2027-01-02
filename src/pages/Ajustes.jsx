/** Ajustes do aparelho: som, imagem, leitura, avisos e instalação. Não precisa de conta. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NoAparelho } from '../core/avisos.jsx';
import { useConta } from '../core/conta.jsx';
import { sincronizar } from '../core/guardado.js';
import { daParaInstalar, instalar } from '../core/instalar.js';
import { esquecerFita } from '../game/fita.js';
import { Icone, Janela, Traco } from '../game/pecas.jsx';
import { ajustar, querCalma, useAjustes } from '../game/som.js';

/** Grupo de ajustes: título com medalhão e uma placa por assunto. */
const Grupo = ({ nome, icone, children }) => <section><h2><Traco nome={icone} />{nome}</h2>{children}</section>;
const TEXTO = { normal: 'Normal', grande: 'Grande', maior: 'Maior' };

/** Os mesmos controles na página e na janela de Ajustes da mesa. */
export function Controles({ children }) {
  const gosto = useAjustes();
  const caixa = (k, t, nota) => (
    <label key={k} className="marcar"><input type="checkbox" checked={Boolean(gosto[k])} onChange={(e) => ajustar({ [k]: e.target.checked })} /><span>{t}{nota && <small>{nota}</small>}</span></label>
  );
  // Com "Menos movimento" (daqui ou do sistema), cartas e cena aparecem desligadas e presas, mas continuam focáveis para o leitor de tela dizer o motivo.
  const anima = (k, t, nota) => (querCalma()
    ? <label key={k} className="marcar"><input type="checkbox" checked={false} aria-disabled="true" onChange={() => {}} /><span>{t}<small>{gosto.calmo ? 'Sem efeito enquanto Menos movimento estiver ligado.' : 'Sem efeito: este aparelho pede menos movimento nas configurações do sistema.'}</small></span></label>
    : caixa(k, t, nota));
  return (
    <div className="controles">
      <Grupo nome="Som" icone="sino">
        {caixa('som', 'Sons do jogo')}{caixa('musica', 'Música e som do mar')}{caixa('vibra', 'Vibração no celular')}</Grupo>
      <Grupo nome="Imagem" icone="luneta">
        {caixa('tresD', 'Navios e efeitos em 3D', 'Se o jogo ficar lento, desligue.')}</Grupo>
      <Grupo nome="Animações" icone="sabres">
        <p className="nota">Menos movimento desliga todas de uma vez; dos vídeos, sobra só a imagem parada do fim da partida.</p>
        {anima('cartas', 'Cartas chegando à mão')}
        {anima('cena', 'Batalhas e efeitos na cena 3D', 'Tiros, abordagem e avaria das batalhas, piratas comemorando, chuva, dia e noite e câmera que se aproxima.')}
        {anima('dados', 'Dados rolando no mapa', 'Desligado, o dado aparece em um cartão. Precisa dos navios em 3D e dos efeitos da cena ligados.')}
        {caixa('videos', 'Vídeos das situações', querCalma() ? 'Com menos movimento, só aparece a imagem parada do fim da partida. Desmarque para não ver nem ela.' : 'Clipes de 5 segundos no fim da partida e na primeira vez de cada situação sua ou da mesa toda, como batalha, tesouro, Kraken, navio novo e evento da rodada. Nunca dois seguidos, e um toque pula.')}
        {caixa('calmo', 'Menos movimento', 'Tira animações e a abertura.')}</Grupo>
      <Grupo nome="Leitura" icone="livro">
        <div className="escolhas letras-tamanho" role="radiogroup" aria-label="Tamanho da letra">{Object.entries(TEXTO).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={gosto.texto === k} onClick={() => ajustar({ texto: k })}><b aria-hidden="true">Aa</b>{t}</button>)}</div>
        {caixa('contraste', 'Mais contraste', 'Textos e contornos mais fortes.')}
        {caixa('marcas', 'Número em cada navio e ilha', 'Ajuda quem confunde cores a ver de quem é.')}
        <div className="amostra folha"><span className="amostra-navio"><Icone nome="navio" t={56} />{gosto.marcas && <b>2</b>}</span><p><b>Fica assim</b> O vento virou. É a sua vez de jogar.</p></div></Grupo>
      {children}
    </div>
  );
}

function Instalar() {
  const [da, setDa] = useState(daParaInstalar);
  useEffect(() => { const f = () => setDa(true); window.addEventListener('mare:instalar', f); return () => window.removeEventListener('mare:instalar', f); }, []);
  if (matchMedia('(display-mode: standalone)').matches) return <p>O jogo já está instalado neste aparelho.</p>;
  if (da) return <button type="button" onClick={async () => { await instalar(); setDa(false); }}>Instalar o jogo</button>;
  return <p>No menu do navegador, escolha "Instalar aplicativo" ou "Adicionar à tela inicial". O jogo abre em tela cheia, como um app.</p>;
}

export default function Ajustes() {
  const { perfil, convidado } = useConta();
  const { contar } = useAjustes();
  const [limpar, setLimpar] = useState(false);
  const [semConta, setSemConta] = useState(false); // a conta não respondeu: apagar agora pode perder o que é novo
  const apagar = async () => {
    if (perfil && !semConta) try { await sincronizar(); } catch { setSemConta(true); return; }
    esquecerFita();
    try { Object.keys(localStorage).filter((k) => k.startsWith('mare:')).forEach((k) => localStorage.removeItem(k)); } catch { /* armazenamento bloqueado: o reload limpa a memória */ }
    window.location.reload();
  };
  return (
    <main className="pagina ajustes">
      <h1>Ajustes</h1>
      <p>{perfil ? 'Leitura, movimento, cartas e vídeos acompanham a sua conta. Som, 3D e efeitos valem só neste aparelho.' : 'Valem neste aparelho. Com uma conta, leitura, movimento, cartas e vídeos acompanham você.'}</p>
      <Controles>
      <Grupo nome="Avisos" icone="bandeira">
      {perfil && !convidado ? <NoAparelho /> : <p><Link to="/entrar" state={{ de: '/ajustes' }}>{convidado ? 'Crie uma conta' : 'Entre na sua conta'}</Link> para receber aviso quando for a sua vez.</p>}</Grupo>
      <Grupo nome="Instalar" icone="leme"><Instalar /></Grupo>
      <Grupo nome="Dados neste aparelho" icone="chave">
      <p>{perfil ? 'Campanha, mapas e conquistas contra a IA também estão na sua conta. A partida contra a IA em andamento fica só aqui.' : 'A partida contra a IA, a campanha, os mapas que você desenhou e as conquistas ficam guardados só aqui.'}</p>
      <label className="marcar"><input type="checkbox" checked={contar} onChange={(e) => ajustar({ contar: e.target.checked })} /> Ajudar com a contagem de uso</label>
      <p className="nota">Só somas, como "mais uma partida começou". Nunca vai seu nome, sua conta nem o que você escreve.</p>
      <button type="button" className="perigo" onClick={() => { setSemConta(false); setLimpar(true); }}>Apagar dados deste aparelho</button></Grupo>
      </Controles>
      {limpar && <Janela titulo="Apagar dados deste aparelho" fechar={() => setLimpar(false)}>
        <p>{perfil ? 'Somem a partida salva e os ajustes daqui. Campanha, mapas e conquistas continuam na sua conta e voltam em seguida.' : 'Somem a partida salva, a campanha, seus mapas, as conquistas e estes ajustes. Não tem volta.'}</p>
        {semConta && <p className="aviso" role="alert">A conta não respondeu. Se apagar agora, o que você fez sem internet pode se perder.</p>}
        <div className="botoes"><button type="button" onClick={() => setLimpar(false)}>Cancelar</button><button type="button" className="perigo" onClick={apagar}>{semConta ? 'Apagar mesmo assim' : 'Apagar tudo daqui'}</button></div></Janela>}
    </main>
  );
}
