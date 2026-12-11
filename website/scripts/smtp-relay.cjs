#!/usr/bin/env node
/**
 * Local SMTP relay for MAIL_MODE=real.
 * PHP mail() on Windows speaks plain SMTP with no auth, so this process
 * listens on 127.0.0.1 and forwards with authenticated SMTP from
 * website/dev-smtp.local.json (gitignored).
 *
 * Not used in production / FTP deploy.
 */

const fs = require('fs');
const path = require('path');
const { SMTPServer } = require('smtp-server');
const nodemailer = require('nodemailer');

const websiteRoot = path.join(__dirname, '..');
const configPath = path.join(websiteRoot, 'dev-smtp.local.json');
const listenPort = Number(process.env.MAIL_RELAY_PORT || process.env.MAILDEV_SMTP_PORT || 1025);
const listenHost = process.env.MAIL_RELAY_HOST || '127.0.0.1';

function loadConfig() {
    if (!fs.existsSync(configPath)) {
        console.error('Missing ' + configPath);
        console.error('Copy website/dev-smtp.example.json → website/dev-smtp.local.json and fill in your SMTP password.');
        process.exit(1);
    }

    var raw = fs.readFileSync(configPath, 'utf8');
    var config;
    try {
        config = JSON.parse(raw);
    } catch (err) {
        console.error('Invalid JSON in dev-smtp.local.json:', err.message);
        process.exit(1);
    }

    if (!config.host || !config.user || !config.pass || config.pass.indexOf('REPLACE_WITH_') === 0) {
        console.error('dev-smtp.local.json is incomplete. Set host, user, and a real pass (not the placeholder).');
        process.exit(1);
    }

    return config;
}

function createTransport(config) {
    var port = Number(config.port || 587);
    var options = {
        host: config.host,
        port: port,
        secure: config.secure === true || port === 465,
        auth: {
            user: config.user,
            pass: config.pass
        }
    };
    if (options.secure !== true && config.requireTLS !== false && port === 587) {
        options.requireTLS = true;
    }
    return nodemailer.createTransport(options);
}

function main() {
    var config = loadConfig();
    var transporter = createTransport(config);

    var server = new SMTPServer({
        authOptional: true,
        disabledCommands: ['AUTH'],
        logger: false,
        onData: function(stream, session, callback) {
            var chunks = [];
            stream.on('data', function(chunk) {
                chunks.push(chunk);
            });
            stream.on('end', function() {
                var raw = Buffer.concat(chunks);
                var envelope = session.envelope || {};
                var mailFrom = (envelope.mailFrom && envelope.mailFrom.address) || config.from || config.user;
                var rcpt = (envelope.rcptTo || []).map(function(r) { return r.address; }).filter(Boolean);

                if (!rcpt.length) {
                    callback(new Error('No recipients'));
                    return;
                }

                transporter.sendMail({
                    envelope: {
                        from: mailFrom,
                        to: rcpt
                    },
                    raw: raw
                }).then(function(info) {
                    console.log('Relayed mail →', rcpt.join(', '), info.response || info.messageId || 'ok');
                    callback();
                }).catch(function(err) {
                    console.error('Relay failed:', err.responseCode || err.code || '', err.message);
                    // Do not log password
                    callback(err);
                });
            });
        }
    });

    server.on('error', function(err) {
        console.error('SMTP relay error:', err.message);
    });

    server.listen(listenPort, listenHost, function() {
        console.log('SMTP relay listening on ' + listenHost + ':' + listenPort);
        console.log('Forwarding via ' + config.host + ':' + (config.port || 587) + ' as ' + config.user);
        console.log('(password not logged)');
    });
}

main();
