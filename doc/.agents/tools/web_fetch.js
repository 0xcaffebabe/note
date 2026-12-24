import process from 'process';
import puppeteer from 'puppeteer';

const url = process.argv[2];
if (!url) {
  console.error('用法: node web_fetch.js "<url>"');
  process.exit(1);
}

const args = ['--no-sandbox'];

if (process.env.http_proxy) {
  args.push(`--proxy-server=${process.env.http_proxy}`);
}

const browser = await puppeteer.launch({ args });
const page = await browser.newPage();

page.setUserAgent(
  {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36'
  }
);

await page.setViewport({ width: 1080, height: 1024 });

// 建议加超时，避免某些站点一直卡住
await page.goto(url, {
  waitUntil: 'domcontentloaded',
  timeout: 30000,
});

try {
  await page.waitForNetworkIdle({
    idleTime: 800,
    timeout: 1000,
  });
} catch (e) {
  // 某些页面不会真正 idle，忽略即可
}

const text = await page.evaluate(() => document.body?.innerText || '');

try{
  await browser.close();
} catch (e) {
  // 忽略
}

// 验证页正文很短且含固定提示语；限制长度以避免误判讨论验证码的正常文章
const VERIFICATION_PAGE = /安全验证|人机验证|访问验证|验证异常|请完成验证|滑动验证|security verification|verify(ing)? (that )?you are (a )?human|just a moment|checking your browser|are you a robot|unusual traffic|enable javascript and cookies to continue/i;
const content = text.trim();

if (!content) {
  console.error(`获取失败：正文为空 ${url}`);
  process.exit(1);
}

if (content.length < 1500 && VERIFICATION_PAGE.test(content)) {
  console.error(`获取失败：遇到验证页 ${url}`);
  process.exit(1);
}

console.log(text);
process.exit(0);
