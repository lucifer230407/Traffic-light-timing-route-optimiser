const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const authRoutes = require('./routes/authRoutes');
const signalRoutes = require('./routes/signalRoutes');

function createApp() {
    const app = express();
    app.set('trust proxy', 1);
    const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

    app.use(helmet({
        crossOriginEmbedderPolicy: false,
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
                fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
                imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
                mediaSrc: ["'self'", 'blob:'],
                connectSrc: ["'self'"]
            }
        }
    }));
    app.use((req, res, next) => {
        const requestOrigin = req.get('origin');
        const sameOrigin = requestOrigin === `${req.protocol}://${req.get('host')}`;

        cors({
            origin(origin, callback) {
                if (!origin || sameOrigin || allowedOrigins.includes(origin)) return callback(null, true);
                const error = new Error('Origin is not allowed by CORS.');
                error.status = 403;
                return callback(error);
            }
        })(req, res, next);
    });
    // A full plan for every Chandigarh intersection is ~60 KB of JSON.
    app.use(express.json({ limit: '512kb' }));

    app.get('/api/health', (req, res) => {
        res.json({ status: 'ok' });
    });
    app.use('/api/auth', authRoutes);
    app.use('/api/signals', signalRoutes);

    // Serve the built React app (FE/dist). Unknown non-API GETs fall back to
    // index.html so client-side routes such as /dashboard load directly.
    const frontendRoot = path.resolve(process.env.FRONTEND_DIST || path.join(__dirname, '../../FE/dist'));
    const frontendIndex = path.join(frontendRoot, 'index.html');
    app.use(express.static(frontendRoot, { index: false, maxAge: '1h' }));
    app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
    app.get('*', (req, res, next) => {
        if (!req.accepts('html')) return next();
        if (!fs.existsSync(frontendIndex)) {
            return res.status(503).json({ error: 'Frontend is not built. Run "npm run build" in FE.' });
        }
        res.set('Cache-Control', 'no-cache');
        res.sendFile(frontendIndex);
    });

    app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        const status = error.status || 500;
        if (status >= 500) console.error(error);
        res.status(status).json({
            error: status < 500 ? error.message : 'An unexpected server error occurred.'
        });
    });

    return app;
}

module.exports = createApp;
