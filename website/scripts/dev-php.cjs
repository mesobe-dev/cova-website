const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const websiteRoot = path.join(__dirname, '..');
const port = process.env.DEV_PORT || '3456';
const host = process.env.DEV_HOST || '0.0.0.0';
const smtpPort = Number(process.env.MAILDEV_SMTP_PORT || 1025);
const webPort = Number(process.env.MAILDEV_WEB_PORT || 1080);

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
let phpChild = null;

function shutdown() {
    if (maildev) {
        maildev.close();
    }
}

function startPhp() {
    const phpBin = findPhp();
    const router = path.join(websiteRoot, 'router.php');
    const mailFrom = getMailFrom();
    const args = [
        '-d', 'SMTP=127.0.0.1',
        '-d', 'smtp_port=' + smtpPort,
        '-d', 'sendmail_from=' + mailFrom,
        '-S', host + ':' + port, router,
    ];

    console.log('Starting PHP dev server at http://localhost:' + port + '/concept01.html');
    console.log('On your phone, use http://<this-pc-lan-ip>:' + port + '/concept01.html');
    console.log('Listening on ' + host + ':' + port);
    console.log('Using PHP: ' + phpBin);

    phpChild = spawn(phpBin, args, {
        cwd: websiteRoot,
        stdio: 'inherit',
        shell: false,
    });

    phpChild.on('exit', function(code) {
        shutdown();
        process.exit(code || 0);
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

        console.log('Mail preview: http://' + host + ':' + webPort);
        console.log('After sending the form, open that link to read the message.');
    });
}

async function main() {
    const phpFree = await isPortAvailable(Number(port));
    const smtpFree = await isPortAvailable(smtpPort);
    const webFree = await isPortAvailable(webPort);

    if (!phpFree) {
        console.error('Port ' + port + ' is already in use.');
        console.error('Stop the other dev server first, or set DEV_PORT to a different port.');
        process.exit(1);
    }

    if (smtpFree && webFree) {
        try {
            startMaildev();
        } catch (err) {
            console.warn('Mail preview unavailable. Run npm install in website/');
        }
    } else if (!smtpFree) {
        console.log('Mail catcher already running. Preview at http://' + host + ':' + webPort);
    } else {
        console.warn('Mail preview web port ' + webPort + ' is busy; form mail may not be capturable.');
    }

    startPhp();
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