#!/usr/bin/env node
/**
 * Extract localized release notes for a given git tag (e.g. v3.3.0) from CHANGELOG.md
 * and combine them with a standard download selection guide + live Web/Showcase links.
 *
 * Usage:
 *   node scripts/extract-release-notes.mjs --tag v3.3.0 --out release-notes.md [--title-out release-title.txt]
 */

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    tag: '',
    changelog: 'CHANGELOG.md',
    out: 'release-notes.md',
    titleOut: '',
    repo: process.env.GITHUB_REPOSITORY || 'CquKeith/qinghe-study-os',
  };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key === '--tag' && next) {
      args.tag = next.trim();
      i += 1;
    } else if (key === '--changelog' && next) {
      args.changelog = next.trim();
      i += 1;
    } else if (key === '--out' && next) {
      args.out = next.trim();
      i += 1;
    } else if (key === '--title-out' && next) {
      args.titleOut = next.trim();
      i += 1;
    } else if (key === '--repo' && next) {
      args.repo = next.trim();
      i += 1;
    }
  }
  return args;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractSections(markdown) {
  const headingRe = /^## \[([^\]]+)\](?:\s*-\s*([^\n]+))?\s*$/gm;
  const matches = [];
  let match;
  while ((match = headingRe.exec(markdown)) !== null) {
    matches.push({
      version: match[1].trim(),
      date: (match[2] || '').trim(),
      startIndex: match.index,
      contentStart: headingRe.lastIndex,
    });
  }
  return matches.map((entry, idx) => {
    const nextStart =
      idx + 1 < matches.length ? matches[idx + 1].startIndex : markdown.length;
    const rawBody = markdown.slice(entry.contentStart, nextStart).trim();
    return {
      ...entry,
      rawBody,
      prevVersion: idx + 1 < matches.length ? matches[idx + 1].version : '',
    };
  });
}

function deriveShortSubtitle(rawBody) {
  // Prefer an explicit Chinese heading or leading summary line
  const lines = rawBody
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    if (line.startsWith('###')) continue;
    // Strip markdown bold / backticks
    const cleaned = line
      .replace(/^[-*]\s+/, '')
      .replace(/\*\*/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (!cleaned) continue;
    const colonIdx = cleaned.indexOf('：');
    if (colonIdx > 4 && colonIdx <= 42) {
      return cleaned.slice(0, colonIdx).trim();
    }
    const enColon = cleaned.indexOf(':');
    if (enColon > 4 && enColon <= 54) {
      return cleaned.slice(0, enColon).trim();
    }
    return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}…` : cleaned;
  }
  return '';
}

function main() {
  const args = parseArgs(process.argv);
  const pkgPath = path.resolve('package.json');
  const pkg = fs.existsSync(pkgPath)
    ? JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    : { version: '0.0.0' };

  const rawTag = args.tag || `v${pkg.version}`;
  const tag = rawTag.startsWith('v') ? rawTag : `v${rawTag}`;
  const version = tag.replace(/^v/, '');

  const changelogPath = path.resolve(args.changelog);
  if (!fs.existsSync(changelogPath)) {
    throw new Error(`CHANGELOG file not found: ${changelogPath}`);
  }
  const changelogText = fs.readFileSync(changelogPath, 'utf8');
  const sections = extractSections(changelogText);
  const target = sections.find(
    (s) =>
      s.version === version ||
      new RegExp(`^${escapeRegExp(version)}$`, 'i').test(s.version)
  );

  const [owner = 'CquKeith', repoName = 'qinghe-study-os'] =
    args.repo.split('/');
  const pagesBase = `https://${owner.toLowerCase()}.github.io/${repoName}`;
  const releaseBase = `https://github.com/${args.repo}/releases/download/${tag}`;

  const bodyLines = [];
  bodyLines.push(`## 青禾学律 · QingHe StudyOS \`${tag}\``);
  bodyLines.push('');

  if (target && target.rawBody) {
    bodyLines.push(target.rawBody);
  } else {
    bodyLines.push(
      `本版本包含 \`${tag}\` 的最新工程迭代与质量验证更新，详见仓库 [CHANGELOG.md](https://github.com/${args.repo}/blob/main/CHANGELOG.md)。`
    );
  }

  bodyLines.push('');
  bodyLines.push('---');
  bodyLines.push('');
  bodyLines.push('### 📦 快速下载与安装包选型说明');
  bodyLines.push('');
  bodyLines.push('| 平台 / 用途 | 推荐文件 | 说明 |');
  bodyLines.push('| :--- | :--- | :--- |');
  bodyLines.push(
    `| **Windows 11 便携免安装版（推荐）** | [\`QingHe-StudyOS-${version}-win-x64-portable.exe\`](${releaseBase}/QingHe-StudyOS-${version}-win-x64-portable.exe) | 双击即开，免安装；数据持久化在本机用户目录，升级不丢记录 |`
  );
  bodyLines.push(
    `| **Windows 11 标准安装版** | [\`QingHe-StudyOS-${version}-win-x64-nsis.exe\`](${releaseBase}/QingHe-StudyOS-${version}-win-x64-nsis.exe) | 创建桌面快捷方式与开始菜单入口，适合长期固定备考主力机 |`
  );
  bodyLines.push(
    `| **Windows 11 免解压镜像包** | [\`QingHe-StudyOS-${version}-win-x64.zip\`](${releaseBase}/QingHe-StudyOS-${version}-win-x64.zip) | 绿色压缩包，适合自定义目录解压 |`
  );
  bodyLines.push(
    `| **macOS Apple Silicon (M1–M4)** | [\`QingHe-StudyOS-${version}-mac-arm64.dmg\`](${releaseBase}/QingHe-StudyOS-${version}-mac-arm64.dmg) | 拖入 Applications 即可使用（另附 \`.zip\` 压缩版） |`
  );
  bodyLines.push(
    `| **Chrome / Edge 网课伴侣扩展（MV3）** | [\`QingHe-StudyOS-browser-extension-${tag}.zip\`](${releaseBase}/QingHe-StudyOS-browser-extension-${tag}.zip) | 解压后在扩展管理页开启开发者模式加载，支持 B 站时间戳截屏笔记与专注护航 |`
  );
  bodyLines.push(
    `| **完整性校验文件** | [\`SHA256SUMS.txt\`](${releaseBase}/SHA256SUMS.txt) | 全量发行资产 SHA-256 校验和 |`
  );
  bodyLines.push('');
  bodyLines.push('### 🌐 在线直达');
  bodyLines.push(`- **在线学习工作台（Web / PWA 离线可用）**：${pagesBase}/`);
  bodyLines.push(`- **独立产品展示页（含 30 秒实机演示）**：${pagesBase}/landing.html`);
  bodyLines.push(
    `- **源码与本地二开指南**：https://github.com/${args.repo}`
  );
  bodyLines.push('');

  if (target && target.prevVersion) {
    bodyLines.push(
      `**Full Changelog**: https://github.com/${args.repo}/compare/v${target.prevVersion}...${tag}`
    );
  } else {
    bodyLines.push(
      `**Full Changelog**: https://github.com/${args.repo}/commits/${tag}`
    );
  }
  bodyLines.push('');

  const finalNotes = bodyLines.join('\n');
  fs.writeFileSync(path.resolve(args.out), finalNotes, 'utf8');

  const subtitle = target ? deriveShortSubtitle(target.rawBody) : '';
  const releaseTitle = subtitle
    ? `青禾学律 · QingHe StudyOS ${tag} — ${subtitle}`
    : `青禾学律 · QingHe StudyOS ${tag}`;

  if (args.titleOut) {
    fs.writeFileSync(path.resolve(args.titleOut), `${releaseTitle}\n`, 'utf8');
  }

  console.log(
    `[extract-release-notes] Generated ${args.out} (${finalNotes.length} chars) for ${tag}`
  );
  console.log(`[extract-release-notes] Title: ${releaseTitle}`);
}

main();
