import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import worker from '../front-door/worker.mjs';

const origin = 'https://chief.foundercontrolroom.org';

test('root page is the public Chief presentation', async () => {
  const response = await worker.fetch(new Request(origin + '/'));
  expect(response.status).toBe(200);
  expect(await response.text()).toMatch(/Chief AI.*Founder Intelligence OS/);
  expect(response.headers.get('Content-Security-Policy')).toMatch(/script-src 'none'/);
});

test('query-only homepage rewrite marker is presentation only', async () => {
  const r = await worker.fetch(new Request(origin + '/__frontdoor_home?utm_source=review'));
  expect(r.status).toBe(200);
  expect(await r.text()).toMatch(/Chief AI.*Founder Intelligence OS/);
});

test('public worker refuses all app/private API routes', async () => {
  for (const path of ['/api/chief/runtime-proof', '/app', '/admin', '/counsel.html']) {
    const response = await worker.fetch(new Request(origin + path));
    expect(response.status).toBe(404);
  }
  const mutation = await worker.fetch(new Request(origin + '/', { method: 'POST' }));
  expect(mutation.status).toBe(404);
});

test('public routes are exact homepage and query-only marker', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.front-door.jsonc', import.meta.url), 'utf8'));
  expect(config.routes.map(r => r.pattern)).toEqual(['chief.foundercontrolroom.org/', 'chief.foundercontrolroom.org/__frontdoor_home*', 'chief.jussco.company/', 'chief.jussco.company/login*', 'chief.jussco.company/signup*']);
  expect(config.routes.every(r => !r.pattern.includes('/api') && !r.pattern.includes('/admin'))).toBe(true);
  expect(config.preview_urls).toBe(false);
});


test('welcome continues to script-free onboarding and the separate existing application asset', async () => {
  const response = await worker.fetch(new Request(origin + '/'));
  const html = await response.text();
  expect(html).toBe(readFileSync(new URL('../public-face.html', import.meta.url), 'utf8'));
  expect(html).toContain('id="welcome-heading">Welcome to Chief AI.');
  expect(html).toContain('href="#onboarding">Get started');
  expect(html).toContain('id="onboarding" tabindex="-1"');
  expect(html).toContain('href="./index.html">Open Chief workspace');
  expect(html).toContain('href="#welcome">Back to welcome');
  expect(html).toContain('.onboarding-screen:target ~ .welcome-screen');
  expect(html).toContain('browser. Export a copy');
  expect(html).not.toMatch(/localStorage|sessionStorage|document\.cookie|<script[^>]*src=/);
  expect(response.headers.get('Content-Security-Policy')).toContain("script-src 'none'");
  expect((await worker.fetch(new Request(origin + '/index.html'))).status).toBe(404);
});

test('public identity uses the intended Chief canonical host without listing private flows', async () => {
  const html = await (await worker.fetch(new Request(origin + '/'))).text();
  expect(html).toContain('<link rel="canonical" href="https://chief.foundercontrolroom.org/"');
  expect(html).toContain('property="og:url" content="https://chief.foundercontrolroom.org/"');
  const jsonLd = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  expect(jsonLd.url).toBe(origin + '/');
  expect(jsonLd.offers).toBeUndefined();
});

test('standalone Chief homepage uses its own canonical and the verified Chief Site account entry', async () => {
  const standalone = 'https://chief.jussco.company';
  const response = await worker.fetch(new Request(standalone + '/?next=https://example.com/'));
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(body).toContain('<link rel="canonical" href="' + standalone + '/"');
  expect(body).toContain('https://chief.jussco.chatgpt.site/login');
  expect(body).toContain('https://chief.jussco.chatgpt.site/signup');
  expect(body).not.toMatch(/chief\.foundercontrolroom\.org|chief\.p9s5nbwqyt|https:\/\/example\.com|href="\.\/(?:index|counsel)\.html"/);
  for (const path of ['/__frontdoor_home', '/login-elsewhere', '/signup/child', '/workspace', '/api/chief/runtime-proof']) {
    expect((await worker.fetch(new Request(standalone + path))).status).toBe(404);
  }
  expect((await worker.fetch(new Request(standalone + '/', { method: 'POST' }))).status).toBe(404);
  const head = await worker.fetch(new Request(standalone + '/', { method: 'HEAD' }));
  expect(head.status).toBe(200);
  expect(await head.text()).toBe('');
  expect((await worker.fetch(new Request('https://other.jussco.company/'))).status).toBe(404);
});


test('direct standalone login and signup use fixed Chief Site destinations', async () => {
  for (const path of ['/login', '/signup']) {
    for (const method of ['GET', 'HEAD']) {
      const request = new Request('https://chief.jussco.company' + path + '?next=https://example.com/', { method });
      const response = await worker.fetch(request);
      expect(response.status).toBe(307);
      expect(response.headers.get('Location')).toBe('https://chief.jussco.chatgpt.site' + path);
      expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.has('Set-Cookie')).toBe(false);
      expect(await response.text()).toBe('');
    }
    expect((await worker.fetch(new Request('https://chief.jussco.company' + path, { method: 'POST' }))).status).toBe(404);
    expect((await worker.fetch(new Request(origin + path))).status).toBe(404);
  }
});
