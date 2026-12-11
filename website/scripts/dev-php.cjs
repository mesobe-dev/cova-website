const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const websiteRoot = path.join(__dirname, '..');
// Prefer PORT (common convention); DEV_PORT still works as an alias.
const port = process.env.PORT || process.env.DEV_PORT || '8470';
const host = process.env.DEV_HOST || '0.0.0.0';
const smtpPort = Number(process.env.MAILDEV_SMTP_PORT || process.env.MAIL_RELAY_PORT || 1025);
const webPort = Number(process.env.MAILDEV_WEB_PORT || 1080);

function resolveMailMode() {
    var fromArg = '';
    process.argv.slice(2).forEach(function(arg) {
        if (arg === '--mail=real' || arg === '--real') fromArg = 'real';
        if (arg === '--mail=catch' || arg === '--catch') fromArg = 'catch';
        if (arg.indexOf('--mail=') === 0) fromArg = arg.slice(7);
    });
    var mode = (fromArg || process.env.MAIL_MODE || 'catch').toLowerCase();
    if (mode !== 'catch' && mode !== 'real') {
        console.error('Unknown MAIL_MODE "' + mode + '". Use catch or real.');
        process.exit(1);
    }
    return mode;
}

const mailMode = resolveMailMode();

function findPhp() {
    if (process.env.PHP_BIN && fs.existsSync(process.env.PHP_BIN)) {
        return process.env.PHP_BIN;
    }

    const wingetRoot = path.join(
        process.env.LOCALAPPDATA || '',
        'Microsoft',
        'WinGet',
        'Packages'
    );

    if (fs.existsSync(wingetRoot)) {
        const match = fs
            .readdirSync(wingetRoot)
            .find(function(name) {
                return /^PHP\.PHP\./i.test(name);
            });

        if (match) {
            const candidate = path.join(wingetRoot, match, 'php.exe');
            if (fs.existsSync(candidate)) {
                return candidate;
            }
        }
    }

    return 'php';
}

function getMailFrom() {
    const configPath = path.join(websiteRoot, 'api', 'contact.config.php');
    if (!fs.existsSync(configPath)) {
        return 'noreply@localhost';
    }

    const content = fs.readFileSync(configPath, 'utf8');
    const match = content.match(/'mail_from'\s*=>\s*'([^']+)'/);
    return match ? match[1] : 'noreply@localhost';
}

function isPortAvailable(checkPort) {
    return new Promise(function(resolve) {
        const tester = net.createServer();

        tester.once('error', function() {
            resolve(false);
        });

        tester.once('listening', function() {
            tester.close(function() {
                resolve(true);
            });
        });

        tester.listen(checkPort, '127.0.0.1');
    });
}

let maildev = null;
let relayChild = null;
let phpChild = null;

function shutdown() {
    if (maildev) {
        try { maildev.close(); } catch (err) {}
        maildev = null;
    }
    if (relayChild) {
        try { relayChild.kill('SIGTERM'); } catch (err2) {}
        relayChild = null;
    }
}

function startPhp() {
    const phpBin = findPhp();
    const router = path.join(websiteRoot, 'router.php');
    const mailFrom = getMailFrom();
    // Windows PHP mail() uses SMTP/smtp_port (no auth). Both catch + real listen locally.
    const args = [
        '-d', 'SMTP=127.0.0.1',
        '-d', 'smtp_port=' + smtpPort,
        '-d', 'sendmail_from=' + mailFrom,
        '-S', host + ':' + port, router,
    ];

    console.log('Mail mode: ' + mailMode + (mailMode === 'catch' ? ' (MailDev)' : ' (SMTP relay → real inbox)'));
    console.log('Starting PHP dev server at http://localhost:' + port + '/');
    console.log('On your phone, use http://<this-pc-lan-ip>:' + port + '/');
    console.log('Listening on ' + host + ':' + port);
    console.log('Using PHP: ' + phpBin);
    console.log('PHP mail() → 127.0.0.1:' + smtpPort);

    phpChild = spawn(phpBin, args, {
        cwd: websiteRoot,
        stdio: 'inherit',
        shell: false,
    });

    phpChild.on('exit', function(code) {
        shutdown();
        process.exit(code || 0);
    });

    phpChild.on('error', function(err) {
        console.error('Failed to start PHP:', err.message);
        shutdown();
        process.exit(1);
    });
}

function startMaildev() {
    const MailDev = require('maildev');
    maildev = new MailDev({
        smtp: smtpPort,
        web: webPort,
        hideExtensions: ['SMTPUTF8', 'PIPELINING', '8BITMIME'],
    });

    maildev.on('error', function(err) {
        console.warn('Mail preview error:', err.message);
    });

    maildev.listen(function(err) {
        if (err) {
            console.warn('Mail preview unavailable:', err.message);
            maildev = null;
            return;
        }

        console.log('Mail preview: http://localhost:' + webPort);
        console.log('After sending the form, open that link to read the message.');
    });
}

function startSmtpRelay() {
    const localConfig = path.join(websiteRoot, 'dev-smtp.local.json');
    if (!fs.existsSync(localConfig)) {
        console.error('');
        console.error('Real mail mode needs ' + localConfig);
        console.error('1. Copy website/dev-smtp.example.json → website/dev-smtp.local.json');
        console.error('2. Fill in host / user / pass / from (pass never goes in git)');
        console.error('3. Run npm run dev:real again');
        console.error('');
        process.exit(1);
    }

    relayChild = spawn(process.execPath, [path.join(__dirname, 'smtp-relay.cjs')], {
        cwd: websiteRoot,
        stdio: 'inherit',
        shell: false,
        env: Object.assign({}, process.env, {
            MAIL_RELAY_PORT: String(smtpPort),
            MAIL_RELAY_HOST: '127.0.0.1'
        })
    });

    relayChild.on('exit', function(code) {
        if (code) {
            console.error('SMTP relay exited with code ' + code);
            if (phpChild) phpChild.kill('SIGTERM');
            process.exit(code);
        }
    });

    relayChild.on('error', function(err) {
        console.error('Failed to start SMTP relay:', err.message);
        process.exit(1);
    });
}

async function main() {
    const phpFree = await isPortAvailable(Number(port));
    const smtpFree = await isPortAvailable(smtpPort);
    const webFree = await isPortAvailable(webPort);

    if (!phpFree) {
        console.error('');
        console.error('Port ' + port + ' is already in use.');
        console.error('COVA will not start on a busy port (no silent fallback).');
        console.error('Free that port, or pick another:');
        console.error('  PORT=8472 npm run dev');
        console.error('  (DEV_PORT still works as an alias for PORT)');
        console.error('');
        process.exit(1);
    }

    if (mailMode === 'real') {
        if (!smtpFree) {
            console.error('Local SMTP port ' + smtpPort + ' is busy; the real-mail relay needs it.');
            console.error('Stop MailDev / the other listener, or set MAIL_RELAY_PORT / MAILDEV_SMTP_PORT.');
            process.exit(1);
        }
        startSmtpRelay();
    } else if (smtpFree && webFree) {
        try {
            startMaildev();
        } catch (err) {
            console.warn('Mail preview unavailable. Run npm install in website/');
        }
    } else if (!smtpFree && webFree === false) {
        console.warn('MailDev ports busy (SMTP ' + smtpPort + ' and UI ' + webPort + ').');
        console.warn('Set MAILDEV_SMTP_PORT / MAILDEV_WEB_PORT to free ports, or stop the other MailDev.');
        console.warn('PHP will still start; contact form mail may not be capturable locally.');
    } else if (!smtpFree) {
        console.log('Mail catcher already running. Preview at http://localhost:' + webPort);
    } else {
        console.warn('Mail preview web port ' + webPort + ' is busy; form mail may not be capturable.');
        console.warn('Set MAILDEV_WEB_PORT to a free port (SMTP is MAILDEV_SMTP_PORT, default 1025).');
    }

    // Give relay/MailDev a moment to bind before PHP starts sending.
    setTimeout(startPhp, mailMode === 'real' ? 400 : 0);
}

process.on('SIGINT', function() {
    shutdown();
    if (phpChild) {
        phpChild.kill('SIGINT');
    }
});

process.on('SIGTERM', function() {
    shutdown();
    if (phpChild) {
        phpChild.kill('SIGTERM');
    }
});

main().catch(function(err) {
    console.error(err);
    process.exit(1);
});
