import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { DEMO } from './core/firebase.js';
import './fontes.css';
import './styles.css';
import './comunidade.css';
import './porto.css';

const Rotas = DEMO ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('raiz')).render(<Rotas><App /></Rotas>);
