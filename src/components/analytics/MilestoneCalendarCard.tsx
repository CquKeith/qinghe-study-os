import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarBlank,
  CheckCircle,
  Clock,
  Compass,
  Flag,
  Lightbulb,
  Play,
  Sparkle,
  Target,
  TrendUp,
  Warning,
} from '@phosphor-icons/react';
import { daysBetween, formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute, StudyAppState } from '../../types';

// ============================================================================
// 青禾学律 · QingHe StudyOS v3.4.0 — 357 天 · 51 周备考里程碑周历
// 四阶段结构：基础夯实 W1–W18 / 强化突破 W19–W34 / 真题刷透 W35–W45 / 冲刺押题 W46–W51
// 动态对照真实专注时长与已掌握知识节点，零记录新档严格显示 0% 与清晰引导、零 NaN
// ============================================================================

export type MilestonePhaseId =
  | 'foundation'
  | 'reinforcement'
  | 'past_papers'
  | 'sprint';

export type WeekPaceStatus =
  | 'ahead'
  | 'on_track'
  | 'behind'
  | 'unstarted'
  | 'upcoming';

export interface MilestonePhaseMeta {
  id: MilestonePhaseId;
  label: string;
  shortLabel: string;
  weekStart: number;
  weekEnd: number;
  weekRangeLabel: string;
  goalSummary: string;
}

export interface WeeklySubjectMilestones {
  math2: string;
  english1: string;
  biology: string;
  politics: string;
}

export interface MilestoneWeekItem {
  weekNumber: number;
  phaseId: MilestonePhaseId;
  phaseLabel: string;
  startDate: string;
  endDate: string;
  shortRange: string;
  focusTitle: string;
  targetWeeklyMinutes: number;
  targetCumulativeNodes: number;
  actualFocusMinutes: number;
  activeDays: number;
  tasksDone: number;
  quizzesDone: number;
  completionPct: number;
  status: WeekPaceStatus;
  isCurrent: boolean;
  isPast: boolean;
  subjectTasks: WeeklySubjectMilestones;
  deviationAdvice: string;
}

export interface MilestoneCalendarSummary {
  examDate: string;
  planStartDate: string;
  totalDays: number;
  totalWeeks: number;
  daysRemaining: number;
  currentWeekNumber: number;
  currentPhase: MilestonePhaseMeta;
  currentWeek: MilestoneWeekItem;
  weeks: MilestoneWeekItem[];
  isZeroStart: boolean;
  overallProgressPct: number;
  totalRecordedMinutes: number;
  masteredNodesCount: number;
  totalNodesCount: number;
  avgMastery: number;
  paceCounts: {
    ahead: number;
    on_track: number;
    behind: number;
  };
}

export const MILESTONE_PHASES: readonly MilestonePhaseMeta[] = [
  {
    id: 'foundation',
    label: '基础夯实',
    shortLabel: '基础',
    weekStart: 1,
    weekEnd: 18,
    weekRangeLabel: 'W1–W18',
    goalSummary: '数二高数线代地毯打基 + 英一词句筑底 + 南大生物建架 + 政治轻框架',
  },
  {
    id: 'reinforcement',
    label: '强化突破',
    shortLabel: '强化',
    weekStart: 19,
    weekEnd: 34,
    weekRangeLabel: 'W19–W34',
    goalSummary: '数二 125 母题提速 + 英一外刊精读 + 南大生化分子细胞深攻 + 政治 150 陷阱多选',
  },
  {
    id: 'past_papers',
    label: '真题刷透',
    shortLabel: '真题',
    weekStart: 35,
    weekEnd: 45,
    weekRangeLabel: 'W35–W45',
    goalSummary: '数二近 15 年真题复盘 + 英一真题作文定型 + 南大真题与 20 套实验设计全案',
  },
  {
    id: 'sprint',
    label: '冲刺押题',
    shortLabel: '冲刺',
    weekStart: 46,
    weekEnd: 51,
    weekRangeLabel: 'W46–W51',
    goalSummary: '四科 3 小时全真模考 + A4 错题小册清零 + 政治 5 大分析框架与时政背诵',
  },
];

const DEFAULT_EXAM_DATE = '2027-12-18';
const TOTAL_WEEKS = 51;
const TOTAL_PLAN_DAYS = TOTAL_WEEKS * 7; // 357 days

function parseDateKeySafe(raw: string | undefined, fallback: string): Date {
  const candidate = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())
    ? raw.trim()
    : fallback;
  const [y, m, d] = candidate.split('-').map((n) => Number(n));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) {
    const [fy, fm, fd] = fallback.split('-').map((n) => Number(n));
    return new Date(fy, (fm || 1) - 1, fd || 1);
  }
  return dt;
}

function addDays(base: Date, deltaDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
}

function formatShortMD(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getPhaseForWeek(weekNumber: number): MilestonePhaseMeta {
  for (const phase of MILESTONE_PHASES) {
    if (weekNumber >= phase.weekStart && weekNumber <= phase.weekEnd) {
      return phase;
    }
  }
  return MILESTONE_PHASES[MILESTONE_PHASES.length - 1];
}

// Structured 4-subject milestone blueprints across all 51 weeks
const MATH2_FOUNDATION_TOPICS = [
  '函数极限与等价无穷小基础运算',
  '数列极限、夹逼准则与连续间断点',
  '导数定义、复合/隐函数/参数求导',
  '微分中值定理（罗尔/拉格朗日/柯西）',
  '泰勒展开、单调性与极值凹凸拐点',
  '不定积分换元法与分部积分基本功',
  '定积分概念、对称性与变限积分求导',
  '反常积分敛散性与定积分几何物理应用',
  '一阶与二阶常系数微分方程通解求法',
  '高数一元微积分阶段复盘与错题清零',
  '多元函数偏导数、全微分与链式法则',
  '多元函数极值与拉格朗日乘数法',
  '二重积分直角坐标交换积分次序',
  '二重积分极坐标与对称性奇偶简化',
  '行列式按行展开与矩阵初等变换求逆',
  '矩阵的秩、向量组线性相关性判别',
  '线性方程组齐次/非齐次通解结构',
  '特征值特征向量、相似对角化与二次型奠基',
];

const ENG1_FOUNDATION_TOPICS = [
  '高频核心词 List 1–2 + 简单句主干识别',
  '高频核心词 List 3–4 + 名词性从句拆解',
  '高频核心词 List 5–6 + 定语从句长句翻译',
  '高频核心词 List 7–8 + 状语从句与倒装强调',
  '高频核心词 List 9–10 + 非谓语动词精析',
  '核心高频词 L1–10 复盘 + 熟词僻义专项',
  '进阶词 List 11–12 + 外刊细节题定位训练',
  '进阶词 List 13–14 + 句间逻辑与指代还原',
  '进阶词 List 15–16 + 主旨题与段落中心句',
  '进阶词 List 17–18 + 推理判断与作者态度词',
  '进阶词 List 19–20 + 阅读同义替换归纳',
  '外刊长难句 16 句精翻与语法盲区补漏',
  '冲刺词 List 21–22 + 新题型七选五衔接',
  '冲刺词 List 23–24 + 新题型排序题逻辑链',
  '冲刺词 List 25–26 + 英译汉拆分与重组初练',
  '冲刺词 List 27–28 + 小作文书信通知格式',
  '冲刺词 List 29–30 + 图画作文审题立意入门',
  '1,200 高频词 FSRS 一轮闭环 + 基础模底',
];

const BIO_FOUNDATION_TOPICS = [
  '蛋白质氨基酸理化性质与一至四级结构',
  'Anfinsen 实验、折叠与分子伴侣框架',
  '米氏酶动力学、双倒数图与三大可逆抑制',
  '糖酵解、TCA 循环与磷酸戊糖途径脉络',
  '糖异生调控与线粒体呼吸链氧化磷酸化',
  '脂肪酸 β-氧化、从头合成与尿素循环',
  '生化核心代谢网络联动图谱（代谢沙盘初探）',
  'DNA 半保留复制、聚合酶分工与端粒酶',
  'BER / NER / MMR / HR / NHEJ 五大修复',
  '原核 lac/trp 操纵子与正负协同调控',
  '真核转录起始、表观修饰与前体剪接',
  '核糖体翻译机制、SRP 分选与泛素降解',
  'GPCR / RTK-MAPK / PI3K-Akt 细胞信号通路',
  '细胞周期 CDK-Cyclin 检验点与凋亡级联',
  'PCR / qPCR / Western Blot 基础实验原理',
  'CRISPR-Cas9 / Co-IP / ChIP / RNA-seq 入门',
  '南大生物 45 核心名词解释卡片一轮梳理',
  '生化·分子·细胞·实验十专题知识树总复盘',
];

const POLITICS_FOUNDATION_TOPICS = [
  '马原唯物论核心范畴轻量通读（每日 15m）',
  '马原对立统一规律与辩证思维框架建立',
  '马原认识论：实践与真理主轴理解',
  '马原唯物史观社会基本矛盾逻辑梳理',
  '政经劳动二重性与剩余价值基础概念',
  '政经不变/可变资本与危机原理初识',
  '毛中特新民主主义革命主线概览',
  '新思想“两个结合”与“六个必须坚持”通览',
  '高质量发展与新质生产力关键词积累',
  '近现代史 1840–1919 近代探索时间轴',
  '近现代史 1921–1949 建党至建国主线',
  '近现代史 1949–1978 改造与探索脉络',
  '改革开放至新时代关键会议坐标建立',
  '思修人生观、理想信念与中国精神通读',
  '思修道德建设与习近平法治思想主线',
  '基础阶段政治轻量复盘（保持低时间占比）',
  '关注年度科教/生态/生命科学热点建立语感',
  '政治基础知识树验收，为暑期刷多选铺路',
];

function buildWeekPlanContent(weekNumber: number, phase: MilestonePhaseMeta): {
  focusTitle: string;
  subjectTasks: WeeklySubjectMilestones;
} {
  if (phase.id === 'foundation') {
    const idx = Math.max(0, Math.min(17, weekNumber - 1));
    return {
      focusTitle: `基础第 ${weekNumber} 周 · ${MATH2_FOUNDATION_TOPICS[idx].slice(0, 12)}`,
      subjectTasks: {
        math2: `完成「${MATH2_FOUNDATION_TOPICS[idx]}」，手算配套例题并整理易错步骤`,
        english1: `推进「${ENG1_FOUNDATION_TOPICS[idx]}」，坚持 FSRS 每日到期闪卡清零`,
        biology: `精读「${BIO_FOUNDATION_TOPICS[idx]}」，在知识树补充个人批注与公式`,
        politics: `${POLITICS_FOUNDATION_TOPICS[idx]}（控制预算占比，主力留给数二英一）`,
      },
    };
  }

  if (phase.id === 'reinforcement') {
    const offset = weekNumber - 19; // 0..15
    const mathThemes = [
      '极限计算一题多解母题（泰勒/洛必达/定积分定义）',
      '中值定理构造辅助函数与零点证明专题',
      '一元积分技巧大全与点火公式/区间再现',
      '微分方程综合与几何物理应用母题突破',
      '多元复合函数求导与无条件/条件极值提速',
      '二重积分对称性、极坐标与换序综合演练',
      '高数压轴综合题与演草纸步骤分规范训练',
      '行列式、矩阵秩不等式与初等矩阵综合题',
      '向量组线性表示、等价与方程组公共解专题',
      '相似对角化、实对称矩阵正交化与二次型母题',
      '数二 125 母题错题一轮复盘与命题陷阱清零',
      '高数计算速度限时特训（选填 45 分钟通关）',
      '线代两道大题标准模板与跨章综合推导',
      '数二高频失分点（反常积分/拐点/矩阵分解）专攻',
      '数二强化全章查漏补缺与公式闪卡强化',
      '强化阶段数二综合摸底测验（目标 110+）',
    ];
    const engThemes = [
      '外刊精读 2 篇（细节定位 + 干扰项特征拆解）',
      '外刊精读 2 篇（推理判断与隐含态度精析）',
      '外刊精读 2 篇（例证题与词义猜测突破）',
      '外刊精读 2 篇（主旨大意与段落结构梳理）',
      '20 篇外刊高频长难句复盘与熟词僻义巩固',
      '早年真题阅读 Part A 逐句精翻与选项归因',
      '真题阅读二刷：错题原因 DNA 标注与纠偏',
      '新题型（七选五 + 排序 + 小标题）集中提分',
      '英译汉 5 大高分句型拆分重组专项精练',
      '完形填空高频逻辑衔接词与固定搭配汇总',
      '应用文小作文 8 类场景高分骨架背诵默写',
      '图画大作文审题、描述与社会热点论据库',
      '真题阅读限时配速（每篇严格 ≤ 18 分钟）',
      '英语一高频词汇 FSRS 临界遗忘专项抢救',
      '翻译与大小作文互译仿写，打磨个人模板',
      '强化阶段英语一全题型限时验收（目标 68+）',
    ];
    const bioThemes = [
      '王镜岩生化：蛋白结构/酶动力学深度计算与闪卡',
      '王镜岩生化：糖脂氨基酸代谢网络交互与限速酶',
      '生物氧化化学渗透假说与线粒体呼吸链抑制实验',
      '朱玉贤分子：DNA 复制/端粒/修复机制深度辨析',
      '朱玉贤分子：原核操纵子突变体分析与真核表观',
      '核糖体翻译保真、信号肽分选与 UPS 泛素降解',
      '翟中和细胞：GPCR/RTK/PI3K 通路与肿瘤突变题',
      '细胞周期 MPF 双稳态开关、SAC 与凋亡大题精炼',
      '南大生物 500 深度术语闪卡分批装入与 FSRS 背诵',
      '分子实验技术：PCR/qPCR/WB/Co-IP/ChIP 对比',
      '前沿组学技术：RNA-seq/ATAC-seq/scRNA-seq/Cryo-EM',
      '南大 5 步实验设计法入门（假说/对照/Rescue 闭环）',
      '南大生物 3D 解剖标本（ATP 合酶/核糖体/GPCR）机制复盘',
      '跨章综合简答与名词解释默写抽查（高密度输出）',
      '生化分子细胞薄弱节点二轮靶向手术练习',
      '强化阶段南大生物学专业课模拟验收（目标 115+）',
    ];
    const polThemes = [
      '马原唯物论与辩证法 18 道易混多选陷阱刷透',
      '马原认识论、唯物史观与政经 17 道陷阱攻克',
      '政经计算公式与不变/可变/固定/流动资本辨析',
      '毛泽东思想与新民主主义革命高频定位词突破',
      '新思想中国式现代化、新质生产力 15 题精刷',
      '新思想经济体制、全过程人民民主与法治 15 题',
      '新思想文化思想、生态文明、总体国家安全观 15 题',
      '史纲 1840–1927 近代探索与建党大革命 12 题',
      '史纲 1927–1949 土地革命、抗战与解放战争 13 题',
      '史纲 1949–新时代三次历史决议与会议轴 10 题',
      '思修人生观、理想信念与道德建设 10 题排雷',
      '思修习近平法治思想、宪法与法治思维 10 题',
      '时政与当代世界经济 15 道易混多选集中过关',
      '政治 150 道多选陷阱库二刷错题归零',
      '整理定位词对照表（根本/首要/核心/基础/主体）',
      '强化阶段政治选择题限时测验（目标选择 38+）',
    ];
    return {
      focusTitle: `强化第 ${offset + 1} 周 · 专题提速与母题陷阱攻克`,
      subjectTasks: {
        math2: mathThemes[offset % mathThemes.length],
        english1: engThemes[offset % engThemes.length],
        biology: bioThemes[offset % bioThemes.length],
        politics: polThemes[offset % polThemes.length],
      },
    };
  }

  if (phase.id === 'past_papers') {
    const offset = weekNumber - 35; // 0..10
    const yearStart = 2013 + offset;
    return {
      focusTitle: `真题第 ${offset + 1} 周 · ${yearStart} 真题套卷精研与实验全案`,
      subjectTasks: {
        math2: `完成 ${yearStart} 年及相近 1–2 套数二真题 3 小时定时演练，逐题标注错因 DNA 并重算错题`,
        english1: `精刷 ${yearStart} 年英语一真题全卷，复盘阅读错题定位句并完成 1 篇大小作文实战润色`,
        biology: `精练 2 套南大生物学压轴实验设计全案（累计推进至 20 套），配合历年真题简答默写`,
        politics: `复盘政治 150 多选陷阱高频错题并刷近 5 年真题选择题，熟悉 5 大分析题审题破题步骤`,
      },
    };
  }

  // Sprint W46–W51 (6 weeks)
  const offset = weekNumber - 46; // 0..5
  const sprintTitles = [
    '四科首轮 3 小时全真模考与 500 分雷达定位',
    '薄弱科 10h 提分 ROI 靶向冲刺与错题清零',
    '政治 5 大分析框架精背 + 押题选择密集刷透',
    '南大生物学 20 套实验设计 + 核心名解全背诵',
    '考前 A4 折叠错题小册导出 + 生物钟完全对齐考场',
    '终极收官稳态：轻题保温、证件核查与从容赴考',
  ];
  const sprintMath = [
    '全真 3 小时模拟卷（08:30–11:30）×2 套，稳固选填正确率与大题步骤分',
    '针对模考失分专题回看数二 125 母题与高数/线代易错陷阱',
    '全真模拟卷 ×2 套，固化考场跳题策略与草稿纸分区排版习惯',
    '近 5 年真题高频错题三刷清零，熟记 56 条核心公式与结论',
    '导出考前 A4 折叠错题小册，每日 30 分钟速算保温保持题感',
    '考前最后轻度保温（每天 10 道基础选填），保证充足睡眠与清晰头脑',
  ];
  const sprintEng = [
    '下午 14:00–17:00 全真模考 ×1 套，检验阅读+新题型+翻译+作文时间分配',
    '定型个人大小作文黄金功能句模板，不同话题限时 45 分钟成文',
    '复盘近 10 年真题阅读错题与干扰项套路，清理 FSRS 到期核心词',
    '全真模拟 ×1 套，打磨英译汉采分表达与卷面书写工整度',
    '背诵精简版大小作文语料与 200 高频熟词僻义，稳守客观题基本盘',
    '考前保持每日 1 篇真题阅读热身语感，默写 1 篇小作文与大作文框架',
  ];
  const sprintBio = [
    '全真 3 小时南大专业课模考，把控名词解释、简答与压轴实验设计字数与配时',
    '重点回炉生化代谢限速酶、分子调控模型与细胞周期信号高频大题',
    '通背南大 20 套实验设计五步范答（假说/正负对照/Rescue/预期结果）',
    '二轮 3 小时模拟卷验收，强化专业英语术语拼写与机制图绘制清晰度',
    '速览 500 生物深度闪卡中的易混机制对比与关键动力学公式',
    '考前只看个人浓缩知识树与核心实验模板，保持从容与学术自信',
  ];
  const sprintPol = [
    '定时完成 2 套政治模拟卷选择题（目标 40+）并复盘时政盲区',
    '对照军火库「5 大分析题万能框架」逐题拆解第 34–38 题审题与采分句',
    '密集背诵马原辩证法/认识论、新思想高质量发展与史纲百年主线核心语料',
    '全真政治 3 小时模考（含主观题完整手写），把控每道分析题 18–20 分钟节奏',
    '考前政治 150 陷阱错题本终极过目 + 熟背 5 大框架一键复制精华骨架',
    '考前一天速览当年核心时政与 5 大分析题首句金句，轻装上阵稳拿高分',
  ];

  return {
    focusTitle: `冲刺第 ${offset + 1} 周 · ${sprintTitles[offset]}`,
    subjectTasks: {
      math2: sprintMath[offset],
      english1: sprintEng[offset],
      biology: sprintBio[offset],
      politics: sprintPol[offset],
    },
  };
}

function buildDeviationAdvice(
  weekNumber: number,
  phase: MilestonePhaseMeta,
  status: WeekPaceStatus,
  actualMinutes: number,
  targetMinutes: number,
  masteredNodes: number,
  targetNodes: number
): string {
  const actualHours = (actualMinutes / 60).toFixed(1);
  const targetHours = (targetMinutes / 60).toFixed(1);
  const nodeGap = Math.max(0, targetNodes - masteredNodes);

  if (status === 'unstarted') {
    return `新档处于零记录初始态（0%）。建议今天先开启 1 节 45 分钟番茄专注并完成 1 个「${phase.label}」核心节点验收，系统将实时开启「超前 / 正常 / 滞后」动态评估。`;
  }
  if (status === 'upcoming') {
    return `第 W${weekNumber} 周属于「${phase.label}」后续规划窗口（预计周投入 ${targetHours}h、累计目标掌握 ${targetNodes} 节点）。保持当前周节奏即可平稳衔接。`;
  }
  if (status === 'ahead') {
    return `第 W${weekNumber} 周进度超前（实学 ${actualHours}h，目标 ${targetHours}h；已掌握 ${masteredNodes}/${targetNodes} 节点）。建议把盈余精力投向数二难题步骤分或南大生物实验设计输出，切忌盲目刷简单题自我感动。`;
  }
  if (status === 'on_track') {
    return `第 W${weekNumber} 周整体处于健康正常区间（实学 ${actualHours}h / 目标 ${targetHours}h，已掌握 ${masteredNodes} 节点）。继续稳守每日预算与 FSRS 间隔复习，周末按时完成综合周测验收即可。`;
  }
  // behind
  const focusDeficitHours = Math.max(0, (targetMinutes - actualMinutes) / 60).toFixed(1);
  const nodeHint =
    nodeGap > 0
      ? `知识节点较阶段目标尚差 ${nodeGap} 个，`
      : '知识节点达标但专注时长偏低，';
  return `第 W${weekNumber} 周进度滞后（周专注缺口约 ${focusDeficitHours}h，${nodeHint}）。建议本周启用「极简开工」模式压缩低效切换，优先保底数二与英一核心任务，周末安排 1 次 90 分钟补课清账。`;
}

export function computeMilestoneCalendarSummary(
  state: StudyAppState,
  todayKeyInput?: string
): MilestoneCalendarSummary {
  const todayKey =
    typeof todayKeyInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayKeyInput)
      ? todayKeyInput
      : formatDateKey(new Date());

  const dynamicExamDate =
    (state as StudyAppState & { examDate?: string }).examDate ||
    state.studentProfile?.examTargetDate ||
    DEFAULT_EXAM_DATE;

  const examDateObj = parseDateKeySafe(dynamicExamDate, DEFAULT_EXAM_DATE);
  const examDate = formatDateKey(examDateObj);
  const planStartObj = addDays(examDateObj, -(TOTAL_PLAN_DAYS - 1));
  const planStartDate = formatDateKey(planStartObj);

  const rawDaysRemaining = daysBetween(todayKey, examDate);
  const daysRemaining = Number.isFinite(rawDaysRemaining)
    ? Math.max(0, rawDaysRemaining)
    : 0;

  const elapsedDaysRaw = daysBetween(planStartDate, todayKey);
  const elapsedDays = Number.isFinite(elapsedDaysRaw) ? elapsedDaysRaw : 0;

  const currentWeekNumber =
    elapsedDays < 0
      ? 1
      : elapsedDays >= TOTAL_PLAN_DAYS
        ? TOTAL_WEEKS
        : Math.floor(elapsedDays / 7) + 1;

  // Aggregate real focus minutes per YYYY-MM-DD across heatmapHistory, dailyStats & optional studyLogs
  const dayFocusMap = new Map<
    string,
    { focusMinutes: number; tasksDone: number; quizzesDone: number }
  >();

  const mergeDay = (
    dateKey: string,
    focusMinutes: number,
    tasksDone = 0,
    quizzesDone = 0
  ) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    const safeMin = Number.isFinite(focusMinutes) ? Math.max(0, focusMinutes) : 0;
    const safeTasks = Number.isFinite(tasksDone) ? Math.max(0, tasksDone) : 0;
    const safeQuiz = Number.isFinite(quizzesDone) ? Math.max(0, quizzesDone) : 0;
    const prev = dayFocusMap.get(dateKey);
    if (!prev) {
      dayFocusMap.set(dateKey, {
        focusMinutes: safeMin,
        tasksDone: safeTasks,
        quizzesDone: safeQuiz,
      });
    } else {
      dayFocusMap.set(dateKey, {
        focusMinutes: Math.max(prev.focusMinutes, safeMin),
        tasksDone: Math.max(prev.tasksDone, safeTasks),
        quizzesDone: Math.max(prev.quizzesDone, safeQuiz),
      });
    }
  };

  if (state.heatmapHistory && typeof state.heatmapHistory === 'object') {
    for (const [dateKey, entry] of Object.entries(state.heatmapHistory)) {
      if (!entry) continue;
      mergeDay(
        dateKey,
        entry.focusMinutes || 0,
        entry.tasksDone || 0,
        entry.quizzesDone || 0
      );
    }
  }

  if (Array.isArray(state.dailyStats)) {
    for (const stat of state.dailyStats) {
      if (!stat?.date) continue;
      mergeDay(stat.date, stat.focusMinutes || 0, stat.tasksCompleted || 0, 0);
    }
  }

  const optionalLogs = (
    state as StudyAppState & {
      studyLogs?: Array<{
        date?: string;
        createdAt?: string;
        minutes?: number;
        durationMinutes?: number;
      }>;
    }
  ).studyLogs;
  if (Array.isArray(optionalLogs)) {
    const logSums = new Map<string, number>();
    for (const log of optionalLogs) {
      const dateStr =
        typeof log?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(log.date)
          ? log.date
          : typeof log?.createdAt === 'string' && log.createdAt.length >= 10
            ? log.createdAt.slice(0, 10)
            : '';
      if (!dateStr) continue;
      const mins = Number(log.durationMinutes ?? log.minutes ?? 0);
      if (Number.isFinite(mins) && mins > 0) {
        logSums.set(dateStr, (logSums.get(dateStr) || 0) + mins);
      }
    }
    for (const [dKey, mins] of logSums.entries()) {
      mergeDay(dKey, mins, 0, 0);
    }
  }

  let totalRecordedMinutes = 0;
  for (const val of dayFocusMap.values()) {
    totalRecordedMinutes += val.focusMinutes;
  }

  const nodes = Array.isArray(state.nodes) ? state.nodes : [];
  const totalNodesCount = nodes.length;
  const masteredNodesCount = nodes.filter((n) => (n.mastery || 0) >= 75).length;
  const avgMastery =
    totalNodesCount > 0
      ? Math.round(
          nodes.reduce((sum, n) => sum + (Number.isFinite(n.mastery) ? n.mastery : 0), 0) /
            totalNodesCount
        )
      : 0;

  const isZeroStart =
    totalRecordedMinutes <= 0 && masteredNodesCount === 0 && avgMastery === 0;

  const dailyBudget = Math.max(
    60,
    Math.min(720, Math.round(state.supervision?.dailyBudgetMinutes || 240))
  );
  // Weekly target = 6 core study days (1 flexible rest/review day)
  const baseWeeklyTargetMinutes = dailyBudget * 6;

  const weeks: MilestoneWeekItem[] = [];
  const paceCounts = { ahead: 0, on_track: 0, behind: 0 };

  for (let w = 1; w <= TOTAL_WEEKS; w += 1) {
    const phase = getPhaseForWeek(w);
    const wStartObj = addDays(planStartObj, (w - 1) * 7);
    const wEndObj = addDays(planStartObj, w * 7 - 1);
    const startDate = formatDateKey(wStartObj);
    const endDate = formatDateKey(wEndObj);

    let actualFocusMinutes = 0;
    let activeDays = 0;
    let tasksDone = 0;
    let quizzesDone = 0;
    for (let d = 0; d < 7; d += 1) {
      const dk = formatDateKey(addDays(wStartObj, d));
      const rec = dayFocusMap.get(dk);
      if (rec) {
        actualFocusMinutes += rec.focusMinutes;
        tasksDone += rec.tasksDone;
        quizzesDone += rec.quizzesDone;
        if (rec.focusMinutes > 0 || rec.tasksDone > 0) {
          activeDays += 1;
        }
      }
    }

    const targetWeeklyMinutes = baseWeeklyTargetMinutes;
    // Target cumulative mastered nodes rises smoothly from W1 to W34 (100% of nodes by end of reinforcement)
    const targetCumulativeNodes =
      totalNodesCount > 0
        ? w >= 34
          ? totalNodesCount
          : Math.max(1, Math.min(totalNodesCount, Math.round((w / 34) * totalNodesCount)))
        : 0;

    const isCurrent = w === currentWeekNumber;
    const isPast = w < currentWeekNumber;

    let status: WeekPaceStatus = 'upcoming';
    let completionPct = 0;

    if (isZeroStart) {
      status = isCurrent || isPast ? 'unstarted' : 'upcoming';
      completionPct = 0;
    } else if (isCurrent) {
      const dayInWeek = Math.max(
        1,
        Math.min(7, elapsedDays < 0 ? 1 : elapsedDays - (w - 1) * 7 + 1)
      );
      const expectedSoFar = Math.max(1, Math.round((targetWeeklyMinutes / 7) * dayInWeek));
      const focusRatio = actualFocusMinutes / expectedSoFar;
      const nodeRatio =
        targetCumulativeNodes > 0 ? masteredNodesCount / targetCumulativeNodes : 1;
      const blendedRatio = 0.6 * focusRatio + 0.4 * Math.min(1.35, nodeRatio);
      const safeBlended = Number.isFinite(blendedRatio) ? Math.max(0, blendedRatio) : 0;

      completionPct = Math.min(150, Math.round(safeBlended * 100));
      if (safeBlended >= 1.1) {
        status = 'ahead';
      } else if (safeBlended >= 0.78) {
        status = 'on_track';
      } else {
        status = 'behind';
      }
      paceCounts[status] += 1;
    } else if (isPast) {
      const ratio = targetWeeklyMinutes > 0 ? actualFocusMinutes / targetWeeklyMinutes : 0;
      const safeRatio = Number.isFinite(ratio) ? Math.max(0, ratio) : 0;
      completionPct = Math.min(150, Math.round(safeRatio * 100));
      if (safeRatio >= 1.1) {
        status = 'ahead';
      } else if (safeRatio >= 0.78) {
        status = 'on_track';
      } else {
        status = 'behind';
      }
      paceCounts[status] += 1;
    } else {
      status = 'upcoming';
      completionPct = 0;
    }

    const { focusTitle, subjectTasks } = buildWeekPlanContent(w, phase);
    const deviationAdvice = buildDeviationAdvice(
      w,
      phase,
      status,
      actualFocusMinutes,
      targetWeeklyMinutes,
      masteredNodesCount,
      targetCumulativeNodes
    );

    weeks.push({
      weekNumber: w,
      phaseId: phase.id,
      phaseLabel: phase.label,
      startDate,
      endDate,
      shortRange: `${formatShortMD(startDate)}–${formatShortMD(endDate)}`,
      focusTitle,
      targetWeeklyMinutes,
      targetCumulativeNodes,
      actualFocusMinutes,
      activeDays,
      tasksDone,
      quizzesDone,
      completionPct,
      status,
      isCurrent,
      isPast,
      subjectTasks,
      deviationAdvice,
    });
  }

  const currentWeek =
    weeks.find((w) => w.weekNumber === currentWeekNumber) ?? weeks[0];
  const currentPhase = getPhaseForWeek(currentWeekNumber);

  // Overall progress: strictly 0% for zero-start; real attainment blended from node mastery + on-track/ahead weeks
  const overallProgressPct = isZeroStart
    ? 0
    : Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((totalNodesCount > 0 ? masteredNodesCount / totalNodesCount : 0) * 0.65 +
              ((paceCounts.ahead + paceCounts.on_track) / TOTAL_WEEKS) * 0.35) *
              100
          )
        )
      );

  return {
    examDate,
    planStartDate,
    totalDays: TOTAL_PLAN_DAYS,
    totalWeeks: TOTAL_WEEKS,
    daysRemaining,
    currentWeekNumber,
    currentPhase,
    currentWeek,
    weeks,
    isZeroStart,
    overallProgressPct: Number.isFinite(overallProgressPct) ? overallProgressPct : 0,
    totalRecordedMinutes,
    masteredNodesCount,
    totalNodesCount,
    avgMastery,
    paceCounts,
  };
}

export function getPaceBadgeMeta(status: WeekPaceStatus): {
  label: string;
  chipClass: string;
  dotColor: string;
} {
  switch (status) {
    case 'ahead':
      return {
        label: '超前',
        chipClass: 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]',
        dotColor: '#1B7F5C',
      };
    case 'on_track':
      return {
        label: '正常',
        chipClass: 'border-[#CFE0D6] bg-[#EFF4F0] text-[#2F6A56]',
        dotColor: '#2EA87B',
      };
    case 'behind':
      return {
        label: '滞后',
        chipClass: 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]',
        dotColor: '#B4690E',
      };
    case 'unstarted':
      return {
        label: '待启程',
        chipClass: 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]',
        dotColor: '#7C8F87',
      };
    case 'upcoming':
    default:
      return {
        label: '规划中',
        chipClass: 'border-[#DCE5DF] bg-[#FAFDFB] text-[#7C8F87]',
        dotColor: '#9BAEA6',
      };
  }
}

export interface MilestoneCalendarCardProps {
  onNavigate?: (route: ActiveRoute) => void;
}

export const MilestoneCalendarCard: React.FC<MilestoneCalendarCardProps> = ({
  onNavigate,
}) => {
  const { state, todayKey, theme, setActiveRoute } = useStudyStore();
  const isDark = theme === 'dark';

  const summary = useMemo(
    () => computeMilestoneCalendarSummary(state, todayKey),
    [state, todayKey]
  );

  const [phaseFilter, setPhaseFilter] = useState<'all' | MilestonePhaseId>('all');
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(
    () => summary.currentWeekNumber
  );

  const visibleWeeks = useMemo(
    () =>
      phaseFilter === 'all'
        ? summary.weeks
        : summary.weeks.filter((w) => w.phaseId === phaseFilter),
    [summary.weeks, phaseFilter]
  );

  const activeWeek = useMemo(() => {
    const exact = summary.weeks.find((w) => w.weekNumber === selectedWeekNum);
    if (exact && (phaseFilter === 'all' || exact.phaseId === phaseFilter)) {
      return exact;
    }
    return visibleWeeks[0] ?? summary.currentWeek;
  }, [summary.weeks, summary.currentWeek, selectedWeekNum, phaseFilter, visibleWeeks]);

  const navigateTo = (route: ActiveRoute) => {
    if (onNavigate) {
      onNavigate(route);
    } else {
      setActiveRoute(route);
    }
  };

  const currentPaceMeta = getPaceBadgeMeta(summary.currentWeek.status);
  const selectedPaceMeta = getPaceBadgeMeta(activeWeek.status);

  const getTileStyle = (week: MilestoneWeekItem, isSelected: boolean): React.CSSProperties => {
    if (week.status === 'ahead') {
      return {
        backgroundColor: isDark ? 'rgba(46, 168, 123, 0.28)' : '#D5EFE3',
        borderColor: isSelected
          ? isDark
            ? '#5AD4A4'
            : '#1B7F5C'
          : isDark
            ? 'rgba(46, 168, 123, 0.55)'
            : '#8BC9AE',
      };
    }
    if (week.status === 'on_track') {
      return {
        backgroundColor: isDark ? 'rgba(46, 168, 123, 0.16)' : '#E7F4EE',
        borderColor: isSelected
          ? isDark
            ? '#5AD4A4'
            : '#1B7F5C'
          : isDark
            ? 'rgba(46, 168, 123, 0.36)'
            : '#B9DEC9',
      };
    }
    if (week.status === 'behind') {
      return {
        backgroundColor: isDark ? 'rgba(226, 161, 59, 0.18)' : '#FEF6E7',
        borderColor: isSelected
          ? isDark
            ? '#F0B759'
            : '#B4690E'
          : isDark
            ? 'rgba(226, 161, 59, 0.45)'
            : '#F2D6A2',
      };
    }
    if (week.status === 'unstarted') {
      return {
        backgroundColor: isDark ? '#1B2B24' : '#EFF4F0',
        borderColor: isSelected
          ? isDark
            ? '#2EA87B'
            : '#1B7F5C'
          : isDark
            ? '#2E463C'
            : '#C6D4CB',
      };
    }
    // upcoming
    return {
      backgroundColor: isDark ? '#14201B' : '#FAFDFB',
      borderColor: isSelected
        ? isDark
          ? '#2EA87B'
          : '#1B7F5C'
        : isDark
          ? '#22362D'
          : '#DCE5DF',
    };
  };

  return (
    <section
      data-testid="milestone-calendar-card"
      aria-label="357 天 51 周备考里程碑周历"
      className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 shadow-[var(--qh-shadow-card)] space-y-4 min-w-0"
    >
      {/* 1. Header Strip */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-[var(--qh-ink)]">
              <Flag size={18} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
              <span>357 天 · 51 周备考里程碑周历</span>
            </h2>
            <span
              data-testid="milestone-current-week-badge"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${currentPaceMeta.chipClass}`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: currentPaceMeta.dotColor }}
              />
              <span className="font-mono-num">
                当前 W{summary.currentWeekNumber}/51 · {summary.currentPhase.label} ·{' '}
                {currentPaceMeta.label}
              </span>
            </span>
          </div>
          <p className="text-xs text-[var(--qh-ink-secondary)] leading-relaxed font-mono-num">
            周期：{summary.planStartDate} 至 初试 {summary.examDate}（距初试{' '}
            {summary.daysRemaining} 天）· 总里程碑达成 {summary.overallProgressPct}%
          </p>
        </div>

        {/* Pace Legend */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--qh-ink-secondary)] shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[#15694B] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1B7F5C]" />
            <span>超前 {summary.paceCounts.ahead}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#CFE0D6] bg-[#EFF4F0] px-2 py-0.5 text-[#2F6A56] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2EA87B]" />
            <span>正常 {summary.paceCounts.on_track}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[#B4690E] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-[#B4690E]" />
            <span>滞后 {summary.paceCounts.behind}</span>
          </span>
        </div>
      </div>

      {/* 2. Honest Zero-Start Guidance Banner (Formal Fresh Profile) */}
      {summary.isZeroStart && (
        <div
          data-testid="milestone-zero-start-banner"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-[12px] border border-dashed border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkle
              size={17}
              weight="duotone"
              className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--qh-accent-ink)]">
                正式零记录新档 · 里程碑进度 0%（待启程）
              </div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                当前尚未记录真实专注时长与知识掌握节点，周历严格保持 0% 零虚构。完成第 1 节专注并验收知识节点后，将自动评估每周「超前 / 正常 / 滞后」节奏。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] px-3.5 py-2 text-xs font-semibold text-white transition active:scale-[0.98] qh-focus-ring"
          >
            <Play size={13} weight="fill" />
            <span>开启首个番茄专注</span>
          </button>
        </div>
      )}

      {/* 3. 4-Phase Segmented Timeline Progress + Phase Filter Pills */}
      <div className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--qh-ink)]">
            四阶段推进总览（按阶段筛选查看）
          </span>
          <span className="font-mono-num text-[11.5px] text-[var(--qh-ink-secondary)]">
            已掌握 {summary.masteredNodesCount} / {summary.totalNodesCount} 节点 · 累计专注{' '}
            {(summary.totalRecordedMinutes / 60).toFixed(1)}h · 达成 {summary.overallProgressPct}%
          </span>
        </div>

        {/* 4-Phase Filter Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            data-testid="milestone-filter-all"
            onClick={() => setPhaseFilter('all')}
            className={`rounded-[10px] border px-2.5 py-2 text-left transition qh-focus-ring ${
              phaseFilter === 'all'
                ? 'border-[var(--qh-accent)] bg-[var(--qh-surface)] ring-1 ring-[var(--qh-accent)]/25'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface)]/70 hover:border-[var(--qh-accent-border)]'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[11.5px] font-semibold text-[var(--qh-ink)]">
              <span>全部周期</span>
              <span className="font-mono-num text-[10.5px] text-[var(--qh-accent-ink)]">
                51周
              </span>
            </div>
            <div className="mt-0.5 text-[10.5px] text-[var(--qh-ink-muted)] truncate">
              357 天全链路全景
            </div>
          </button>

          {MILESTONE_PHASES.map((phase) => {
            const isSelectedPhase = phaseFilter === phase.id;
            const isCurrentPhase = summary.currentPhase.id === phase.id;
            const phaseWeekCount = phase.weekEnd - phase.weekStart + 1;
            const elapsedInPhase =
              summary.currentWeekNumber < phase.weekStart
                ? 0
                : summary.currentWeekNumber > phase.weekEnd
                  ? phaseWeekCount
                  : summary.isZeroStart
                    ? 0
                    : summary.currentWeekNumber - phase.weekStart + 1;
            const phasePct =
              phaseWeekCount > 0 ? Math.round((elapsedInPhase / phaseWeekCount) * 100) : 0;

            return (
              <button
                key={phase.id}
                type="button"
                data-testid={`milestone-filter-${phase.id}`}
                onClick={() => {
                  setPhaseFilter(phase.id);
                  if (
                    selectedWeekNum < phase.weekStart ||
                    selectedWeekNum > phase.weekEnd
                  ) {
                    setSelectedWeekNum(
                      isCurrentPhase ? summary.currentWeekNumber : phase.weekStart
                    );
                  }
                }}
                className={`rounded-[10px] border px-2.5 py-2 text-left transition qh-focus-ring ${
                  isSelectedPhase
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-surface)] ring-1 ring-[var(--qh-accent)]/25'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)]/70 hover:border-[var(--qh-accent-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11.5px] font-semibold text-[var(--qh-ink)]">
                  <span className="truncate">{phase.label}</span>
                  <span className="font-mono-num text-[10.5px] text-[var(--qh-ink-muted)] shrink-0">
                    {phase.weekRangeLabel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${phasePct}%`,
                      backgroundColor: isCurrentPhase ? '#1B7F5C' : '#3A9A78',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. 51-Week Visual Grid (6 cols @390px -> 9 @sm -> 13 @lg -> 17x3 @xl) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--qh-ink-muted)]">
          <span>
            点击任意周次查看该周「数二 · 英一 · 南大生物 · 政治」四科核心里程碑与偏差建议
          </span>
          <button
            type="button"
            onClick={() => {
              setPhaseFilter('all');
              setSelectedWeekNum(summary.currentWeekNumber);
            }}
            className="inline-flex items-center gap-1 font-medium text-[var(--qh-accent-ink)] hover:underline whitespace-nowrap"
          >
            <Compass size={13} weight="duotone" />
            <span>定位当前周 (W{summary.currentWeekNumber})</span>
          </button>
        </div>

        <div
          data-testid="milestone-weeks-grid"
          className="grid grid-cols-6 sm:grid-cols-9 lg:grid-cols-13 xl:grid-cols-[repeat(17,minmax(0,1fr))] gap-1.5"
        >
          {visibleWeeks.map((week) => {
            const isSelected = activeWeek.weekNumber === week.weekNumber;
            const paceMeta = getPaceBadgeMeta(week.status);
            return (
              <button
                key={week.weekNumber}
                type="button"
                data-testid={`milestone-week-cell-${week.weekNumber}`}
                onClick={() => setSelectedWeekNum(week.weekNumber)}
                title={`W${week.weekNumber}（${week.shortRange} · ${week.phaseLabel} · ${paceMeta.label}）`}
                style={getTileStyle(week, isSelected)}
                className={`relative flex flex-col items-center justify-between rounded-[9px] border px-1 py-1.5 text-center transition hover:brightness-[0.98] qh-focus-ring min-w-0 ${
                  isSelected
                    ? 'ring-2 ring-[var(--qh-accent)]/35 shadow-xs'
                    : ''
                }`}
              >
                <div className="flex items-center justify-center gap-1 w-full">
                  <span
                    className={`font-mono-num text-[11px] font-semibold leading-none ${
                      week.isCurrent
                        ? 'text-[var(--qh-accent-ink)]'
                        : 'text-[var(--qh-ink)]'
                    }`}
                  >
                    W{String(week.weekNumber).padStart(2, '0')}
                  </span>
                  {week.isCurrent && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[var(--qh-accent)] shrink-0"
                      aria-label="当前周"
                    />
                  )}
                </div>
                <span className="mt-1 font-mono-num text-[9.5px] leading-none text-[var(--qh-ink-muted)] truncate max-w-full">
                  {week.status === 'upcoming'
                    ? week.phaseLabel.slice(0, 2)
                    : week.status === 'unstarted'
                      ? '0%'
                      : `${Math.min(999, week.completionPct)}%`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Selected Week Detailed Milestone & Deviation Inspector */}
      <div
        data-testid="milestone-week-inspector"
        className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                第 W{activeWeek.weekNumber} 周 · {activeWeek.phaseLabel}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${selectedPaceMeta.chipClass}`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: selectedPaceMeta.dotColor }}
                />
                <span>{selectedPaceMeta.label}</span>
              </span>
              {activeWeek.isCurrent && (
                <span className="rounded-full bg-[#1B7F5C] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  本周进行中
                </span>
              )}
            </div>
            <h3 className="text-[14.5px] font-semibold text-[var(--qh-ink)] leading-snug">
              {activeWeek.focusTitle}
            </h3>
            <p className="font-mono-num text-[11.5px] text-[var(--qh-ink-muted)]">
              日期范围：{activeWeek.startDate} ~ {activeWeek.endDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono-num shrink-0">
            <span className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[var(--qh-ink)]">
              <Clock size={13} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>
                专注 {(activeWeek.actualFocusMinutes / 60).toFixed(1)}h /{' '}
                {(activeWeek.targetWeeklyMinutes / 60).toFixed(1)}h
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[var(--qh-ink)]">
              <Target size={13} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>
                节点 {summary.masteredNodesCount} / 目标 {activeWeek.targetCumulativeNodes}
              </span>
            </span>
          </div>
        </div>

        {/* 4-Subject Core Weekly Milestones */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {[
            {
              key: 'math2',
              label: '考研数学二',
              color: '#1B7F5C',
              task: activeWeek.subjectTasks.math2,
            },
            {
              key: 'english1',
              label: '考研英语一',
              color: '#2E6F5E',
              task: activeWeek.subjectTasks.english1,
            },
            {
              key: 'biology',
              label: '南大生物学',
              color: '#4F6D56',
              task: activeWeek.subjectTasks.biology,
            },
            {
              key: 'politics',
              label: '考研政治',
              color: '#7A5C38',
              task: activeWeek.subjectTasks.politics,
            },
          ].map((item) => (
            <div
              key={item.key}
              className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 space-y-1 min-w-0"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </div>
              <p className="text-[12px] leading-relaxed text-[var(--qh-ink-secondary)]">
                {item.task}
              </p>
            </div>
          ))}
        </div>

        {/* Deviation Diagnosis & Advice Strip */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-xs leading-relaxed ${
            activeWeek.status === 'behind'
              ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#7A4406]'
              : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {activeWeek.status === 'behind' ? (
              <Warning size={15} weight="fill" className="mt-0.5 shrink-0 text-[#B4690E]" />
            ) : activeWeek.status === 'ahead' ? (
              <TrendUp
                size={15}
                weight="duotone"
                className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
              />
            ) : activeWeek.status === 'on_track' ? (
              <CheckCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
              />
            ) : (
              <Lightbulb
                size={15}
                weight="duotone"
                className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
              />
            )}
            <span className="min-w-0">
              <strong className="font-semibold text-[var(--qh-ink)]">
                偏差建议：
              </strong>
              {activeWeek.deviationAdvice}
            </span>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('curriculum')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] transition hover:brightness-[0.97]"
          >
            <BookOpen size={13} weight="duotone" />
            <span>去课程与知识树</span>
            <ArrowRight size={12} weight="bold" />
          </button>
        </div>
      </div>
    </section>
  );
};

// ============================================================================
// Compact Dashboard Entry Strip (Zero-Overflow on 390px / 1280px / 1440px)
// ============================================================================

export interface MilestoneDashboardStripProps {
  onOpenCalendar: () => void;
}

export const MilestoneDashboardStrip: React.FC<MilestoneDashboardStripProps> = ({
  onOpenCalendar,
}) => {
  const { state, todayKey } = useStudyStore();
  const summary = useMemo(
    () => computeMilestoneCalendarSummary(state, todayKey),
    [state, todayKey]
  );
  const paceMeta = getPaceBadgeMeta(summary.currentWeek.status);

  return (
    <section
      data-testid="dashboard-milestone-strip"
      aria-label="51 周备考里程碑进度入口"
      className="qh-card px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3 min-w-0"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E] whitespace-nowrap">
            <CalendarBlank size={15} weight="duotone" className="text-[#1B7F5C] shrink-0" />
            <span>51 周备考里程碑</span>
          </span>
          <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap">
            W{summary.currentWeekNumber}/51 · {summary.currentPhase.label}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${paceMeta.chipClass}`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: paceMeta.dotColor }}
            />
            <span>{paceMeta.label}</span>
          </span>
        </div>

        {/* Compact Progress Bar */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 max-w-[340px]">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFF4F0] min-w-[72px]">
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
              style={{ width: `${summary.overallProgressPct}%` }}
            />
          </div>
          <span className="font-mono-num text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap shrink-0">
            {summary.overallProgressPct}%
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 shrink-0">
        <span className="font-mono-num text-[11.5px] text-[#52665E] whitespace-nowrap">
          {summary.isZeroStart
            ? `初试 ${summary.examDate} · 待开启首周打卡`
            : `本周 ${(summary.currentWeek.actualFocusMinutes / 60).toFixed(1)}h · 掌握 ${summary.masteredNodesCount}/${summary.totalNodesCount} 节点`}
        </span>
        <button
          type="button"
          data-testid="dashboard-jump-milestone-calendar"
          onClick={onOpenCalendar}
          className="inline-flex items-center gap-1 rounded-[9px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] px-3 py-1.5 text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
        >
          <span>查看学情周历</span>
          <ArrowRight size={13} weight="bold" />
        </button>
      </div>
    </section>
  );
};
