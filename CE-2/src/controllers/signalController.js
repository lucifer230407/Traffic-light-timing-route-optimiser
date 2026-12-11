const SignalSettings = require('../models/SignalSettings');

// Signal IDs come from the frontend's road network: "j<OSM node id>" for real Chandigarh
// intersections, or the legacy "s1".."s40" demo grid IDs.
const signalIdPattern = /^[a-z][a-z0-9_-]{0,39}$/i;
const MAX_SIGNALS = 1000;
const ID_ERROR = 'Signal ID must be 1-40 letters, digits, "_" or "-", starting with a letter.';

function validateSignals(signals) {
    if (!Array.isArray(signals) || signals.length > MAX_SIGNALS) return false;

    const ids = new Set();
    return signals.every((signal) => {
        if (!signal || typeof signal.id !== 'string' || !signalIdPattern.test(signal.id) || ids.has(signal.id)) {
            return false;
        }
        ids.add(signal.id);

        return Number.isFinite(signal.lat)
            && signal.lat >= -90 && signal.lat <= 90
            && Number.isFinite(signal.lon)
            && signal.lon >= -180 && signal.lon <= 180
            && Array.isArray(signal.cycle)
            && signal.cycle.length === 4
            && signal.cycle.every((seconds) => Number.isInteger(seconds) && seconds >= 1 && seconds <= 300)
            && Number.isFinite(signal.phaseOffset)
            && signal.phaseOffset >= 0
            && signal.phaseOffset < signal.cycle.reduce((total, seconds) => total + seconds, 0)
            && typeof signal.isManual === 'boolean'
            && (signal.manualState === null || ['green', 'yellow', 'red'].includes(signal.manualState))
            && (!signal.isManual || signal.manualState !== null);
    });
}

function getSignal(req, res, next) {
    if (!signalIdPattern.test(req.params.id)) {
        return res.status(400).json({ error: ID_ERROR });
    }

    SignalSettings.findOne({ userId: req.userId })
        .lean()
        .then((settings) => {
            const signal = settings?.signals.find((item) => item.id === req.params.id);
            if (!signal) return res.status(404).json({ error: 'Signal settings not found.' });
            res.json({ signal });
        })
        .catch(next);
}

async function getSignals(req, res, next) {
    try {
        const settings = await SignalSettings.findOne({ userId: req.userId }).lean();
        res.json({ signals: settings ? settings.signals : [] });
    } catch (error) {
        next(error);
    }
}

async function saveSignals(req, res, next) {
    const signals = req.body.signals;
    if (!validateSignals(signals)) {
        return res.status(400).json({ error: `Signal settings are invalid or exceed the ${MAX_SIGNALS}-signal limit.` });
    }

    try {
        await SignalSettings.findOneAndUpdate(
            { userId: req.userId },
            { $set: { signals } },
            { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
        );
        res.json({ message: 'Signal settings saved.', count: signals.length });
    } catch (error) {
        next(error);
    }
}

async function updateSignal(req, res, next) {
    const { id } = req.params;
    if (!signalIdPattern.test(id)) {
        return res.status(400).json({ error: ID_ERROR });
    }

    const allowedFields = new Set(['lat', 'lon', 'cycle', 'phaseOffset', 'isManual', 'manualState']);
    const updates = req.body;
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        return res.status(400).json({ error: 'Signal updates must be a JSON object.' });
    }
    const fields = Object.keys(updates);
    if (!fields.length || fields.some((field) => !allowedFields.has(field))) {
        return res.status(400).json({ error: 'Provide one or more valid signal fields to update.' });
    }

    try {
        const settings = await SignalSettings.findOne({ userId: req.userId }).lean();
        const existing = settings?.signals.find((signal) => signal.id === id);
        if (!existing) return res.status(404).json({ error: 'Signal settings not found.' });

        const signal = { ...existing, ...updates, id };
        if (!validateSignals([signal])) {
            return res.status(400).json({ error: 'Signal settings are invalid.' });
        }

        const updated = await SignalSettings.findOneAndUpdate(
            { userId: req.userId, 'signals.id': id },
            { $set: { 'signals.$': signal } },
            { new: true, runValidators: true }
        );
        if (!updated) return res.status(404).json({ error: 'Signal settings not found.' });

        res.json({
            message: 'Signal settings updated.',
            signal: updated.signals.find((item) => item.id === id)
        });
    } catch (error) {
        next(error);
    }
}

async function deleteSignal(req, res, next) {
    const { id } = req.params;
    if (!signalIdPattern.test(id)) {
        return res.status(400).json({ error: ID_ERROR });
    }

    try {
        const updated = await SignalSettings.findOneAndUpdate(
            { userId: req.userId, 'signals.id': id },
            { $pull: { signals: { id } } },
            { new: true }
        );
        if (!updated) return res.status(404).json({ error: 'Signal settings not found.' });

        res.json({ message: 'Signal settings deleted.', id });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getSignal,
    getSignals,
    saveSignals,
    updateSignal,
    deleteSignal,
    validateSignals,
    MAX_SIGNALS
};
