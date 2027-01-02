/** Só para tests/servidor: o firebase-admin mora aqui dentro, então a conexão com o emulador também. */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Rode com npm run test:servidor: este arquivo só fala com o emulador.');
export const db = getFirestore(initializeApp({ projectId: 'demo-mare' }));
export * as partidas from './partidas.js';
export * as salas from './salas.js';
export * as medidas from './medidas.js';
export * as social from './social.js';
export * as torneios from './torneios.js';
export { admin as painel } from './admin.js';
