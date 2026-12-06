const nodemailer = require('nodemailer');

var rateHits = new Map();

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function headerSafe(value) {
    return String(value).replace(/[\r\n\0]/g, '');
}

function clientIp(req) {
    var forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return (req.socket && req.socket.remoteAddress) || '0.0.0.0';
}

function rateLimitOk(ip, max, windowMs) {
    var now = Date.now();
    var hits = (rateHits.get(ip) || []).filter(function(stamp) {
        return now - stamp < windowMs;
    });
    if (hits.length >= max) {
        rateHits.set(ip, hits);
        return false;
    }
    hits.push(now);
    rateHits.set(ip, hits);
    return true;
}

function getSmtpConfig() {
    var host = process.env.SMTP_HOST;
    var port = Number(process.env.SMTP_PORT || 587);
    var user = process.env.SMTP_USER;
    var pass = process.env.SMTP_PASS;

    if (!host || !user || !pass) {
        return null;
    }

    return {
        host: host,
        port: port,
        secure: port === 465,
        auth: {
            user: user,
            pass: pass
        }
    };
}

module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(204).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    var body = req.body || {};
    var honeypot = String(body.company || '').trim();
    var maxHits = Number(process.env.CONTACT_RATE_LIMIT_MAX || 5);
    var windowMs = Number(process.env.CONTACT_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000);

    if (!rateLimitOk(clientIp(req), maxHits, windowMs)) {
        return res.status(429).json({ success: false, error: 'Please try again later' });
    }

    if (honeypot) {
        return res.status(200).json({ success: true });
    }

    var name = headerSafe(String(body.name || '').trim());
    var email = headerSafe(String(body.email || '').trim());
    var message = String(body.message || '').trim();

    if (!name || !email || !message) {
        return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, error: 'Invalid email address' });
    }

    var smtpConfig = getSmtpConfig();
    if (!smtpConfig) {
        return res.status(503).json({ success: false, error: 'Email service not configured' });
    }

    var to = process.env.CONTACT_TO_EMAIL || 'jones@cova.ca';
    var from = process.env.SMTP_FROM || smtpConfig.auth.user;
    var subject = process.env.CONTACT_SUBJECT || 'COVA Message';

    var transporter = nodemailer.createTransport(smtpConfig);

    try {
        await transporter.sendMail({
            from: from,
            to: to,
            replyTo: email,
            subject: subject,
            text: 'Name: ' + name + '\nEmail: ' + email + '\n\n' + message,
            html:
                '<p><strong>Name:</strong> ' + escapeHtml(name) + '</p>' +
                '<p><strong>Email:</strong> ' + escapeHtml(email) + '</p>' +
                '<p><strong>Message:</strong></p>' +
                '<p>' + escapeHtml(message).replace(/\n/g, '<br>') + '</p>'
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error('Contact send error:', error);
        return res.status(500).json({ success: false, error: 'Failed to send message' });
    }
};
