import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  detectScannedPdfMetrics,
  parseDocumentFile,
  parseDocumentFromBase64,
} from '../services/documentParser';
import { buildLocalRagIndex, searchLocalRagIndex } from '../services/localRag';
import {
  MAX_OFFICE_ARCHIVE_BYTES,
  decodeXmlEntities,
  parseDocxArrayBuffer,
  parsePptxArrayBuffer,
} from '../services/officeZipParser';

interface MockZipEntryInput {
  name: string;
  content: string | Uint8Array;
  method?: 0 | 8;
  flags?: number;
  overrideCompressedData?: Uint8Array;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Build a spec-compliant ZIP archive supporting STORE (0) and DEFLATE raw (8).
 */
function buildZipBuffer(entries: MockZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const rawData =
      typeof entry.content === 'string'
        ? encoder.encode(entry.content)
        : entry.content;
    const method = entry.method ?? 8;
    const flags = entry.flags ?? 0;
    const compressedData =
      entry.overrideCompressedData ??
      (method === 8
        ? new Uint8Array(zlib.deflateRawSync(rawData))
        : rawData);
    const checksum = crc32(rawData);

    // Local File Header (30 + nameLen)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, compressedData.length, true);
    lv.setUint32(22, rawData.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, compressedData);

    // Central Directory Header (46 + nameLen)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, compressedData.length, true);
    cv.setUint32(24, rawData.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    localOffset += localHeader.length + compressedData.length;
  }

  const centralDirSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);

  const totalSize = localOffset + centralDirSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

function buildSampleDocxXml(): { documentXml: string; stylesXml: string } {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="CustomH1">
    <w:name w:val="heading 1"/>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>第一章 蛋白质结构与酶动力学</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">米氏方程揭示底物浓度 [S] &lt; Km 与 [S] &gt; Km 时的速率变化，支持 &amp;quot;双倒数&amp;quot; 线性作图 &amp; 抑制剂区分（&#x03B1;-螺旋，&#8734; 饱和极限，&apos;Vmax&apos; &amp; &quot;Km&quot;）。</w:t></w:r>
      <w:del><w:r><w:delText>已删除草稿不应出现</w:delText></w:r></w:del>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>抑制类型</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Km 变化</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Vmax 变化</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>竞争性抑制</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>表观增大</w:t></w:r></w:p></w:tc>
        <w:tc><w:r><w:t/></w:r><w:p><w:r><w:t>保持不变</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>非竞争性抑制</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>保持不变</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>明显降低</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:pPr><w:pStyle w:val="标题 1"/></w:pPr>
      <w:r><w:t>第二章 糖酵解与三羧酸循环</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>己糖激酶、磷酸果糖激酶-1（PFK-1）与丙酮酸激酶构成糖酵解三大不可逆限速步骤。</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="CustomH1"/><w:outlineLvl w:val="0"/></w:pPr>
      <w:r><w:t>第三章 真核基因表达与表观调控</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>组蛋白乙酰化降低核小体致密程度，促进 RNA 聚合酶 II 招募与转录激活。</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

  return { documentXml, stylesXml };
}

function makeSlideXml(
  title: string,
  bullets: string[],
  opts?: { useCtrTitle?: boolean; omitTitlePlaceholder?: boolean; pageNum?: number }
): string {
  const titleShape = opts?.omitTitlePlaceholder
    ? ''
    : `<p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="${opts?.useCtrTitle ? 'ctrTitle' : 'title'}"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody>
      </p:sp>`;

  const bodyParas = (opts?.omitTitlePlaceholder ? [title, ...bullets] : bullets)
    .map((b) => `<a:p><a:r><a:t>${b}</a:t></a:r></a:p>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      ${titleShape}
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>${bodyParas}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="SlideNum"/><p:cNvSpPr/><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${opts?.pageNum ?? 1}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;
}

function makeNotesXml(noteText: string, slideNum: number): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${noteText}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="SlideNumber"/><p:cNvSpPr/><p:nvPr><p:ph type="sldNum" idx="10"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${slideNum}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;
}

describe('Pure Offline .docx Parser (STORE & DEFLATE + node:zlib fallback)', () => {
  it('decodes XML entities accurately in a single pass', () => {
    expect(
      decodeXmlEntities(
        'A &amp; B &lt; C &gt; D &quot;E&quot; &apos;F&apos; &#8734; &#x03B1; &amp;lt;'
      )
    ).toBe('A & B < C > D "E" \'F\' ∞ α &lt;');
  });

  it('extracts headings, tables, XML entities, and chapterSections from DEFLATE & STORE .docx', async () => {
    const { documentXml, stylesXml } = buildSampleDocxXml();

    for (const method of [0, 8] as const) {
      const zipBytes = buildZipBuffer([
        { name: 'word/styles.xml', content: stylesXml, method },
        { name: 'word/document.xml', content: documentXml, method },
      ]);

      const parsed = await parseDocxArrayBuffer(zipBytes, '南大生化讲义.docx');
      expect(parsed.fileType).toBe('docx');
      expect(parsed.fileName).toBe('南大生化讲义.docx');
      expect(parsed.detectedChapters).toEqual([
        '第一章 蛋白质结构与酶动力学',
        '第二章 糖酵解与三羧酸循环',
        '第三章 真核基因表达与表观调控',
      ]);
      expect(parsed.chapterSections).toHaveLength(3);
      expect(parsed.chapterSections?.[0].title).toBe('第一章 蛋白质结构与酶动力学');
      expect(parsed.chapterSections?.[1].title).toBe('第二章 糖酵解与三羧酸循环');
      expect(parsed.chapterSections?.[2].title).toBe('第三章 真核基因表达与表观调控');

      // Table rows joined cleanly with ` | `
      expect(parsed.extractedText).toContain('抑制类型 | Km 变化 | Vmax 变化');
      expect(parsed.extractedText).toContain('竞争性抑制 | 表观增大 | 保持不变');
      expect(parsed.extractedText).toContain('非竞争性抑制 | 保持不变 | 明显降低');

      // Entities decoded and deleted tracked-change text excluded
      expect(parsed.extractedText).toContain('[S] < Km 与 [S] > Km');
      expect(parsed.extractedText).toContain('α-螺旋');
      expect(parsed.extractedText).toContain('∞ 饱和极限');
      expect(parsed.extractedText).toContain('\'Vmax\' & "Km"');
      expect(parsed.extractedText).not.toContain('已删除草稿不应出现');
    }
  });

  it('falls back cleanly to node:zlib inflateRawSync when DecompressionStream is unavailable', async () => {
    const { documentXml, stylesXml } = buildSampleDocxXml();
    const zipBytes = buildZipBuffer([
      { name: 'word/styles.xml', content: stylesXml, method: 8 },
      { name: 'word/document.xml', content: documentXml, method: 8 },
    ]);

    const origDesc = Object.getOwnPropertyDescriptor(
      globalThis,
      'DecompressionStream'
    );
    Object.defineProperty(globalThis, 'DecompressionStream', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const base64 = Buffer.from(zipBytes).toString('base64');
      const parsed = await parseDocumentFromBase64(base64, '离线回退测试.docx');
      expect(parsed.fileType).toBe('docx');
      expect(parsed.chapterSections).toHaveLength(3);
      expect(parsed.extractedText).toContain('竞争性抑制 | 表观增大 | 保持不变');
    } finally {
      if (origDesc) {
        Object.defineProperty(globalThis, 'DecompressionStream', origDesc);
      }
    }
  });
});

describe('Pure Offline .pptx Parser & BM25 Local RAG Slide Citations', () => {
  it('sorts Slide 1..10 naturally, parses titles/bullets/notes via rels & fallback, and retrieves exact Slide citations in BM25 RAG', async () => {
    // Deliberately insert slides in scrambled order (10, 2, 7, 1, ...) to verify numeric natural sort
    const slideSpecs = [
      { n: 10, title: '第十页 压轴实验设计总复盘', bullets: ['CRISPRi 敲低对照与回补实验 Rescue', 'ChIP-seq 与 RNA-seq 联合验证'] },
      { n: 2, title: '第二页 氨基酸等电点核算', bullets: ['pI = (pK1 + pK2) / 2', '酸性与碱性氨基酸侧链解离顺序'] },
      { n: 7, title: '第七页 氧化磷酸化与化学渗透假说', bullets: ['复合物 I、III、IV 跨膜泵出质子', 'ATP 合酶 F0 通道偶联旋转催化'] },
      { n: 1, title: '南大 852 生物化学专题导论', bullets: ['三大核心模块：结构、代谢、分子遗传'], ctr: true },
      { n: 3, title: '第三页 酶的变构调节与共价修饰', bullets: ['天冬氨酸转氨甲酰酶 ATCase S 型曲线', 'CTP 负反馈抑制与 ATP 激活'] },
      { n: 4, title: '第四页 糖酵解限速酶定位', bullets: ['PFK-1 受果糖-2,6-二磷酸强激活'] },
      { n: 5, title: '第五页 三羧酸循环能量核算', bullets: ['1 分子乙酰-CoA 生成 10 ATP'] },
      { n: 6, title: '第六页 磷酸戊糖途径与 NADPH', bullets: ['6-磷酸葡萄糖脱氢酶限速步骤'] },
      { n: 8, title: '第八页 脂肪酸 β-氧化', bullets: ['肉碱脂酰转移酶 I（CPT-I）为限速步骤'] },
      { n: 9, title: '第九页 原核乳糖操纵子调控', bullets: ['CAP-cAMP 正调控与阻遏蛋白负调控'], omitTitlePh: true },
    ];

    const entries: MockZipEntryInput[] = slideSpecs.map((s) => ({
      name: `ppt/slides/slide${s.n}.xml`,
      content: makeSlideXml(s.title, s.bullets, {
        useCtrTitle: s.ctr,
        omitTitlePlaceholder: s.omitTitlePh,
        pageNum: s.n,
      }),
      method: s.n % 2 === 0 ? 8 : 0,
    }));

    // Slide 3 uses explicit .rels pointing to non-matching notesSlide99.xml
    entries.push({
      name: 'ppt/slides/_rels/slide3.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide99.xml"/>
</Relationships>`,
      method: 8,
    });
    entries.push({
      name: 'ppt/notesSlides/notesSlide99.xml',
      content: makeNotesXml('南大真题高频考点：ATCase 齐变模型与序变模型区别。', 3),
      method: 8,
    });

    // Slide 7 uses fallback ppt/notesSlides/notesSlide7.xml without .rels
    entries.push({
      name: 'ppt/notesSlides/notesSlide7.xml',
      content: makeNotesXml('讲师口述补充：寡霉素 Oligomycin 特异性阻断 F0 质子通道，二硝基苯酚 DNP 属于经典解偶联剂。', 7),
      method: 0,
    });

    const pptxBytes = buildZipBuffer(entries);
    const parsed = await parsePptxArrayBuffer(pptxBytes, '南大生化课件.pptx');

    expect(parsed.fileType).toBe('pptx');
    expect(parsed.pageCount).toBe(10);
    expect(parsed.slideCitations).toHaveLength(10);
    expect(parsed.slideCitations?.map((s) => s.slideNumber)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(parsed.slideCitations?.[0].label).toBe('[南大生化课件 · Slide 1]');
    expect(parsed.slideCitations?.[2].hasNotes).toBe(true);
    expect(parsed.slideCitations?.[6].hasNotes).toBe(true);
    expect(parsed.slideCitations?.[8].title).toBe('第九页 原核乳糖操纵子调控');
    expect(parsed.slideCitations?.[9].label).toBe('[南大生化课件 · Slide 10]');

    // Confirm natural slide ordering in extractedText (Slide 2 precedes Slide 10)
    const idxSlide2 = parsed.extractedText.indexOf('[南大生化课件 · Slide 2]');
    const idxSlide10 = parsed.extractedText.indexOf('[南大生化课件 · Slide 10]');
    expect(idxSlide2).toBeGreaterThan(-1);
    expect(idxSlide10).toBeGreaterThan(idxSlide2);

    // Confirm both .rels notes and fallback notes were extracted
    expect(parsed.extractedText).toContain('ATCase 齐变模型与序变模型区别');
    expect(parsed.extractedText).toContain('Oligomycin 特异性阻断 F0 质子通道');

    // Verify parseDocumentFile works end-to-end with a Web File object
    const fileCopy = new Uint8Array(pptxBytes.byteLength);
    fileCopy.set(pptxBytes);
    const pptxFile = new File([fileCopy], '南大生化课件.pptx', {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });
    const parsedFromFile = await parseDocumentFile(pptxFile);
    expect(parsedFromFile.slideCitations).toHaveLength(10);

    // Build BM25 Local RAG index & verify exact Slide citation retrieval
    const { documentXml, stylesXml } = buildSampleDocxXml();
    const docxBytes = buildZipBuffer([
      { name: 'word/styles.xml', content: stylesXml, method: 8 },
      { name: 'word/document.xml', content: documentXml, method: 8 },
    ]);
    const parsedDocx = await parseDocxArrayBuffer(docxBytes, '南大生化讲义.docx');

    const ragIndex = buildLocalRagIndex([parsed, parsedDocx]);

    const slide7Hits = searchLocalRagIndex(ragIndex, 'Oligomycin 解偶联剂 化学渗透', 3);
    expect(slide7Hits.length).toBeGreaterThanOrEqual(1);
    expect(slide7Hits[0].citation).toBe('[南大生化课件 · Slide 7]');
    expect(slide7Hits[0].chunk.pageOrSection).toBe('Slide 7');

    const slide3Hits = searchLocalRagIndex(ragIndex, 'ATCase 齐变模型 序变模型', 3);
    expect(slide3Hits.length).toBeGreaterThanOrEqual(1);
    expect(slide3Hits[0].citation).toBe('[南大生化课件 · Slide 3]');

    const slide10Hits = searchLocalRagIndex(ragIndex, 'CRISPRi 回补实验 ChIP-seq', 3);
    expect(slide10Hits.length).toBeGreaterThanOrEqual(1);
    expect(slide10Hits[0].citation).toBe('[南大生化课件 · Slide 10]');

    const docxHits = searchLocalRagIndex(ragIndex, '竞争性抑制 表观增大 非竞争性抑制', 3);
    expect(docxHits.length).toBeGreaterThanOrEqual(1);
    expect(docxHits[0].chunk.fileName).toBe('南大生化讲义.docx');
    expect(docxHits[0].citation).toContain('第一章 蛋白质结构与酶动力学');
  });
});

describe('Hardened ZIP Security & Graceful Chinese Error Handling', () => {
  it('gracefully rejects corrupt/truncated ZIP, legacy OLE2 binary .doc/.ppt, encrypted ZIP, path traversal, and oversized files', async () => {
    // 1. Empty buffer
    await expect(
      parseDocxArrayBuffer(new Uint8Array(0), 'empty.docx')
    ).rejects.toThrow(/为空/);

    // 2. Corrupt / truncated bytes
    await expect(
      parseDocxArrayBuffer(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]), 'broken.docx')
    ).rejects.toThrow(/损坏|不完整|无效/);

    // 3. Corrupt DEFLATE stream inside valid ZIP header
    const corruptDeflateZip = buildZipBuffer([
      {
        name: 'word/document.xml',
        content: '<w:document/>',
        method: 8,
        overrideCompressedData: new Uint8Array([0xff, 0xfe, 0x00, 0x11, 0x99]),
      },
    ]);
    await expect(
      parseDocxArrayBuffer(corruptDeflateZip, 'bad-deflate.docx')
    ).rejects.toThrow(/解压.*失败|损坏/);

    // 4. Legacy binary OLE2 .doc / .ppt magic
    const ole2Bytes = new Uint8Array([
      0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    await expect(
      parseDocxArrayBuffer(ole2Bytes, 'legacy.doc')
    ).rejects.toThrow(/旧版二进制|另存为/);

    // 5. Encrypted ZIP entry flag (bit 0 = 0x0001)
    const encryptedZip = buildZipBuffer([
      {
        name: 'word/document.xml',
        content: '<w:document/>',
        method: 0,
        flags: 0x0001,
      },
    ]);
    await expect(
      parseDocxArrayBuffer(encryptedZip, 'locked.docx')
    ).rejects.toThrow(/加密|密码/);

    // 6. Path traversal attack (`../evil.xml`)
    const traversalZip = buildZipBuffer([
      {
        name: '../etc/passwd',
        content: 'root:x:0:0',
        method: 0,
      },
    ]);
    await expect(
      parsePptxArrayBuffer(traversalZip, 'evil.pptx')
    ).rejects.toThrow(/路径穿越|安全策略拦截/);

    // 7. Oversized archive (> 30 MB)
    const oversized = new Uint8Array(MAX_OFFICE_ARCHIVE_BYTES + 16);
    await expect(
      parseDocxArrayBuffer(oversized, 'huge.docx')
    ).rejects.toThrow(/30 MB/);

    // 8. Inflated XML bomb (> 20 MB uncompressed from small compressed blob)
    const bigPayload = new Uint8Array(21 * 1024 * 1024);
    bigPayload.fill(0x20); // compresses down to ~20 KB with deflate
    const bombZip = buildZipBuffer([
      {
        name: 'word/document.xml',
        content: bigPayload,
        method: 8,
      },
    ]);
    await expect(
      parseDocxArrayBuffer(bombZip, 'xml-bomb.docx')
    ).rejects.toThrow(/20 MB/);
  });
});

describe('Scanned / Image-Only PDF Auto-Detection Boundaries', () => {
  it('flags avgCharsPerPage = 0, 12, 24 as scanned and avgCharsPerPage = 25, 320 as text PDF', () => {
    // 0 chars/page -> scanned
    const r0 = detectScannedPdfMetrics(8, 0);
    expect(r0.isScannedPdf).toBe(true);
    expect(r0.avgCharsPerPage).toBe(0);
    expect(r0.diagnosticNote).toContain('平均每页仅 0 个有效字符');
    expect(r0.diagnosticNote).toContain('逐页转高清图并送入 AI 识题');

    // 12 chars/page -> scanned
    const r12 = detectScannedPdfMetrics(5, 60);
    expect(r12.isScannedPdf).toBe(true);
    expect(r12.avgCharsPerPage).toBe(12);
    expect(r12.diagnosticNote).toContain('平均每页仅 12 个有效字符');

    // 24 chars/page -> scanned (strictly < 25)
    const r24 = detectScannedPdfMetrics(4, 96);
    expect(r24.isScannedPdf).toBe(true);
    expect(r24.avgCharsPerPage).toBe(24);
    expect(r24.diagnosticNote).toContain('平均每页仅 24 个有效字符');

    // 25 chars/page -> NOT scanned (boundary)
    const r25 = detectScannedPdfMetrics(4, 100);
    expect(r25.isScannedPdf).toBe(false);
    expect(r25.avgCharsPerPage).toBe(25);
    expect(r25.diagnosticNote).toBeUndefined();

    // 320 chars/page -> normal text PDF
    const r320 = detectScannedPdfMetrics(10, 3200);
    expect(r320.isScannedPdf).toBe(false);
    expect(r320.avgCharsPerPage).toBe(320);
    expect(r320.diagnosticNote).toBeUndefined();

    // 0 pages -> safe non-NaN false
    const rZeroPages = detectScannedPdfMetrics(0, 0);
    expect(rZeroPages.isScannedPdf).toBe(false);
    expect(rZeroPages.avgCharsPerPage).toBe(0);
    expect(rZeroPages.diagnosticNote).toBeUndefined();
  });
});
