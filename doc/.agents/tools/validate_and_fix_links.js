import fs from 'fs/promises';
import path from 'path';
import process from 'process';

// 用法: node validate_and_fix_links.js <目标目录> [--fix]
// 默认只报告失效链接。--fix 仅移除找不到同名文件的链接并保留文字，
// 有疑似目标的链接留待人工修正路径。
const args = process.argv.slice(2);
const fix = args.includes('--fix');
const dirArg = args.find(arg => !arg.startsWith('--'));

if (!dirArg) {
  console.error('用法: node validate_and_fix_links.js <目标目录> [--fix]');
  process.exit(1);
}

const targetDir = path.resolve(dirArg);

// 递归扫描 md 文件，跳过 .agents、.git 等隐藏目录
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
      results.push(fullPath);
    }
  }
  return results;
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

const nameKey = filePath => path.basename(filePath).replace(/\s+/g, '').toLowerCase();
const toDocPath = filePath => '/' + path.relative(targetDir, filePath);

const files = await scanDir(targetDir);
const filesByName = new Map();
for (const file of files) {
  const key = nameKey(file);
  filesByName.set(key, [...(filesByName.get(key) ?? []), file]);
}

let brokenCount = 0;
let removedCount = 0;

for (const file of files) {
  const content = await fs.readFile(file, 'utf8');
  const removable = new Set();

  // 匹配 [text](path.md)，允许带锚点；忽略外部链接
  for (const [fullMatch, , linkPath] of content.matchAll(/\[([^\]]+)\]\(([^)#]+\.md)(?:#[^)]*)?\)/gi)) {
    if (/^[a-z][a-z\d+.-]*:/i.test(linkPath)) continue;
    const absolutePath = linkPath.startsWith('/')
      ? path.join(targetDir, linkPath)
      : path.resolve(path.dirname(file), linkPath);
    if (await fileExists(absolutePath)) continue;

    brokenCount++;
    const candidates = filesByName.get(nameKey(linkPath)) ?? [];
    console.log(`${toDocPath(file)}\n  失效: ${fullMatch}`);
    if (candidates.length > 0) {
      console.log(`  疑似目标: ${candidates.map(toDocPath).join('，')}`);
    } else {
      removable.add(fullMatch);
    }
  }

  if (fix && removable.size > 0) {
    let updated = content;
    for (const link of removable) {
      const text = link.slice(1, link.indexOf(']('));
      removedCount += updated.split(link).length - 1;
      updated = updated.split(link).join(text);
    }
    await fs.writeFile(file, updated);
  }
}

console.log(`\n扫描 ${files.length} 个文件，发现 ${brokenCount} 个失效链接，移除 ${removedCount} 个。`);
if (!fix && brokenCount > 0) {
  console.log('当前为只读模式。先修正有疑似目标的路径，再加 --fix 移除其余失效链接。');
}
