import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface ExtensionManifest {
  manifest_version: number;
  name: string;
  short_name?: string;
  version: string;
  description: string;
  permissions: string[];
  host_permissions: string[];
  icons: Record<string, string>;
  action?: {
    default_title?: string;
    default_popup?: string;
    default_icon?: Record<string, string>;
  };
  background?: {
    service_worker?: string;
  };
  content_scripts?: Array<{
    matches?: string[];
    js?: string[];
    run_at?: string;
  }>;
  web_accessible_resources?: Array<{
    resources?: string[];
    matches?: string[];
  }>;
  externally_connectable?: {
    matches?: string[];
  };
}

const REPO_ROOT = path.resolve(__dirname, '../..');
const EXT_DIR = path.join(REPO_ROOT, 'browser-extension');
const MANIFEST_PATH = path.join(EXT_DIR, 'manifest.json');
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json');

const PNG_MAGIC_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const ALLOWED_MINIMAL_PERMISSIONS = new Set([
  'storage',
  'tabs',
  'activeTab',
  'alarms',
  'scripting',
]);

const FORBIDDEN_INVASIVE_PERMISSIONS = [
  'cookies',
  'history',
  'bookmarks',
  'webRequest',
  'webRequestBlocking',
  'debugger',
  'nativeMessaging',
  'management',
  'proxy',
  'downloads',
  'clipboardRead',
  'topSites',
  'geolocation',
  '<all_urls>',
];

const TELEMETRY_DOMAIN_PATTERN =
  /(google-analytics|googletagmanager|doubleclick|sentry\.io|mixpanel|amplitude|segment\.io|posthog|datadog|umeng|cnzz|hm\.baidu|clarity\.ms|hotjar|telemetry|analytics\.)/i;

function loadManifest(): ExtensionManifest {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as ExtensionManifest;
}

function loadPackageVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
    version: string;
  };
  return pkg.version;
}

describe('Chrome/Edge Browser Companion Extension (MV3)', () => {
  it('conforms to Manifest V3 and keeps version synchronized with package.json', () => {
    expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
    const manifest = loadManifest();
    const pkgVersion = loadPackageVersion();

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe(pkgVersion);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.name.trim().length).toBeGreaterThan(0);
    expect(manifest.description.trim().length).toBeGreaterThan(0);
    expect(manifest.background?.service_worker).toBe('background.js');
    expect(manifest.action?.default_popup).toBe('popup.html');

    // Every file declared in manifest must exist inside browser-extension/
    const referencedFiles = new Set<string>();
    if (manifest.background?.service_worker) {
      referencedFiles.add(manifest.background.service_worker);
    }
    if (manifest.action?.default_popup) {
      referencedFiles.add(manifest.action.default_popup);
    }
    for (const cs of manifest.content_scripts ?? []) {
      for (const jsFile of cs.js ?? []) {
        referencedFiles.add(jsFile);
      }
    }
    for (const war of manifest.web_accessible_resources ?? []) {
      for (const res of war.resources ?? []) {
        referencedFiles.add(res);
      }
    }

    expect(referencedFiles.size).toBeGreaterThan(0);
    for (const relPath of referencedFiles) {
      expect(fs.existsSync(path.join(EXT_DIR, relPath)), `Missing declared file: ${relPath}`).toBe(
        true
      );
    }
  });

  it('requests restrained permissions, includes 127.0.0.1 host permission, and contains zero external telemetry domains', () => {
    const manifest = loadManifest();

    expect(Array.isArray(manifest.permissions)).toBe(true);
    expect(manifest.permissions.length).toBeGreaterThan(0);
    expect(manifest.permissions.length).toBeLessThanOrEqual(6);

    for (const perm of manifest.permissions) {
      expect(
        ALLOWED_MINIMAL_PERMISSIONS.has(perm),
        `Unexpected over-privileged permission: ${perm}`
      ).toBe(true);
    }
    for (const forbidden of FORBIDDEN_INVASIVE_PERMISSIONS) {
      expect(manifest.permissions).not.toContain(forbidden);
    }

    expect(Array.isArray(manifest.host_permissions)).toBe(true);
    expect(manifest.host_permissions).toContain('http://127.0.0.1/*');

    // Ensure host_permissions only use loopback or generic browser match wildcards, never external domains
    const allowedHostPatterns = new Set(['http://127.0.0.1/*', 'https://*/*', 'http://*/*']);
    for (const hostPattern of manifest.host_permissions) {
      expect(
        allowedHostPatterns.has(hostPattern),
        `Unexpected concrete external host_permission: ${hostPattern}`
      ).toBe(true);
    }
    expect(manifest.externally_connectable).toBeUndefined();

    // Verify zero external reporting/telemetry domains across manifest + all extension scripts & HTML
    const filesToAudit = [
      'manifest.json',
      'background.js',
      'content.js',
      'popup.js',
      'blocked.js',
      'popup.html',
      'blocked.html',
    ];
    const concreteUrlRegex = /https?:\/\/([a-zA-Z0-9.-]+)(?::\d+)?/g;

    for (const fileName of filesToAudit) {
      const content = fs.readFileSync(path.join(EXT_DIR, fileName), 'utf8');
      expect(
        TELEMETRY_DOMAIN_PATTERN.test(content),
        `Telemetry/analytics domain reference found in ${fileName}`
      ).toBe(false);

      let match: RegExpExecArray | null = null;
      while ((match = concreteUrlRegex.exec(content)) !== null) {
        const host = match[1];
        expect(
          host === '127.0.0.1',
          `Unexpected non-loopback URL "${match[0]}" found in ${fileName}`
        ).toBe(true);
      }
    }
  });

  it('passes `node --check` syntax verification for background.js, content.js, popup.js, and blocked.js', () => {
    const scripts = ['background.js', 'content.js', 'popup.js', 'blocked.js'];

    for (const script of scripts) {
      const fullPath = path.join(EXT_DIR, script);
      expect(fs.existsSync(fullPath), `Missing script: ${script}`).toBe(true);
      expect(() => {
        execFileSync(process.execPath, ['--check', fullPath], {
          stdio: 'pipe',
          encoding: 'utf8',
        });
      }, `Syntax check failed for ${script}`).not.toThrow();
    }
  });

  it('ships all declared icon assets with valid PNG magic bytes (89 50 4E 47)', () => {
    const manifest = loadManifest();
    const iconPaths = new Set<string>([
      'icons/icon16.png',
      'icons/icon48.png',
      'icons/icon128.png',
      ...Object.values(manifest.icons ?? {}),
      ...Object.values(manifest.action?.default_icon ?? {}),
    ]);

    expect(iconPaths.size).toBeGreaterThanOrEqual(3);

    for (const relIconPath of iconPaths) {
      const fullIconPath = path.join(EXT_DIR, relIconPath);
      expect(fs.existsSync(fullIconPath), `Missing icon file: ${relIconPath}`).toBe(true);

      const bytes = fs.readFileSync(fullIconPath);
      expect(bytes.length, `Icon file too small: ${relIconPath}`).toBeGreaterThan(32);

      // Assert 4-byte PNG magic header 89 50 4E 47 plus full 8-byte PNG signature
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50);
      expect(bytes[2]).toBe(0x4e);
      expect(bytes[3]).toBe(0x47);
      expect(Array.from(bytes.subarray(0, 8))).toEqual(Array.from(PNG_MAGIC_BYTES));
    }
  });
});
