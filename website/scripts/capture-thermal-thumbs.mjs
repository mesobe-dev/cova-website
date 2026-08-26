import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'images', 'port', 'thermal');
mkdirSync(outDir, { recursive: true });

const VIEWPORT = { width: 1440, height: 1080 };
const SQUARE = 1080;

const captures = [
    { file: 'TS-thumb-home.jpg', url: 'https://www.thermalsystems.ca/', scrollY: 0, clipX: 0, clipY: 0, viewportHeight: VIEWPORT.height },
    {
        file: 'TS-thumb-industrial-projects.jpg',
        url: 'https://www.thermalsystems.ca/industrial-projects/',
        scrollY: 120,
        clipX: 180,
        clipY: 'header',
        viewportHeight: 1320,
    },
    {
        file: 'TS-thumb-sam-centre.jpg',
        url: 'https://www.thermalsystems.ca/sam-centre/',
        scrollY: 280,
        clipX: 180,
        clipY: 'header',
        viewportHeight: 1320,
    },
    { file: 'TS-thumb-commercial.jpg', url: 'https://www.thermalsystems.ca/what-we-do/commercial/', scrollY: 520, clipX: 0, clipY: 0, viewportHeight: VIEWPORT.height },
];

const browser = await chromium.launch();

for (const shot of captures) {
    const page = await browser.newPage({
        viewport: { width: VIEWPORT.width, height: shot.viewportHeight || VIEWPORT.height },
    });
    await page.goto(shot.url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(1200);

    let clipY = shot.clipY || 0;
    if (shot.clipY === 'header') {
        clipY = await page.evaluate(() => Math.round(document.querySelector('.inside-nav')?.getBoundingClientRect().bottom || 136));
    }

    await page.evaluate((y) => window.scrollTo(0, y), shot.scrollY);
    await page.waitForTimeout(600);
    await page.screenshot({
        path: join(outDir, shot.file),
        type: 'jpeg',
        quality: 90,
        clip: { x: shot.clipX, y: clipY, width: SQUARE, height: SQUARE },
    });
    await page.close();
    console.log('saved', shot.file);
}

await browser.close();