/** O navegador avisa uma vez só, logo ao abrir, que dá para instalar o jogo. Guardamos o convite para a tela de Ajustes. */
let convite = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; window.dispatchEvent(new Event('mare:instalar')); });
export const daParaInstalar = () => Boolean(convite);
export async function instalar() { await convite.prompt(); await convite.userChoice; convite = null; }
