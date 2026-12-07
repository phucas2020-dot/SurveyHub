import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
function App() {
  return <main><p>AMD201 / STARTER</p><h1>SurveyHub</h1><h2>Poll &amp; Survey Builder</h2><p>Frontend skeleton — implement pages according to docs/api-contract.md.</p></main>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
