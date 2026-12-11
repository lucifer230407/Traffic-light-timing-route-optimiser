// Vercel serverless entry for the CE-2 Express API. vercel.json rewrites /api/* here;
// the static React build (FE/dist) is served by Vercel directly.
const createApp = require('../CE-2/src/app');
const connectDatabase = require('../CE-2/src/config/database');

let app;
let connecting;

module.exports = async (req, res) => {
    if (req.url === '/api/health' || req.url.startsWith('/api/health?')) {
        return res.status(200).json({ status: 'ok', configured: Boolean(process.env.MONGODB_URI && process.env.JWT_SECRET) });
    }
    if (!process.env.MONGODB_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
        return res.status(503).json({ error: 'The API is not configured yet (MONGODB_URI / JWT_SECRET).' });
    }
    try {
        // Reuse one MongoDB connection per warm function instance.
        connecting ??= connectDatabase(process.env.MONGODB_URI).catch((error) => {
            connecting = null;
            throw error;
        });
        await connecting;
    } catch (error) {
        console.error('MongoDB connection failed:', error.message);
        return res.status(503).json({ error: 'Database unavailable.' });
    }
    app ??= createApp();
    return app(req, res);
};
