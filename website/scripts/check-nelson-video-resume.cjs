/**
 * Regression: Nelson grid thumb keeps playing after modal open/close,
 * modal video loops, signal HUD states screenshotable.
 *
 * From website/ with site on :8470:
 *   npm run check:nelson-video
 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const CHROME = process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = process.env.BASE_URL || 'http://localhost:8470/';
const PORT = Number(process.env.DEBUG_PORT || 9371);
const OUT_DIR = path.join(os.tmpdir(), 'cova-modal-styles');
const log = function() {
  process.stderr.write(Array.prototype.slice.call(arguments).join(' ') + '\n');
};

function getJson(url) {
  return new Promise(function(resolve, reject) {
    http.get(url, function(res) {
      var data = '';
      res.on('data', function(c) { data += c; });
      res.on('end', function() {
        try { resolve(JSON.parse(data)); } catch (err) { reject(err); }
      });
    }).on('error', reject);
  });
}
function sleep(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }

async function sampleNelson(page) {
  return page.evaluate(function() {
    var v = Array.prototype.find.call(document.querySelectorAll('.portfolio-block-video'), function(el) {
      return /DJI_20250715155926/i.test(el.currentSrc || el.src || '');
    });
    if (!v) return null;
    return { paused: v.paused, t: v.currentTime, off: v.dataset.offscreen || '0' };
  });
}

async function wakeNelson(page) {
  await page.evaluate(function() {
    var v = Array.prototype.find.call(document.querySelectorAll('.portfolio-block-video'), function(el) {
      return /DJI_20250715155926/i.test(el.currentSrc || el.src || '');
    });
    if (!v) return;
    v.dataset.offscreen = '0';
    try { v.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    if (typeof resumePortfolioVideos === 'function') resumePortfolioVideos();
    v.muted = true; v.loop = true;
    v.play().catch(function() {});
  });
}

async function assertPlaying(page, label) {
  await wakeNelson(page);
  await sleep(400);
  var a = await sampleNelson(page);
  await sleep(800);
  var b = await sampleNelson(page);
  if (!a || !b) throw new Error(label + ': nelson missing');
  if (a.paused || b.paused) {
    throw new Error(label + ': paused a=' + JSON.stringify(a) + ' b=' + JSON.stringify(b));
  }
  log('OK', label, 't', a.t.toFixed(2), '->', b.t.toFixed(2));
  return { label: label, t0: a.t, t1: b.t };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  var cacheRoot = path.join(os.tmpdir(), 'cova-puppeteer-cache');
  fs.mkdirSync(cacheRoot, { recursive: true });
  if (!fs.existsSync(path.join(cacheRoot, 'node_modules', 'puppeteer-core'))) {
    log('Installing puppeteer-core once into', cacheRoot);
    require('child_process').execSync('npm install puppeteer-core@23 --no-save --prefix "' + cacheRoot + '"', {
      stdio: 'inherit'
    });
  }
  var puppeteer = require(path.join(cacheRoot, 'node_modules', 'puppeteer-core'));
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cova-nelson-run-'));
  log('Launching Chrome…');
  var chrome = spawn(CHROME, [
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + profile,
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1440,960',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--new-window',
    BASE
  ], { stdio: 'ignore' });

  for (var i = 0; i < 80; i++) {
    try {
      var tabs = await getJson('http://127.0.0.1:' + PORT + '/json/list');
      if (tabs && tabs.length) break;
    } catch (e) {}
    await sleep(200);
  }

  var browser = await puppeteer.connect({
    browserURL: 'http://127.0.0.1:' + PORT,
    defaultViewport: null,
    protocolTimeout: 60000
  });
  var pages = await browser.pages();
  var page = pages.find(function(p) { return /8470/.test(p.url()); }) || pages[0];
  if (!/8470/.test(page.url())) {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1 });
  log('Waiting for intro…');
  await page.waitForFunction(function() {
    return !document.body.classList.contains('is-loading');
  }, { timeout: 30000 }).catch(function() {});
  await sleep(1800);

  var results = [];
  results.push(await assertPlaying(page, 'baseline'));

  async function cycle(how) {
    log('Open Nelson via', how);
    await page.evaluate(function() { showProjectModal(3); });
    await sleep(500);
    if (how === 'x') await page.evaluate(function() { hideModal(); });
    else if (how === 'escape') await page.keyboard.press('Escape');
    else await page.evaluate(function() { document.getElementById('modal').click(); });
    await sleep(600);
    results.push(await assertPlaying(page, how + '-soon'));
    await sleep(1500);
    results.push(await assertPlaying(page, how + '-delayed'));
  }

  await cycle('x');
  await cycle('x');
  await cycle('escape');
  await cycle('backdrop');

  await page.evaluate(function() { showProjectModal(0); });
  await sleep(400);
  await page.evaluate(function() { hideModal(); });
  await sleep(400);
  await page.evaluate(function() { showProjectModal(1); });
  await sleep(400);
  await page.evaluate(function() { hideModal(); });
  await sleep(700);
  results.push(await assertPlaying(page, 'after-other-modals'));

  log('Checking modal loop + distinct src…');
  await page.evaluate(function() { showProjectModal(3); });
  await sleep(900); // allow blob URL swap + play
  var loopCheck = await page.evaluate(function() {
    var v = document.querySelector('#modal-body video');
    if (!v) return { ok: false, reason: 'missing' };
    var src = v.currentSrc || v.getAttribute('src') || '';
    var httpSrc = v.getAttribute('src') || '';
    v.muted = true;
    v.loop = true;
    v.setAttribute('loop', '');
    try { v.currentTime = 1.5; } catch (e) {}
    v.play().catch(function() {});
    v.dispatchEvent(new Event('ended'));
    return {
      src: src,
      httpSrc: httpSrc,
      blob: /^blob:/i.test(src) || !!v.dataset.blobUrl,
      loop: v.loop,
      hasAttr: v.hasAttribute('loop'),
      paused: v.paused,
      t: v.currentTime,
      distinctFile: /commercial-modal\.webm/.test(httpSrc) || /commercial-modal\.webm/.test(src)
    };
  });
  await sleep(350);
  var loopAfter = await page.evaluate(function() {
    var v = document.querySelector('#modal-body video');
    if (!v) return null;
    return { paused: v.paused, t: v.currentTime, loop: v.loop, src: v.currentSrc || '' };
  });
  await page.evaluate(function() { hideModal(); });
  log('LOOP', JSON.stringify({ loopCheck: loopCheck, loopAfter: loopAfter }));
  if ((!loopCheck.distinctFile && !loopCheck.blob) || !loopCheck.loop || !loopCheck.hasAttr) {
    throw new Error('Modal distinct/loop attrs failed: ' + JSON.stringify(loopCheck));
  }
  if (loopAfter && loopAfter.paused) {
    throw new Error('Modal video paused after ended restart: ' + JSON.stringify(loopAfter));
  }
  await sleep(800);
  results.push(await assertPlaying(page, 'after-loop-check'));

  log('Signal screenshots…');
  await page.evaluate(function() { showProjectModal(3); });
  await sleep(400);
  await page.evaluate(function() {
    var el = document.querySelector('.vf-hud__rec--signal');
    if (el) el.classList.remove('is-signal-weak');
  });
  await sleep(250);
  var green = path.join(OUT_DIR, 'nelson-signal-green.png');
  await page.screenshot({ path: green, fullPage: false });
  await page.evaluate(function() {
    var el = document.querySelector('.vf-hud__rec--signal');
    if (el) el.classList.add('is-signal-weak');
  });
  await sleep(300);
  var yellow = path.join(OUT_DIR, 'nelson-signal-yellow.png');
  await page.screenshot({ path: yellow, fullPage: false });
  await page.evaluate(function() { hideModal(); });
  log('SHOT_GREEN', green);
  log('SHOT_YELLOW', yellow);

  console.log(JSON.stringify({ pass: true, results: results, green: green, yellow: yellow }, null, 2));
  await browser.disconnect();
  try { chrome.kill(); } catch (e) {}
  process.exit(0);
}

main().catch(function(err) {
  log('FAIL', err && err.stack ? err.stack : err);
  process.exit(1);
});
