import puppeteer from 'puppeteer';

const keywords = process.argv.slice(2);

const query = keywords.map(keyword => encodeURIComponent(keyword)).join('+');
const url = `https://www.bing.com/search?go=%E6%90%9C%E7%B4%A2&q=${query}&qs=ds&form=QBRE`;

// 必应结果为跳转链接，真实网址以 base64url 编码在 u 参数中（前缀 a1）
function resolveUrl(href) {
  try {
    const target = new URL(href).searchParams.get('u');
    if (target?.startsWith('a1')) {
      const decoded = Buffer.from(target.slice(2), 'base64url').toString('utf8');
      if (/^https?:\/\//.test(decoded)) return decoded;
    }
  } catch {
    // 解析失败时保留原链接
  }
  return href;
}

const browser = await puppeteer.launch({
  args: ['--no-sandbox']
});
const page = await browser.newPage();
page.setUserAgent({
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36"
})

// Navigate the page to a URL.
await page.goto(url, { timeout: 60000, waitUntil: 'domcontentloaded' });
await page.setViewport({width: 1080, height: 1024});


const results = await page.$$('#b_results .b_algo');

const parsedResults = [];
for (const item of results) {
  const titleEl = await item.$('h2 a');
  const descEl = await item.$('p.b_lineclamp2');

  const title = await titleEl.evaluate(el => el.textContent);
  const href = resolveUrl(await titleEl.evaluate(el => el.href));
  const desc = descEl ? await descEl.evaluate(el => el.textContent) : '';

  parsedResults.push({ title, href, desc });
}

console.log(JSON.stringify(parsedResults, null, 2));

await browser.close();