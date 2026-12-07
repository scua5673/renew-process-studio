// 릴스용 세로 판(1080×1920) — 가로 영상은 늘리지 않고 그대로 가운데 두고, 위 · 아래 빈 자리에 제목과 단계 설명을 넣는다.
// node scripts/howto/reel-pad.mjs <가로.mp4> <out.mp4> <설명.json>   (설명: {kicker,title,sub,steps:[…]})
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = 1080, H = 1920;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

export async function padReel(src, out, info) {
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src]).toString().trim().split(',').map(Number);
  const vh = Math.round(W * probe[1] / probe[0] / 2) * 2;                 // 가로 영상 높이(비율 그대로)
  const steps = info.steps || [];
  const top = Math.round((H - vh) * 0.42 / 2) * 2;                        // 영상 위 자리 — 아래(단계 목록)를 조금 더 넓게
  const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><link rel="stylesheet" href="/vendor/fonts.css"><style>'
    + 'html,body{margin:0;width:' + W + 'px;height:' + H + 'px;background:#0E1626;color:#fff;font-family:Pretendard,sans-serif;overflow:hidden}'
    + '.t{position:absolute;left:64px;right:64px;top:0;height:' + top + 'px;display:flex;flex-direction:column;justify-content:center;gap:18px}'
    + '.k{color:#A98BFF;font-size:30px;font-weight:800;letter-spacing:.14em}'
    + 'h1{margin:0;font-size:84px;font-weight:800;letter-spacing:-.03em;line-height:1.12;word-break:keep-all}'
    + '.s{font-size:36px;font-weight:500;color:#B9C2D6;line-height:1.4;word-break:keep-all}'
    + '.v{position:absolute;left:0;top:' + top + 'px;width:' + W + 'px;height:' + vh + 'px;background:#000}'
    + '.b{position:absolute;left:64px;right:64px;top:' + (top + vh) + 'px;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:26px}'
    + '.r{display:flex;align-items:flex-start;gap:22px;font-size:38px;font-weight:600;line-height:1.36;word-break:keep-all}'
    + '.n{flex:none;width:54px;height:54px;border-radius:50%;background:#7C5CFF;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;margin-top:-1px}'
    + '.u{margin-top:14px;font-size:30px;font-weight:700;color:#8E9AB5;letter-spacing:.02em}'
    + '</style></head><body>'
    + '<div class="t"><div class="k">' + esc(info.kicker || 'PROCESS STUDIO') + '</div><h1>' + esc(info.title) + '</h1>' + (info.sub ? '<div class="s">' + esc(info.sub) + '</div>' : '') + '</div>'
    + '<div class="v"></div>'
    + '<div class="b">' + steps.map((s, i) => '<div class="r"><span class="n">' + (i + 1) + '</span><span>' + esc(s) + '</span></div>').join('')
    + '<div class="u">' + esc(info.url || 'studio.processfootball.com') + '</div></div>'
    + '</body></html>';
  const require = createRequire(import.meta.url);
  const {chromium} = require(process.env.PS_PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch(process.env.PS_CHROME_PATH ? {executablePath: process.env.PS_CHROME_PATH} : {});
  const bg = out.replace(/\.mp4$/, '.bg.png');
  let over = 0;
  try {
    const page = await browser.newPage({viewport: {width: W, height: H}, deviceScaleFactor: 1});
    await page.route('http://reel.invalid/**', r => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname);
      if (p === '/') return r.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: html});
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({status: 404, body: ''});
      r.fulfill({status: 200, contentType: /\.css$/.test(f) ? 'text/css' : 'font/woff2', body: fs.readFileSync(f)});
    });
    await page.goto('http://reel.invalid/');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    over = await page.evaluate(() => [...document.querySelectorAll('.t,.b')].reduce((m, e) => Math.max(m, e.scrollHeight - e.clientHeight), 0));
    await page.screenshot({path: bg});
  } finally { await browser.close(); }
  if (over > 0) throw new Error('설명 글이 빈 자리를 ' + over + 'px 넘칩니다 — 단계를 줄이세요');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', bg, '-i', src,
    '-filter_complex', '[1:v]scale=' + W + ':' + vh + ':flags=lanczos[v];[0:v][v]overlay=0:' + top + ':shortest=1,format=yuv420p[o]',
    '-map', '[o]', '-an', '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', out]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '8', '-i', out, '-frames:v', '1', '-q:v', '4', out.replace(/\.mp4$/, '.jpg')]);
  fs.unlinkSync(bg);
  return {out, top, vh};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [src, out, json] = process.argv.slice(2);
  console.log(JSON.stringify(await padReel(src, out, JSON.parse(fs.readFileSync(json, 'utf8')))));
}
