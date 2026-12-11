const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Point the server at a throwaway "built" frontend so the test doesn't depend on `vite build`.
const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'traffiq-fe-'));
fs.mkdirSync(path.join(distDir, 'assets'));
fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><div id="root"></div><script type="module" src="/assets/index.js"></script>');
fs.writeFileSync(path.join(distDir, 'assets', 'index.js'), 'console.log("traffiq")');
process.env.FRONTEND_DIST = distDir;

const createApp = require('../src/app');

test('serves the React app with SPA fallback while keeping the API protected', async (t) => {
    const server = createApp().listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        fs.rmSync(distDir, { recursive: true, force: true });
        server.close((error) => error ? reject(error) : resolve());
    }));

    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });
    const csp = health.headers.get('content-security-policy');
    assert.match(csp, /connect-src 'self'/);
    assert.match(csp, /script-src 'self'(;|$)/);

    const home = await fetch(baseUrl, { headers: { Accept: 'text/html' } });
    assert.equal(home.status, 200);
    assert.match(await home.text(), /id="root"/);

    const dashboard = await fetch(`${baseUrl}/dashboard`, { headers: { Accept: 'text/html' } });
    assert.equal(dashboard.status, 200, '/dashboard should fall back to index.html');
    assert.match(await dashboard.text(), /id="root"/);

    const asset = await fetch(`${baseUrl}/assets/index.js`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), /javascript/);

    const missingAsset = await fetch(`${baseUrl}/assets/missing.js`, { headers: { Accept: 'application/javascript' } });
    assert.equal(missingAsset.status, 404);

    const backendSource = await fetch(`${baseUrl}/CE-2/src/server.js`, { headers: { Accept: 'text/html' } });
    assert.doesNotMatch(await backendSource.text(), /connectDatabase/);

    const unknownApi = await fetch(`${baseUrl}/api/nope`, { headers: { Accept: 'text/html' } });
    assert.equal(unknownApi.status, 404);
    assert.deepEqual(await unknownApi.json(), { error: 'Not found.' });

    const protectedSettings = await fetch(`${baseUrl}/api/signals`);
    assert.equal(protectedSettings.status, 401);

    const sameOriginSettings = await fetch(`${baseUrl}/api/signals`, {
        headers: { Origin: baseUrl }
    });
    assert.equal(sameOriginSettings.status, 401);
    assert.equal(sameOriginSettings.headers.get('access-control-allow-origin'), baseUrl);

    const untrustedOrigin = await fetch(`${baseUrl}/api/signals`, {
        headers: { Origin: 'https://untrusted.example' }
    });
    assert.equal(untrustedOrigin.status, 403);
});
