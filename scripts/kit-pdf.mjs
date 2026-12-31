/** Gera o PDF do jogo de mesa: node scripts/kit-pdf.mjs [endereço] [saída]. Precisa do Playwright e do site no ar (npm run build && npm run preview). */
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , url = 'http://localhost:4173', saida = 'kit-tabuleiro.pdf'] = process.argv;
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(`${url}/imprimir`);
await p.locator('.folha').first().waitFor();
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: saida, preferCSSPageSize: true, printBackground: true });
await b.close();
