import fs from 'fs/promises';
import path from 'path';
import process from 'process';

// 用法: node doc_stats.js <知识库根目录>
// 只读统计，供概览任务使用。
if (!process.argv[2]) {
  console.error('用法: node doc_stats.js <知识库根目录>');
  process.exit(1);
}

const rootDir = path.resolve(process.argv[2]);
const NON_DOCS = new Set(['AGENTS.md', 'CLAUDE.md', 'SUMMARY.md', 'overview.md']);

async function scanDir(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
        results.push(...await scanDir(fullPath));
      }
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(path.relative(rootDir, fullPath));
    }
  }
  return results;
}

const docs = (await scanDir(rootDir)).filter(file => !NON_DOCS.has(file)).sort();
const summary = await fs.readFile(path.join(rootDir, 'SUMMARY.md'), 'utf8');
const indexed = new Set(
  [...summary.matchAll(/\]\(([^)#]+\.md)/g)].map(([, link]) => path.normalize(link.replace(/^\//, '')))
);

const count = { frontmatter: 0, tags: 0, related: 0, quote: 0, mermaid: 0 };
const list = { '缺少元数据': [], '缺少标签': [], '缺少关联内容': [], '未收录进 SUMMARY.md': [], '疑似编辑残留': [] };
const domains = {};

for (const doc of docs) {
  const content = await fs.readFile(path.join(rootDir, doc), 'utf8');
  const frontmatter = content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/);
  const prose = content.slice(frontmatter?.[0].length ?? 0).replace(/^```[\s\S]*?^```/gm, '');
  const domain = doc.split(path.sep)[0];
  domains[domain] = (domains[domain] ?? 0) + 1;

  if (frontmatter) count.frontmatter++;
  else list['缺少元数据'].push(doc);

  if (/^tags\s*:\s*(\[\s*[^\]\s]|\r?\n\s*-\s*\S)/m.test(frontmatter?.[1] ?? '')) count.tags++;
  else list['缺少标签'].push(doc);

  if (/^#{1,6}\s*关联内容/m.test(prose)) count.related++;
  else list['缺少关联内容'].push(doc);

  if (/^>\s*\S/m.test(prose)) count.quote++;
  if (/^\s*```mermaid/m.test(content)) count.mermaid++;
  if (!indexed.has(doc)) list['未收录进 SUMMARY.md'].push(doc);
  if (/<\/?(new_string|old_string)>/.test(prose)) list['疑似编辑残留'].push(doc);
}

const ratio = n => `${n}/${docs.length}（${docs.length ? ((n / docs.length) * 100).toFixed(1) : 0}%）`;
console.log(`文档总数：${docs.length}`);
console.log(`元数据：${ratio(count.frontmatter)}`);
console.log(`标签：${ratio(count.tags)}`);
console.log(`关联内容：${ratio(count.related)}`);
console.log(`使用引用块：${ratio(count.quote)}`);
console.log(`使用 Mermaid：${ratio(count.mermaid)}`);
console.log(`\n领域分布：${Object.entries(domains).map(([name, n]) => `${name} ${n}`).join('，')}`);
for (const [title, items] of Object.entries(list)) {
  console.log(`\n${title}（${items.length}）`);
  items.forEach(item => console.log(`- ${item}`));
}
