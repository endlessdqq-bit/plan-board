import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './style.css';
if(window.parent!==window)document.body.classList.add('embedded');
createRoot(document.getElementById('root')!).render(<App/>);
