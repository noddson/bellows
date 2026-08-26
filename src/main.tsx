import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PracticeApp } from '../app/practice-app';
import '../app/globals.css';

const root = document.getElementById('root');

if (!root) throw new Error('The Bellows app root was not found.');

createRoot(root).render(
  <StrictMode>
    <PracticeApp />
  </StrictMode>,
);
