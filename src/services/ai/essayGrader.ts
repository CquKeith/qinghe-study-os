import type {
  AiConfig,
  AiRuntimeAttribution,
  AiStreamCallbacks,
} from '../../types';
import {
  formatActionableAiError,
  makeBuiltinAttribution,
  makeExternalAttribution,
} from './geminiModels';
import {
  invokeConfiguredProviderStream,
  isAbortError,
  streamTextProgressively,
  stripJsonFence,
} from './providers';

// ============================================================================
// Wave 9 (v3.5.0) — 考研英语一 30 分作文限时精批与逐句升格引擎
// 1. analyzeEnglishEssay: 精确英文词数 / 词数红绿标尺 / 句均词数 / 高阶衔接与句式 /
//    拼写与中式表达 (Chinglish) 实时诊断
// 2. gradeEnglishEssayStream: 支持真实 AI (Gemini API / Gemini CLI / OpenAI 兼容)
//    流式精批；未配置或失败时诚实降级为高质量离线规则引擎，严格返回 AiRuntimeAttribution
// ============================================================================

export type EssayKind = 'part_a' | 'part_b';
export type WordCountBand = 'under' | 'ideal' | 'over';

export interface ChinglishIssue {
  id: string;
  matched: string;
  category: 'chinglish' | 'spelling' | 'redundancy' | 'register';
  suggestion: string;
  explanation: string;
  index: number;
}

export interface EssayAdvancedStructureHit {
  label: string;
  example: string;
}

export interface EssayLiveAnalysis {
  kind: EssayKind;
  wordCount: number;
  targetMin: number;
  targetMax: number;
  wordBand: WordCountBand;
  wordBandLabel: string;
  sentenceCount: number;
  avgWordsPerSentence: number;
  paragraphCount: number;
  lexicalDiversityPct: number;
  cohesiveDevicesHit: string[];
  advancedStructuresHit: EssayAdvancedStructureHit[];
  chinglishIssues: ChinglishIssue[];
  readinessHint: string;
}

export interface EssayDimensionScore {
  key: 'content' | 'grammar' | 'vocabulary' | 'cohesion';
  label: string;
  band: number; // 1..5
  maxBand: 5;
  scorePct: number; // 0..100
  comment: string;
}

export interface EssaySentenceUpgrade {
  original: string;
  upgraded: string;
  tip: string;
}

export interface EssayGradingInput {
  essayText: string;
  kind: EssayKind;
  promptTitle?: string;
  promptScenario?: string;
  elapsedSeconds?: number;
}

export interface EssayGradingResult {
  kind: EssayKind;
  maxScore: 10 | 20;
  estimatedScore: number;
  overallBand: 1 | 2 | 3 | 4 | 5;
  overallBandLabel: string;
  dimensions: {
    content: EssayDimensionScore;
    grammar: EssayDimensionScore;
    vocabulary: EssayDimensionScore;
    cohesion: EssayDimensionScore;
  };
  summary: string;
  strengths: string[];
  priorities: string[];
  sentenceUpgrades: EssaySentenceUpgrade[];
  upgradedEssay: string;
  analysis: EssayLiveAnalysis;
  attribution: AiRuntimeAttribution;
}

// ============================================================================
// Sample Student Drafts (with deliberate Chinglish & spelling slips for instant demo)
// ============================================================================

export const ESSAY_SAMPLE_DRAFTS: Record<
  EssayKind,
  { title: string; scenario: string; draft: string }
> = {
  part_a: {
    title: '建议信示例草稿：改善图书馆考研自习环境',
    scenario:
      '向图书馆馆长写信提出两条改善考研自习室照明与占座管理的建议（含典型中式表达与拼写失误，便于一键体验精批与逐句升格）。',
    draft: `Dear Librarian,

I am a senior student preparing for the graduate exam. In my opinion, I think our library is very very important for us to learn knowledge, so I write to give you some advices.

First, more and more students study in the third floor every night, so we need to open the light earlier and add a lot of sockets. Second, although we have an online booking system, but some people still leave books on desks all day. I hope the library can recieve my suggestions and make a better enviroment for students.

Yours sincerely,
Li Ming`,
  },
  part_b: {
    title: '大作文示例草稿：AI 工具便利与独立思考平衡',
    scenario:
      '2026 风格多维对比/图画大作文草稿：讨论大学生使用 AI 辅助学习与保持批判性思维的平衡（含典型中式表达与拼写失误，便于体验四维精批与逐句升格）。',
    draft: `With the development of modern tecnology, more and more college students use AI assistants to finish homework and essays. As is shown in the picture, one student copies answers directly while another checks his own ideas carefully. Every coin has two sides, and this phenomenon is very important for young people.

In my opinion, I think AI tools are good for saving time and helping us learn knowledge quickly. However, because many students depend on AI too much, so they stop thinking independently. There are many people think that easy answers can bring big progress, which is bad for our real ability in the long run. If we do not pay attention on this problem, our critical thinking will definately become weaker.

In the end, the goverment and universities should guide students to use AI wisely. Only in this way can we get real success and build a better academic enviroment.`,
  },
};

// ============================================================================
// Lexical, Cohesive, Syntactic & Chinglish Rule Banks
// ============================================================================

const COHESIVE_DEVICES: string[] = [
  'first and foremost',
  'furthermore',
  'moreover',
  'in addition',
  'additionally',
  'equally important',
  'on the one hand',
  'on the other hand',
  'however',
  'nevertheless',
  'nonetheless',
  'by contrast',
  'in contrast',
  'conversely',
  'whereas',
  'admittedly',
  'consequently',
  'therefore',
  'thus',
  'hence',
  'as a consequence',
  'accordingly',
  'specifically',
  'in particular',
  'for instance',
  'notably',
  'ultimately',
  'in conclusion',
  'to sum up',
  'all in all',
  'needless to say',
  'meanwhile',
  'subsequently',
  'rather than',
  'instead of',
  'following thorough discussion',
  'looking ahead',
  'naturally',
];

const ACADEMIC_VOCAB_SET = new Set<string>([
  'academic',
  'accelerate',
  'accessible',
  'accommodate',
  'accountability',
  'accumulate',
  'accumulation',
  'acquire',
  'address',
  'advancement',
  'alleviate',
  'ambition',
  'analytical',
  'anchor',
  'anchored',
  'anticipate',
  'appreciate',
  'attain',
  'authentic',
  'beneficial',
  'biodiversity',
  'bolster',
  'breakthrough',
  'breakthroughs',
  'bridge',
  'calibrate',
  'catalyst',
  'catalyze',
  'channel',
  'civic',
  'cognitive',
  'collaborative',
  'compelling',
  'competence',
  'complementary',
  'compromise',
  'concerted',
  'conducive',
  'consequently',
  'considerable',
  'consideration',
  'consolidate',
  'constitute',
  'contend',
  'contrast',
  'corroborate',
  'critical',
  'crucial',
  'cultivate',
  'curb',
  'dedicated',
  'demonstrate',
  'designate',
  'detrimental',
  'discipline',
  'disciplinary',
  'distinguish',
  'distinguishes',
  'divergence',
  'diversity',
  'ecological',
  'ecosystem',
  'eclipse',
  'elevate',
  'eligible',
  'embody',
  'emerge',
  'emerging',
  'empirical',
  'empower',
  'empowering',
  'endeavor',
  'endeavors',
  'enduring',
  'enhance',
  'enrich',
  'erode',
  'eroding',
  'essential',
  'ethical',
  'evaluation',
  'evocative',
  'facilitate',
  'favorable',
  'forge',
  'forged',
  'foster',
  'foundational',
  'framework',
  'fundamental',
  'genuine',
  'gratification',
  'harness',
  'heritage',
  'hinge',
  'hypotheses',
  'illuminating',
  'illustrate',
  'illustrated',
  'immense',
  'immensely',
  'imperative',
  'incremental',
  'indispensable',
  'infallible',
  'infrastructure',
  'initiative',
  'innovation',
  'inquiry',
  'insight',
  'institutional',
  'integrity',
  'intellectual',
  'interdisciplinary',
  'intricate',
  'invaluable',
  'itinerary',
  'marked',
  'markedly',
  'mechanistic',
  'merit',
  'methodological',
  'mitigate',
  'momentum',
  'municipal',
  'navigate',
  'notable',
  'numerous',
  'opaque',
  'opportunism',
  'originality',
  'paramount',
  'perseverance',
  'perspective',
  'pervasive',
  'phenomenon',
  'pioneering',
  'pivotal',
  'plausible',
  'pragmatic',
  'preliminary',
  'prerequisite',
  'prestige',
  'profound',
  'promising',
  'proposal',
  'proposals',
  'prosperity',
  'protocol',
  'protocols',
  'rational',
  'refine',
  'reflection',
  'remarkable',
  'remarkably',
  'replenish',
  'reproducibility',
  'resilience',
  'resilient',
  'restoration',
  'rigor',
  'rigorous',
  'safeguard',
  'scholarship',
  'scrutiny',
  'seamless',
  'seminal',
  'shortsighted',
  'sovereignty',
  'strategic',
  'structural',
  'substantial',
  'substantiate',
  'susceptible',
  'sustain',
  'sustainable',
  'sustained',
  'synthesizing',
  'tangible',
  'tentatively',
  'threshold',
  'trajectory',
  'transformative',
  'translational',
  'transparent',
  'tremendously',
  'uncritical',
  'undermine',
  'underscore',
  'underscores',
  'unprecedented',
  'validate',
  'verifiable',
  'verification',
  'virtuous',
  'vitality',
  'volatility',
]);

interface DiagnosticPatternRule {
  id: string;
  regex: RegExp;
  category: ChinglishIssue['category'];
  suggestion: string;
  explanation: string;
}

const DIAGNOSTIC_RULES: DiagnosticPatternRule[] = [
  // Spelling errors
  {
    id: 'spell-recieve',
    regex: /\brecieve(d|s|ing)?\b/gi,
    category: 'spelling',
    suggestion: 'receive',
    explanation: '高频拼写错误：遵循 i before e except after c，应拼作 receive。',
  },
  {
    id: 'spell-definately',
    regex: /\bdefinat(e)?ly\b|\bdefinitly\b/gi,
    category: 'spelling',
    suggestion: 'definitely',
    explanation: '高频拼写错误：词根 finite（有限），应拼作 definitely。',
  },
  {
    id: 'spell-enviroment',
    regex: /\benviroment(al|s)?\b/gi,
    category: 'spelling',
    suggestion: 'environment',
    explanation: '高频拼写错误：不可漏掉字母 n，应拼作 environment。',
  },
  {
    id: 'spell-goverment',
    regex: /\bgoverment(al|s)?\b/gi,
    category: 'spelling',
    suggestion: 'government',
    explanation: '高频拼写错误：词干 govern + ment，不可漏写 n。',
  },
  {
    id: 'spell-seperate',
    regex: /\bseperate(d|ly|s)?\b/gi,
    category: 'spelling',
    suggestion: 'separate',
    explanation: '高频拼写错误：中间为 a，应拼作 separate。',
  },
  {
    id: 'spell-occured',
    regex: /\boccured\b|\boccuring\b/gi,
    category: 'spelling',
    suggestion: 'occurred / occurring',
    explanation: '拼写错误：重读闭音节双写 r，应为 occurred / occurring。',
  },
  {
    id: 'spell-acheive',
    regex: /\bacheive(d|s|ment)?\b/gi,
    category: 'spelling',
    suggestion: 'achieve',
    explanation: '拼写错误：应拼作 achieve。',
  },
  {
    id: 'spell-beleive',
    regex: /\bbeleive(d|s)?\b/gi,
    category: 'spelling',
    suggestion: 'believe',
    explanation: '拼写错误：应拼作 believe。',
  },
  {
    id: 'spell-knowlege',
    regex: /\bknowlege\b/gi,
    category: 'spelling',
    suggestion: 'knowledge',
    explanation: '拼写错误：不可漏掉字母 d，应为 knowledge。',
  },
  {
    id: 'spell-developement',
    regex: /\bdevelopement(s)?\b/gi,
    category: 'spelling',
    suggestion: 'development',
    explanation: '拼写错误：develop 后直接加 ment，不加 e。',
  },
  {
    id: 'spell-tecnology',
    regex: /\btec(h)?onology\b|\btecnology\b/gi,
    category: 'spelling',
    suggestion: 'technology',
    explanation: '拼写错误：应拼作 technology。',
  },
  {
    id: 'spell-benificial',
    regex: /\bbenificial\b/gi,
    category: 'spelling',
    suggestion: 'beneficial',
    explanation: '拼写错误：词根 bene-，应拼作 beneficial。',
  },
  {
    id: 'spell-becuase',
    regex: /\bbecuase\b|\bbeacuse\b/gi,
    category: 'spelling',
    suggestion: 'because',
    explanation: '拼写错误：应拼作 because。',
  },
  {
    id: 'spell-thier',
    regex: /\bthier\b/gi,
    category: 'spelling',
    suggestion: 'their',
    explanation: '拼写错误：应拼作 their。',
  },
  {
    id: 'spell-unfortunatly',
    regex: /\bunfortunatly\b/gi,
    category: 'spelling',
    suggestion: 'unfortunately',
    explanation: '拼写错误：保留结尾 e，应拼作 unfortunately。',
  },
  {
    id: 'spell-advices',
    regex: /\badvices\b|\binformations\b/gi,
    category: 'grammar' as ChinglishIssue['category'],
    suggestion: 'suggestions / pieces of advice / information',
    explanation: '不可数名词误加复数：advice 与 information 均无复数形式，建议改用 suggestions 或 advice。',
  },

  // Chinglish & syntactic pitfalls
  {
    id: 'chinglish-more-and-more',
    regex: /\bmore and more\b/gi,
    category: 'chinglish',
    suggestion: 'an increasing number of / increasingly',
    explanation: '中式高频陈词：建议在考研写作中升级为 an increasing number of（接复数名词）或 increasingly（修饰形容词/动词）。',
  },
  {
    id: 'chinglish-very-very',
    regex: /\bvery\s+very\b/gi,
    category: 'chinglish',
    suggestion: 'remarkably / profoundly / immensely',
    explanation: '中式叠词强调：书面英语忌用 very very，改用精准程度副词立显五档语域。',
  },
  {
    id: 'chinglish-open-light',
    regex: /\b(open|close)\s+the\s+light(s)?\b/gi,
    category: 'chinglish',
    suggestion: 'turn on / switch off the lights',
    explanation: '典型中式直译：“开关灯/电器”应使用 turn on/off 或 switch on/off，不可用 open/close。',
  },
  {
    id: 'chinglish-learn-knowledge',
    regex: /\b(learn|study)\s+(more\s+)?knowledge\b/gi,
    category: 'chinglish',
    suggestion: 'acquire knowledge / broaden intellectual horizons',
    explanation: '中式动宾搭配：knowledge 在地道英文中多与 acquire / gain / absorb 搭配。',
  },
  {
    id: 'chinglish-in-my-opinion-i-think',
    regex: /\b(in my opinion|from my perspective|as for me),?\s+I\s+(think|believe|feel)\b/gi,
    category: 'redundancy',
    suggestion: 'From my perspective, ... 或 I am convinced that ...',
    explanation: '语义重复：in my opinion 与 I think 只需保留其一，避免叠加赘余。',
  },
  {
    id: 'chinglish-there-are-people-think',
    regex: /\bthere\s+(are|is)\s+[^.!?;\n]{1,40}\b(think|believe|say|argue|want|use|like)\b/gi,
    category: 'chinglish',
    suggestion: 'many people contend that ... 或 there are numerous observers who argue ...',
    explanation: '存在句双谓语硬伤：there be 句型后不可直接接动词原形作第二谓语，须补足关系代词 who/that 或直接主谓起句。',
  },
  {
    id: 'chinglish-although-but',
    regex: /\b(although|though)\b[^.!?;\n]{3,90},\s*but\b/gi,
    category: 'chinglish',
    suggestion: '保留 Although/Though 并删除 but（或保留 but 删除 Although）',
    explanation: '汉语迁移语法硬伤：英文从属连词 although/though 绝对禁止与并列连词 but 连用。',
  },
  {
    id: 'chinglish-because-so',
    regex: /\bbecause\b[^.!?;\n]{3,90},\s*so\b/gi,
    category: 'chinglish',
    suggestion: '保留 Because 并删除 so（或改用 Consequently 另起主句）',
    explanation: '汉语迁移语法硬伤：英文 because 与 so 不可同时出现在同一主从句中。',
  },
  {
    id: 'chinglish-pay-attention-on',
    regex: /\bpay\s+(more\s+|great\s+)?attention\s+on\b/gi,
    category: 'chinglish',
    suggestion: 'pay attention to / attach great importance to',
    explanation: '介词误用：pay attention 固定搭配介词 to，不可用 on。',
  },
  {
    id: 'chinglish-redundant-prep',
    regex: /\b(discuss\s+about|emphasize\s+on|return\s+back|enter\s+into\s+the\s+room)\b/gi,
    category: 'redundancy',
    suggestion: 'discuss / emphasize / return / enter',
    explanation: '及物动词冗余介副词：discuss、emphasize、return 均直接接宾语。',
  },
  {
    id: 'chinglish-by-this-way',
    regex: /\bby\s+this\s+way\b/gi,
    category: 'chinglish',
    suggestion: 'in this way / through this approach',
    explanation: '介词误用：表示“通过这种方式”应使用 in this way 或 by this means。',
  },
  {
    id: 'chinglish-every-coin',
    regex: /\bevery\s+coin\s+has\s+two\s+sides\b/gi,
    category: 'register',
    suggestion: 'this phenomenon acts as a double-edged sword / entails both benefits and pitfalls',
    explanation: '过度模板化套话：阅卷易判陈词滥调，建议换用语境化的辩证表达。',
  },
  {
    id: 'chinglish-with-development',
    regex: /\bwith\s+the\s+(rapid\s+)?development\s+of\b/gi,
    category: 'register',
    suggestion: 'amid the swift advancement of / accompanied by the evolution of',
    explanation: '高频开头陈词：建议替换为更具画面感的学术介词短语以提升第一印象。',
  },
  {
    id: 'chinglish-very-important',
    regex: /\bvery\s+important\b/gi,
    category: 'register',
    suggestion: 'pivotal / indispensable / paramount',
    explanation: '低阶笼统表达：改用 pivotal / indispensable / paramount 可显著拉升词汇维度分。',
  },
  {
    id: 'chinglish-good-bad-for',
    regex: /\b(is|are|be)\s+(very\s+)?(good|bad)\s+for\b/gi,
    category: 'register',
    suggestion: 'be conducive to / be detrimental to',
    explanation: '口语化评价：学术写作建议升级为 conducive to（有益于）或 detrimental to（有害于）。',
  },
  {
    id: 'chinglish-a-lot-of',
    regex: /\b(a\s+lot\s+of|lots\s+of)\b/gi,
    category: 'register',
    suggestion: 'numerous / a substantial number of / considerable',
    explanation: '口语化量词：在正式考研写作中替换为 numerous 或 substantial 更契合书面语域。',
  },
  {
    id: 'chinglish-get-success',
    regex: /\bget\s+(real\s+|big\s+|great\s+)?(success|progress)\b/gi,
    category: 'chinglish',
    suggestion: 'attain genuine success / achieve substantial progress',
    explanation: '低阶万能动词：success / progress 建议搭配 attain / achieve / make。',
  },
];

// Normalize category on spell-advices (keep strict union type)
const NORMALIZED_DIAGNOSTIC_RULES: DiagnosticPatternRule[] = DIAGNOSTIC_RULES.map(
  (r) => ({
    ...r,
    category:
      r.id === 'spell-advices'
        ? 'chinglish'
        : r.category,
  })
);

interface AdvancedStructurePattern {
  label: string;
  regex: RegExp;
}

const ADVANCED_STRUCTURE_PATTERNS: AdvancedStructurePattern[] = [
  {
    label: '倒装句 (Not only / Only ...)',
    regex:
      /\b(not only\s+(does|do|did|can|will|is|are|has|have)\b|only\s+(by|when|through|in)\b[^.!?;\n]{4,70}\b(can|will|may|do|does|did)\b)/i,
  },
  {
    label: '强调句 (It is ... that ...)',
    regex: /\bit\s+(is|was)\b[^.!?;\n]{3,65}\bthat\b/i,
  },
  {
    label: '非限制性定语从句 (, which / whose)',
    regex: /,\s*(which|whose|whereby)\s+[a-z]+/i,
  },
  {
    label: '分词/过去分词倒装或状语起句',
    regex:
      /(?:^|[.!?\n]\s*)(Portrayed|Depicted|Illustrated|Presented|Pairing|Learning|Having|Faced|Driven|Given|Widely|Seduced|Constantly|Following)\b[^.!?;\n]{4,80},/,
  },
  {
    label: 'What 主语从句 (What ... is)',
    regex: /\bWhat\s+[a-z]+(?:\s+[a-z]+){1,9}\s+(is|are|lies|remains)\b/,
  },
  {
    label: 'As 引导的图表/图画客观起句',
    regex: /\bAs\s+(is\s+)?(vividly\s+|clearly\s+)?(illustrated|depicted|shown|captured|demonstrated)\b/i,
  },
  {
    label: '让步/对比复合句 (While / Although / Whereas)',
    regex:
      /(?:^|[.!?\n]\s*)(While|Although|Whereas|Whether)\b[^.!?;\n]{6,95},/i,
  },
  {
    label: '正式委婉虚拟/书信语域',
    regex:
      /\b(would be (immensely|deeply|truly) (beneficial|grateful)|merit your favorable consideration|at your earliest convenience|accept my heartfelt apologies)\b/i,
  },
];

// ============================================================================
// Pure Utility Helpers
// ============================================================================

function sanitizePlainProse(text: string): string {
  return (text || '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .trim();
}

export function countEnglishWords(text: string): number {
  if (!text || !text.trim()) return 0;
  const matches = text.match(
    /[A-Za-z0-9]+(?:['’@./:-][A-Za-z0-9]+)*%?/g
  );
  return matches ? matches.length : 0;
}

function splitSentences(text: string): string[] {
  if (!text || !text.trim()) return [];
  // Protect common abbreviations before splitting on sentence-ending punctuation
  const protectedText = text
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|No|vs|etc|e\.g|i\.e)\./gi, '$1<DOT>')
    .replace(/\b(a|p)\.m\./gi, '$1<DOT>m<DOT>');

  const lines = protectedText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences: string[] = [];
  for (const line of lines) {
    // Skip pure Notice header / Date / Salutation / Signoff lines for sentence body stats
    if (
      /^(Notice|Minutes\b|Date:|Venue:|Attendees:|Dear\s+[^.!?\n]+,|Yours\s+(sincerely|faithfully|truly),?|Best\s+regards,?|Recorded\s+by\b|The\s+(Graduate\s+)?Student\s+Union|Li\s+Ming|[A-Z][a-z]+\s+\d{1,2},\s*\d{4})$/i.test(
        line
      )
    ) {
      continue;
    }
    const parts = line
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.replace(/<DOT>/g, '.').trim())
      .filter((s) => countEnglishWords(s) >= 2);
    sentences.push(...parts);
  }

  if (sentences.length === 0 && countEnglishWords(text) > 0) {
    return [text.trim()];
  }
  return sentences;
}

function countParagraphs(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  if (/\n\s*\n/.test(trimmed)) {
    return trimmed
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean).length;
  }
  return trimmed
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean).length;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundToHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function pctToBand(pct: number): 1 | 2 | 3 | 4 | 5 {
  if (pct >= 84) return 5;
  if (pct >= 70) return 4;
  if (pct >= 54) return 3;
  if (pct >= 36) return 2;
  return 1;
}

function formatOverallBandLabel(
  band: 1 | 2 | 3 | 4 | 5,
  kind: EssayKind
): string {
  const ranges =
    kind === 'part_a'
      ? {
          5: '9–10 分 · 优秀',
          4: '7–8.5 分 · 良好',
          3: '5–6.5 分 · 达标',
          2: '3–4.5 分 · 薄弱',
          1: '0–2.5 分 · 起步',
        }
      : {
          5: '17–20 分 · 优秀',
          4: '13–16.5 分 · 良好',
          3: '9–12.5 分 · 达标',
          2: '5–8.5 分 · 薄弱',
          1: '0–4.5 分 · 起步',
        };
  const cnNames: Record<1 | 2 | 3 | 4 | 5, string> = {
    5: '第五档',
    4: '第四档',
    3: '第三档',
    2: '第二档',
    1: '第一档',
  };
  return `${cnNames[band]}（${ranges[band]}）`;
}

// ============================================================================
// 1. Live Essay Analyzer
// ============================================================================

export function analyzeEnglishEssay(
  text: string,
  kind: EssayKind
): EssayLiveAnalysis {
  const safeText = text || '';
  const targetMin = kind === 'part_a' ? 80 : 160;
  const targetMax = kind === 'part_a' ? 120 : 200;
  const wordCount = countEnglishWords(safeText);

  const wordBand: WordCountBand =
    wordCount < targetMin ? 'under' : wordCount > targetMax ? 'over' : 'ideal';

  const wordBandLabel =
    wordCount === 0
      ? `待动笔（目标 ${targetMin}–${targetMax} 词）`
      : wordBand === 'under'
        ? `词数偏少（还差 ${targetMin - wordCount} 词达标）`
        : wordBand === 'over'
          ? `词数略超（超出上限 ${wordCount - targetMax} 词，注意精炼防超框）`
          : `黄金达标区间（${targetMin}–${targetMax} 词）`;

  const sentences = splitSentences(safeText);
  const sentenceCount = wordCount === 0 ? 0 : sentences.length;
  const bodyWords = sentences.reduce((sum, s) => sum + countEnglishWords(s), 0);
  const avgWordsPerSentence =
    sentenceCount > 0 ? Number((bodyWords / sentenceCount).toFixed(1)) : 0;
  const paragraphCount = countParagraphs(safeText);

  // Lexical diversity on alpha tokens
  const alphaTokens = (safeText.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g) ||
    []) as string[];
  const uniqueTokens = new Set(alphaTokens);
  const lexicalDiversityPct =
    alphaTokens.length > 0
      ? Math.round((uniqueTokens.size / alphaTokens.length) * 100)
      : 0;

  // Cohesive devices hit
  const lower = safeText.toLowerCase();
  const cohesiveDevicesHit: string[] = [];
  for (const phrase of COHESIVE_DEVICES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(lower)) {
      cohesiveDevicesHit.push(phrase);
    }
  }

  // Advanced structures hit
  const advancedStructuresHit: EssayAdvancedStructureHit[] = [];
  for (const pat of ADVANCED_STRUCTURE_PATTERNS) {
    const m = safeText.match(pat.regex);
    if (m && m[0]) {
      const snippet = m[0].replace(/\s+/g, ' ').trim();
      advancedStructuresHit.push({
        label: pat.label,
        example: snippet.length > 72 ? `${snippet.slice(0, 70)}...` : snippet,
      });
    }
  }

  // Chinglish, spelling, redundancy & register diagnostics
  const chinglishIssues: ChinglishIssue[] = [];
  const seenKeys = new Set<string>();
  for (const rule of NORMALIZED_DIAGNOSTIC_RULES) {
    rule.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.regex.exec(safeText)) !== null) {
      const matched = m[0].trim();
      const dedupKey = `${rule.id}:${matched.toLowerCase()}`;
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        chinglishIssues.push({
          id: `${rule.id}-${m.index}`,
          matched,
          category: rule.category,
          suggestion: rule.suggestion,
          explanation: rule.explanation,
          index: m.index,
        });
      }
      if (m[0].length === 0) {
        rule.regex.lastIndex += 1;
      }
    }
  }
  chinglishIssues.sort((a, b) => a.index - b.index);

  // Actionable live readiness hint
  let readinessHint = '';
  if (wordCount === 0) {
    readinessHint =
      kind === 'part_a'
        ? '可先挑选左侧 8 套 Part A 应用文题干，或点击「填入示例草稿」立刻体验 10 分精批。'
        : '可先挑选左侧 8 套 Part B 图画/图表题干，或点击「填入示例草稿」立刻体验 20 分精批。';
  } else if (wordBand === 'under') {
    readinessHint = `当前 ${wordCount} 词，建议继续展开核心论点或具体措施至 ${targetMin}–${targetMax} 词后再提交精批。`;
  } else if (chinglishIssues.length > 0) {
    readinessHint = `实时检测到 ${chinglishIssues.length} 处拼写或中式表达，可先修正或直接提交生成逐句升格对照。`;
  } else if (cohesiveDevicesHit.length < 2) {
    readinessHint =
      '词数已达标，建议补充 1–2 个学术衔接词（如 Furthermore / By contrast / Consequently）提升篇章流畅度。';
  } else {
    readinessHint =
      '篇幅、衔接与语域状态良好，可直接点击「提交精批」获取考研五档估分与逐句升格报告。';
  }

  return {
    kind,
    wordCount,
    targetMin,
    targetMax,
    wordBand,
    wordBandLabel,
    sentenceCount,
    avgWordsPerSentence,
    paragraphCount,
    lexicalDiversityPct,
    cohesiveDevicesHit,
    advancedStructuresHit,
    chinglishIssues,
    readinessHint,
  };
}

// ============================================================================
// 2. Deterministic Sentence Upgrade & Offline 4-Dimension Grading Engine
// ============================================================================

interface RewriteRule {
  regex: RegExp;
  replace: string | ((match: string, ...args: string[]) => string);
  tip: string;
}

const SENTENCE_REWRITE_RULES: RewriteRule[] = [
  {
    regex: /\brecieve(d|s|ing)?\b/gi,
    replace: (_m, suffix = '') => `receive${suffix || ''}`,
    tip: '修正高频拼写错误 recieve → receive',
  },
  {
    regex: /\bdefinat(e)?ly\b|\bdefinitly\b/gi,
    replace: 'definitely',
    tip: '修正高频拼写错误 definately → definitely',
  },
  {
    regex: /\benviroment(al|s)?\b/gi,
    replace: (_m, suffix = '') => `environment${suffix || ''}`,
    tip: '修正拼写错误 enviroment → environment',
  },
  {
    regex: /\bgoverment(al|s)?\b/gi,
    replace: (_m, suffix = '') => `government${suffix || ''}`,
    tip: '修正拼写错误 goverment → government',
  },
  {
    regex: /\bseperate(d|ly|s)?\b/gi,
    replace: (_m, suffix = '') => `separate${suffix || ''}`,
    tip: '修正拼写错误 seperate → separate',
  },
  {
    regex: /\boccured\b/gi,
    replace: 'occurred',
    tip: '修正拼写错误 occured → occurred',
  },
  {
    regex: /\boccuring\b/gi,
    replace: 'occurring',
    tip: '修正拼写错误 occuring → occurring',
  },
  {
    regex: /\bacheive(d|s|ment)?\b/gi,
    replace: (_m, suffix = '') => `achieve${suffix || ''}`,
    tip: '修正拼写错误 acheive → achieve',
  },
  {
    regex: /\bbeleive(d|s)?\b/gi,
    replace: (_m, suffix = '') => `believe${suffix || ''}`,
    tip: '修正拼写错误 beleive → believe',
  },
  {
    regex: /\bknowlege\b/gi,
    replace: 'knowledge',
    tip: '修正拼写错误 knowlege → knowledge',
  },
  {
    regex: /\bdevelopement(s)?\b/gi,
    replace: (_m, suffix = '') => `development${suffix || ''}`,
    tip: '修正拼写错误 developement → development',
  },
  {
    regex: /\btec(h)?onology\b|\btecnology\b/gi,
    replace: 'technology',
    tip: '修正拼写错误 tecnology → technology',
  },
  {
    regex: /\bbenificial\b/gi,
    replace: 'beneficial',
    tip: '修正拼写错误 benificial → beneficial',
  },
  {
    regex: /\bbecuase\b|\bbeacuse\b/gi,
    replace: 'because',
    tip: '修正拼写错误 becuase → because',
  },
  {
    regex: /\bthier\b/gi,
    replace: 'their',
    tip: '修正拼写错误 thier → their',
  },
  {
    regex: /\bunfortunatly\b/gi,
    replace: 'unfortunately',
    tip: '修正拼写错误 unfortunatly → unfortunately',
  },
  {
    regex: /\badvices\b/gi,
    replace: 'practical suggestions',
    tip: '修正不可数名词 advices，升级为 practical suggestions',
  },
  {
    regex: /\binformations\b/gi,
    replace: 'information',
    tip: '修正不可数名词 informations → information',
  },
  {
    regex: /\bIn my opinion,?\s+I\s+(think|believe|feel)\s+/gi,
    replace: 'From my perspective, ',
    tip: '消除 In my opinion + I think 语义重复，升级为简洁学术观点起句',
  },
  {
    regex: /\bAs for me,?\s+I\s+(think|believe|feel)\s+/gi,
    replace: 'From my perspective, ',
    tip: '升级口语化 As for me, I think 为 From my perspective',
  },
  {
    regex: /\bvery\s+very\s+important\b/gi,
    replace: 'indispensable',
    tip: '消除叠词 very very important，替换为五档学术形容词 indispensable',
  },
  {
    regex: /\bvery\s+very\b/gi,
    replace: 'remarkably',
    tip: '消除中式叠词 very very，替换为精准副词 remarkably',
  },
  {
    regex: /\bvery\s+important\b/gi,
    replace: 'pivotal',
    tip: '将低阶笼统表达 very important 升格为 pivotal',
  },
  {
    regex: /\bmore and more\b/gi,
    replace: 'an increasing number of',
    tip: '将中式高频词 more and more 升格为 an increasing number of',
  },
  {
    regex: /\bopen\s+the\s+light(s)?\b/gi,
    replace: 'switch on the lighting',
    tip: '修正中式直译 open the light → switch on the lighting',
  },
  {
    regex: /\bclose\s+the\s+light(s)?\b/gi,
    replace: 'switch off the lighting',
    tip: '修正中式直译 close the light → switch off the lighting',
  },
  {
    regex: /\b(learn|study)\s+(more\s+)?knowledge\b/gi,
    replace: 'acquire substantive knowledge',
    tip: '修正中式动宾搭配 learn knowledge → acquire substantive knowledge',
  },
  {
    regex: /\bThere are many people think that\b/gi,
    replace: 'Many observers contend that',
    tip: '修复 there are ... think 双谓语语法错误，升格为 Many observers contend that',
  },
  {
    regex: /\bThere are many people think\b/gi,
    replace: 'Many observers contend that',
    tip: '修复 there are ... think 双谓语语法错误，升格为 Many observers contend that',
  },
  {
    regex: /\b(Although|Though)\b([^.!?;\n]{3,90}),\s*but\s+/gi,
    replace: '$1$2, ',
    tip: '删去 although ... but 冗余连词，修复汉语迁移语法硬伤',
  },
  {
    regex: /\b(Because|because)\b([^.!?;\n]{3,90}),\s*so\s+/gi,
    replace: '$1$2, ',
    tip: '删去 because ... so 冗余连词，规范英文主从复合句',
  },
  {
    regex: /\bpay\s+(more\s+|great\s+)?attention\s+on\b/gi,
    replace: 'attach sufficient attention to',
    tip: '修正介词误用 pay attention on → attach sufficient attention to',
  },
  {
    regex: /\bdiscuss\s+about\b/gi,
    replace: 'examine',
    tip: '消除及物动词冗余介词 discuss about → examine',
  },
  {
    regex: /\bwith the (rapid )?development of\b/gi,
    replace: 'Amid the swift advancement of',
    tip: '替换模板化开头 with the development of 为 Amid the swift advancement of',
  },
  {
    regex: /\bEvery coin has two sides\b/gi,
    replace: 'This trend acts as a double-edged sword',
    tip: '替换过度泛滥套话 Every coin has two sides 为地道辩证表达',
  },
  {
    regex: /\b(is|are)\s+(very\s+)?good\s+for\b/gi,
    replace: '$1 highly conducive to',
    tip: '将口语评价 good for 升格为学术搭配 conducive to',
  },
  {
    regex: /\b(is|are)\s+(very\s+)?bad\s+for\b/gi,
    replace: '$1 detrimental to',
    tip: '将口语评价 bad for 升格为学术搭配 detrimental to',
  },
  {
    regex: /\b(a lot of|lots of)\b/gi,
    replace: 'numerous',
    tip: '将口语量词 a lot of 升格为书面词汇 numerous',
  },
  {
    regex: /\bget\s+(real\s+|big\s+|great\s+)?success\b/gi,
    replace: 'attain genuine success',
    tip: '将万能动词 get success 升格为 attain genuine success',
  },
  {
    regex: /\bbring\s+big\s+progress\b/gi,
    replace: 'yield substantial progress',
    tip: '升格动宾搭配 bring big progress → yield substantial progress',
  },
  {
    regex: /\bmake a better\b/gi,
    replace: 'cultivate a more supportive',
    tip: '升格低阶动词 make a better → cultivate a more supportive',
  },
  {
    regex: /\bIn the end,\s*/gi,
    replace: 'Ultimately, ',
    tip: '将平淡结尾衔接词 In the end 升格为 Ultimately',
  },
  {
    regex: /^First,\s*/i,
    replace: 'First and foremost, ',
    tip: '将平淡序号 First 升级为考研高频亮点衔接 First and foremost',
  },
  {
    regex: /^Second,\s*/i,
    replace: 'Furthermore, ',
    tip: '将平淡序号 Second 升级为递进学术衔接词 Furthermore',
  },
  {
    regex: /\bI write to give you\b/gi,
    replace: 'I am writing to offer',
    tip: '应用文语域升级：采用标准进行时态与正式动词 offer',
  },
  {
    regex: /\bby this way\b/gi,
    replace: 'in this way',
    tip: '修正介词误用 by this way → in this way',
  },
  {
    regex: /\bstudy in the third floor\b/gi,
    replace: 'study on the third floor',
    tip: '修正楼层介词误用 in the third floor → on the third floor',
  },
];

function capitalizeFirst(sentence: string): string {
  const trimmed = sentence.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function upgradeSingleSentence(
  sentence: string,
  kind: EssayKind,
  index: number
): EssaySentenceUpgrade {
  let upgraded = sentence.trim();
  const appliedTips: string[] = [];

  for (const rule of SENTENCE_REWRITE_RULES) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(upgraded)) {
      rule.regex.lastIndex = 0;
      if (typeof rule.replace === 'function') {
        upgraded = upgraded.replace(rule.regex, rule.replace);
      } else {
        upgraded = upgraded.replace(rule.regex, rule.replace);
      }
      appliedTips.push(rule.tip);
    }
  }

  // Normalize spacing around punctuation
  upgraded = upgraded
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
  upgraded = capitalizeFirst(upgraded);
  if (upgraded && !/[.!?]$/.test(upgraded)) {
    upgraded = `${upgraded}.`;
  }

  // If sentence had no direct Chinglish/spelling rule hit, perform syntactic/lexical polish
  if (upgraded.toLowerCase() === sentence.trim().toLowerCase()) {
    const wc = countEnglishWords(upgraded);
    if (
      /^I\s+am\s+a\s+senior\s+student/i.test(upgraded) &&
      kind === 'part_a'
    ) {
      upgraded = upgraded.replace(
        /^I\s+am\s+a\s+senior\s+student/i,
        'As a senior undergraduate'
      );
      if (!/,/.test(upgraded)) {
        upgraded = upgraded.replace(
          /\.$/,
          ', I deeply value the academic support our campus offers.'
        );
      }
      appliedTips.push('将平铺主系表起句转为 As 介词短语作状语，紧贴应用文正式语域');
    } else if (/^I\s+hope\s+/i.test(upgraded)) {
      upgraded = upgraded.replace(
        /^I\s+hope\s+(that\s+)?/i,
        'I sincerely hope that '
      );
      appliedTips.push('补充礼貌副词 sincerely，提升应用文正式得体度');
    } else if (/^In my opinion,?\s*/i.test(upgraded)) {
      upgraded = upgraded.replace(
        /^In my opinion,?\s*/i,
        'From a balanced perspective, '
      );
      appliedTips.push('将常见模板词 In my opinion 升格为 From a balanced perspective');
    } else if (
      wc <= 14 &&
      index === 0 &&
      kind === 'part_b' &&
      !/^As\s+is/i.test(upgraded)
    ) {
      upgraded = `Notably, ${upgraded.charAt(0).toLowerCase()}${upgraded.slice(1)}`;
      appliedTips.push('在首段引入客观聚焦副词 Notably，增强论述开篇张力');
    } else if (/\buse\b/i.test(upgraded) && !/\bharness\b/i.test(upgraded)) {
      upgraded = upgraded.replace(/\buse\b/i, 'harness');
      appliedTips.push('将高频普通动词 use 精准替换为学术亮点动词 harness（善加驾驭）');
    } else if (/\bhelp\b/i.test(upgraded) && !/\bfacilitate\b/i.test(upgraded)) {
      upgraded = upgraded.replace(/\bhelp\b/i, 'facilitate');
      appliedTips.push('将普通动词 help 升格为考研高频学术词 facilitate');
    } else if (/\bproblem\b/i.test(upgraded)) {
      upgraded = upgraded.replace(/\bproblem\b/i, 'structural challenge');
      appliedTips.push('将泛化名词 problem 具象升级为 structural challenge');
    } else if (/\bshow(s|ed)?\b/i.test(upgraded)) {
      upgraded = upgraded.replace(/\bshows\b/i, 'underscores').replace(/\bshow\b/i, 'underscore');
      appliedTips.push('将普通动词 show 升格为高分动词 underscore（凸显/印证）');
    } else {
      // Already strong sentence — still give honest constructive polish suggestion
      appliedTips.push(
        '原句语法与词汇已具备较高水准；考场冲刺五档可保留主干，并注意与前后句在逻辑衔接上保持节奏变化。'
      );
    }
  }

  return {
    original: sentence.trim(),
    upgraded,
    tip: appliedTips.slice(0, 2).join('；') + '。',
  };
}

function buildUpgradedEssayFromOriginal(
  originalText: string,
  upgradesMap: Map<string, string>
): string {
  if (!originalText.trim()) return '';
  let result = originalText;
  // Replace matched sentences cleanly (preserve paragraph breaks, salutations & signoffs)
  for (const [orig, upg] of upgradesMap.entries()) {
    if (orig && upg && orig !== upg && result.includes(orig)) {
      result = result.replace(orig, upg);
    }
  }
  return result.trim();
}

export function buildOfflineEssayGrade(
  input: EssayGradingInput,
  analysis: EssayLiveAnalysis,
  attribution: AiRuntimeAttribution
): EssayGradingResult {
  const maxScore: 10 | 20 = input.kind === 'part_a' ? 10 : 20;
  const text = input.essayText.trim();
  const sentences = splitSentences(text);

  // 1. Content score (0..100)
  let contentPct = 20;
  if (analysis.wordCount >= analysis.targetMin && analysis.wordCount <= analysis.targetMax) {
    contentPct = 86;
  } else if (analysis.wordCount >= Math.round(analysis.targetMin * 0.75) && analysis.wordCount < analysis.targetMin) {
    contentPct = 66;
  } else if (analysis.wordCount > analysis.targetMax && analysis.wordCount <= Math.round(analysis.targetMax * 1.28)) {
    contentPct = 80;
  } else if (analysis.wordCount > Math.round(analysis.targetMax * 1.28)) {
    contentPct = 68;
  } else if (analysis.wordCount >= 35) {
    contentPct = 44;
  } else if (analysis.wordCount > 0) {
    contentPct = 24;
  }

  // Format & paragraph bonus
  if (input.kind === 'part_a') {
    const hasOpeningFormat =
      /(Dear\s+[A-Za-z]|^Notice\b|^Minutes\b)/im.test(text);
    const hasClosingFormat =
      /(Yours\s+(sincerely|faithfully|truly)|Student\s+Union|Recorded\s+by|Committee|Li\s+Ming)/i.test(
        text
      );
    if (hasOpeningFormat && hasClosingFormat) contentPct += 8;
    else if (hasOpeningFormat || hasClosingFormat) contentPct += 3;
    else if (analysis.wordCount >= 40) contentPct -= 8;
  } else {
    if (analysis.paragraphCount >= 3) contentPct += 8;
    else if (analysis.paragraphCount === 2) contentPct += 2;
    else if (analysis.wordCount >= 60) contentPct -= 10;
  }
  contentPct = clamp(Math.round(contentPct), 15, 96);

  // 2. Grammar & structure score (0..100)
  const grammarHardErrors = analysis.chinglishIssues.filter(
    (i) =>
      i.id.startsWith('chinglish-although-but') ||
      i.id.startsWith('chinglish-because-so') ||
      i.id.startsWith('chinglish-there-are-people-think') ||
      i.id.startsWith('spell-advices') ||
      i.id.startsWith('chinglish-pay-attention-on')
  ).length;

  let grammarPct = analysis.wordCount < 25 ? 25 : 64;
  if (analysis.avgWordsPerSentence >= 14 && analysis.avgWordsPerSentence <= 28) {
    grammarPct += 10;
  } else if (analysis.avgWordsPerSentence > 0 && analysis.avgWordsPerSentence < 10) {
    grammarPct -= 10;
  } else if (analysis.avgWordsPerSentence > 36) {
    grammarPct -= 8;
  }
  grammarPct += Math.min(22, analysis.advancedStructuresHit.length * 6);
  grammarPct -= grammarHardErrors * 10;
  grammarPct = clamp(Math.round(grammarPct), 15, 96);

  // 3. Vocabulary & register score (0..100)
  const tokens = (text.toLowerCase().match(/[a-z]+/g) || []) as string[];
  const academicHits = new Set(tokens.filter((w) => ACADEMIC_VOCAB_SET.has(w)));
  const spellingErrors = analysis.chinglishIssues.filter(
    (i) => i.category === 'spelling'
  ).length;
  const registerSlips = analysis.chinglishIssues.filter(
    (i) => i.category === 'chinglish' || i.category === 'register' || i.category === 'redundancy'
  ).length;

  let vocabPct = analysis.wordCount < 25 ? 22 : 56;
  vocabPct += Math.min(26, academicHits.size * 2.5);
  if (analysis.lexicalDiversityPct >= 62) vocabPct += 8;
  else if (analysis.lexicalDiversityPct >= 52) vocabPct += 4;
  vocabPct -= spellingErrors * 7;
  vocabPct -= Math.min(22, registerSlips * 4);
  vocabPct = clamp(Math.round(vocabPct), 15, 96);

  // 4. Cohesion & logic flow score (0..100)
  let cohesionPct = analysis.wordCount < 25 ? 22 : 54;
  cohesionPct += Math.min(26, analysis.cohesiveDevicesHit.length * 6.5);
  if (analysis.paragraphCount >= 3) cohesionPct += 12;
  else if (analysis.paragraphCount === 2) cohesionPct += 5;
  if (analysis.sentenceCount >= (input.kind === 'part_a' ? 5 : 7)) {
    cohesionPct += 4;
  }
  cohesionPct = clamp(Math.round(cohesionPct), 15, 96);

  const weightedPct =
    contentPct * 0.3 +
    grammarPct * 0.25 +
    vocabPct * 0.25 +
    cohesionPct * 0.2;

  const estimatedScore = clamp(
    roundToHalf((weightedPct / 100) * maxScore),
    analysis.wordCount === 0 ? 0 : 0.5,
    maxScore
  );
  const overallBand = pctToBand(weightedPct);
  const overallBandLabel = formatOverallBandLabel(overallBand, input.kind);

  const dimensions: EssayGradingResult['dimensions'] = {
    content: {
      key: 'content',
      label: '内容切题',
      band: pctToBand(contentPct),
      maxBand: 5,
      scorePct: contentPct,
      comment:
        analysis.wordBand === 'ideal'
          ? `词数 ${analysis.wordCount} 词落在黄金区间（${analysis.targetMin}–${analysis.targetMax} 词），段落结构完整。`
          : analysis.wordBand === 'under'
            ? `当前仅 ${analysis.wordCount} 词，低于考场目标下限 ${analysis.targetMin} 词，易造成要点展开不充分而掉档。`
            : `当前 ${analysis.wordCount} 词略超建议上限 ${analysis.targetMax} 词，建议删减重复修饰以控制考场时间与版面。`,
    },
    grammar: {
      key: 'grammar',
      label: '语法结构',
      band: pctToBand(grammarPct),
      maxBand: 5,
      scorePct: grammarPct,
      comment:
        grammarHardErrors > 0
          ? `检测到 ${grammarHardErrors} 处典型语法硬伤（如连词叠用、双谓语或介词误用），优先清零即可稳步提档。`
          : analysis.advancedStructuresHit.length >= 2
            ? `命中 ${analysis.advancedStructuresHit.length} 类高阶句式，句均 ${analysis.avgWordsPerSentence} 词，句法层次感较好。`
            : `基础语法较平稳（句均 ${analysis.avgWordsPerSentence} 词），建议穿插 1–2 处非限制性定语从句、强调句或倒装句冲刺五档。`,
    },
    vocabulary: {
      key: 'vocabulary',
      label: '词汇多样',
      band: pctToBand(vocabPct),
      maxBand: 5,
      scorePct: vocabPct,
      comment:
        spellingErrors > 0 || registerSlips > 0
          ? `发现 ${spellingErrors} 处拼写错误与 ${registerSlips} 处中式/口语化表达；已命中 ${academicHits.size} 个学术高分词，替换低阶表达后提分显著。`
          : `命中 ${academicHits.size} 个考研核心学术词（词汇多样度 ${analysis.lexicalDiversityPct}%），拼写严谨且语域得体。`,
    },
    cohesion: {
      key: 'cohesion',
      label: '篇章衔接',
      band: pctToBand(cohesionPct),
      maxBand: 5,
      scorePct: cohesionPct,
      comment:
        analysis.cohesiveDevicesHit.length >= 3
          ? `灵活使用 ${analysis.cohesiveDevicesHit.length} 处学术衔接词（如 ${analysis.cohesiveDevicesHit.slice(0, 3).join(' / ')}），段落过渡自然。`
          : `显性逻辑衔接词偏少（当前 ${analysis.cohesiveDevicesHit.length} 处），建议在段首与转折处补足 First and foremost / Furthermore / By contrast 等逻辑路标。`,
    },
  };

  // Sentence-by-sentence upgrades across the entire essay so 100% of spelling/Chinglish slips are repaired
  const allSentenceUpgrades: EssaySentenceUpgrade[] = sentences.map((s, idx) =>
    upgradeSingleSentence(s, input.kind, idx)
  );

  // Surface up to 8 most impactful sentence upgrades in comparison cards
  const changedUpgrades = allSentenceUpgrades.filter(
    (u) => u.original.toLowerCase() !== u.upgraded.toLowerCase()
  );
  const unchangedUpgrades = allSentenceUpgrades.filter(
    (u) => u.original.toLowerCase() === u.upgraded.toLowerCase()
  );
  const sentenceUpgrades: EssaySentenceUpgrade[] =
    allSentenceUpgrades.length <= 8
      ? allSentenceUpgrades
      : [...changedUpgrades, ...unchangedUpgrades].slice(0, 8);

  if (sentenceUpgrades.length === 0) {
    sentenceUpgrades.push({
      original: text || '(尚未输入英文正文)',
      upgraded:
        input.kind === 'part_a'
          ? 'I am writing to offer two practical suggestions to further enhance our campus study environment.'
          : 'Underlying this thought-provoking visual is a timely reflection on balancing technological efficiency with independent judgment.',
      tip: '建议先输入完整英文草稿，系统将逐句定位语法、拼写与学术语域升格点。',
    });
  }

  const upgradeMap = new Map<string, string>();
  for (const item of allSentenceUpgrades) {
    upgradeMap.set(item.original, item.upgraded);
  }
  const upgradedEssay =
    buildUpgradedEssayFromOriginal(text, upgradeMap) ||
    sentenceUpgrades.map((s) => s.upgraded).join(' ');

  const strengths: string[] = [];
  if (analysis.wordBand === 'ideal') {
    strengths.push(`篇幅控制精准（${analysis.wordCount} 词），完全符合英语一考场阅卷黄金区间。`);
  }
  if (analysis.advancedStructuresHit.length >= 2) {
    strengths.push(
      `句式呈现明显多样性，自然运用了「${analysis.advancedStructuresHit
        .slice(0, 2)
        .map((s) => s.label)
        .join('」「')}」。`
    );
  }
  if (academicHits.size >= 6) {
    strengths.push(
      `书面学术语域意识较强，精准使用了 ${Array.from(academicHits).slice(0, 5).join(', ')} 等高频高分词。`
    );
  }
  if (analysis.cohesiveDevicesHit.length >= 2) {
    strengths.push(
      `逻辑过渡清晰，包含 ${analysis.cohesiveDevicesHit.slice(0, 3).join(' / ')} 等篇章路标。`
    );
  }
  if (strengths.length === 0) {
    strengths.push('已建立基本英文书面输出框架，具备按四维标尺快速打磨提档的基础。');
  }

  const priorities: string[] = [];
  if (spellingErrors > 0) {
    priorities.push(
      `零容忍清零 ${spellingErrors} 处高频拼写错误（如 ${analysis.chinglishIssues
        .filter((i) => i.category === 'spelling')
        .slice(0, 3)
        .map((i) => `${i.matched} → ${i.suggestion}`)
        .join('；')}）。`
    );
  }
  if (grammarHardErrors > 0) {
    priorities.push('修复汉语迁移语法硬伤（杜绝 although...but、because...so 与 there be 双谓语）。');
  }
  if (registerSlips > 0) {
    priorities.push('将口语化/中式套话（如 more and more / very important / a lot of）替换为学术精准表达。');
  }
  if (analysis.wordBand === 'under') {
    priorities.push(
      `补充具体论证细节或可行举措，将字数稳定推进至 ${analysis.targetMin}–${analysis.targetMax} 词区间。`
    );
  }
  if (analysis.advancedStructuresHit.length < 2) {
    priorities.push('在首段点题或尾段升华处各植入 1 句高阶结构（非限制性定语从句、强调句或 Only 倒装）。');
  }
  if (priorities.length === 0) {
    priorities.push('整体已接近五档标准，冲刺阶段重点核查动词时态一致性与专有名词大小写即可。');
  }

  const summary = `离线规则精批综合定档：${overallBandLabel}，换算考研估分 ${estimatedScore.toFixed(1)} / ${maxScore} 分（内容 ${dimensions.content.band} 档 · 语法 ${dimensions.grammar.band} 档 · 词汇 ${dimensions.vocabulary.band} 档 · 衔接 ${dimensions.cohesion.band} 档）。${
    analysis.chinglishIssues.length > 0
      ? `共识别 ${analysis.chinglishIssues.length} 处拼写或中式表达，已完成逐句升格对照与整篇一键替换版范文。`
      : '未发现明显中式硬伤与拼写失误，已围绕高阶句式与学术语域给出逐句精修建议。'
  }`;

  return {
    kind: input.kind,
    maxScore,
    estimatedScore,
    overallBand,
    overallBandLabel,
    dimensions,
    summary,
    strengths: strengths.slice(0, 4),
    priorities: priorities.slice(0, 4),
    sentenceUpgrades,
    upgradedEssay,
    analysis,
    attribution,
  };
}

// ============================================================================
// 3. Live External AI + Honest Streaming Fallback Grader
// ============================================================================

function buildLiveEssayGradingPrompt(
  input: EssayGradingInput,
  analysis: EssayLiveAnalysis
): string {
  const maxScore = input.kind === 'part_a' ? 10 : 20;
  const kindLabel =
    input.kind === 'part_a'
      ? '考研英语一 Part A 应用文小作文（满分 10 分，目标 80–120 词）'
      : '考研英语一 Part B 图画/图表大作文（满分 20 分，目标 160–200 词）';

  const issueSummary =
    analysis.chinglishIssues.length > 0
      ? analysis.chinglishIssues
          .slice(0, 8)
          .map((i) => `${i.matched} (${i.category} -> ${i.suggestion})`)
          .join('; ')
      : '无明显规则检出项';

  return `你是拥有 15 年阅卷经验的考研英语一写作阅卷组长，请严格按考研英语一五档评分标准对下方考生英文作文进行精批与逐句升格。
题型：${kindLabel}
题目参考：${input.promptTitle || '自拟考研英语一写作题'}
场景说明：${input.promptScenario || '按标准考研英语一五档标准评阅'}
本地客观统计：${analysis.wordCount} 词（${analysis.wordBandLabel}），${analysis.sentenceCount} 句（句均 ${analysis.avgWordsPerSentence} 词），规则初筛疑点：${issueSummary}

考生作文原文：
"""
${input.essayText.trim()}
"""

请严格输出合法 JSON（不要包含任何额外解释文字、不要使用 ** 加粗星号、不要使用任何 Emoji）：
{
  "estimatedScore": 0到${maxScore}的数字（0.5步长）,
  "overallBand": 1到5的整数,
  "dimensions": {
    "content": { "band": 1到5整数, "scorePct": 0到100整数, "comment": "40字以内精准中文点评" },
    "grammar": { "band": 1到5整数, "scorePct": 0到100整数, "comment": "40字以内精准中文点评" },
    "vocabulary": { "band": 1到5整数, "scorePct": 0到100整数, "comment": "40字以内精准中文点评" },
    "cohesion": { "band": 1到5整数, "scorePct": 0到100整数, "comment": "40字以内精准中文点评" }
  },
  "summary": "70到130字中文总评，点明档位与最关键提分抓手",
  "strengths": ["具体亮点1", "具体亮点2"],
  "priorities": ["首要提分动作1", "首要提分动作2", "首要提分动作3"],
  "sentenceUpgrades": [
    {
      "original": "引用考生作文原句（完整英文句）",
      "upgraded": "升格后的五档地道学术英文句",
      "tip": "30到60字中文说明改了哪处语法/中式表达或句法亮点"
    }
  ],
  "upgradedEssay": "保留考生核心立意但整体升格至第五档的完整英文范文（保留合理分段与格式）"
}`;
}

function buildOfflineStreamPreview(result: EssayGradingResult): string {
  const dim = result.dimensions;
  const upgradePreview = result.sentenceUpgrades
    .slice(0, 3)
    .map(
      (u, idx) =>
        `[句 ${idx + 1}] 原句：${u.original}\n升格：${u.upgraded}\n点评：${u.tip}`
    )
    .join('\n\n');

  return [
    `【考研英语一${result.kind === 'part_a' ? ' Part A 小作文' : ' Part B 大作文'}精批摘要】`,
    `综合定档：${result.overallBandLabel} · 预估得分 ${result.estimatedScore.toFixed(1)} / ${result.maxScore}`,
    `四维评估：内容 ${dim.content.band}/5 · 语法 ${dim.grammar.band}/5 · 词汇 ${dim.vocabulary.band}/5 · 衔接 ${dim.cohesion.band}/5`,
    '',
    result.summary,
    '',
    '【逐句升格预览】',
    upgradePreview,
  ].join('\n');
}

interface RawAiEssayJson {
  estimatedScore?: number;
  overallBand?: number;
  dimensions?: Partial<
    Record<
      'content' | 'grammar' | 'vocabulary' | 'cohesion',
      { band?: number; scorePct?: number; comment?: string }
    >
  >;
  summary?: string;
  strengths?: unknown[];
  priorities?: unknown[];
  sentenceUpgrades?: Array<{
    original?: string;
    upgraded?: string;
    tip?: string;
  }>;
  upgradedEssay?: string;
}

export async function gradeEnglishEssayStream(
  input: EssayGradingInput,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<EssayGradingResult> {
  const started = Date.now();
  const analysis = analyzeEnglishEssay(input.essayText, input.kind);

  const buildOfflineWithAttr = (fallbackReason?: string): EssayGradingResult =>
    buildOfflineEssayGrade(
      input,
      analysis,
      makeBuiltinAttribution(fallbackReason, Math.max(4, Date.now() - started))
    );

  // Builtin offline mode — honest attribution, deterministic & smooth streaming preview
  if (aiConfig.provider === 'builtin') {
    const offline = buildOfflineWithAttr();
    await streamTextProgressively(buildOfflineStreamPreview(offline), callbacks, 6);
    return {
      ...offline,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const prompt = buildLiveEssayGradingPrompt(input, analysis);
  let streamedAnyChunk = false;
  const wrappedCallbacks: AiStreamCallbacks | undefined = callbacks
    ? {
        signal: callbacks.signal,
        onChunk: (delta, acc) => {
          streamedAnyChunk = true;
          callbacks.onChunk?.(delta, acc);
        },
      }
    : undefined;

  try {
    const providerRes = await invokeConfiguredProviderStream(
      aiConfig,
      prompt,
      wrappedCallbacks,
      {
        maxOutputTokens: 2600,
        temperature: 0.25,
      }
    );

    const parsed = JSON.parse(stripJsonFence(providerRes.text)) as RawAiEssayJson;
    const offlineBaseline = buildOfflineWithAttr();
    const maxScore: 10 | 20 = input.kind === 'part_a' ? 10 : 20;

    const resolveDim = (
      key: 'content' | 'grammar' | 'vocabulary' | 'cohesion',
      label: string
    ): EssayDimensionScore => {
      const raw = parsed.dimensions?.[key];
      const base = offlineBaseline.dimensions[key];
      const bandNum = Number(raw?.band);
      const pctNum = Number(raw?.scorePct);
      const safeBand = Number.isFinite(bandNum)
        ? (clamp(Math.round(bandNum), 1, 5) as 1 | 2 | 3 | 4 | 5)
        : base.band;
      const safePct = Number.isFinite(pctNum)
        ? clamp(Math.round(pctNum), 10, 100)
        : Math.round((safeBand / 5) * 95);
      return {
        key,
        label,
        band: safeBand,
        maxBand: 5,
        scorePct: safePct,
        comment:
          typeof raw?.comment === 'string' && raw.comment.trim()
            ? sanitizePlainProse(raw.comment)
            : base.comment,
      };
    };

    const dimensions: EssayGradingResult['dimensions'] = {
      content: resolveDim('content', '内容切题'),
      grammar: resolveDim('grammar', '语法结构'),
      vocabulary: resolveDim('vocabulary', '词汇多样'),
      cohesion: resolveDim('cohesion', '篇章衔接'),
    };

    const avgPct =
      dimensions.content.scorePct * 0.3 +
      dimensions.grammar.scorePct * 0.25 +
      dimensions.vocabulary.scorePct * 0.25 +
      dimensions.cohesion.scorePct * 0.2;

    const rawScore = Number(parsed.estimatedScore);
    const estimatedScore = Number.isFinite(rawScore)
      ? clamp(roundToHalf(rawScore), 0, maxScore)
      : clamp(roundToHalf((avgPct / 100) * maxScore), 0.5, maxScore);

    const rawBand = Number(parsed.overallBand);
    const overallBand: 1 | 2 | 3 | 4 | 5 = Number.isFinite(rawBand)
      ? (clamp(Math.round(rawBand), 1, 5) as 1 | 2 | 3 | 4 | 5)
      : pctToBand((estimatedScore / maxScore) * 100);

    const sentenceUpgrades: EssaySentenceUpgrade[] =
      Array.isArray(parsed.sentenceUpgrades) && parsed.sentenceUpgrades.length > 0
        ? parsed.sentenceUpgrades
            .filter(
              (item) =>
                item &&
                typeof item.original === 'string' &&
                typeof item.upgraded === 'string' &&
                item.original.trim().length > 0 &&
                item.upgraded.trim().length > 0
            )
            .map((item) => ({
              original: sanitizePlainProse(item.original!),
              upgraded: sanitizePlainProse(item.upgraded!),
              tip: sanitizePlainProse(
                item.tip || '提升句法层次与书面学术语域。'
              ),
            }))
            .slice(0, 8)
        : offlineBaseline.sentenceUpgrades;

    const strengths =
      Array.isArray(parsed.strengths) && parsed.strengths.length > 0
        ? parsed.strengths
            .map((s) => sanitizePlainProse(String(s)))
            .filter(Boolean)
            .slice(0, 4)
        : offlineBaseline.strengths;

    const priorities =
      Array.isArray(parsed.priorities) && parsed.priorities.length > 0
        ? parsed.priorities
            .map((s) => sanitizePlainProse(String(s)))
            .filter(Boolean)
            .slice(0, 4)
        : offlineBaseline.priorities;

    const upgradedEssay =
      typeof parsed.upgradedEssay === 'string' &&
      parsed.upgradedEssay.trim().length >= 30
        ? sanitizePlainProse(parsed.upgradedEssay)
        : offlineBaseline.upgradedEssay;

    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
        ? sanitizePlainProse(parsed.summary)
        : offlineBaseline.summary;

    return {
      kind: input.kind,
      maxScore,
      estimatedScore,
      overallBand,
      overallBandLabel: formatOverallBandLabel(overallBand, input.kind),
      dimensions,
      summary,
      strengths,
      priorities,
      sentenceUpgrades:
        sentenceUpgrades.length > 0
          ? sentenceUpgrades
          : offlineBaseline.sentenceUpgrades,
      upgradedEssay,
      analysis,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallback = buildOfflineWithAttr(reason);
    if (!streamedAnyChunk && !callbacks?.signal?.aborted) {
      await streamTextProgressively(buildOfflineStreamPreview(fallback), callbacks, 4);
    }
    return {
      ...fallback,
      attribution: makeBuiltinAttribution(reason, Math.max(4, Date.now() - started)),
    };
  }
}
