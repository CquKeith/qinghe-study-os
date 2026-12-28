import type {
  CourseCategory,
  DocumentChapterSection,
  LocalVaultFileExt,
  StudyStage,
  TaskCategory,
} from '../../../types';

export type VaultTab =
  | 'tree'
  | 'formulas'
  | 'sentences'
  | 'essays'
  | 'local_folder'
  | 'bio_lab'
  | 'lab_3d';

export type BioLabSubTab = 'pathway' | 'experimental' | 'assay_kinetics';
export type Lab3dSubTab = 'math3d' | 'math2d' | 'bio3d';
export type LocalVaultExtFilter =
  | 'all'
  | 'pdf'
  | 'docx'
  | 'pptx'
  | 'md'
  | 'txt'
  | 'image';

export const COURSE_CATEGORY_LABELS: Record<CourseCategory, string> = {
  kaoyan_math: '考研数学二',
  kaoyan_english: '考研英语一',
  kaoyan_major: '南大专业课',
  kaoyan_politics: '考研政治',
  agronomy_core: '农学核心',
  agronomy_breeding: '遗传育种',
  ai_tech: 'AI 实战',
  custom: '自选拓展',
};

export const STUDY_STAGE_META: Record<
  StudyStage,
  { label: string; focusSummary: string }
> = {
  foundation: {
    label: '基础打底期',
    focusSummary:
      '数学二（78%高数/22%线代）+ 英语一为核心主攻，专业课通读占位，政治轻量框架',
  },
  reinforcement: {
    label: '强化提分期',
    focusSummary: '数二刷题提速 + 英语一真题精读 + 南大生物学专业课全面发力',
  },
  sprint: {
    label: '冲刺模考期',
    focusSummary: '全科真题套卷限时演练 + 南大专业课与政治高频大题密集抢分',
  },
};

export function getKaoyanCourseRole(
  category: CourseCategory,
  stage: StudyStage
): { label: string; tone: 'primary' | 'secondary' | 'muted' } {
  switch (category) {
    case 'kaoyan_math':
      return {
        label:
          stage === 'foundation'
            ? '主攻核心 · 78%高数/22%线代'
            : stage === 'reinforcement'
              ? '强化核心 · 78%高数/22%线代'
              : '冲刺压轴 · 78%高数/22%线代',
        tone: 'primary',
      };
    case 'kaoyan_english':
      return {
        label:
          stage === 'foundation'
            ? '主攻核心 · 词句与阅读'
            : stage === 'reinforcement'
              ? '强化核心 · 真题与翻译'
              : '冲刺抢分 · 阅读与写作',
        tone: 'primary',
      };
    case 'kaoyan_major':
      return {
        label:
          stage === 'foundation'
            ? '基础占位 · 生化分子通读'
            : stage === 'reinforcement'
              ? '强化重点 · 南大核心考纲'
              : '冲刺核心 · 专题背诵模考',
        tone: stage === 'foundation' ? 'secondary' : 'primary',
      };
    case 'kaoyan_politics':
      return {
        label:
          stage === 'foundation'
            ? '后期发力占位 · 轻量框架'
            : stage === 'reinforcement'
              ? '强化启动 · 选择题刷题'
              : '冲刺抢分 · 密押与分析题',
        tone: stage === 'sprint' ? 'primary' : 'muted',
      };
    default:
      return { label: '自选拓展专题', tone: 'secondary' };
  }
}

export const TASK_CATEGORY_META: Record<
  TaskCategory,
  { label: string; bg: string; text: string; border: string }
> = {
  new_learn: {
    label: '新知学习',
    bg: 'bg-[#E7F4EE]',
    text: 'text-[#1B7F5C]',
    border: 'border-[#B9DEC9]',
  },
  review: {
    label: '间隔复习',
    bg: 'bg-[#FEF6E7]',
    text: 'text-[#B4690E]',
    border: 'border-[#F2D6A2]',
  },
  practice: {
    label: '随堂练习',
    bg: 'bg-[#EFF4F0]',
    text: 'text-[#14241E]',
    border: 'border-[#DCE5DF]',
  },
  mistake: {
    label: '错题攻克',
    bg: 'bg-[#FCECEC]',
    text: 'text-[#C43131]',
    border: 'border-[#F3BEBE]',
  },
};

export const DEMO_SYLLABUS_PRESETS = [
  {
    label: '南京大学 852/634 生物化学核心章节',
    courseName: '南京大学 852/634 生物化学核心章节',
    category: 'kaoyan_major' as CourseCategory,
    dailyMinutes: 60,
    syllabusText: `第1章 蛋白质三维结构与酶动力学：氨基酸等电点计算、米氏方程 $v = \\frac{V_{\\max}[S]}{K_m + [S]}$ 推导、竞争性与非竞争性抑制双倒数曲线辨析
第2章 糖代谢与三羧酸循环调控：糖酵解三个不可逆限速酶、丙酮酸脱氢酶复合体、柠檬酸循环能量核算与变构调节
第3章 核酸复制转录与基因表达调控：原核与真核 DNA 聚合酶比较、乳糖操纵子正负调控机制、表观遗传修饰与信号转导`,
  },
  {
    label: '汤家凤/武忠祥高数强化专题',
    courseName: '汤家凤/武忠祥高数强化专题',
    category: 'kaoyan_math' as CourseCategory,
    dailyMinutes: 90,
    syllabusText: `第1讲 极限计算与泰勒展开秒杀：等价无穷小替换边界条件、$e^x, \\sin x, \\ln(1+x)$ 常用泰勒展开阶数对齐、$1^\\infty$ 型极限标准化求法
第2讲 一元微分中值定理与不等式证明：罗尔定理辅助函数构造、拉格朗日中值定理与泰勒公式结合证明高阶导数存在性
第3讲 二重积分交换积分次序与极坐标变换：对称区域奇偶性化简、圆域与偏心圆极坐标上下限确定、无界反常积分敛散性判别`,
  },
  {
    label: '考研英语一真题外刊精读',
    courseName: '考研英语一真题外刊精读',
    category: 'kaoyan_english' as CourseCategory,
    dailyMinutes: 50,
    syllabusText: `第1单元 The Economist 学术长难句主干拆解：非谓语动词作状语与后置定语识别、倒装与强调句还原、多层从句嵌套断句
第2单元 英语一阅读理解推理题与态度题：同义改写定位、干扰项过度推断特征识别、作者情感态度词库精析
第3单元 英译汉采分点与大作文五档语料：抽象名词动译与被动语态转换、图画/图表作文首段描述与逻辑论证句型`,
  },
];

export function formatReviewCountdown(nextReviewAt: string): {
  label: string;
  due: boolean;
} {
  const diffMs = new Date(nextReviewAt).getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (diffMs <= 0) {
    return { label: '今日到期复测', due: true };
  }
  if (diffDays <= 1) {
    return { label: '明日到期复习', due: false };
  }
  return { label: `${diffDays} 天后复习`, due: false };
}

export function getMasteryTone(mastery: number): {
  bar: string;
  text: string;
  badgeBg: string;
} {
  if (mastery >= 80) {
    return {
      bar: 'bg-[#1B7F5C]',
      text: 'text-[#1B7F5C]',
      badgeBg: 'bg-[#E7F4EE]',
    };
  }
  if (mastery >= 60) {
    return {
      bar: 'bg-[#1B7F5C]/75',
      text: 'text-[#14241E]',
      badgeBg: 'bg-[#EFF4F0]',
    };
  }
  return {
    bar: 'bg-[#B4690E]',
    text: 'text-[#B4690E]',
    badgeBg: 'bg-[#FEF6E7]',
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return `${Math.max(0, Math.round(bytes))} B`;
  }
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isImageExt(ext: LocalVaultFileExt): boolean {
  return ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp';
}

export function formatCourseAttributionLatency(latencyMs?: number): string {
  if (
    typeof latencyMs !== 'number' ||
    !Number.isFinite(latencyMs) ||
    latencyMs <= 0
  ) {
    return '';
  }
  return latencyMs >= 1000
    ? ` · ${(latencyMs / 1000).toFixed(1)}s`
    : ` · ${Math.round(latencyMs)}ms`;
}

export function formatChapterCharCount(chars: number): string {
  if (chars >= 1000) {
    return `${(chars / 1000).toFixed(1)}k 字`;
  }
  return `${chars} 字`;
}

export function formatChapterPageSpan(sec: DocumentChapterSection): string {
  if (sec.startPage >= sec.endPage) {
    return `P${sec.startPage}`;
  }
  return `P${sec.startPage}–P${sec.endPage}`;
}
