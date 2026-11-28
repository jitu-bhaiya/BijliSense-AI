import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './server/config/env.ts';
import { ensureDemoHouseholdSeeded, ensurePrimaryAdminSeeded } from './server/db/seed.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import authRoutes from './server/routes/auth.ts';
import dashboardRoutes from './server/routes/dashboard.ts';
import electricityRoutes from './server/routes/electricity.ts';
import aiRoutes from './server/routes/ai.ts';
import creativeRoutes from './server/routes/creative.ts';
import recommendationRoutes from './server/routes/recommendations.ts';
import solarRoutes from './server/routes/solar.ts';
import reportRoutes from './server/routes/reports.ts';
import adminRoutes from './server/routes/admin.ts';
import toolsRoutes from './server/routes/tools.ts';
import paymentRoutes, { paymentsWebhookHandler } from './server/routes/payments.ts';
import billFetchRoutes from './server/routes/billFetch.ts';
import govHelpRoutes from './server/routes/govHelp.ts';
import { attachLiveVoiceWebSocket } from './server/services/liveVoiceBridge.ts';

const app = express();
app.set('trust proxy', 1);

// Ensure demo household sample data and primary Admin account exist in SQLite
ensureDemoHouseholdSeeded();
ensurePrimaryAdminSeeded(env.adminId || undefined, env.adminPassword || undefined);

app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
  })
);

const allowedOrigins = new Set(
  [env.frontendUrl, env.appUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'].filter(Boolean)
);

if (env.nodeEnv === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 16) {
    console.warn('[Startup] JWT_SECRET is unset or <16 chars; sessions will reset on restart.');
  }
  if (!env.adminPasscode) {
    console.warn('[Startup] ADMIN_PASSCODE is unset; set it in deployment secrets to lock Admin access.');
  }
}

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.get('host');
    const isSameHostOrigin = Boolean(
      origin && host && (origin === `https://${host}` || origin === `http://${host}`)
    );

    if (!origin || allowedOrigins.has(origin) || isSameHostOrigin) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(null, { origin: false, credentials: true });
    }
  })
);

// Raw body required for Razorpay webhook HMAC-SHA256 verification before JSON parsing
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), paymentsWebhookHandler);

app.use('/api/electricity/scan', express.json({ limit: '10mb' }));
app.use('/api/creative', express.json({ limit: '25mb' }));
app.use(express.json({ limit: '1mb' }));

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: 'Too many AI requests in a short window. Please pause briefly.' },
});

const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admin passcode attempts. Please wait 15 minutes and try again.' },
});

app.use('/api', generalLimiter);
app.use('/api/ai', aiLimiter);
app.use('/api/creative', aiLimiter);
app.use('/api/bill-fetch/analyze', aiLimiter);
app.use('/api/gov-help/complaints/assist', aiLimiter);
app.use('/api/admin/unlock', adminAuthLimiter);
app.use('/api/admin/setup-claim', adminAuthLimiter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'BijliSense AI' });
});

app.get('/api/config/maps-key', (_req, res) => {
  const key = (
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  res.json({ mapsApiKey: key });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/electricity', electricityRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/creative', creativeRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/solar', solarRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/tools', toolsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/bill-fetch', billFetchRoutes);
app.use('/api/gov-help', govHelpRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(errorHandler);

async function startServer() {
  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // When Vite runs in middlewareMode with HMR/WS disabled, Vite still injects
    // `/@vite/client` for CSS injection (`updateStyle`/`removeStyle`) and
    // `createHotContext`, while the stock client unconditionally tries to open
    // an HMR WebSocket that fails with an unhandled rejection. Serve a clean
    // no-WebSocket client shim that preserves all required Vite exports.
    const viteClientShim = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
const cspNonce =
  typeof document !== 'undefined'
    ? document.querySelector('meta[property=csp-nonce]')?.nonce ||
      document.querySelector('meta[property=csp-nonce]')?.getAttribute('nonce') ||
      undefined
    : undefined;

if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}

let lastInsertedStyle;

export function updateStyle(id, content) {
  if (typeof document === 'undefined' || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (cspNonce) style.setAttribute('nonce', cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`)
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.parentNode?.removeChild(style);
    sheetsMap.delete(id);
  }
}

const hotDataMap = new Map();

export function createHotContext(ownerPath) {
  if (!hotDataMap.has(ownerPath)) hotDataMap.set(ownerPath, {});
  const noop = () => {};
  return {
    get data() {
      return hotDataMap.get(ownerPath);
    },
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}

export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}

const BaseElement = typeof globalThis !== 'undefined' && globalThis.HTMLElement ? globalThis.HTMLElement : class {};
export class ErrorOverlay extends BaseElement {
  close() {
    this.parentNode?.removeChild(this);
  }
}
`;

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteClientShim);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  attachLiveVoiceWebSocket(httpServer);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`BijliSense AI server listening on http://0.0.0.0:${env.port}`);
  });
}

startServer();
