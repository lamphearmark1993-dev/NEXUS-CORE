// NEXUS CORE — optional Sentry error tracking for the plain node:http server.
// Enable by setting SENTRY_DSN (org nexus-core-bm, project nexus-core-app).
// Import this FIRST in src/server.js so Sentry can instrument http/fetch:
//
//   import { initSentry, withSentry, Sentry } from './sentry.js';
//   initSentry();
//   const server = http.createServer(withSentry(async (req, res) => { ...existing handler... }));
//
// Without SENTRY_DSN everything is a no-op, so local dev and tests are unaffected.
import * as SentryNode from '@sentry/node';

export const Sentry = SentryNode;
let enabled = false;

export function initSentry({ dsn = process.env.SENTRY_DSN, env = process.env.NODE_ENV || 'production', release = process.env.NEXUS_RELEASE, sdk = SentryNode } = {}) {
  if (!dsn) return false;
  sdk.init({
    dsn,
    environment: env,
    release,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1), // keep well inside the free quota
    sendDefaultPii: false,
    beforeSend(event) { // never ship the owner passphrase or auth headers
      const h = event.request && event.request.headers;
      if (h) for (const k of Object.keys(h)) if (/authorization|cookie|x-nexus-key|passphrase/i.test(k)) h[k] = '[redacted]';
      return event;
    },
  });
  enabled = true;
  return true;
}

// Wrap the raw request handler: any thrown/rejected error is reported and a 500 is sent.
export function withSentry(handler, { sdk = SentryNode } = {}) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (enabled || sdk !== SentryNode) sdk.captureException(err, { extra: { method: req.method, url: (req.url || '').split('?')[0] } });
      if (!res.headersSent) { res.statusCode = 500; res.setHeader('content-type', 'application/json'); }
      if (!res.writableEnded) res.end(JSON.stringify({ error: 'Internal error' }));
    }
  };
}

export const isEnabled = () => enabled;
export async function flush(ms = 2000) { return enabled ? SentryNode.flush(ms) : true; }
