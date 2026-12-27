import type {
  ArsenalPackId,
  ArsenalVocabEntry,
  ExperimentalDesignScenario,
  FlashcardItem,
  Question,
} from '../../types';
import type { PoliticsAnalysisFramework } from './politicsTraps150';

export type { PoliticsAnalysisFramework } from './politicsTraps150';

// ============================================================================
// 青禾学律 · QingHe StudyOS v3.4.0 — 官方超级内容军火库按需懒加载注册表
// 所有 6 个重型扩展包均采用动态 import() 拆分为独立 chunk，绝不膨胀首屏体积
// ============================================================================

export type ArsenalPackSubject = 'english1' | 'math2' | 'biology' | 'politics';

export type ArsenalPackKind =
  | 'vocab'
  | 'questions'
  | 'flashcards'
  | 'experimental_design';

export interface ArsenalPackMeta {
  id: ArsenalPackId;
  title: string;
  shortTitle: string;
  subject: ArsenalPackSubject;
  subjectLabel: string;
  courseId:
    | 'course-eng1'
    | 'course-math2'
    | 'course-nju-bio'
    | 'course-politics';
  kind: ArsenalPackKind;
  itemCount: number;
  totalAfterInstall: number;
  itemUnit: string;
  description: string;
  highlights: string[];
  estimatedSizeLabel: string;
  supportsListSelection?: boolean;
  totalLists?: number;
}

export interface LoadArsenalPackOptions {
  /** 仅用于 eng1_vocab_1200：按 List 1~30 选择性装入；留空则装入全部 30 个 List */
  listNumbers?: number[];
}

export type LoadedArsenalPack =
  | {
      packId: 'eng1_vocab_1200';
      meta: ArsenalPackMeta;
      vocabEntries: ArsenalVocabEntry[];
      flashcards: Omit<FlashcardItem, 'fsrs'>[];
      listCount: number;
      totalAvailable: number;
      selectedLists: number[];
    }
  | {
      packId: 'eng1_readings_20';
      meta: ArsenalPackMeta;
      questions: Question[];
      passagesCount: number;
    }
  | {
      packId: 'math2_mother_120';
      meta: ArsenalPackMeta;
      questions: Question[];
    }
  | {
      packId: 'nju_bio_500_cards';
      meta: ArsenalPackMeta;
      flashcards: Omit<FlashcardItem, 'fsrs'>[];
    }
  | {
      packId: 'nju_bio_exp_20';
      meta: ArsenalPackMeta;
      scenarios: ExperimentalDesignScenario[];
    }
  | {
      packId: 'politics_traps_150';
      meta: ArsenalPackMeta;
      questions: Question[];
      frameworks: PoliticsAnalysisFramework[];
    };

export const ARSENAL_PACK_CATALOG: ArsenalPackMeta[] = [
  {
    id: 'eng1_vocab_1200',
    title: '考研英语一 1,200 核心高频词汇包（List 1-30）',
    shortTitle: '英一 1,200 词',
    subject: 'english1',
    subjectLabel: '考研英语一',
    courseId: 'course-eng1',
    kind: 'vocab',
    itemCount: 1200,
    totalAfterInstall: 1368,
    itemUnit: '词',
    description:
      '按真题频次划分为 30 个 List（每 List 40 词），覆盖核心高频、进阶高频与冲刺拔高三档，全量配备 IPA 音标、熟词僻义、词根联想与外刊学术例句，支持按 List 勾选按需装入 FSRS 词库。',
    highlights: [
      'List 1-10 核心高频 / List 11-20 进阶高频 / List 21-30 冲刺拔高',
      '支持勾选任意 List 分批装入，避免一次性词库过载',
      '原生无缝接入 FSRS 遗忘曲线、拼写默写与语音循环听背',
    ],
    estimatedSizeLabel: '~340 KB',
    supportsListSelection: true,
    totalLists: 30,
  },
  {
    id: 'eng1_readings_20',
    title: '考研英语一 14 篇外刊精读扩展包（合计 20 篇）',
    shortTitle: '英一 20 篇精读',
    subject: 'english1',
    subjectLabel: '考研英语一',
    courseId: 'course-eng1',
    kind: 'questions',
    itemCount: 60,
    totalAfterInstall: 102,
    itemUnit: '题',
    description:
      '精选 14 篇 Economist / Nature / Science 学术风格外刊全文（含 CRISPR 作物编辑、AlphaFold、土壤微生物组、学术出版与科研复现危机等 14 大前沿题材），配套 60 道真题口径精读题与原文定位高亮句。',
    highlights: [
      '14 篇全长 4 段学术英文精读，与基础 6 篇合计 20 篇',
      '60 道精读题 100% 原文精确高亮定位 + 长难句拆解解析',
      '紧密贴合农学跨考南大生物学与前沿 AI 科研阅读语境',
    ],
    estimatedSizeLabel: '~260 KB',
  },
  {
    id: 'math2_mother_120',
    title: '考研数学二 45 道一题多解核心母题（合计 125 题）',
    shortTitle: '数二 125 母题',
    subject: 'math2',
    subjectLabel: '考研数学二',
    courseId: 'course-math2',
    kind: 'questions',
    itemCount: 45,
    totalAfterInstall: 125,
    itemUnit: '题',
    description:
      '全覆盖数二高数 9 讲与线代 3 讲共 12 大考点（含每章 1 道演草纸步骤分大题），每道母题均配备结构化「考场巧解 + 稳妥通法 + 命题陷阱」一题多解锦囊，全部计算经自动化数值与符号复核。',
    highlights: [
      '覆盖全部 12 个数二节点（node-m2-1 至 node-m2-12）',
      '45/45 题均含考场巧解、稳妥通法与命题陷阱三栏拆解',
      '12 道压轴解答题全配考研步骤分评分细则与关键词',
    ],
    estimatedSizeLabel: '~130 KB',
  },
  {
    id: 'nju_bio_500_cards',
    title: '南京大学生物学 500 张深度术语与机理闪卡',
    shortTitle: '南大生物 500 闪卡',
    subject: 'biology',
    subjectLabel: '南大生物学',
    courseId: 'course-nju-bio',
    kind: 'flashcards',
    itemCount: 500,
    totalAfterInstall: 545,
    itemUnit: '张',
    description:
      '对标王镜岩生化、朱玉贤分子、翟中和细胞、遗传与现代组学技术八大板块，补充 500 张高密度大学专业级闪卡（含关键热力学/动力学 KaTeX 公式与中英对照真题语境），与基础词库零重复。',
    highlights: [
      '覆盖生化、分子、细胞、遗传、免疫、植物与组学 8 大板块',
      '500 张卡片与基础 45 张深度卡 100% 标题去重',
      '装入后直接进入生物学术语 FSRS 间隔复习队列',
    ],
    estimatedSizeLabel: '~320 KB',
  },
  {
    id: 'nju_bio_exp_20',
    title: '南京大学生物学 14 套压轴实验设计全案（合计 20 套）',
    shortTitle: '南大实验设计 20 案',
    subject: 'biology',
    subjectLabel: '南大生物学',
    courseId: 'course-nju-bio',
    kind: 'experimental_design',
    itemCount: 14,
    totalAfterInstall: 20,
    itemUnit: '套',
    description:
      '在基础 6 套经典实验范式上新增 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传、FRAP、Split-GFP、脉冲追踪、WGBS、CLIP-seq、RNA Pull-down、遗传上位性、拟南芥花序浸染及磷酸化蛋白质组学共 14 套压轴全案。',
    highlights: [
      '与基础 6 套无缝合并为 20 套南大生物学实验设计大题库',
      '每案完整配备科学假说、严密对照、技术路线、预期结果与排雷五步范答',
      '含农学/植物分子生物学桥梁案例（农杆菌花序浸染转基因拟南芥）',
    ],
    estimatedSizeLabel: '~110 KB',
  },
  {
    id: 'politics_traps_150',
    title: '考研政治 150 题易混多选陷阱库 + 5 大分析题万能框架',
    shortTitle: '政治 150 多选+5 框架',
    subject: 'politics',
    subjectLabel: '考研政治',
    courseId: 'course-politics',
    kind: 'questions',
    itemCount: 150,
    totalAfterInstall: 186,
    itemUnit: '题',
    description:
      '系统覆盖马原 35 题、毛中特与新思想 45 题、史纲 35 题、思修法基 20 题、时政当代 15 题共 150 道高频易混多选陷阱题（逐题拆解定位词偷换、历史节点串位与绝对化命题坑），并内置 5 大分析题万能答题框架支持一键复制。',
    highlights: [
      '150 道全多选陷阱库（马原35/新思想45/史纲35/思修20/时政15）',
      '逐题标注【陷阱剖析】精准破除「根本/直接/首要/主体/主导」偷换坑',
      '内置 34–38 题 5 大分析题万能框架，军火库内可直接展开并一键复制',
    ],
    estimatedSizeLabel: '~195 KB',
  },
];

export function getArsenalPackMeta(packId: ArsenalPackId): ArsenalPackMeta | undefined {
  return ARSENAL_PACK_CATALOG.find((item) => item.id === packId);
}

export function vocabEntryToFlashcardSeed(
  entry: ArsenalVocabEntry
): Omit<FlashcardItem, 'fsrs'> {
  const frequency: 3 | 4 | 5 =
    entry.frequencyTier === '核心高频'
      ? 5
      : entry.frequencyTier === '进阶高频'
        ? 4
        : 3;
  return {
    id: entry.id,
    deck: 'english_vocab',
    courseId: 'course-eng1',
    front: entry.word,
    phonetic: entry.phonetic,
    pos: `List ${entry.listNumber} · ${entry.frequencyTier}`,
    back: entry.meaning,
    secondaryMeaning: entry.secondaryMeaning,
    mnemonic: entry.rootHint,
    example: entry.example,
    frequency,
    tags: ['官方扩展包', '英一1200词', `List-${entry.listNumber}`, entry.frequencyTier],
  };
}

export async function loadArsenalPack(
  packId: ArsenalPackId,
  options?: LoadArsenalPackOptions
): Promise<LoadedArsenalPack> {
  const meta = getArsenalPackMeta(packId);
  if (!meta) {
    throw new Error(`Unknown arsenal pack id: ${String(packId)}`);
  }

  switch (packId) {
    case 'eng1_vocab_1200': {
      const mod = await import('./eng1Vocab1200');
      const requested = options?.listNumbers;
      const selectedLists =
        requested && requested.length > 0
          ? [
              ...new Set(
                requested.filter(
                  (n) => Number.isInteger(n) && n >= 1 && n <= mod.ENG1_VOCAB_LIST_COUNT
                )
              ),
            ].sort((a, b) => a - b)
          : Array.from({ length: mod.ENG1_VOCAB_LIST_COUNT }, (_, idx) => idx + 1);

      const vocabEntries =
        requested && requested.length > 0
          ? mod.getEng1VocabByLists(selectedLists)
          : mod.getEng1Vocab1200();

      return {
        packId,
        meta,
        vocabEntries,
        flashcards: vocabEntries.map(vocabEntryToFlashcardSeed),
        listCount: mod.ENG1_VOCAB_LIST_COUNT,
        totalAvailable: mod.ENG1_VOCAB_TOTAL,
        selectedLists,
      };
    }

    case 'eng1_readings_20': {
      const mod = await import('./eng1Readings14');
      return {
        packId,
        meta,
        questions: mod.ENG1_ARSENAL_READING_QUESTIONS,
        passagesCount: mod.ENG1_ARSENAL_PASSAGES_COUNT,
      };
    }

    case 'math2_mother_120': {
      const mod = await import('./math2Mother40');
      return {
        packId,
        meta,
        questions: mod.MATH2_ARSENAL_MOTHER_QUESTIONS,
      };
    }

    case 'nju_bio_500_cards': {
      const mod = await import('./njuBio500Cards');
      return {
        packId,
        meta,
        flashcards: mod.NJU_BIO_ARSENAL_500_CARDS,
      };
    }

    case 'nju_bio_exp_20': {
      const mod = await import('./njuBioExp20');
      return {
        packId,
        meta,
        scenarios: mod.NJU_BIO_ARSENAL_EXP_14,
      };
    }

    case 'politics_traps_150': {
      const mod = await import('./politicsTraps150');
      return {
        packId,
        meta,
        questions: mod.POLITICS_ARSENAL_TRAPS_150,
        frameworks: mod.POLITICS_ANALYSIS_FRAMEWORKS,
      };
    }
  }
}
