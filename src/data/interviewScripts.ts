import type { InterviewTrackId } from '../types';

export interface InterviewAbstractTerm {
  term: string;
  phonetic: string;
  zh: string;
  note: string;
}

export interface InterviewAbstractSample {
  id: string;
  journal: 'Nature' | 'Cell';
  tagLabel: string;
  title: string;
  subtitleZh: string;
  englishText: string;
  keyTerms: InterviewAbstractTerm[];
  readingFocusCues: string[];
  mechanismFollowUps: string[];
  promptContext: string;
}

export interface InterviewQuickStarter {
  label: string;
  text: string;
}

export interface InterviewScriptTrack {
  id: InterviewTrackId;
  title: string;
  shortTitle: string;
  subtitle: string;
  badgeLabel: string;
  language: 'en-US' | 'zh-CN';
  ttsLang: 'en-US' | 'zh-CN';
  recommendedMinutes: number;
  targetRounds: number;
  panelRoleTitle: string;
  openingGreeting: string;
  openingCues: Array<{ label: string; detail: string }>;
  followUpPool: string[];
  quickStarters: InterviewQuickStarter[];
  promptContext: string;
  abstractSamples?: InterviewAbstractSample[];
}

export const NATURE_CELL_ABSTRACT_SAMPLES: InterviewAbstractSample[] = [
  {
    id: 'crispr_prime_crops',
    journal: 'Nature',
    tagLabel: 'Nature · 作物基因编辑',
    title: 'Chromatin-Accessible Prime Editing in Polyploid Crops',
    subtitleZh: '工程化引导编辑与染色质重塑实现多倍体作物精准抗病等位基因替换',
    englishText:
      'Prime editing enables precise base substitutions and small insertions without generating DNA double-strand breaks, yet its efficiency in major polyploid crops remains constrained by repressive chromatin states and rapid degradation of prime editing guide RNAs. Here, we couple structured 3-prime RNA motifs with a compact chromatin-modulating peptide fused to an engineered reverse transcriptase to enhance target accessibility in hexaploid wheat and rice. Across twelve endogenous agronomic loci, this architecture elevates editing efficiency up to sixfold while keeping unintended insertion-deletion byproducts below one percent. Whole-genome sequencing of edited lines reveals no detectable pegRNA-independent off-target mutations, establishing a generalizable route to install durable blast-resistance alleles in staple cereals.',
    keyTerms: [
      {
        term: 'prime editing (PE)',
        phonetic: '/praɪm ˈedɪtɪŋ/',
        zh: '引导编辑',
        note: '基于 nCas9(H840A) 融合逆转录酶与 pegRNA，不产生 DNA 双链断裂即可写入精确编辑。',
      },
      {
        term: 'double-strand breaks (DSBs)',
        phonetic: '/ˈdʌbəl strænd breɪks/',
        zh: 'DNA 双链断裂',
        note: '传统 Cas9 易触发 NHEJ 修复导致随机 indel 副产物与染色体易位风险。',
      },
      {
        term: 'repressive chromatin states',
        phonetic: '/rɪˈpresɪv ˈkrəʊmətɪn steɪts/',
        zh: '抑制性染色质状态',
        note: '核小体致密排布或 H3K9me3/H3K27me3 修饰会阻碍 Cas9-RT 复合物结合靶位点。',
      },
      {
        term: 'hexaploid wheat',
        phonetic: '/ˈheksəplɔɪd wiːt/',
        zh: '六倍体小麦',
        note: '含 A/B/D 三套亚基因组（$2n=6x=42$），需同步编辑多拷贝同源等位基因才能显现隐性抗性表型。',
      },
      {
        term: 'indel byproducts',
        phonetic: '/ˈɪndel ˈbaɪprɒdʌkts/',
        zh: '插入缺失副产物',
        note: '非预期的小片段插入或缺失，评估精准编辑工具纯度的关键指标。',
      },
    ],
    readingFocusCues: [
      '朗读长句时在 yet / while / establishing 处清晰停顿，准确读出 hexaploid、endogenous、agronomic 重音。',
      '英译汉需精准还原「不产生 DNA 双链断裂」「抑制性染色质」「不依赖于 pegRNA 的脱靶突变」等术语。',
      '机理深挖务必对比传统 Cas9-HDR 与 PE3/epegRNA 在副产物与细胞周期依赖性上的本质差别。',
    ],
    mechanismFollowUps: [
      '请先将摘要中关于 3-prime 稳定 RNA 基序与染色质重塑肽协同增效的那一句准确译成学术中文，并说明两者分别解决了引导编辑中的哪两个瓶颈？',
      '相比传统 CRISPR-Cas9 介导的同源重组（HDR），为什么 Prime Editing 能在几乎不引发双链断裂的情况下把 indel 副产物压低到 1% 以下？细胞内的错配修复（MMR）通路在其中扮演什么角色？',
      '你本科来自西南大学农学背景，如果让你把这套引导编辑体系应用到六倍体小麦的隐性抗病基因改造中，你会如何设计全基因组脱靶检测对照，以排除体细胞无性系变异（somaclonal variation）的干扰？',
    ],
    promptContext:
      'Selected Nature-style abstract: Chromatin-Accessible Prime Editing in Polyploid Crops (epegRNA 3-prime motifs + chromatin-modulating peptide + nCas9-RT in hexaploid wheat and rice, DSB-free precise allele replacement, <1% indels, WGS off-target controls). Evaluate the candidate on academic English-to-Chinese translation precision, molecular mechanism of prime editing vs HDR/MMR, and polyploid crop experimental controls.',
  },
  {
    id: 'mito_cristae_bioenergetics',
    journal: 'Cell',
    tagLabel: 'Cell · 线粒体能量代谢',
    title: 'Dynamic Cristae Junction Remodeling Tunes Bioenergetic Plasticity',
    subtitleZh: 'MICOS-OPA1 复合物重塑线粒体嵴连接调控呼吸链超复合物与氧化磷酸化偶联',
    englishText:
      'Mitochondrial cristae undergo continuous architectural remodeling to match cellular ATP demand, yet how inner-membrane topology quantitatively regulates respiratory coupling remains incompletely defined. Using cryo-electron tomography and live-cell super-resolution imaging, we show that nutrient deprivation triggers rapid oligomerization of OPA1 at cristae junctions in coordination with the MICOS scaffold. Narrowing cristae necks restricts proton lateral diffusion, stabilizes respiratory supercomplexes composed of complexes I, III, and IV, and preserves the transmembrane proton motive force across fluctuating metabolic loads. Disrupting OPA1 assembly collapses cristae curvature, dissociates ATP synthase dimer rows, and sensitizes cells to cytochrome c release and intrinsic apoptosis.',
    keyTerms: [
      {
        term: 'cristae junctions',
        phonetic: '/ˈkrɪstiː ˈdʒʌŋkʃənz/',
        zh: '线粒体嵴连接',
        note: '线粒体内膜向基质折叠形成嵴的狭窄颈部通道，决定质子梯度与细胞色素 c 的区室化。',
      },
      {
        term: 'cryo-electron tomography (cryo-ET)',
        phonetic: '/ˌkraɪəʊ ɪˈlektrɒn təˈmɒɡrəfi/',
        zh: '冷冻电子断层扫描',
        note: '无需结晶即可在原位近原子/纳米分辨率解析细胞器膜超微结构。',
      },
      {
        term: 'respiratory supercomplexes',
        phonetic: '/rɪˈspɪrətəri ˈsuːpəˌkɒmpleksɪz/',
        zh: '呼吸链超复合物（呼吸体）',
        note: '复合体 I、III、IV 组装形成的超分子阵列，缩短电子传递距离并减少 ROS 泄漏。',
      },
      {
        term: 'proton motive force (PMF)',
        phonetic: '/ˈprəʊtɒn ˈməʊtɪv fɔːs/',
        zh: '质子动力势',
        note: '由跨内膜电势差 $\\Delta\\psi$ 与 pH 梯度 $\\Delta\\text{pH}$ 共同构成，驱动 $\\text{F}_0\\text{F}_1$-ATP 合酶合成 ATP。',
      },
      {
        term: 'cytochrome c release',
        phonetic: '/ˈsaɪtəkrəʊm siː rɪˈliːs/',
        zh: '细胞色素 c 释放',
        note: '线粒体外膜透化（MOMP）及嵴重塑后细胞色素 c 进入胞质，激活 Apaf-1/Caspase-9 内源性凋亡级联。',
      },
    ],
    readingFocusCues: [
      '准确读出 cristae（/ˈkrɪstiː/）、oligomerization、tomography、cytochrome 等南大生化高频学术词。',
      '翻译时区分 inner-membrane topology（内膜拓扑结构）与 proton lateral diffusion（质子侧向扩散）。',
      '回答机理问题时将膜结构（嵴曲率/ATP 合酶二聚体排布）与化学渗透假说（$\\Delta\\psi$ 与 $\\Delta\\text{pH}$）打通。',
    ],
    mechanismFollowUps: [
      '请先把第三句和第四句准确口译成中文，并解释为什么“收窄嵴颈部连接”能够限制质子侧向扩散并提高氧化磷酸化偶联效率？',
      '如果我们在离体线粒体实验中分别加入寡霉素（Oligomycin）和解偶联剂 2,4-DNP，跨内膜质子动力势 $\\Delta p$、耗氧速率和 ATP 合成速率会各自出现怎样的分化变化？',
      'OPA1 既参与线粒体内膜融合，又负责稳定嵴连接。你如何设计一组点突变补救（rescue）实验，严格区分是“OPA1 嵴寡聚化功能”而非“整体线粒体融合”保护了细胞免于凋亡？',
    ],
    promptContext:
      'Selected Cell-style abstract: Dynamic Cristae Junction Remodeling Tunes Bioenergetic Plasticity (cryo-ET, OPA1 oligomerization + MICOS scaffold narrowing cristae junctions, stabilizing respiratory supercomplexes I-III-IV, preserving proton motive force, ATP synthase dimer rows, cytochrome c release and intrinsic apoptosis). Probe translation accuracy, chemiosmotic coupling (Oligomycin vs 2,4-DNP), and OPA1 separation-of-function rescue genetics.',
  },
  {
    id: 'phase_separated_condensates',
    journal: 'Nature',
    tagLabel: 'Nature · 相分离与转录调控',
    title: 'Phase-Separated Transcriptional Condensates Govern Enhancer Bursting',
    subtitleZh: '相分离转录凝聚体协同驱动超级增强子转录爆发与 Pol II 延伸切换',
    englishText:
      'Super-enhancers orchestrate cell-identity gene expression programs with remarkable sensitivity, yet the biophysical mechanism concentrating transcriptional machinery at distal regulatory elements has remained elusive. We demonstrate that intrinsically disordered regions within lineage-defining transcription factors and the Mediator subunit MED1 undergo liquid-liquid phase separation to assemble dynamic nuclear condensates at active super-enhancers. These membraneless hubs enrich unphosphorylated RNA Polymerase II and coactivators through multivalent weak interactions, elevating initiation frequency. Subsequent cyclin-dependent kinase-mediated hyperphosphorylation of the Pol II C-terminal domain weakens condensate partitioning and triggers rapid release of the polymerase into productive transcriptional elongation.',
    keyTerms: [
      {
        term: 'super-enhancers',
        phonetic: '/ˈsuːpər ɪnˈhɑːnsəz/',
        zh: '超级增强子',
        note: '基因组上成簇分布的高密度增强子区域，富集主调控转录因子与中介体复合物。',
      },
      {
        term: 'intrinsically disordered regions (IDRs)',
        phonetic: '/ɪnˈtrɪnzɪkli dɪsˈɔːdəd ˈriːdʒənz/',
        zh: '固有无序区',
        note: '缺乏固定三维折叠结构但富含低复杂度序列的蛋白区段，介导多价弱相互作用。',
      },
      {
        term: 'liquid-liquid phase separation (LLPS)',
        phonetic: '/ˈlɪkwɪd ˈlɪkwɪd feɪz ˌsepəˈreɪʃən/',
        zh: '液-液相分离',
        note: '生物大分子在超过饱和浓度 $C_{\\text{sat}}$ 后自发分相形成动态无膜液滴凝聚体。',
      },
      {
        term: 'Pol II C-terminal domain (CTD)',
        phonetic: '/siː ˈtɜːmɪnəl dəˈmeɪn/',
        zh: 'RNA 聚合酶 II C 端结构域',
        note: '由 YSPTSPS 七肽重复序列组成，Ser5/Ser2 磷酸化状态精确决定转录起始向延伸的切换。',
      },
      {
        term: 'multivalent weak interactions',
        phonetic: '/ˌmʌltiˈveɪlənt wiːk ˌɪntərˈækʃənz/',
        zh: '多价弱相互作用',
        note: '包括阳离子-$\\pi$、$\\pi$-$\\pi$ 堆积及静电作用，赋予凝聚体高动态流动性与可逆性。',
      },
    ],
    readingFocusCues: [
      '把握 orchestrate、biophysical、intrinsically disordered、hyperphosphorylation 的重音与流畅连读。',
      '英译汉需把 condensate partitioning（凝聚体分配/滞留）与 productive transcriptional elongation（有效转录延伸）译得地道。',
      '机理深挖聚焦「如何严格证明体内 puncta 是真正相分离（FRAP/融合动力学/浓度阈值）」以及 CTD 磷酸化修饰开关。',
    ],
    mechanismFollowUps: [
      '请先将最后一句关于 CDK 介导 Pol II CTD 高度磷酸化的内容译成流畅的学术中文，并说明 Ser5 与 Ser2 磷酸化在起始和延伸阶段的分工。',
      '近年 Cell/Nature 审稿人对相分离领域的质疑非常严厉：如果显微镜下看到细胞核内有绿色荧光点状聚集（puncta），单靠 1,6-己二醇处理远远不够，你会设计哪些定量实验来严格验证它是生理浓度下的液-液相分离而非过表达假象？',
      '结合热力学饱和浓度阈值 $C_{\\text{sat}}$，分析为什么超级增强子形成相分离凝聚体能显著提高细胞命运决定基因的“开关协同性（cooperativity）”，同时可能带来怎样的转录噪声或致病风险？',
    ],
    promptContext:
      'Selected Nature-style abstract: Phase-Separated Transcriptional Condensates Govern Enhancer Bursting (super-enhancers, IDRs in TFs and MED1 undergoing LLPS, multivalent weak interactions enriching unphosphorylated Pol II, CDK-mediated CTD hyperphosphorylation weakening partitioning to trigger elongation). Probe translation rigor, Pol II CTD Ser5/Ser2 switch, rigorous LLPS validation (endogenous tagging, FRAP, droplet fusion, saturation concentration vs overexpression artifacts).',
  },
];

export const INTERVIEW_SCRIPT_TRACKS: InterviewScriptTrack[] = [
  {
    id: 'en_intro',
    title: '3 分钟英文自我介绍与科研经历连环追问',
    shortTitle: '英文自述与科研追问',
    subtitle: 'NJU Life Sciences English Panel · 西大农学背景切入分子生物学的英文逻辑检验',
    badgeLabel: 'EN · 英文面',
    language: 'en-US',
    ttsLang: 'en-US',
    recommendedMinutes: 8,
    targetRounds: 4,
    panelRoleTitle: '南京大学生命科学学院 · 复试英文主考官',
    openingGreeting:
      'Good afternoon. Welcome to the School of Life Sciences at Nanjing University. I have reviewed your academic background in Agronomy at Southwest University. Please take two to three minutes to introduce yourself in English, walk us through one undergraduate research or laboratory project you are proud of, and explain why you want to pivot into mechanistic biology here at NJU.',
    openingCues: [
      {
        label: 'Academic Pivot',
        detail:
          'Frame Southwest University Agronomy as a quantitative foundation in genetics, plant physiology, and biostatistics—not a detour—driving your ambition for molecular resolution at NJU.',
      },
      {
        label: 'Project STAR Structure',
        detail:
          'State the biological question, your independent experimental/data role, key positive/negative controls, and one concrete result or lesson learned.',
      },
      {
        label: 'Wet-Lab Readiness',
        detail:
          'Specify exact bench & computational skills (PCR/qRT-PCR, SDS-PAGE, microscopy, R/Python) plus concrete wet-lab prep completed before enrollment.',
      },
      {
        label: 'NJU Research Fit',
        detail:
          'Name 1–2 biological problems NJU Life Sciences excels at (metabolic homeostasis, gene regulation, structural/cell biology) and your 3-year graduate plan.',
      },
    ],
    followUpPool: [
      'You are transitioning from Agronomy at Southwest University into fundamental molecular and cellular biology at NJU. Which wet-lab assays can you already run independently, and what concrete plan do you have to close any technical gap in your first semester?',
      'In the undergraduate experiment you described, what positive and negative controls did you include to rule out batch effects or non-specific assay artifacts?',
      'Suppose your qRT-PCR indicates a 4-fold upregulation of a candidate transcript under stress, yet Western blot shows no detectable increase at the protein level. How would you explain this discrepancy biologically and verify it experimentally?',
      'If one of your three biological replicates diverges sharply from the other two, under what experimental and statistical criteria would you keep, repeat, or exclude that data point?',
      'Looking five years ahead, do you aim to pursue a PhD in fundamental mechanistic biology or bridge molecular discoveries back to agricultural biotechnology? Why is NJU the right platform for that goal?',
    ],
    quickStarters: [
      {
        label: '英文开场框架示例',
        text: 'Good afternoon, professors. I am an undergraduate majoring in Agronomy at Southwest University. While studying crop physiology and stress genetics, I realized that field phenotypes ultimately hinge on conserved molecular pathways—such as transcriptional regulation and mitochondrial bioenergetics. In my junior-year project on drought-responsive signaling in rice seedlings, I designed randomized block controls, ran RNA extraction and qRT-PCR across three biological replicates, and analyzed differential expression in R. That hands-on experience convinced me to pursue mechanistic biology at Nanjing University, where I hope to deepen my wet-lab training in molecular and cellular biology.',
      },
      {
        label: '追问：mRNA 与蛋白不一致',
        text: 'A 4-fold rise in mRNA without higher protein abundance often reflects post-transcriptional or post-translational regulation—such as microRNA-mediated translational repression, accelerated ubiquitin-proteasome degradation, or antibody sensitivity limits. First, I would verify antibody specificity with a positive-control lysate and check loading controls. Next, I would treat cells with MG132 to test proteasomal turnover and perform polysome profiling to distinguish translational blockade from rapid protein degradation.',
      },
    ],
    promptContext:
      'You are a senior professor on the Nanjing University School of Life Sciences (南京大学生命科学学院) graduate admission interview panel conducting the English interview track (en_intro). Respond in natural, rigorous academic English. Probe the candidate (Southwest University Agronomy undergraduate transitioning to NJU Biology) on: (1) wet-lab readiness and concrete transition plan, (2) positive/negative experimental controls, (3) interpreting conflicting mRNA vs protein or anomalous biological replicate data, and (4) genuine motivation and 3–5 year scientific trajectory at NJU. Keep each follow-up sharp, realistic, and concise (2–4 sentences), directly referencing specific claims from the candidate answer.',
  },
  {
    id: 'nature_abstract',
    title: 'Nature / Cell 生物摘要现场朗读、英译汉与机理深挖',
    shortTitle: '顶刊摘要朗读与深挖',
    subtitle: '3 篇可选顶刊风格摘要 · 英文原声范读 + 学术口译 + 分子机理连环拷问',
    badgeLabel: 'EN → ZH · 文献面',
    language: 'zh-CN',
    ttsLang: 'zh-CN',
    recommendedMinutes: 10,
    targetRounds: 3,
    panelRoleTitle: '南京大学生命科学学院 · 文献阅读与专业复试考官',
    openingGreeting:
      '请先看左侧为你抽取的 Nature / Cell 风格生物学摘要（可点击「朗读摘要」跟读或自行朗读一遍）。请你用 1 分钟左右将其核心发现与关键机制准确口译为学术中文，然后说说这篇研究最关键的实验突破点在哪里。',
    openingCues: [
      {
        label: '先抓主干再补修饰',
        detail:
          '英译汉切忌逐词硬译：先提炼「科学痛点（yet...）→ 核心手段（Here, we...）→ 定量结果与意义（reveals / establishing...）」三层逻辑。',
      },
      {
        label: '术语零失真',
        detail:
          '优先对照左侧「核心术语表」，确保双链断裂、质子动力势、液-液相分离、CTD 磷酸化等专有名词译法符合南大教材口径。',
      },
      {
        label: '预判机理追问',
        detail:
          '南大老师一定会顺着摘要往下挖对照设计、经典药理抑制剂（如寡霉素/2,4-DNP）或点突变补救（rescue）实验。',
      },
    ],
    followUpPool: [
      '你的口译大意准确，但有几个关键术语还能更贴近生科院标准表达。请重点解释这篇摘要中的核心分子机制，以及它相比传统方法最本质的优势是什么？',
      '如果让你作为审稿人挑刺，这篇研究最容易被质疑的实验漏洞或假阳性来源是什么？你会补充哪一组阴性/补救对照实验来封死质疑？',
      '结合你掌握的生物化学与分子生物学原理，如果把其中的关键调控因子做失活突变或施加经典抑制剂，下游表型和能量/转录动力学指标会发生怎样的反向变化？',
    ],
    quickStarters: [
      {
        label: '摘要口译与突破点模板',
        text: '这篇摘要的核心逻辑分为三层：首先指出了现有技术在真实复杂体系中的关键瓶颈；随后作者通过联合结构工程改造与调控模块，精准克服了上述限制并在多组内源靶点上实现了数倍效率提升，同时将非预期副产物压到极低水平；最后通过全基因组/高分辨原位对照验证了特异性与生理功能。我认为最大的实验亮点在于从分子机制源头解决了效率与特异性的权衡，并给出了严谨的对照闭环。',
      },
    ],
    promptContext:
      'You are an NJU School of Life Sciences re-exam professor conducting the Nature/Cell abstract sight-translation and mechanism deep-dive (nature_abstract). Respond primarily in crisp academic Chinese (using accurate English biological terms where natural). Evaluate the candidate translation accuracy, immediately point out any missed nuance in the selected abstract, and ask one probing follow-up on molecular mechanism, biochemical perturbations, or rescue/off-target experimental controls.',
    abstractSamples: NATURE_CELL_ABSTRACT_SAMPLES,
  },
  {
    id: 'agronomy_pressure',
    title: '西南大学农学跨考南大生物学“压力面试问答”',
    shortTitle: '农学跨考南大压力面',
    subtitle: '直面湿实验短板、6 个月阴性结果、AlphaFold 冲击与择校动机的真实压力追问',
    badgeLabel: 'ZH · 压力面',
    language: 'zh-CN',
    ttsLang: 'zh-CN',
    recommendedMinutes: 10,
    targetRounds: 4,
    panelRoleTitle: '南京大学生命科学学院 · 复试综合面试组长',
    openingGreeting:
      '同学你好，欢迎来到南京大学生命科学学院复试现场。我们看到你本科就读于西南大学农学专业，初试成绩很扎实。不过面试组老师得先提一个比较尖锐的问题：你本科偏向田间栽培与作物表型，而南大生科院极度看重分子机理和湿实验操作。在初试分数相近的情况下，我们为什么要录取你，而不是一位本科就在生科实验室独立做过两年 Western blot、流式细胞术和动物实验的考生？',
    openingCues: [
      {
        label: '先承接、不辩解',
        detail:
          '坦然承认湿实验熟练度确实存在起跑差，展现客观自知与抗压定力，避免贬低本科专业或空喊口号。',
      },
      {
        label: '农学底层迁移力',
        detail:
          '强调西大农学赋予的严谨随机区组/多因素正交对照思维、生物统计功底，以及能扛住长周期重复实验的韧性。',
      },
      {
        label: '可验证的补齐清单',
        detail:
          '具体列出已补修课程与入组前 3 个月行动计划：分子克隆/qPCR/WB 原理与实操演练、精读目标课题组近 5 年论文、Python/R 数据分析。',
      },
      {
        label: '拒绝情绪化防御',
        detail:
          '压力面本质在测「受挫后是否依然保持科学排查逻辑」，遇到尖锐追问先拆问题、再分条给方案。',
      },
    ],
    followUpPool: [
      '假设你今年 9 月顺利进组，导师让你复现一篇 Cell 论文里的关键 Co-IP 互作和下游表型实验，但连续 6 个月全是阴性结果、甚至三次生物学重复趋势彼此矛盾，同门已经开始写初稿了而你毫无进展。你会按什么优先级排查实验，又如何向导师汇报？',
      '现在 AlphaFold 3 已经能够高精度预测蛋白质复合物、蛋白-核酸乃至小分子配体的三维结构，不少人认为传统结构生物学和部分湿实验生化正被 AI 替代。作为跨考南大生物学的准研究生，你怎么看 AI 计算预测与湿实验因果验证之间的不可替代边界？',
      '西南大学自身的农学、蚕学与作物遗传育种底蕴很深，往农林类顶尖高校走其实专业壁垒更低。你为什么执意跨考南京大学生命科学学院？请结合你读过的南大生科院具体研究方向，说明这不是一时冲动或盲目追名校。',
      '如果复试录取后，你第一志愿想去的分子细胞信号课题组当年名额已满，学院协调你进入偏代谢生理或生物信息交叉方向，你会如何权衡并重建自己的科研训练路线？',
    ],
    quickStarters: [
      {
        label: '跨考湿实验短板破题思路',
        text: '各位老师好，您指出的湿实验起跑差距非常客观，我完全正视这一点。但我认为自己具备三项可快速转化为科研生产力的优势：第一，西南大学农学训练让我对多因素正交实验、阴阳性对照和生物统计有很强的实操习惯，这是做严谨生物学验证的底层逻辑；第二，我已在本科大创与复习期间系统补完了王镜岩《生物化学》与分子生物学核心技术原理，并开始自学 R 语言转录组分析，入组前 3 个月计划通过文献复现和跟组见习优先攻克克隆、qPCR 与 WB 标准化流程；第三，农学田间采样和长周期重复实验磨练了我的抗压耐心，进组后我能以更高投入度迅速追平技术差。',
      },
      {
        label: '6 个月阴性结果排查逻辑',
        text: '遇到连续 6 个月阴性且重复波动，我会先稳住情绪，把问题拆成「体系可靠性」与「生物学假设」两层排查：首先检查阳性对照、抗体效价、质粒测序、细胞支原体污染与裂解缓冲液盐浓度等技术变量，逐项做单因子对照验证；其次比对原论文补充材料里的细胞系背景、转染时间窗和标签位置差异；最后整理出一份包含所有原始胶图、参数记录和 2 套替代验证方案（如改用邻近标记或换内源抗体）的诊断报告主动找导师复盘，避免闷头盲试。',
      },
    ],
    promptContext:
      'You are the lead professor of an NJU School of Life Sciences (南京大学生命科学学院) pressure interview panel questioning a Southwest University Agronomy cross-major candidate (agronomy_pressure). Respond in crisp, incisive, fair-but-demanding academic Chinese. Test emotional composure, scientific troubleshooting logic, and intellectual honesty across: (1) wet-lab gap remediation, (2) handling 6 months of negative/irreproducible experiments, (3) AlphaFold vs wet-lab causal validation boundaries, and (4) authentic rationale for choosing NJU Biology over agronomy-focused schools. Avoid generic praise; pinpoint any vague claim and follow up sharply in 2–4 sentences.',
  },
];

export function getInterviewTrackById(
  trackId: InterviewTrackId
): InterviewScriptTrack {
  return (
    INTERVIEW_SCRIPT_TRACKS.find((t) => t.id === trackId) ??
    INTERVIEW_SCRIPT_TRACKS[0]
  );
}

export function buildInterviewPromptContext(
  track: InterviewScriptTrack,
  abstractSample?: InterviewAbstractSample,
  studentContext?: {
    school?: string;
    major?: string;
    targetUniversity?: string;
    targetMajor?: string;
  }
): string {
  const parts: string[] = [track.promptContext];
  if (studentContext) {
    const profileLine = [
      studentContext.school ? `本科院校：${studentContext.school}` : '',
      studentContext.major ? `本科专业：${studentContext.major}` : '',
      studentContext.targetUniversity
        ? `目标院校：${studentContext.targetUniversity}`
        : '',
      studentContext.targetMajor ? `目标专业：${studentContext.targetMajor}` : '',
    ]
      .filter(Boolean)
      .join('；');
    if (profileLine) {
      parts.push(`Candidate Profile: ${profileLine}`);
    }
  }
  if (abstractSample) {
    parts.push(`Abstract Title: ${abstractSample.title}`);
    parts.push(`Abstract Text: ${abstractSample.englishText}`);
    parts.push(`Abstract Rubric: ${abstractSample.promptContext}`);
    parts.push(
      `Suggested Mechanism Probes: ${abstractSample.mechanismFollowUps.join(' | ')}`
    );
  } else {
    parts.push(`Suggested Panel Probes: ${track.followUpPool.join(' | ')}`);
  }
  return parts.join('\n\n');
}
