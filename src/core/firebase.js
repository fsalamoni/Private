/**
 * Firebase, com a mesma ordem de configuração do PickleRush: variáveis VITE_FIREBASE_*
 * e, se faltarem, o /__/firebase/init.json que o Firebase Hosting publica sozinho.
 * Sem nenhum dos dois, `conectar()` devolve null e só o modo local funciona.
 */
import { lembrado, lembrar } from './aparelho.js';

let pronto;
export const DEMO = import.meta.env.VITE_DEMO === 'true';

async function config() {
  const e = import.meta.env;
  if (e.VITE_FIREBASE_API_KEY) {
    return { apiKey: e.VITE_FIREBASE_API_KEY, authDomain: e.VITE_FIREBASE_AUTH_DOMAIN, projectId: e.VITE_FIREBASE_PROJECT_ID, appId: e.VITE_FIREBASE_APP_ID };
  }
  try {
    const r = await fetch('/__/firebase/init.json');
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Carrega o Firebase só quando alguma tela online precisa dele. */
export function conectar() {
  if (DEMO) return Promise.resolve(null);
  pronto ??= (async () => {
    const cfg = await config();
    if (!cfg?.apiKey) return null;
    const [{ initializeApp }, A, F, X] = await Promise.all([
      import('firebase/app'), import('firebase/auth'), import('firebase/firestore'), import('firebase/functions'),
    ]);
    // O número do remetente das notificações é a segunda parte do appId ("1:NÚMERO:web:…").
    const app = initializeApp({ messagingSenderId: cfg.appId?.split(':')[1], ...cfg });
    const auth = A.getAuth(app);
    const db = F.getFirestore(app);
    const functions = X.getFunctions(app, 'southamerica-east1');
    if (import.meta.env.VITE_EMULADORES === 'true') {
      A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
      X.connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    }
    const chamar = (nome) => async (dados) => {
      try { return (await X.httpsCallable(functions, nome)(dados)).data; } catch (e) {
        const semRede = ['functions/internal', 'functions/unavailable', 'functions/not-found'].includes(e.code) && !/[a-záéíóú] /i.test(e.message);
        throw new Error(semRede ? 'O servidor do jogo não respondeu. Confira a internet e tente de novo.' : e.message);
      }
    };
    const partida = chamar('partida');
    /** Pede permissão, registra o aparelho no serviço de mensagens e avisa o servidor. */
    const ligarAvisos = async () => {
      const M = await import('firebase/messaging');
      if (!(await M.isSupported())) throw new Error('Este navegador não recebe avisos. No iPhone, adicione o jogo à Tela de Início e abra por lá.');
      if (await Notification.requestPermission() !== 'granted') throw new Error('O navegador bloqueou os avisos. Libere as notificações deste site nas configurações do navegador.');
      const sw = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const token = await M.getToken(M.getMessaging(app), { serviceWorkerRegistration: sw })
        .catch(() => { throw new Error('Não foi possível ligar os avisos agora. Confira a internet e tente de novo.'); });
      await partida({ op: 'aparelho', token, ligar: true });
      lembrar('push', token);
    };
    const desligarAvisos = async () => {
      await partida({ op: 'aparelho', token: lembrado('push'), ligar: false });
      lembrar('push', null);
    };
    return { auth, db, A, F, partida, medir: chamar('medir'), ligarAvisos, desligarAvisos, admin: chamar('admin'), excluirConta: chamar('excluirConta') };
  })();
  return pronto;
}
