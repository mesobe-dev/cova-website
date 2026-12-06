#!/usr/bin/env node
/**
 * Verify SMTP env vars locally before deploying to Vercel.
 *
 * Usage (from website/):
 *   set SMTP_* / CONTACT_* in the shell (or a local .env you source yourself)
 *   npm run test:smtp
 *   npm run test:smtp -- --send
 *
 * Never prints SMTP_PASS.
 */

const nodemailer = require('nodemailer');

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
        secure: useSsl
    };

    if (port === 587) {
        config.requireTLS = true;
    }

    if (user && pass) {
        config.auth = { user: user, pass: pass };
    }

    return config;
}

function summarizeEnv() {
    return {
        SMTP_HOST: process.env.SMTP_HOST || '(missing)',
        SMTP_PORT: process.env.SMTP_PORT || '587 (default)',
        SMTP_USER: process.env.SMTP_USER || '(missing)',
        SMTP_PASS: process.env.SMTP_PASS ? '(set)' : '(missing)',
        SMTP_FROM: process.env.SMTP_FROM || '(missing)',
        CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL || '(missing)',
        CONTACT_SUBJECT: process.env.CONTACT_SUBJECT || 'COVA Message (default)'
    };
}

async function main() {
    var wantSend = process.argv.includes('--send');
    var summary = summarizeEnv();
    console.log('SMTP env check:');
    Object.keys(summary).forEach(function(key) {
        console.log('  ' + key + '=' + summary[key]);
    });

    var config = getSmtpConfig();
    if (!config) {
        console.error('FAIL: SMTP_HOST is required');
        process.exit(1);
    }
    if (!process.env.SMTP_PASS && process.env.SMTP_USER) {
        console.error('FAIL: SMTP_USER is set but SMTP_PASS is missing');
        process.exit(1);
    }
    if (!process.env.CONTACT_TO_EMAIL && wantSend) {
        console.error('FAIL: CONTACT_TO_EMAIL is required with --send');
        process.exit(1);
    }

    var transporter = nodemailer.createTransport(config);

    try {
        await transporter.verify();
        console.log('OK: transporter.verify() succeeded (login/TLS look good)');
    } catch (error) {
        console.error('FAIL: transporter.verify()', {
            code: error && (error.responseCode || error.code),
            message: error && String(error.message || '').slice(0, 240)
            // password never logged
        });
        process.exit(1);
    }

    if (!wantSend) {
        console.log('Skip send (pass --send to deliver a test message)');
        return;
    }

    var from = process.env.SMTP_FROM || process.env.SMTP_USER || process.env.CONTACT_TO_EMAIL;
    var to = process.env.CONTACT_TO_EMAIL;
    var subject = process.env.CONTACT_SUBJECT || 'COVA Message';

    try {
        var info = await transporter.sendMail({
            from: from,
            to: to,
            subject: subject + ' [smtp test]',
            text: 'COVA SMTP test from scripts/test-smtp.cjs at ' + new Date().toISOString()
        });
        console.log('OK: test mail accepted', {
            messageId: info && info.messageId,
            response: info && info.response,
            from: from,
            to: to
        });
    } catch (error) {
        console.error('FAIL: sendMail', {
            code: error && (error.responseCode || error.code),
            message: error && String(error.message || '').slice(0, 240)
        });
        process.exit(1);
    }
}

main();
