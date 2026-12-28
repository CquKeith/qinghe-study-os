// ============================================================================
// Pure-Node PNG Generator for Crisp Cross-Platform Botanical Emerald Tray Icon
// & Native macOS Application Menu / App Icon Loader
// ============================================================================

import { Menu, nativeImage } from 'electron';
import fsSync from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function loadAppIcon(baseDir: string = __dirname): Electron.NativeImage | null {
  const candidates = [
    path.join(baseDir, '../build/icon.png'),
    path.join(process.resourcesPath || '', 'icon.png'),
  ];
  for (const iconPath of candidates) {
    try {
      if (iconPath && fsSync.existsSync(iconPath)) {
        const image = nativeImage.createFromPath(iconPath);
        if (!image.isEmpty()) {
          return image;
        }
      }
    } catch {
      // Ignore icon load failure and fall back gracefully
    }
  }
  return null;
}

export function createEmeraldTrayIcon(): Electron.NativeImage {
  try {
    const isMac = process.platform === 'darwin';
    const size = isMac ? 36 : 22;
    const raw = Buffer.alloc(size * (1 + size * 4));
    const cx = (size - 1) / 2;
    const cy = (size - 1) / 2;
    const radius = size * 0.44;

    for (let y = 0; y < size; y += 1) {
      const rowOffset = y * (1 + size * 4);
      raw[rowOffset] = 0; // PNG filter type 0 (None)
      for (let x = 0; x < size; x += 1) {
        const pxOffset = rowOffset + 1 + x * 4;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= radius) {
          // Botanical Emerald #1B7F5C with subtle soft border and white sprout mark
          const edgeAlpha =
            dist > radius - 1.2
              ? Math.max(0, Math.min(255, Math.round(((radius - dist) / 1.2) * 255)))
              : 255;
          const nx = (x - cx) / radius;
          const ny = (y - cy) / radius;
          const isStem = Math.abs(nx) < 0.12 && ny > -0.15 && ny < 0.52;
          const isLeftLeaf =
            nx >= -0.52 &&
            nx <= -0.02 &&
            ny >= -0.45 &&
            ny <= 0.08 &&
            Math.abs(nx + ny + 0.25) < 0.22;
          const isRightLeaf =
            nx >= 0.02 &&
            nx <= 0.52 &&
            ny >= -0.52 &&
            ny <= 0.02 &&
            Math.abs(nx - ny - 0.32) < 0.22;

          if (isStem || isLeftLeaf || isRightLeaf) {
            raw[pxOffset] = 247;
            raw[pxOffset + 1] = 251;
            raw[pxOffset + 2] = 248;
            raw[pxOffset + 3] = edgeAlpha;
          } else {
            raw[pxOffset] = 27;
            raw[pxOffset + 1] = 127;
            raw[pxOffset + 2] = 92;
            raw[pxOffset + 3] = edgeAlpha;
          }
        } else {
          raw[pxOffset] = 0;
          raw[pxOffset + 1] = 0;
          raw[pxOffset + 2] = 0;
          raw[pxOffset + 3] = 0;
        }
      }
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      makePngChunk('IHDR', ihdr),
      makePngChunk('IDAT', zlib.deflateSync(raw)),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);

    return isMac
      ? nativeImage.createFromBuffer(png, { scaleFactor: 2 })
      : nativeImage.createFromBuffer(png);
  } catch {
    return nativeImage.createEmpty();
  }
}

export function setupMacAppMenu(): void {
  if (process.platform !== 'darwin') return;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '青禾学律',
      submenu: [
        { role: 'about', label: '关于青禾学律 QingHe StudyOS' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏青禾学律' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出青禾学律' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { role: 'close', label: '关闭窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
