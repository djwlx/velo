import '@douyinfe/semi-ui/react19-adapter';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { StrictMode } from 'react';
import '@/styles/reset.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
