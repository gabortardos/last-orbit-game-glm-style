import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './ui/styles.css';
import './ui/v1.css'; // the approved V1 design system (QA-G-012/QA-V-041/QA-V-044), scoped under .v1
import './ui/v1-master.css'; // Master 036 production CSS families (tasks 10–25) in the registered import order
import './ui/r1-shell.css'; // R1 stable gameplay shell — scoped .r1 geometry layer (last: wins the cascade over every family above)

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
