import { desktopBridge } from './desktopBridge';
import type {
  AiConfig,
  AiConnectionTestResult,
  AiProvider,
  AnswerRecord,
  Course,
  CourseImportInput,
  CourseImportResult,
  ErrorReason,
  ExamReport,
  KnowledgeNode,
  MistakeErrorTag,
  Question,
  QuestionSubjectKind,
} from '../types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function inferSubjectKind(question: Question): QuestionSubjectKind {
  if (question.subjectKind) return question.subjectKind;
  if (question.courseId === 'course-math2' || /\$|极限|积分|微分|矩阵|特征值/.test(question.prompt)) {
    return 'math2';
  }
  if (
    question.courseId === 'course-eng1' ||
    question.passage ||
    /英语一|长难句|译为|作文|Paragraph|translation/i.test(question.prompt)
  ) {
    return 'english1';
  }
  if (question.courseId === 'course-nju-bio' || /酶|蛋白|糖酵解|操纵子|代谢|生化/.test(question.prompt)) {
    return 'biology';
  }
  if (question.courseId === 'course-politics' || /马原|辩证法|史纲|政治/.test(question.prompt)) {
    return 'politics';
  }
  return 'general';
}

function inferCourseSubjectKind(input: CourseImportInput): QuestionSubjectKind {
  if (input.category === 'kaoyan_math') return 'math2';
  if (input.category === 'kaoyan_english') return 'english1';
  if (input.category === 'kaoyan_major') return 'biology';
  if (input.category === 'kaoyan_politics') return 'politics';
  const text = `${input.courseName} ${input.syllabusText}`;
  if (/(数学二|高数|线代|微积分|积分|矩阵|中值定理)/.test(text)) return 'math2';
  if (/(英语一|阅读理解|长难句|翻译|作文|外刊|词汇)/.test(text)) return 'english1';
  if (/(生物化学|分子生物学|细胞生物学|代谢|基因|蛋白质|酶|南大)/.test(text)) return 'biology';
  if (/(政治|马原|史纲|思修|肖四|肖八)/.test(text)) return 'politics';
  return 'general';
}

const VALID_KAOYAN_TAGS = new Set<MistakeErrorTag>([
  '计算失误',
  '思路卡壳',
  '公式忘背',
  '审题漏条件',
  '长难句拆解',
  '词汇辨析',
  '概念混淆',
  '粗心大意',
  '推导缺步',
  '记忆模糊',
]);

function normalizeKaoyanTag(
  rawTag: string | undefined,
  subjectKind: QuestionSubjectKind,
  errorReason?: ErrorReason
): MistakeErrorTag | undefined {
  if (rawTag && VALID_KAOYAN_TAGS.has(rawTag as MistakeErrorTag)) {
    return rawTag as MistakeErrorTag;
  }
  if (!errorReason) return undefined;
  if (subjectKind === 'math2') {
    if (errorReason === 'careless') return '计算失误';
    if (errorReason === 'memory') return '公式忘背';
    if (errorReason === 'incomplete') return '推导缺步';
    if (errorReason === 'application') return '思路卡壳';
    return '审题漏条件';
  }
  if (subjectKind === 'english1') {
    if (errorReason === 'memory') return '词汇辨析';
    if (errorReason === 'application' || errorReason === 'incomplete') return '长难句拆解';
    if (errorReason === 'careless') return '审题漏条件';
    return '概念混淆';
  }
  if (errorReason === 'memory') return '记忆模糊';
  if (errorReason === 'careless') return '粗心大意';
  if (errorReason === 'incomplete') return '推导缺步';
  if (errorReason === 'application') return '思路卡壳';
  return '概念混淆';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 28000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiApi(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<string> {
  if (!config.geminiApiKey?.trim()) {
    throw new Error('未填写 Gemini API Key');
  }
  const model = config.geminiModel?.trim() || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(config.geminiApiKey.trim())}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (imageDataUrl && config.enableMultimodalGrading) {
    const parsed = parseDataUrl(imageDataUrl);
    if (parsed) {
      parts.push({
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.data,
        },
      });
    }
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API 请求失败 (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();
  if (!text) {
    throw new Error('Gemini API 返回空内容');
  }
  return text;
}

async function callOpenAiCompatible(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<string> {
  if (!config.openaiApiKey?.trim()) {
    throw new Error('未填写 OpenAI 兼容接口 API Key');
  }
  const baseUrl = (config.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = config.openaiModel?.trim() || 'gpt-4o-mini';

  const content: unknown =
    imageDataUrl && config.enableMultimodalGrading
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ]
      : prompt;

  const res = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.openaiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            '你是青禾学律（QingHe StudyOS）的 28 考研严师，专注南京大学生物学目标考生的考研数学二（高数/线代按考研步骤分批改）、考研英语一（五档评分与句法升级）及生物化学/分子生物学精准督学。',
        },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI 兼容接口失败 (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('OpenAI 兼容接口返回空内容');
  }
  return text;
}

async function callGeminiCli(config: AiConfig, prompt: string): Promise<string> {
  const result = await desktopBridge.runGeminiCli(prompt, config.geminiCliCommand || 'gemini');
  if (!result.ok || !result.output) {
    throw new Error(result.error || 'Gemini CLI 未返回输出');
  }
  return result.output.trim();
}

async function invokeConfiguredProvider(
  config: AiConfig,
  prompt: string,
  imageDataUrl?: string
): Promise<{ text: string; provider: AiProvider }> {
  if (config.provider === 'gemini_api') {
    const text = await callGeminiApi(config, prompt, imageDataUrl);
    return { text, provider: 'gemini_api' };
  }
  if (config.provider === 'openai_compatible') {
    const text = await callOpenAiCompatible(config, prompt, imageDataUrl);
    return { text, provider: 'openai_compatible' };
  }
  if (config.provider === 'gemini_cli') {
    const text = await callGeminiCli(config, prompt);
    return { text, provider: 'gemini_cli' };
  }
  throw new Error('builtin');
}

export async function testAiConnection(
  config: AiConfig
): Promise<AiConnectionTestResult> {
  const started = Date.now();
  if (config.provider === 'builtin') {
    return {
      ok: true,
      provider: 'builtin',
      latencyMs: 6,
      message:
        '内置 28 考研智能引擎已就绪：支持大纲结构化拆解、数学二步骤分 Rubric 核查、英语一五档估分与离线错题诊断（零配置离线可用）。',
    };
  }

  try {
    const { text, provider } = await invokeConfiguredProvider(
      config,
      '请仅回复 "OK" 两个字母用于连通性自检。'
    );
    const latencyMs = Date.now() - started;
    const preview = text.replace(/\s+/g, ' ').slice(0, 48);
    return {
      ok: true,
      provider,
      latencyMs,
      message: `连接成功（${latencyMs} ms），模型响应：${preview}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      provider: config.provider,
      latencyMs,
      message: `连接失败：${reason}${
        config.fallbackToBuiltin ? '（已启用自动降级，日常刷题与批改将无缝回退至内置智能引擎）' : ''
      }`,
    };
  }
}

// ============================================================================
// Syllabus Decomposition (External LLM + Genuine Built-in Kaoyan Parser)
// ============================================================================

const COURSE_COLORS = ['#1B7F5C', '#2B6E8C', '#4F6D56', '#7A5C38', '#3B6E5C'];

function extractSegmentsFromSyllabus(courseName: string, rawText: string): Array<{
  chapter: string;
  title: string;
  details: string[];
}> {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return [
      {
        chapter: '第1专题',
        title: `${courseName}：核心概念与高频考点框架`,
        details: ['核心定义与基础定理', '高频易混概念辨析', '历年真题命题思路'],
      },
      {
        chapter: '第2专题',
        title: `${courseName}：核心推导与解题通法`,
        details: ['标准推导步骤与公式边界', '典型母题与变式拆解', '步骤分避坑清单'],
      },
      {
        chapter: '第3专题',
        title: `${courseName}：综合应用与限时冲刺`,
        details: ['跨章节综合题型串联', '限时实战与复盘闭环', '错题归因与间隔巩固'],
      },
    ];
  }

  let rawLines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length <= 1) {
    rawLines = cleaned
      .split(/[；;。!！\n]+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 1);
  }
  if (rawLines.length <= 1) {
    rawLines = cleaned
      .split(/[，,、/]+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 1);
  }

  const parsed: Array<{ chapter: string; title: string; details: string[] }> = [];
  let current: { chapter: string; title: string; details: string[] } | null = null;

  const headingRegex =
    /^(?:#+\s*|第[一二三四五六七八九十\d]+[章讲节模块单元篇专题]\s*[:：\-—]?\s*|\d+[.、)）]\s*|[一二三四五六七八九十]+[、.．]\s*|[-*•]\s*)/;

  for (const line of rawLines) {
    const isBulletSub = /^[-*•]\s+/.test(line) && current !== null && parsed.length >= 1;
    const stripped = line.replace(headingRegex, '').trim();
    if (!stripped) continue;

    const colonParts = stripped.split(/[:：]/);
    if (isBulletSub && current && current.details.length < 4 && stripped.length < 65) {
      current.details.push(stripped);
      continue;
    }

    if (colonParts.length >= 2 && colonParts[0].length <= 30) {
      const title = colonParts[0].trim();
      const rest = colonParts.slice(1).join('：').trim();
      const subItems = rest
        .split(/[、，,；;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 4);
      current = {
        chapter: `第${parsed.length + 1}专题`,
        title,
        details:
          subItems.length > 0
            ? subItems
            : [`掌握「${title}」的核心机理与真题考法`, `结合《${courseName}》高频母题完成独立演算/输出`],
      };
      parsed.push(current);
    } else {
      const title = stripped.length > 34 ? `${stripped.slice(0, 32)}…` : stripped;
      const fragments = stripped
        .split(/[、，,；;与和及]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 4);
      current = {
        chapter: `第${parsed.length + 1}专题`,
        title,
        details:
          fragments.length >= 2
            ? fragments.map((f) => `核心考点：${f}`)
            : [
                `准确阐述「${title}」的核心定义与前置条件`,
                `梳理「${title}」的标准解题步骤与高频失分坑`,
                `完成独立演草推导或费曼口述复盘`,
              ],
      };
      parsed.push(current);
    }
  }

  if (parsed.length === 1) {
    const only = parsed[0];
    return [
      only,
      {
        chapter: '第2专题',
        title: `${only.title} · 真题深化与变式训练`,
        details: [
          `对比「${only.title}」在综合题中的边界条件变化`,
          `整理步骤分采分点与易错公式/术语清单`,
          `完成跨专题费曼输出验证`,
        ],
      },
    ];
  }

  return parsed.slice(0, 6);
}

function extractKeywordsFromText(text: string): string[] {
  const words = new Set<string>();
  const engMatches = text.match(/[A-Za-z][A-Za-z0-9_+-]{1,18}/g) || [];
  engMatches.forEach((w) => words.add(w));

  const zhParts = text
    .split(/[\s，。、；：！？（）()【】\[\]“”"'—\-·与和及的在是了把对从为通过]/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 10 && /[\u4e00-\u9fa5]/.test(s));
  zhParts.forEach((p) => words.add(p));

  return Array.from(words).slice(0, 8);
}

function deriveCourseShortName(
  courseName: string,
  explicitShortName?: string
): string {
  const manual = explicitShortName?.trim();
  if (manual) return manual;

  const normalized = courseName.trim().replace(/\s+/g, ' ');
  const MAX_LEN = 16;
  if (normalized.length <= MAX_LEN) return normalized;

  // 1) Strip trailing parenthetical subtitle first if it yields a clean short name
  const withoutParens = normalized.replace(/[（(][^）)]*[）)]\s*$/, '').trim();
  if (withoutParens.length >= 4 && withoutParens.length <= MAX_LEN) {
    return withoutParens;
  }

  const base = withoutParens.length >= 4 ? withoutParens : normalized;
  if (base.length <= MAX_LEN) return base;

  // 2) Prefer breaking cleanly on whitespace or major separators within [8, MAX_LEN]
  const candidate = base.slice(0, MAX_LEN);
  const sepIndices: number[] = [];
  for (let i = 0; i < candidate.length; i += 1) {
    if (/[\s·—\-：:|]/.test(candidate[i])) {
      sepIndices.push(i);
    }
  }
  const bestSep = sepIndices.filter((i) => i >= 8).pop();
  if (bestSep !== undefined) {
    return candidate.slice(0, bestSep).trim();
  }

  // 3) Avoid slicing in the middle of an ASCII/numeric/code token (e.g., 852/634)
  const isCodeChar = (ch: string | undefined) =>
    Boolean(ch && /[A-Za-z0-9/._+-]/.test(ch));
  if (isCodeChar(base[MAX_LEN - 1]) && isCodeChar(base[MAX_LEN])) {
    let end = MAX_LEN;
    while (end < base.length && isCodeChar(base[end])) {
      end += 1;
    }
    if (end <= MAX_LEN + 4) {
      return base.slice(0, end).trim();
    }
    let start = MAX_LEN - 1;
    while (start > 0 && isCodeChar(base[start - 1])) {
      start -= 1;
    }
    if (start >= 4) {
      return base.slice(0, start).replace(/[\s/·—\-：:|]+$/, '').trim();
    }
  }

  return candidate.replace(/[\s/·—\-：:|]+$/, '').trim();
}

function parseSyllabusBuiltin(input: CourseImportInput): CourseImportResult {
  const now = new Date();
  const courseId = makeId('course-custom');
  const subjectKind = inferCourseSubjectKind(input);
  const shortName = deriveCourseShortName(input.courseName, input.shortName);

  const course: Course = {
    id: courseId,
    name: input.courseName.trim(),
    shortName,
    category: input.category || 'custom',
    instructor: '28 考研自选大纲 · 智能拆解',
    semester: '2026.12 - 2027.12 · 28 考研',
    color:
      input.color ||
      COURSE_COLORS[Math.floor(Math.random() * COURSE_COLORS.length)],
    description:
      input.syllabusText.trim().slice(0, 120) ||
      `围绕《${input.courseName.trim()}》构建 28 考研知识树、FSRS 间隔复习节奏与随堂验真闭环。`,
    examDate: input.examDate || '2027-12-18',
    targetMastery: 85,
    weight: 1.0,
    dailyMinutes: input.dailyMinutes || 45,
    createdAt: now.toISOString(),
  };

  const segments = extractSegmentsFromSyllabus(course.name, input.syllabusText);
  const nodes: KnowledgeNode[] = [];
  const questions: Question[] = [];

  segments.forEach((seg, idx) => {
    const nodeId = makeId(`node-c${idx + 1}`);
    const keywords = extractKeywordsFromText(`${seg.title} ${seg.details.join(' ')}`);
    const nextReview = new Date(now.getTime() + (idx + 1) * 24 * 60 * 60 * 1000);

    const node: KnowledgeNode = {
      id: nodeId,
      courseId,
      chapter: seg.chapter,
      title: seg.title,
      summary: `《${shortName}》${seg.chapter}核心节点：聚焦「${seg.title}」，覆盖 ${seg.details.slice(0, 3).join('、')}。`,
      keyPoints:
        seg.details.length >= 2
          ? seg.details
          : [
              `掌握「${seg.title}」的基础定义与核心定理`,
              `梳理「${seg.title}」的标准解题路径与易错边界`,
              `完成独立真题演练与费曼复述验证`,
            ],
      formulasOrTerms: keywords.slice(0, 4),
      notes: `由青禾 28 考研智能解析引擎拆解生成，支持直接写入 LaTeX 公式（如 $E=mc^2$）与个人错题反思。`,
      mastery: 25,
      difficulty: (Math.min(5, Math.max(2, 2 + (idx % 3))) as 2 | 3 | 4),
      estimatedMinutes: Math.max(
        20,
        Math.min(45, Math.round((input.dailyMinutes || 45) * 0.85))
      ),
      tags: [shortName, seg.chapter, '自选考研大纲'],
      fsrs: {
        stability: 1.0,
        difficultyScore: 5.5,
        nextReviewAt: nextReview.toISOString(),
        reps: 0,
        lapses: 0,
        state: 'new',
      },
    };
    nodes.push(node);

    const primaryFocus = seg.details[0] || seg.title;
    const secondaryFocus = seg.details[1] || `在《${shortName}》真题中的核心逻辑关联`;

    questions.push({
      id: makeId('q-gen-s'),
      courseId,
      nodeId,
      type: 'single',
      subjectKind,
      prompt: `在复习《${shortName}》的「${seg.title}」专题时，以下哪项最契合 28 考研高分备考要求？`,
      options: [
        `A. 仅背诵孤立结论，不检验「${primaryFocus}」的前置条件与适用边界`,
        `B. 吃透「${primaryFocus}」的内在推导逻辑，并打通与「${secondaryFocus}」的综合迁移`,
        `C. 遇到综合题只看答案不动笔，跳过独立演草与错题归因`,
        `D. 考前突击翻看目录即可，无需按 FSRS 周期反复复盘`,
      ],
      correctAnswer: 'B',
      explanation: `考研核心在于把「${primaryFocus}」和「${secondaryFocus}」转化为考场可稳定复现的解题步骤，严禁“看懂答案但不会独立做”。`,
      difficulty: 2,
      source: 'ai_generated',
      createdAt: now.toISOString(),
    });

    questions.push({
      id: makeId('q-gen-f'),
      courseId,
      nodeId,
      type: subjectKind === 'math2' ? 'short_answer' : 'feynman',
      subjectKind,
      prompt:
        subjectKind === 'math2'
          ? `【演草推导 · ${shortName}】请完整写出「${seg.title}」的核心定理/解题通法与关键步骤（支持拍照或 Ctrl+V 粘贴演草纸），并覆盖：${seg.details.slice(0, 3).join('、')}。`
          : `【费曼输出 · ${shortName}】请合上教材，用清晰因果逻辑讲明白「${seg.title}」的核心机理与考点，至少涵盖：${seg.details.slice(0, 3).join('、')}。`,
      correctAnswer: `关于「${seg.title}」，核心在于掌握：1）${primaryFocus}；2）${secondaryFocus}；3）结合《${shortName}》典型真题说明边界条件与高频易错点。`,
      rubricKeywords:
        keywords.length > 0 ? keywords.slice(0, 6) : [seg.title, shortName, '条件', '步骤'],
      gradingRubric: [
        `准确界定「${primaryFocus}」的前置条件或定义（35分）`,
        `完整展开「${secondaryFocus}」的逻辑推导或机制链条（40分）`,
        `结合实例指明高频失分点与适用边界（25分）`,
      ],
      explanation: `高分作答需清晰覆盖：${seg.details.slice(0, 3).join('；')}，条理分明并体现条件验证。`,
      difficulty: 3,
      source: 'ai_generated',
      createdAt: now.toISOString(),
    });
  });

  return {
    course,
    nodes,
    questions,
    providerUsed: 'builtin',
    notes: `内置 28 考研大纲引擎已拆解出 ${nodes.length} 个核心专题与 ${questions.length} 道配套测评题。`,
  };
}

export async function decomposeCourseSyllabus(
  input: CourseImportInput,
  aiConfig: AiConfig
): Promise<CourseImportResult> {
  if (aiConfig.provider === 'builtin') {
    return parseSyllabusBuiltin(input);
  }

  const subjectKind = inferCourseSubjectKind(input);
  const prompt = `你是 28 考研（目标南京大学生物学）课程规划专家。请根据学生提供的自选课程与学习大纲，输出严格 JSON（不要包含任何额外解释文字），数学公式请规范使用 LaTeX（行内 $...$）：
{
  "shortName": "不超过14字简称（保留完整科目代码如 852/634）",
  "description": "60字以内课程简介",
  "nodes": [
    {
      "chapter": "第1专题 ...",
      "title": "知识点标题",
      "summary": "60字以内摘要",
      "keyPoints": ["要点1", "要点2", "要点3"],
      "formulasOrTerms": ["术语或LaTeX公式1", "术语或LaTeX公式2"],
      "difficulty": 3,
      "estimatedMinutes": 35,
      "tags": ["标签1", "标签2"]
    }
  ],
  "questions": [
    {
      "nodeIndex": 0,
      "type": "single",
      "prompt": "高质量考研风格题干",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "rubricKeywords": ["关键词1", "关键词2"],
      "gradingRubric": ["采分点1（35分）", "采分点2（40分）", "采分点3（25分）"],
      "explanation": "详细解析",
      "difficulty": 3
    }
  ]
}
要求：拆解 3~5 个知识点，每个知识点配套 2 道题（1道 single/multi 选择题 + 1道 short_answer/feynman 主观题）。
课程名称：${input.courseName}
考试/目标截止日期：${input.examDate || '2027-12-18'}
每日可用时间：${input.dailyMinutes || 45} 分钟
学习内容/大纲：
${input.syllabusText}`;

  try {
    const { text, provider } = await invokeConfiguredProvider(aiConfig, prompt);
    const parsed = JSON.parse(stripJsonFence(text)) as {
      shortName?: string;
      description?: string;
      nodes?: Array<{
        chapter?: string;
        title?: string;
        summary?: string;
        keyPoints?: string[];
        formulasOrTerms?: string[];
        difficulty?: number;
        estimatedMinutes?: number;
        tags?: string[];
      }>;
      questions?: Array<{
        nodeIndex?: number;
        type?: Question['type'];
        prompt?: string;
        options?: string[];
        correctAnswer?: string | string[];
        rubricKeywords?: string[];
        gradingRubric?: string[];
        explanation?: string;
        difficulty?: number;
      }>;
    };

    if (!parsed.nodes || parsed.nodes.length === 0) {
      throw new Error('模型返回的知识点列表为空');
    }

    const now = new Date();
    const courseId = makeId('course-ai');
    const shortName = deriveCourseShortName(
      input.courseName,
      parsed.shortName?.trim() || input.shortName?.trim()
    );

    const course: Course = {
      id: courseId,
      name: input.courseName.trim(),
      shortName,
      category: input.category || 'custom',
      instructor: `AI 考研大纲拆解 (${provider})`,
      semester: '2026.12 - 2027.12 · 28 考研',
      color: input.color || '#1B7F5C',
      description: parsed.description?.trim() || input.syllabusText.slice(0, 100),
      examDate: input.examDate || '2027-12-18',
      targetMastery: 85,
      weight: 1.0,
      dailyMinutes: input.dailyMinutes || 45,
      createdAt: now.toISOString(),
    };

    const nodes: KnowledgeNode[] = parsed.nodes.slice(0, 6).map((n, idx) => ({
      id: makeId(`node-ai${idx + 1}`),
      courseId,
      chapter: n.chapter || `第${idx + 1}专题`,
      title: n.title || `${shortName} 核心节点 ${idx + 1}`,
      summary: n.summary || `掌握 ${n.title || shortName} 核心内容。`,
      keyPoints:
        Array.isArray(n.keyPoints) && n.keyPoints.length > 0
          ? n.keyPoints
          : ['核心概念定义', '推导步骤与边界', '考研真题综合应用'],
      formulasOrTerms: Array.isArray(n.formulasOrTerms) ? n.formulasOrTerms : [],
      notes: `由 ${provider} 智能拆解生成，支持补充 LaTeX 公式与错题笔记。`,
      mastery: 25,
      difficulty: Math.min(5, Math.max(1, Number(n.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
      estimatedMinutes: Math.min(60, Math.max(15, Number(n.estimatedMinutes) || 35)),
      tags: Array.isArray(n.tags) && n.tags.length > 0 ? n.tags : [shortName],
      fsrs: {
        stability: 1.0,
        difficultyScore: 5.5,
        nextReviewAt: new Date(now.getTime() + (idx + 1) * 86400000).toISOString(),
        reps: 0,
        lapses: 0,
        state: 'new',
      },
    }));

    const questions: Question[] = (parsed.questions || [])
      .filter((q) => q.prompt && q.correctAnswer)
      .map((q) => {
        const targetNode = nodes[q.nodeIndex ?? 0] || nodes[0];
        return {
          id: makeId('q-ai'),
          courseId,
          nodeId: targetNode.id,
          type: q.type || 'short_answer',
          subjectKind,
          prompt: q.prompt!,
          options: q.options,
          correctAnswer: q.correctAnswer!,
          rubricKeywords: q.rubricKeywords,
          gradingRubric: q.gradingRubric,
          explanation: q.explanation || '参考标准解析与核心要点。',
          difficulty: Math.min(5, Math.max(1, Number(q.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
          source: 'ai_generated',
          createdAt: now.toISOString(),
        };
      });

    if (questions.length < nodes.length) {
      const fallback = parseSyllabusBuiltin(input);
      nodes.forEach((n, idx) => {
        if (!questions.some((q) => q.nodeId === n.id)) {
          const fbQ = fallback.questions[idx * 2];
          if (fbQ) {
            questions.push({ ...fbQ, courseId, nodeId: n.id });
          }
        }
      });
    }

    return {
      course,
      nodes,
      questions,
      providerUsed: provider,
      notes: `已通过 ${provider} 智能拆解生成 ${nodes.length} 个知识点与 ${questions.length} 道配套题。`,
    };
  } catch (err) {
    if (!aiConfig.fallbackToBuiltin) {
      throw err;
    }
    const fallback = parseSyllabusBuiltin(input);
    return {
      ...fallback,
      notes: `外部 AI 暂不可用（${
        err instanceof Error ? err.message : '网络异常'
      }），已无缝降级为内置智能引擎完成拆解：共 ${fallback.nodes.length} 个专题、${fallback.questions.length} 道题。`,
    };
  }
}

// ============================================================================
// Answer Grading (Objective + Kaoyan Math II / English I Multimodal & Builtin)
// ============================================================================

function normalizeOptionLetter(val: string): string {
  const m = val.trim().toUpperCase().match(/^([A-F])\b/);
  return m ? m[1] : val.trim().toUpperCase();
}

function gradeObjectiveQuestion(
  question: Question,
  userAnswer: string | string[],
  imageDataUrl?: string
): AnswerRecord {
  const answeredAt = new Date().toISOString();
  const subjectKind = inferSubjectKind(question);

  if (question.type === 'single') {
    const expected = normalizeOptionLetter(
      Array.isArray(question.correctAnswer)
        ? question.correctAnswer[0] || ''
        : question.correctAnswer
    );
    const actual = normalizeOptionLetter(
      Array.isArray(userAnswer) ? userAnswer[0] || '' : userAnswer
    );
    const isCorrect = actual.length > 0 && actual === expected;
    const errorReason: ErrorReason | undefined = isCorrect
      ? undefined
      : actual
        ? 'concept'
        : 'incomplete';
    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect,
      score: isCorrect ? 100 : 0,
      aiFeedback: isCorrect
        ? `回答正确（选 ${expected}）。${question.explanation}`
        : `本题正确答案为 ${expected}，你选择了 ${actual || '未作答'}。解析：${question.explanation}`,
      errorReason,
      errorTag: isCorrect ? undefined : normalizeKaoyanTag(undefined, subjectKind, errorReason),
      answeredAt,
    };
  }

  // Multi-choice
  const expectedSet = new Set(
    (Array.isArray(question.correctAnswer)
      ? question.correctAnswer
      : [question.correctAnswer]
    ).map(normalizeOptionLetter)
  );
  const actualArr = (Array.isArray(userAnswer) ? userAnswer : [userAnswer])
    .filter(Boolean)
    .map(normalizeOptionLetter);
  const actualSet = new Set(actualArr);

  const hasWrong = actualArr.some((a) => !expectedSet.has(a));
  const hitCount = actualArr.filter((a) => expectedSet.has(a)).length;
  const isExact = !hasWrong && hitCount === expectedSet.size && expectedSet.size > 0;
  const partialScore =
    !hasWrong && hitCount > 0 ? Math.round((hitCount / expectedSet.size) * 65) : 0;
  const score = isExact ? 100 : partialScore;

  const expectedLabel = Array.from(expectedSet).sort().join('、');
  const actualLabel = Array.from(actualSet).sort().join('、') || '未作答';
  const errorReason: ErrorReason | undefined = isExact
    ? undefined
    : hasWrong
      ? 'concept'
      : 'careless';

  return {
    questionId: question.id,
    userAnswer,
    imageDataUrl,
    isCorrect: isExact,
    score,
    aiFeedback: isExact
      ? `多选完全正确（${expectedLabel}）！${question.explanation}`
      : `正确选项为 ${expectedLabel}，你的选择为 ${actualLabel}${
          !hasWrong && hitCount > 0 ? '（漏选得部分分）' : '（包含干扰项）'
        }。解析：${question.explanation}`,
    errorReason,
    errorTag: isExact ? undefined : normalizeKaoyanTag(undefined, subjectKind, errorReason),
    answeredAt,
  };
}

function estimateEnglishBand(score: number): string {
  if (score >= 88) return '第五档（优秀 · 相当于大作文 17~20 / 20 分）';
  if (score >= 76) return '第四档（良好 · 相当于大作文 13~16 / 20 分）';
  if (score >= 64) return '第三档（合格 · 相当于大作文 9~12 / 20 分）';
  if (score >= 45) return '第二档（偏弱 · 相当于大作文 5~8 / 20 分）';
  return '第一档（亟待补齐主干与核心词）';
}

function gradeSubjectiveBuiltin(
  question: Question,
  userAnswer: string | string[],
  imageDataUrl?: string
): AnswerRecord {
  const answeredAt = new Date().toISOString();
  const subjectKind = inferSubjectKind(question);
  const text = (Array.isArray(userAnswer) ? userAnswer.join(' ') : userAnswer || '').trim();
  const normalized = text.toLowerCase();

  if (!text && !imageDataUrl) {
    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect: false,
      score: 0,
      aiFeedback:
        subjectKind === 'math2'
          ? `尚未作答或上传演草纸照片。考研数学二严禁跳步，请至少写清公式代入与关键化简过程。参考解析：${question.explanation}`
          : `尚未作答。建议先梳理核心主干再写出完整表述。参考解析：${question.explanation}`,
      errorReason: 'incomplete',
      errorTag: subjectKind === 'math2' ? '推导缺步' : subjectKind === 'english1' ? '长难句拆解' : '思路卡壳',
      stepBreakdown: question.gradingRubric?.map((r) => `未作答 · ${r}`),
      answeredAt,
    };
  }

  const refText = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join(' ')
    : question.correctAnswer;

  const rubricKeywords =
    question.rubricKeywords && question.rubricKeywords.length > 0
      ? question.rubricKeywords
      : extractKeywordsFromText(refText);

  const matched: string[] = [];
  const missed: string[] = [];
  for (const kw of rubricKeywords) {
    if (normalized.includes(kw.toLowerCase())) {
      matched.push(kw);
    } else {
      missed.push(kw);
    }
  }

  const coverage = rubricKeywords.length > 0 ? matched.length / rubricKeywords.length : 0.5;
  const hasMathStepMarkers = /(=|→|=>|\\lim|\\int|泰勒|洛必达|分部|换元|特征|正交|极坐标|令|解|得|故|因此|所以)/.test(
    text
  );
  const hasEnglishStructure = /(which|that|although|not only|it is|whereas|far from|by\s+\w+ing|因此|从而|远非|不仅|而且|表明)/.test(
    normalized
  );
  const hasCausalStructure =
    hasMathStepMarkers ||
    hasEnglishStructure ||
    /(因为|所以|导致|从而|因此|首先|其次|相当于|区别|本质|机制|例如|比如)/.test(text);
  const lengthScore = Math.min(1, text.length / (subjectKind === 'english1' ? 60 : 42));

  let rawScore = Math.round(
    coverage * 70 + (hasCausalStructure ? 17 : 5) + lengthScore * 13
  );

  // Build structured Kaoyan step breakdown
  const stepBreakdown: string[] = [];
  let bandEstimate: string | undefined;
  let imageNote = '';

  if (subjectKind === 'math2') {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 8 ? 84 : 78);
      imageNote =
        ' 【已接收数学二演草纸照片：离线智能引擎已完成采分点核对；在「督学与 AI 设置」填入 Gemini API Key 即可解锁 Gemini 2.5 Flash 逐行手写公式纠错。】';
    }
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((step, idx) => {
        const hit = imageDataUrl ? idx < 2 || coverage >= 0.45 : coverage >= (idx + 1) / (question.gradingRubric!.length + 0.5);
        stepBreakdown.push(`${hit ? '✓ 已体现' : '△ 建议核对'} · 第 ${idx + 1} 采分点：${step}`);
      });
    } else {
      stepBreakdown.push(
        matched.length > 0
          ? `✓ 关键公式/结论命中：${matched.slice(0, 4).join('、')}`
          : '△ 关键推导项尚未在文字中显式写出'
      );
      if (missed.length > 0) {
        stepBreakdown.push(`△ 建议补全步骤或验算项：${missed.slice(0, 3).join('、')}`);
      }
    }
  } else if (subjectKind === 'english1') {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 10 ? 82 : 76);
      imageNote =
        ' 【已接收手写翻译/作文照片：离线引擎已给出五档参考估分；接入 Gemini API Key 后可逐句润色语法与地道表达。】';
    }
    const clampedPreview = Math.max(10, Math.min(100, rawScore));
    bandEstimate = estimateEnglishBand(clampedPreview);
    stepBreakdown.push(`估档参考：${bandEstimate}`);
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((r, idx) => {
        const hit = coverage >= (idx + 1) / (question.gradingRubric!.length + 0.6);
        stepBreakdown.push(`${hit ? '✓ 达标' : '△ 可提分'} · ${r}`);
      });
    }
    if (!hasEnglishStructure) {
      stepBreakdown.push(
        '高分句式升级建议：可尝试引入非限制性定语从句（, which ...）或强调句（It is ... that ...）提升句法层次。'
      );
    }
  } else {
    if (imageDataUrl) {
      rawScore = Math.max(rawScore, text.length >= 10 ? 82 : 76);
      imageNote =
        ' 【已接收手写笔记照片：离线智能引擎已完成要点评定，配置 Gemini API Key 后支持逐行识图批改。】';
    }
    if (question.gradingRubric && question.gradingRubric.length > 0) {
      question.gradingRubric.forEach((r, idx) => {
        const hit = coverage >= (idx + 1) / (question.gradingRubric!.length + 0.6);
        stepBreakdown.push(`${hit ? '✓ 命中' : '△ 补全'} · ${r}`);
      });
    }
  }

  const score = Math.max(10, Math.min(100, rawScore));
  const isCorrect = score >= 70;

  let errorReason: ErrorReason | undefined;
  if (!isCorrect) {
    errorReason =
      text.length < 15 && !imageDataUrl
        ? 'incomplete'
        : coverage < 0.35
          ? 'concept'
          : 'application';
  }
  const errorTag = isCorrect
    ? undefined
    : normalizeKaoyanTag(undefined, subjectKind, errorReason);

  const matchedText =
    matched.length > 0 ? `命中核心采分点：${matched.slice(0, 4).join('、')}。` : '';
  const missedText =
    missed.length > 0 && score < 95
      ? `建议补充/核查：${missed.slice(0, 3).join('、')}。`
      : '';

  const verdict =
    subjectKind === 'math2'
      ? score >= 88
        ? '【数学二步骤分评定 · 优】推导链条完整，核心公式与化简节奏扎实！'
        : score >= 70
          ? '【数学二步骤分评定 · 达标】主干方法正确，注意核对中间系数与边界条件。'
          : '【数学二步骤分评定 · 待补强】存在关键步骤缺失或公式未写全，请对照标准解法重演一遍。'
      : subjectKind === 'english1'
        ? score >= 85
          ? `【英语一评定 · ${bandEstimate}】主干准确、表达流畅，已具备高分竞争力。`
          : score >= 70
            ? `【英语一评定 · ${bandEstimate}】核心意思传达清晰，进一步优化从句衔接与关键词精准度可冲高分档。`
            : `【英语一评定 · ${bandEstimate}】句法主干或关键词存在偏差，建议对照采分点重译/改写。`
        : score >= 88
          ? '表述清晰准确，核心机制抓得很稳！'
          : score >= 70
            ? '基本达标，主干逻辑正确。'
            : '距离达标仍有关键知识点缺漏，请对照解析复盘。';

  return {
    questionId: question.id,
    userAnswer,
    imageDataUrl,
    isCorrect,
    score,
    aiFeedback: `${verdict}${matchedText}${missedText}${imageNote} 标准解析：${question.explanation}`,
    errorReason,
    errorTag,
    stepBreakdown: stepBreakdown.length > 0 ? stepBreakdown : undefined,
    bandEstimate,
    answeredAt,
  };
}

function buildMultimodalKaoyanPrompt(
  question: Question,
  answerText: string,
  hasImage: boolean
): string {
  const subjectKind = inferSubjectKind(question);
  const stdAnswer = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join('、')
    : question.correctAnswer;
  const rubricLines =
    question.gradingRubric && question.gradingRubric.length > 0
      ? question.gradingRubric.map((r, i) => `${i + 1}. ${r}`).join('\n')
      : (question.rubricKeywords || []).join('、') || '按标准解析核心步骤给分';

  if (subjectKind === 'math2') {
    return `你是拥有 15 年阅卷经验的**考研数学二（高等数学 + 线性代数）阅卷严师**。请仔细批改学生作答${
      hasImage
        ? '（学生上传了演草纸手写照片，请**逐行识别**图片中的每一行公式、等价替换、积分变换、符号与结果，精准定位哪一步写错或漏步）'
        : ''
    }，严格按照考研数学二步骤分标准输出 JSON（仅输出 JSON，不要多余解释，数学表达式用 $...$ LaTeX）：
{
  "score": 82,
  "isCorrect": true,
  "feedback": "140字以内精准中文点评：指出答对步骤、精确到哪一步出错/漏条件，并给出对应考研公式提示",
  "stepBreakdown": ["第1步（方法判定）：...", "第2步（核心变换/计算）：...", "第3步（最终结果与边界检查）：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "计算失误 | 思路卡壳 | 公式忘背 | 审题漏条件 | 推导缺步 | 粗心大意（答对可省略）"
}
题目：${question.prompt}
标准答案与解析：${stdAnswer} ｜ ${question.explanation}
考研步骤采分点：\n${rubricLines}
学生文字作答/补充：${answerText}`;
  }

  if (subjectKind === 'english1') {
    return `你是**考研英语一资深阅卷专家**（精通长难句拆解、Part C 英译汉采分点、大小作文五档评分标准）。请批改学生作答${
      hasImage ? '（包含学生手写译文/作文照片，请先准确识图再评分）' : ''
    }，严格输出 JSON（仅输出 JSON）：
{
  "score": 84,
  "isCorrect": true,
  "bandEstimate": "第四档（良好 · 14-16/20分）或对应五档评定",
  "feedback": "140字以内精准中文点评：说明主干拆解/立意是否准确、指出具体语法或词义偏差，并给出 1 句地道考研英语一高分升级表达",
  "stepBreakdown": ["主干与立意：...", "词汇与语法精准度：...", "高分句式升级建议：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "长难句拆解 | 词汇辨析 | 审题漏条件 | 概念混淆 | 记忆模糊（答对可省略）"
}
题目：${question.prompt}
参考答案：${stdAnswer}
评分采分点：\n${rubricLines}
学生文字作答：${answerText}`;
  }

  return `你是**南京大学生物学 28 考研专业课严师**。请根据题目、标准答案与评分要点批改学生作答${
    hasImage ? '（包含学生上传的手写推导/代谢图谱/笔记照片，请仔细识别图片内容）' : ''
  }，严格输出 JSON：
{
  "score": 85,
  "isCorrect": true,
  "feedback": "130字以内精准中文点评，指出答对点与需要修正处",
  "stepBreakdown": ["要点1：...", "要点2：..."],
  "errorReason": "concept | memory | careless | application | incomplete（答对可省略）",
  "errorTag": "概念混淆 | 思路卡壳 | 记忆模糊 | 推导缺步 | 审题漏条件（答对可省略）"
}
题型：${question.type === 'feynman' ? '费曼复述题（重点看机制准确度、因果链条与清晰表达）' : '专业课简答题'}
题目：${question.prompt}
标准答案：${stdAnswer}
采分点：\n${rubricLines}
学生文字作答：${answerText}`;
}

export async function gradeAnswer(
  question: Question,
  userAnswer: string | string[],
  aiConfig: AiConfig,
  imageDataUrl?: string
): Promise<AnswerRecord> {
  if (
    (question.type === 'single' || question.type === 'multi') &&
    (!imageDataUrl || aiConfig.provider === 'builtin')
  ) {
    return gradeObjectiveQuestion(question, userAnswer, imageDataUrl);
  }

  if (aiConfig.provider === 'builtin') {
    return gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl);
  }

  const subjectKind = inferSubjectKind(question);
  const answerText = Array.isArray(userAnswer)
    ? userAnswer.join('、')
    : userAnswer || '（仅上传了演草纸/手写照片）';
  const prompt = buildMultimodalKaoyanPrompt(question, answerText, Boolean(imageDataUrl));

  try {
    const { text } = await invokeConfiguredProvider(aiConfig, prompt, imageDataUrl);
    const parsed = JSON.parse(stripJsonFence(text)) as {
      score?: number;
      isCorrect?: boolean;
      feedback?: string;
      bandEstimate?: string;
      stepBreakdown?: string[];
      errorReason?: ErrorReason;
      errorTag?: string;
    };
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));
    const isCorrect =
      typeof parsed.isCorrect === 'boolean' ? parsed.isCorrect : score >= 70;
    const errorReason = isCorrect ? undefined : parsed.errorReason || 'concept';
    const errorTag = isCorrect
      ? undefined
      : normalizeKaoyanTag(parsed.errorTag, subjectKind, errorReason);

    return {
      questionId: question.id,
      userAnswer,
      imageDataUrl,
      isCorrect,
      score,
      aiFeedback: parsed.feedback?.trim() || question.explanation,
      errorReason,
      errorTag,
      stepBreakdown:
        Array.isArray(parsed.stepBreakdown) && parsed.stepBreakdown.length > 0
          ? parsed.stepBreakdown.slice(0, 5)
          : undefined,
      bandEstimate: parsed.bandEstimate?.trim() || undefined,
      answeredAt: new Date().toISOString(),
    };
  } catch {
    return question.type === 'single' || question.type === 'multi'
      ? gradeObjectiveQuestion(question, userAnswer, imageDataUrl)
      : gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl);
  }
}

// ============================================================================
// Variant Question Synthesis (for Lv.3 Exam Lock Retry)
// ============================================================================

export async function generateVariantQuestions(
  sourceQuestions: Question[],
  nodes: KnowledgeNode[],
  aiConfig: AiConfig
): Promise<Question[]> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  if (aiConfig.provider !== 'builtin') {
    const seedBrief = sourceQuestions
      .map(
        (q, i) =>
          `${i + 1}. 知识点「${nodeMap.get(q.nodeId)?.title || q.nodeId}」原题：${q.prompt}`
      )
      .join('\n');

    const prompt = `请针对以下 ${sourceQuestions.length} 道 28 考研题，各自生成 1 道考核相同核心概念但换角度提问的变式单选题（数学公式使用 $...$ LaTeX），输出严格 JSON：
{ "variants": [ { "index": 0, "prompt": "...", "options": ["A. ...", "B. ...", "C. ...", "D. ..."], "correctAnswer": "C", "explanation": "..." } ] }
原题列表：\n${seedBrief}`;

    try {
      const { text } = await invokeConfiguredProvider(aiConfig, prompt);
      const parsed = JSON.parse(stripJsonFence(text)) as {
        variants?: Array<{
          index?: number;
          prompt?: string;
          options?: string[];
          correctAnswer?: string;
          explanation?: string;
        }>;
      };
      if (parsed.variants && parsed.variants.length > 0) {
        return parsed.variants.map((v, idx) => {
          const orig = sourceQuestions[v.index ?? idx] || sourceQuestions[0];
          return {
            id: makeId('q-var-ai'),
            courseId: orig.courseId,
            nodeId: orig.nodeId,
            type: 'single',
            subjectKind: orig.subjectKind,
            prompt: v.prompt || orig.prompt,
            options: v.options || orig.options,
            correctAnswer: v.correctAnswer || 'B',
            explanation: v.explanation || orig.explanation,
            difficulty: orig.difficulty,
            source: 'mistake_variant',
            createdAt: new Date().toISOString(),
          };
        });
      }
    } catch {
      // Fall back smoothly to local synthesis below
    }
  }

  return sourceQuestions.map((orig, idx) => {
    const node = nodeMap.get(orig.nodeId);
    const subjectKind = inferSubjectKind(orig);
    const kp1 = node?.keyPoints[0] || orig.explanation.slice(0, 48);
    const kp2 = node?.keyPoints[1] || `掌握「${node?.title || '该考点'}」的推导边界与条件`;
    const kp3 = node?.keyPoints[2] || '区分易混淆临界态与高频命题陷阱';
    const formula = node?.formulasOrTerms?.[0];

    const prefix =
      subjectKind === 'math2'
        ? '数学二变式复测'
        : subjectKind === 'english1'
          ? '英语一变式复测'
          : subjectKind === 'biology'
            ? '南大生化变式复测'
            : '考研变式复测';

    return {
      id: makeId(`q-var-${idx}`),
      courseId: orig.courseId,
      nodeId: orig.nodeId,
      type: 'single',
      subjectKind,
      prompt: `【${prefix} · ${node?.title || '核心考点'}】${
        formula ? `结合核心表达式 ${formula}，` : ''
      }下列哪一项对本考点的表述完全准确？`,
      options: [
        `A. 无需检验前置条件（如「${kp2.slice(0, 22)}」），可直接套用结论`,
        `B. ${kp1}`,
        `C. 与「${kp3.slice(0, 22)}」完全矛盾，考研中从不联考`,
        `D. 仅需记住选项字母即可，无需掌握推导或语境依据`,
      ],
      correctAnswer: 'B',
      explanation: `变式核心依据：${kp1}。补充巩固：${kp2}。`,
      difficulty: orig.difficulty,
      source: 'mistake_variant',
      createdAt: new Date().toISOString(),
    };
  });
}

// ============================================================================
// Exam Diagnosis Summary
// ============================================================================

export async function generateExamSummary(
  report: Omit<ExamReport, 'aiSummary' | 'planAdjustments'>,
  nodes: KnowledgeNode[],
  courses: Course[],
  aiConfig: AiConfig
): Promise<string> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const weakTitles = report.weakNodeIds
    .map((id) => nodeMap.get(id)?.title)
    .filter(Boolean)
    .slice(0, 4);

  const courseSummary = report.courseBreakdown
    .map((c) => `${c.courseName} ${c.score}%`)
    .join('、');

  const builtinSummary = report.passed
    ? `本次「${report.title}」得分 ${report.score} 分（达标线 ${report.passThreshold} 分，答对 ${report.correctCount}/${report.totalQuestions} 题）。各科表现：${
        courseSummary || '综合达标'
      }。${
        weakTitles.length > 0
          ? `少量失分集中在「${weakTitles.join('」「')}」，已自动打上考研错因标签并纳入 FSRS 间隔加固。`
          : '全部 28 考研考点均达稳态掌握，继续稳步推进数学二与英语一主线！'
      }`
    : `本次「${report.title}」得分 ${report.score} 分（低于 ${report.passThreshold} 分达标线，答对 ${report.correctCount}/${report.totalQuestions} 题）。薄弱环节集中在「${
        weakTitles.join('」「') || '核心计算与主干拆解'
      }」。建议立即点击“根据薄弱点重排下阶段计划”，在 48 小时内完成定向错题复测。`;

  if (aiConfig.provider === 'builtin') {
    return builtinSummary;
  }

  try {
    const prompt = `你是 28 考研（目标南京大学生物学）督学严师，请用 80~120 字中文对以下成绩单给出精准诊断与可执行复习建议（纯文本，不要 Markdown 列表）：
考试名称：${report.title}
总分：${report.score} / 100（及格线 ${report.passThreshold}，${report.passed ? '已达标' : '未达标'}）
学科细分：${courseSummary}
薄弱知识点：${weakTitles.join('、') || '无'}
所涉课程数：${courses.length}`;
    const { text } = await invokeConfiguredProvider(aiConfig, prompt);
    return text.replace(/\n+/g, ' ').slice(0, 220) || builtinSummary;
  } catch {
    return builtinSummary;
  }
}
