import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
// Letras incluidas en la app (funcionan sin internet).
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/700-italic.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';
import './estilos/global.css';
import { App } from './App';
import { ProveedorAvisos } from './componentes/Avisos';
import { clienteConsultas } from './sesion/consultas';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <ProveedorAvisos>
        <App />
      </ProveedorAvisos>
    </QueryClientProvider>
  </StrictMode>,
);
