const nodemailer = require('nodemailer');

// Best-effort only on serverless: each isolate has its own Map, so limits
// reset across cold starts and are not shared between concurrent instances.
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

function parseBody(req) {
    var body = req.body;
    if (body == null || body === '') {
        return {};
    }
    if (typeof body === 'string') {
        try {
            var parsed = JSON.parse(body);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (err) {
            return {};
        }
    }
    if (typeof body === 'object') {
        return body;
    }
    return {};
}

function getSmtpConfig() {
    var host = process.env.SMTP_HOST;
    if (!host) {
        return null;
    }

    var port = Number(process.env.SMTP_PORT || 587);
    var user = process.env.SMTP_USER;
    var pass = process.env.SMTP_PASS;
    var useSsl = port === 465;
    var config = {
        host: host,
        port: port,
        // 465 = implicit TLS; 587 = STARTTLS (M365). Other ports (e.g. MailDev 1025) stay plain.
        secure: useSsl
    };

    if (port === 587) {
        config.requireTLS = true;
    }

    if (user && pass) {
        config.auth = {
            user: user,
            pass: pass
        };
    }

    return config;
}

function smtpErrorInfo(error) {
    if (!error || typeof error !== 'object') {
        return { code: 'UNKNOWN', message: 'Failed to send message' };
    }

    var code = error.responseCode || error.code || 'SMTP_ERROR';
    var response = typeof error.response === 'string' ? error.response.trim() : '';
    // Never echo credentials; nodemailer messages are usually safe but strip accidental secrets.
    var message = String(error.message || 'Failed to send message')
        .replace(process.env.SMTP_PASS || /(?!)/, '[redacted]')
        .slice(0, 240);

    var clientMessage = 'Failed to send message';
    if (code === 535 || /auth|credentials|login/i.test(message) || /535/.test(response)) {
        clientMessage = 'Email authentication failed';
    } else if (code === 'ESOCKET' || code === 'ECONNECTION' || code === 'ETIMEDOUT') {
        clientMessage = 'Could not reach email server';
    } else if (code === 'EENVELOPE' || /sender|from address/i.test(message)) {
        clientMessage = 'Email sender rejected';
    }

    return {
        code: code,
        message: clientMessage,
        detail: response ? (String(code) + ' ' + response).slice(0, 240) : message
    };
}

/**
 * Vercel serverless function for POST /api/contact (Root Directory = website).
 * Local `npm run dev` still uses contact.php via router.php for the same path.
 */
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

    var body = parseBody(req);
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
    var to = process.env.CONTACT_TO_EMAIL;
    if (!smtpConfig || !to) {
        return res.status(503).json({ success: false, error: 'Email service not configured' });
    }

    // M365 requires From to be the authenticated mailbox (SMTP_FROM / SMTP_USER).
    // Visitor address goes in Reply-To so replies reach them.
    var from = process.env.SMTP_FROM || (smtpConfig.auth && smtpConfig.auth.user) || to;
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
        var info = smtpErrorInfo(error);
        console.error('Contact send error:', {
            code: info.code,
            detail: info.detail,
            host: process.env.SMTP_HOST || null,
            port: process.env.SMTP_PORT || null,
            user: process.env.SMTP_USER || null,
            from: from,
            to: to
            // SMTP_PASS intentionally omitted
        });
        return res.status(500).json({ success: false, error: info.message, code: String(info.code) });
    }
};
