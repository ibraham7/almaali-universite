import { tc } from './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import {
  CssBaseline,
  ThemeProvider,
} from '@mui/material';

import { BrowserRouter } from 'react-router-dom';

import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { theme } from './theme/theme';

import './index.css';

document.title = tc('documentTitle');

createRoot(
  document.getElementById('root')!,
).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />

      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);