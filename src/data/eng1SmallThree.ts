// ============================================================================
// 青禾学律 · QingHe StudyOS — 考研英语一 30 分小三门实战题库（严格懒加载 Chunk）
// 1. 完形填空 ENG1_CLOZE_PASSAGES: 10 篇 × 10 空 = 100 空（满分 10 分口径）
// 2. 新题型 ENG1_NEW_TYPE_SETS: 10 篇（4 篇 7选5 + 3 篇段落排序 + 3 篇小标题）× 5 空 = 50 空
// 3. Part C 篇章翻译 ENG1_TRANSLATION_SETS: 10 套 × 5 句 = 50 句 + 离线采分纯函数
// ============================================================================

export type ClozeOptionKey = 'A' | 'B' | 'C' | 'D';

export type ClozeTag = '词义复现' | '逻辑衔接' | '固定搭配' | '熟词僻义';

export interface ClozeBlank {
  number: number;
  options: Record<ClozeOptionKey, string>;
  answer: ClozeOptionKey;
  tag: ClozeTag;
  explanation: string;
}

export interface Eng1ClozePassage {
  id: string;
  title: string;
  titleZh: string;
  topic: string;
  sourceStyle: string;
  wordCount: number;
  passage: string;
  blanks: ClozeBlank[];
  takeaway: string;
}

export type NewTypeKind = 'gap_fill' | 'ordering' | 'heading_match';

export type NewTypeOptionKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface NewTypeOption {
  key: NewTypeOptionKey;
  text: string;
  clueKeywords: string[];
}

export interface NewTypeSegment {
  type: 'paragraph' | 'slot' | 'fixed_order';
  label?: string;
  text?: string;
  slotNumber?: number;
  fixedOptionKey?: NewTypeOptionKey;
  clueKeywords?: string[];
}

export interface NewTypeBlank {
  number: number;
  answer: NewTypeOptionKey;
  clueKeywords: string[];
  logicChain: string;
}

export interface Eng1NewTypeSet {
  id: string;
  kind: NewTypeKind;
  kindLabel: '7选5 选句填空' | '段落排序' | '小标题匹配';
  title: string;
  titleZh: string;
  topic: string;
  intro: string;
  segments: NewTypeSegment[];
  options: NewTypeOption[];
  blanks: NewTypeBlank[];
  strategyNote: string;
}

export type TranslationTechniqueTag =
  | '抽象名词动译'
  | '定语从句前置拆分'
  | '被动转主动'
  | '长状语语序重组'
  | '否定转移与反译'
  | '熟词僻义与引申';

export interface TranslationSentence {
  id: string;
  number: number;
  english: string;
  referenceZh: string;
  scoringKeywords: string[];
  keywordAliases?: Record<string, string[]>;
  techniques: TranslationTechniqueTag[];
  techniqueNote: string;
}

export interface Eng1TranslationSet {
  id: string;
  title: string;
  titleZh: string;
  topic: string;
  contextPassage: string;
  sentences: TranslationSentence[];
  discourseTip: string;
}

export interface TranslationEvalResult {
  score: number;
  maxScore: 2;
  matchedKeywords: string[];
  missingKeywords: string[];
  keywordCoverage: number;
  completenessRatio: number;
  bandLabel: '待作答' | '要点缺失' | '基本达意' | '较为准确' | '高分精译';
  feedback: string;
}

export interface TranslationSetEvalResult {
  totalScore: number;
  maxScore: 10;
  completedCount: number;
  results: Record<string, TranslationEvalResult>;
}

// ============================================================================
// PART I: 完形填空 ENG1_CLOZE_PASSAGES (10 篇 × 10 空 = 100 空)
// ============================================================================

export const ENG1_CLOZE_PASSAGES: Eng1ClozePassage[] = [
  {
    id: 'cloze-01',
    title: 'Auditing Algorithmic Accountability in Public Governance',
    titleZh: '公共治理中的算法问责审计',
    topic: '人工智能治理',
    sourceStyle: '仿英语一真题 · The Economist 治理评论风',
    wordCount: 224,
    passage:
      'Municipal agencies increasingly rely on predictive algorithms to allocate housing inspections, triage social benefits, and flag tax anomalies. Supporters argue that automated scoring strips away personal bias and [1] scarce administrative hours. Yet recent municipal audits paint a more complicated picture: when historical data already embed uneven enforcement, an algorithm does not erase prejudice; [2], it encodes it at scale.\n\n' +
      'The core difficulty lies in how opaque models [3] routine oversight. Officials who procure software from outside contractors seldom receive permission to inspect proprietary weights, leaving regulators [4] to verify why two comparable households receive divergent risk scores. To bridge this gap, several European cities now [5] public algorithm registries that disclose each system’s purpose, training sources, and appeal procedures.\n\n' +
      'Transparency alone, [6], cannot repair flawed deployment. A registry has little [7] unless independent reviewers can test models against fresh demographic benchmarks before rollout. Equally vital is preserving a meaningful human [8] so residents may contest automated denials without navigating a maze of jargon. When governance treats auditing as an ongoing civic duty rather than a one-time checkbox, automated tools are far more likely to [9] public confidence instead of quietly [10] it.',
    blanks: [
      {
        number: 1,
        options: { A: 'suspends', B: 'conserves', C: 'absorbs', D: 'drains' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          '前文 supporters 持正面态度，并列连词 and 前为 strips away personal bias（消除偏见），后接 scarce administrative hours（稀缺行政工时），应选 conserves（节约、省下）；absorbs 与 drains 均与稀缺工时正面收益相悖。',
      },
      {
        number: 2,
        options: { A: 'moreover', B: 'otherwise', C: 'instead', D: 'likewise' },
        answer: 'C',
        tag: '逻辑衔接',
        explanation:
          '典型考研否定转折句式 not ...; instead, ...：算法并未抹平偏见，相反却在规模化层面将其固化。instead 精准承接前文否定结构。',
      },
      {
        number: 3,
        options: { A: 'resist', B: 'invite', C: 'mirror', D: 'finance' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'opaque models（不透明模型）对 routine oversight（常规监管）形成抵制与规避。resist 在英语一真题中常引申为「抗拒、难以接受（审查/归类）」。',
      },
      {
        number: 4,
        options: { A: 'eager', B: 'liable', C: 'entitled', D: 'unable' },
        answer: 'D',
        tag: '逻辑衔接',
        explanation:
          '前句交代采购方无权检查专有权重（seldom receive permission），导致监管者无法核实风险评分差异，故填 unable（无力、无法）。',
      },
      {
        number: 5,
        options: { A: 'abolish', B: 'maintain', C: 'postpone', D: 'conceal' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'maintain 在真题治理类语境中不仅表示「维修」，更常指「持续运营、维护公开名录/登记制度」，与后文 disclose 形成同向呼应。',
      },
      {
        number: 6,
        options: { A: 'therefore', B: 'meanwhile', C: 'however', D: 'consequently' },
        answer: 'C',
        tag: '逻辑衔接',
        explanation:
          '双逗号插入语表转折：上段肯定公开登记册的价值，本句以 alone 提示语义转折，指出仅靠透明不足以修复部署缺陷，选 however。',
      },
      {
        number: 7,
        options: { A: 'bite', B: 'debt', C: 'pace', D: 'span' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'have little bite 为英美外刊高频熟词僻义表达，bite 指政策、法规或制度的「约束力、威慑力与实效」。',
      },
      {
        number: 8,
        options: { A: 'barrier', B: 'surplus', C: 'burden', D: 'channel' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'human channel 指「人工申诉通道」，与后文 so residents may contest automated denials（以便居民申诉自动拒批）精准搭配。',
      },
      {
        number: 9,
        options: { A: 'forfeit', B: 'command', C: 'evade', D: 'dispute' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'command confidence / respect 为英语一经典熟词僻义搭配，command 在此处意为「赢得、博得（信任/尊重）」，而非「命令」。',
      },
      {
        number: 10,
        options: { A: 'boosting', B: 'certifying', C: 'eroding', D: 'restoring' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'instead of 引导反义对照，与前文 command public confidence（赢得公众信任）形成反向呼应，erode confidence（侵蚀信任）是外刊标准动宾搭配。',
      },
    ],
    takeaway:
      '本篇围绕「算法问责—透明局限—持续审计」三段式展开，高频考查 not...instead 转折、have little bite 与 command confidence 等考研真题高频熟词僻义。',
  },
  {
    id: 'cloze-02',
    title: 'Rewilding Corridors and the Quiet Recovery of Biodiversity',
    titleZh: '生态廊道与生物多样性的悄然复苏',
    topic: '生物多样性',
    sourceStyle: '仿英语一真题 · Nature 生态评论风',
    wordCount: 221,
    passage:
      'For decades, conservation biology treated national parks as fortified islands meant to wall wild species off from human disruption. While strict reserves remain indispensable, ecologists have grown [1] that isolated sanctuaries alone cannot keep pace with shifting climates. When rising temperatures push plants and insects upslope, species [2] inside fenced parks often run out of suitable habitat.\n\n' +
      'In response, planners are knitting fragmented woodlands together through wildlife corridors—narrow strips of native hedgerows, riverbanks, and highway overpasses that allow organisms to [3] safely between larger reserves. Critics once dismissed such passages as too modest to [4] measurable genetic exchange. Yet long-term tracking across European farmland tells another story: even slender green strips [5] as stepping stones for pollinators and nocturnal mammals.\n\n' +
      'Success, however, hinges [6] patient negotiation with local landowners. Farmers are understandably wary of schemes that appear to [7] productive acreage without reliable compensation. Where regions pair ecological easements [8] flexible stewardship grants, participation rises sharply. Rather than pitting rural livelihoods [9] wild nature, corridor networks demonstrate that working landscapes can [10] biodiversity while sustaining local harvests.',
    blanks: [
      {
        number: 1,
        options: { A: 'reluctant', B: 'indifferent', C: 'convinced', D: 'suspicious' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'grow convinced that... 意为「日益确信……」，与前文 While 引导的让步形成转折：虽然严格保护区仍不可或缺，但生态学家已确信孤立保护区难敌气候变化。',
      },
      {
        number: 2,
        options: { A: 'trapped', B: 'thriving', C: 'grazing', D: 'assembled' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          '与前文 fortified islands、isolated sanctuaries 及后文 fenced parks、run out of habitat 形成「受困孤岛」的同义词义复现，选 trapped。',
      },
      {
        number: 3,
        options: { A: 'stagnate', B: 'hibernate', C: 'collide', D: 'disperse' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '生物生态学高频词 disperse 指物种在栖息地之间的「扩散、迁徙」，承接前文 corridors 和 between larger reserves 的空间连通语义。',
      },
      {
        number: 4,
        options: { A: 'halt', B: 'foster', C: 'penalize', D: 'mask' },
        answer: 'B',
        tag: '固定搭配',
        explanation:
          'foster genetic exchange 意为「促进基因交流」，批评者曾质疑生态廊道规模过小不足以促进可测量的基因交换。',
      },
      {
        number: 5,
        options: { A: 'pose', B: 'reign', C: 'serve', D: 'count' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'serve as stepping stones 意为「充当跳板/踏脚石」；pose as 多带贬义（假扮），不符合生态学正向发现。',
      },
      {
        number: 6,
        options: { A: 'upon', B: 'against', C: 'under', D: 'beside' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'hinge upon / on 为英语一完形核心短语，意为「取决于……」。',
      },
      {
        number: 7,
        options: { A: 'account for', B: 'derive from', C: 'conform to', D: 'encroach on' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'encroach on productive acreage 意为「侵占高产耕地」，准确解释农民为何在缺乏补偿时对相关计划心存戒备（wary）。',
      },
      {
        number: 8,
        options: { A: 'over', B: 'with', C: 'into', D: 'from' },
        answer: 'B',
        tag: '固定搭配',
        explanation:
          'pair A with B 为固定搭配，意为「将 A 与 B 配套结合」。',
      },
      {
        number: 9,
        options: { A: 'toward', B: 'beneath', C: 'against', D: 'beyond' },
        answer: 'C',
        tag: '熟词僻义',
        explanation:
          'pit A against B 是外刊高频熟词僻义动词用法，意为「使 A 与 B 对立/相争」。',
      },
      {
        number: 10,
        options: { A: 'harbor', B: 'deplete', C: 'exclude', D: 'outgrow' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'harbor 作动词在生态与生物学真题中常表示「庇护、蕴藏、容纳（物种/微生物）」，与 while sustaining local harvests 构成双赢收束。',
      },
    ],
    takeaway:
      '生态类完形尤其重视动词的科技术语引申（disperse、harbor）与介词固定搭配（hinge upon、pair...with、pit...against）。',
  },
  {
    id: 'cloze-03',
    title: 'Rethinking Peer Review Beyond Gatekeeping',
    titleZh: '超越守门人角色：重思科研同行评议',
    topic: '科研同行评议',
    sourceStyle: '仿英语一真题 · Science 学术体制评论风',
    wordCount: 218,
    passage:
      'Peer review has long been celebrated as the bedrock of scientific credibility, filtering out careless methodology before findings enter the permanent literature. In practice, however, the system is showing signs of severe [1]. As global manuscript submissions climb each year, editors struggle to recruit qualified referees who are willing to donate hours of unpaid labor without formal career [2].\n\n' +
      'This bottleneck creates subtle distortions. Overburdened reviewers tend to [3] safe, incremental studies whose methods look immediately familiar, while scrutinizing unconventional hypotheses far more [4]. Meanwhile, slow turnaround cycles can delay vital medical or environmental data for months, prompting many laboratories to [5] preprints online long before formal journal acceptance.\n\n' +
      'Reformers do not propose [6] peer review altogether; rather, they aim to make it more transparent and cumulative. Several journals now publish anonymized referee reports [7] finished articles so readers can inspect how claims were challenged and refined. Others experiment with portable reviews that travel with a manuscript when it is [8] to a second journal, sparing the community duplicated effort. By rewarding rigorous critique as a recognized scholarly [9], academia may turn review from a weary hurdle [10] a collaborative engine of reliability.',
    blanks: [
      {
        number: 1,
        options: { A: 'luxury', B: 'triumph', C: 'harmony', D: 'strain' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '后文 struggle、bottleneck、overburdened 反复铺陈同行评议体系承受的「重压与紧张」，signs of severe strain 为外刊高频搭配。',
      },
      {
        number: 2,
        options: { A: 'penalty', B: 'credit', C: 'hazard', D: 'deficit' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'career credit 在学术语境中意为「职业认可/学术绩效加分」，与前文 unpaid labor 形成呼应，而非「学分/贷款」。',
      },
      {
        number: 3,
        options: { A: 'reject', B: 'censor', C: 'favor', D: 'imitate' },
        answer: 'C',
        tag: '逻辑衔接',
        explanation:
          'while 构成鲜明对比：对非常规假说审视更严苛，因此对稳妥的渐进式研究则倾向于「偏爱、放行」，选 favor。',
      },
      {
        number: 4,
        options: { A: 'harshly', B: 'loosely', C: 'briefly', D: 'calmly' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          '与前句 favor safe studies 形成反义对照，scrutinize...harshly 意为「严苛审查」。',
      },
      {
        number: 5,
        options: { A: 'bury', B: 'forbid', C: 'recall', D: 'post' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'post preprints online 为科研出版常用搭配，意为「在线发布预印本」。',
      },
      {
        number: 6,
        options: { A: 'funding', B: 'scrapping', C: 'expanding', D: 'copying' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'scrap 作动词在英语一真题中常考熟词僻义，意为「废除、放弃（某项制度或方案）」，与后文 rather, they aim to make it more transparent 呼应。',
      },
      {
        number: 7,
        options: { A: 'without', B: 'versus', C: 'alongside', D: 'behind' },
        answer: 'C',
        tag: '逻辑衔接',
        explanation:
          '将匿名审稿意见「与成文一并」发表（publish...alongside），读者才能查验论点如何被质询与修正。',
      },
      {
        number: 8,
        options: { A: 'submitted', B: 'confined', C: 'reduced', D: 'blinded' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'submit a manuscript to a journal 是「向期刊投稿」的标准表达，且与首段 manuscript submissions 形成词义复现。',
      },
      {
        number: 9,
        options: { A: 'distraction', B: 'concession', C: 'exception', D: 'contribution' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '呼应首段 formal career credit，将严谨评议视作公认的「学术贡献」（scholarly contribution）加以激励。',
      },
      {
        number: 10,
        options: { A: 'from', B: 'into', C: 'onto', D: 'through' },
        answer: 'B',
        tag: '固定搭配',
        explanation:
          'turn A from X into Y（将 A 从 X 转变为 Y）是经典介词搭配，此处指将评议从疲惫障碍变为协作引擎。',
      },
    ],
    takeaway:
      '学术体制类文章善用 contrast（while / rather）构筑正反线索，牢记 credit（认可）、scrap（废除）等熟词僻义。',
  },
  {
    id: 'cloze-04',
    title: 'Why Friction Shapes Everyday Financial Choices',
    titleZh: '微小阻力如何重塑日常金融决策',
    topic: '行为经济学',
    sourceStyle: '仿英语一真题 · Behavioral Economics 科普风',
    wordCount: 223,
    passage:
      'Classical economic models assume that households weigh interest rates and contract fees with calm calculation, switching providers whenever a better deal appears. Everyday observation, [1], reveals a far stickier reality: millions of savers leave balances in low-yield accounts even when higher returns lie only a few clicks [2].\n\n' +
      'Behavioral economists attribute this inertia [3] what they call "sludge"—tiny administrative obstacles such as buried cancellation links, repeated password resets, or printed forms that must be mailed. Although each hurdle looks trivial in [4], together they tax limited mental bandwidth and persuade busy consumers to [5] action indefinitely. Firms have long understood that friction works asymmetrically: making sign-up effortless while making exit cumbersome quietly [6] subscription revenue.\n\n' +
      'Yet friction is not inherently harmful. In retirement planning or impulsive online lending, a brief cooling-off step can [7] households from signing costly commitments they later regret. Regulators are therefore learning to draw a sharper [8] between protective pauses and manipulative roadblocks. Policies requiring "click-to-cancel" parity—where ending a service is no harder than joining it—do not [9] consumer choice; they simply align everyday convenience [10] people’s stated financial interests.',
    blanks: [
      {
        number: 1,
        options: { A: 'besides', B: 'however', C: 'indeed', D: 'similarly' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '首句交代古典经济学理性假设，本句以 everyday observation 引出截然相反的「黏性现实」（far stickier reality），双逗号转折填 however。',
      },
      {
        number: 2,
        options: { A: 'apart', B: 'ahead', C: 'along', D: 'away' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'a few clicks away 是英语地道表达，意为「仅需点几下鼠标之遥」，衬托用户惰性之强。',
      },
      {
        number: 3,
        options: { A: 'to', B: 'for', C: 'with', D: 'in' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'attribute A to B（把 A 归因于 B）为英语一完形最高频动词介词搭配之一。',
      },
      {
        number: 4,
        options: { A: 'advance', B: 'essence', C: 'isolation', D: 'reverse' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'in isolation（孤立地看）与后半句 together（叠加在一起）构成严密反义照应。',
      },
      {
        number: 5,
        options: { A: 'accelerate', B: 'defer', C: 'verify', D: 'celebrate' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          '与前文 inertia（惰性）及后文 indefinitely（无限期地）词义复现，defer action 意为「一再推迟行动」。',
      },
      {
        number: 6,
        options: { A: 'refunds', B: 'erases', C: 'shares', D: 'inflates' },
        answer: 'D',
        tag: '熟词僻义',
        explanation:
          'inflate 除「充气/通货膨胀」外，在商业金融语境中常引申为「人为抬高、虚增（营收/成本）」，契合宽进严出的商业套路。',
      },
      {
        number: 7,
        options: { A: 'shield', B: 'tempt', C: 'force', D: 'divert' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'shield sb. from doing sth. 意为「保护某人免于做出（日后后悔的昂贵承诺）」，承接句首 Yet friction is not inherently harmful 的反转。',
      },
      {
        number: 8,
        options: { A: 'blank', B: 'breath', C: 'line', D: 'crowd' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'draw a sharper line between A and B 意为「在保护性冷静期与操纵性路障之间划出更清晰的界线」。',
      },
      {
        number: 9,
        options: { A: 'invent', B: 'restrict', C: 'predict', D: 'mirror' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '分号前后形成「不是限制选择，而是让便利与利益对齐」的辩证澄清，选 restrict。',
      },
      {
        number: 10,
        options: { A: 'over', B: 'from', C: 'into', D: 'with' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'align A with B（使 A 与 B 保持一致）是英语一阅读与完形超高频学术搭配。',
      },
    ],
    takeaway:
      '行为经济学题材爱考「反常识转折」与「辩证两面性」（harmful vs. protective），抓准 in isolation/together 等成对反义锚点即可秒判。',
  },
  {
    id: 'cloze-05',
    title: 'Early Warning Networks in Modern Public Health',
    titleZh: '现代公共卫生中的早期预警网络',
    topic: '公共卫生',
    sourceStyle: '仿英语一真题 · The Lancet / BMJ 卫生政策风',
    wordCount: 222,
    passage:
      'Traditional disease surveillance waited for sick patients to visit clinics, receive laboratory confirmation, and appear in weekly hospital tallies. By the time an unusual cluster surfaced in official charts, an outbreak had often been circulating [1] for weeks. In recent years, epidemiologists have turned to wastewater monitoring to [2] that costly blind spot.\n\n' +
      'Because many viral and bacterial pathogens are shed before symptoms ever [3], sampling municipal sewage offers a community-wide snapshot without requiring thousands of individual nasal swabs. Unlike clinical testing, which skews [4] people with convenient healthcare access, wastewater signals capture neighborhoods [5] of income or insurance status. Health departments can thus detect rising transmission trends days earlier and [6] mobile vaccination or clinic staffing accordingly.\n\n' +
      'Still, sewage data cannot [7] clinical diagnosis. Samples reveal whether a pathogen is present across a district, [8] they cannot tell doctors which specific resident needs antiviral treatment. Furthermore, rapid alerts only save lives when local hospitals possess the surge capacity to [9] on them. Building resilient public health therefore means weaving quiet environmental sensors together with [10] primary care on the ground.',
    blanks: [
      {
        number: 1,
        options: { A: 'openly', B: 'legally', C: 'unnoticed', D: 'scarcely' },
        answer: 'C',
        tag: '词义复现',
        explanation:
          '前文交代传统监测存在滞后，后文点出 blind spot（盲区），说明疫情在官方图表浮现前早已「悄无声息地/未被察觉地」传播数周，选 unnoticed。',
      },
      {
        number: 2,
        options: { A: 'narrow', B: 'widen', C: 'ignore', D: 'deepen' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'narrow 作动词意为「缩小（差距、盲区）」，与 blind spot 构成精准语义修复关系。',
      },
      {
        number: 3,
        options: { A: 'vanish', B: 'recover', C: 'retreat', D: 'emerge' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '在症状「出现」（emerge）之前病原体就会随排泄排出，这是污水监测能提前预警的生物学基础。',
      },
      {
        number: 4,
        options: { A: 'against', B: 'toward', C: 'below', D: 'outside' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'skew toward 为统计学与公共卫生外刊高频动词短语，意为「偏向于、向……倾斜」。',
      },
      {
        number: 5,
        options: { A: 'exclusive', B: 'envious', C: 'regardless', D: 'skeptical' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'regardless of income or insurance status（不论收入或医保状况），与前句 Unlike clinical testing 构成「有偏抽样 vs 全覆盖」对比。',
      },
      {
        number: 6,
        options: { A: 'deploy', B: 'cancel', C: 'freeze', D: 'conceal' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'deploy staffing / mobile vaccination 意为「调配/部署医疗人力与移动接种资源」，与 accordingly 呼应预警后的响应动作。',
      },
      {
        number: 7,
        options: { A: 'assist', B: 'confirm', C: 'precede', D: 'replace' },
        answer: 'D',
        tag: '逻辑衔接',
        explanation:
          '句首 Still 表语义转折，随后指出污水样本无法告诉医生具体哪位居民需要抗病毒治疗，故污水数据无法「取代」临床诊断，选 replace。',
      },
      {
        number: 8,
        options: { A: 'so', B: 'but', C: 'for', D: 'lest' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '前半句讲能揭示区域层面是否存在病原体，后半句讲无法精准到个体诊疗，明显转折填 but。',
      },
      {
        number: 9,
        options: { A: 'wait', B: 'dwell', C: 'act', D: 'lean' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'act on alerts / information 意为「依据预警采取实际行动」，是英语一完形常见动介短语。',
      },
      {
        number: 10,
        options: { A: 'accessible', B: 'fragile', C: 'isolated', D: 'obsolete' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          '呼应第二段 healthcare access，结尾强调将环境传感器与「可及的、触手可及的」基层初级诊疗结合起来。',
      },
    ],
    takeaway:
      '公共卫生篇章常沿「传统短板—新技术优势—现实边界—系统整合」推进，关注 Unlike / Still / Furthermore 等段落路标词。',
  },
  {
    id: 'cloze-06',
    title: 'Designing Coastal Cities for Climate Resilience',
    titleZh: '面向气候韧性的沿海城市设计',
    topic: '气候韧性',
    sourceStyle: '仿英语一真题 · Scientific American 工程治理风',
    wordCount: 225,
    passage:
      'For much of the twentieth century, coastal engineers fought rising tides with a single weapon: taller concrete seawalls. That rigid strategy worked well [1] storm surges remained within historical bounds, yet heavier rainfall and warmer oceans have exposed its hidden [2]. Once water overtops a solid barrier, the wall actually traps runoff inland, turning brief downpours into prolonged urban flooding.\n\n' +
      'A newer generation of planners favors "sponge" shorelines that [3] water rather than simply repelling it. By restoring salt marshes, oyster reefs, and terraced waterfront parks, cities create layered buffers capable of [4] wave energy before it reaches dense neighborhoods. Beyond flood defense, these living edges [5] everyday dividends: shaded walking paths during heat waves and cleaner estuarine habitats.\n\n' +
      'Financing green infrastructure, [6], proves trickier than funding poured concrete. Municipal bond markets readily price a bridge or levee with a fixed engineering lifespan, [7] wetland benefits accumulate gradually and cross jurisdictional borders. Even so, insurers are beginning to [8] nature-based protection into lower municipal premiums. As climate volatility intensifies, true resilience lies not in building an impenetrable fortress, [9] in cultivating cities supple enough to [10] shock and recover rapidly.',
    blanks: [
      {
        number: 1,
        options: { A: 'unless', B: 'as long as', C: 'even though', D: 'in case' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '前文说刚性海堤曾行之有效，条件是风暴潮「只要还停留在历史极值范围内」（as long as），后接 yet 引出气候变化后的失效反转。',
      },
      {
        number: 2,
        options: { A: 'fragility', B: 'generosity', C: 'symmetry', D: 'clarity' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          '与前文 rigid strategy（僵硬策略）及后文 traps runoff inland 形成对照，暴露其隐藏的「脆弱性」（fragility）。',
      },
      {
        number: 3,
        options: { A: 'evaporate', B: 'block', C: 'accommodate', D: 'pollute' },
        answer: 'C',
        tag: '熟词僻义',
        explanation:
          'accommodate water 在海绵城市与防洪语境中意为「吸纳、容纳（洪水/径流）」，与 rather than simply repelling it（而非一味阻挡）构成反义对偶。',
      },
      {
        number: 4,
        options: { A: 'magnifying', B: 'dissipating', C: 'imitating', D: 'storing' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          'layered buffers（多层缓冲区）的核心作用是在巨浪抵达居民区前「消散、削弱」波浪能量（dissipating wave energy）。',
      },
      {
        number: 5,
        options: { A: 'forfeit', B: 'consume', C: 'borrow', D: 'yield' },
        answer: 'D',
        tag: '熟词僻义',
        explanation:
          'yield dividends 是外刊经典熟词僻义搭配，yield 意为「产出、带来（长期红利/收益）」。',
      },
      {
        number: 6,
        options: { A: 'however', B: 'therefore', C: 'moreover', D: 'likewise' },
        answer: 'A',
        tag: '逻辑衔接',
        explanation:
          '上段盛赞绿色基础设施的多重红利，本句双逗号转折指出其在融资上更为棘手（proves trickier），选 however。',
      },
      {
        number: 7,
        options: { A: 'because', B: 'whereas', C: 'until', D: 'provided' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '市政债券容易给固定寿命的混凝土堤坝定价，「而」湿地效益逐步累积且跨行政区划，前后鲜明对比选 whereas。',
      },
      {
        number: 8,
        options: { A: 'factor', B: 'force', C: 'divide', D: 'confine' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'factor A into B 为英语一高频熟词僻义动词短语，意为「把 A 纳入 B 的考量/精算因素之中」。',
      },
      {
        number: 9,
        options: { A: 'or', B: 'nor', C: 'but', D: 'and' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          '经典并列对比结构 not in A, but in B（不在于建造固若金汤的堡垒，而在于培育柔韧的城市）。',
      },
      {
        number: 10,
        options: { A: 'absorb', B: 'provoke', C: 'deny', D: 'export' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'absorb shock（吸收冲击、缓冲震荡）是工程与气候韧性文献的固定搭配，与 supple（柔韧的）及 recover rapidly 呼应。',
      },
    ],
    takeaway:
      '本篇密集考查英语一最爱的三大熟词僻义动词：accommodate（吸纳）、yield（带来红利）、factor...into（纳入精算考量）。',
  },
  {
    id: 'cloze-07',
    title: 'Deep Reading in an Era of Skimming Screens',
    titleZh: '浅屏浏览时代的深度阅读',
    topic: '数字阅读',
    sourceStyle: '仿英语一真题 · The Atlantic 认知文化风',
    wordCount: 219,
    passage:
      'Reading is not an instinct wired into human DNA; it is a fragile neural circuit that each generation must painstakingly build anew. Cognitive neuroscientists note that the brain adapts its reading habits to the medium it encounters most [1]. When daily life revolves around short messages, notifications, and hyperlinked feeds, our eyes naturally settle [2] a rapid scanning posture—hunting for keywords while skipping transitional nuance.\n\n' +
      'That mental shortcut proves genuinely useful when sifting through routine emails. The trouble arises when skimming spills [3] into sustained analytical study. Several controlled experiments show that undergraduates reading complex essays on paper recall subtle causal sequences more accurately than peers reading identical texts on screens, [4] when both groups report equal confidence in their comprehension.\n\n' +
      'Digital tools are not the villains of literacy, [5] their interface habits deserve closer scrutiny. Unlike a printed page, whose fixed corners anchor spatial memory, an endless scroll strips away physical landmarks and [6] readers to jump ahead before an argument finishes unfolding. Cultivating "bi-literate" brains therefore requires deliberate [7]: reserving rapid search for quick lookup, while setting [8] distraction-free intervals for slow annotation. Only by protecting unhurried attention can students [9] complex prose rather than merely [10] across its surface.',
    blanks: [
      {
        number: 1,
        options: { A: 'rarely', B: 'frequently', C: 'secretly', D: 'vaguely' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          '后文紧接 daily life revolves around...，说明大脑会根据接触「最频繁的」（most frequently）媒介来重塑阅读神经回路。',
      },
      {
        number: 2,
        options: { A: 'into', B: 'off', C: 'beyond', D: 'without' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'settle into a posture / habit 意为「逐渐养成/陷入某种（快速浏览）习惯姿态」。',
      },
      {
        number: 3,
        options: { A: 'out', B: 'under', C: 'over', D: 'against' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'spill over into... 是英语一高频动词短语，意为「溢出、蔓延并波及到（深度分析性学习领域）」。',
      },
      {
        number: 4,
        options: { A: 'only', B: 'except', C: 'since', D: 'even' },
        answer: 'D',
        tag: '逻辑衔接',
        explanation:
          'even when 引导让步状语从句：纸质阅读在因果细节回忆上更准，「即便」两组受试者对自己理解程度的自信心完全相同。',
      },
      {
        number: 5,
        options: { A: 'or', B: 'yet', C: 'for', D: 'so' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '前句客观声明数字工具并非阅读素养的罪魁祸首，后句笔锋一转指出其交互界面习惯值得更严密审视，并列转折选 yet。',
      },
      {
        number: 6,
        options: { A: 'forbids', B: 'tempts', C: 'rescues', D: 'trains' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          '无限滚动剥离了物理页码锚点，并「诱使」读者在论证尚未展开完毕前就向下跳转，tempts sb. to do 精准契合界面诱因。',
      },
      {
        number: 7,
        options: { A: 'boundaries', B: 'accidents', C: 'rumors', D: 'surpluses' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          '冒号后给出具体解释：快速检索归快速检索，无干扰精读归无干扰精读，即需要有意识地划定「边界」（deliberate boundaries）。',
      },
      {
        number: 8,
        options: { A: 'down', B: 'off', C: 'aside', D: 'back' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'set aside intervals / time 为经典高频固定搭配，意为「专门留出、拨出（无干扰时段）」。',
      },
      {
        number: 9,
        options: { A: 'digest', B: 'delete', C: 'evade', D: 'mimic' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'digest 在阅读与学习语境中意为「消化吸收、透彻领会（复杂论述）」，与后文仅仅掠过表面形成强烈反差。',
      },
      {
        number: 10,
        options: { A: 'sinking', B: 'skating', C: 'digging', D: 'pausing' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'skate across the surface 是极具画面感的熟词僻义表达，意为「浮光掠影般滑过表层」，呼应篇题 skimming screens。',
      },
    ],
    takeaway:
      '认知与数字阅读话题常考比喻类动词（spill over、digest、skate across），做题时结合前后隐喻链可快速锁定答案。',
  },
  {
    id: 'cloze-08',
    title: 'Urban Canopies as Living Infrastructure',
    titleZh: '作为活体基础设施的城市树冠',
    topic: '城市生态',
    sourceStyle: '仿英语一真题 · MIT Technology Review 城市科学风',
    wordCount: 220,
    passage:
      'Street trees were once filed under municipal beautification—pleasant extras funded during boom years and trimmed first when city budgets tightened. Rising summer heatwaves have decisively [1] that view. Thermal satellite maps reveal that leafy blocks routinely stay four to six degrees cooler than asphalt-heavy districts only a few avenues [2].\n\n' +
      'Yet urban shade is rarely distributed evenly. Across dozens of metropolitan surveys, lower-income neighborhoods suffer markedly sparser canopy cover, a disparity that [3] both higher cooling bills and elevated heat-related hospital visits. Treating trees as essential public infrastructure—on par [4] water mains and transit lines—forces cities to target planting where thermal vulnerability is [5].\n\n' +
      'Planting saplings, however, is only the opening chapter. Newly installed street trees face compacted soil, road salt, and prolonged drought; without dedicated irrigation and pruning during their first three summers, a large share simply [6] to establish. Forward-looking cities now pair community forestry crews with permeable tree pits that [7] stormwater straight to roots. Equally critical is selecting mixed native species [8] monoculture rows so a single pest cannot wipe out an entire boulevard. When cared [9] consistently, an urban canopy matures into a self-reinforcing shield that cleans air, calms traffic, and [10] neighborhood livability for decades.',
    blanks: [
      {
        number: 1,
        options: { A: 'preserved', B: 'overturned', C: 'copied', D: 'delayed' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '首句称行道树曾被视作可有可无的市容点缀（once filed under...），次句指出日益加剧的夏季热浪已彻底「推翻、颠覆」（overturned）这一旧观念。',
      },
      {
        number: 2,
        options: { A: 'away', B: 'below', C: 'within', D: 'across' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'only a few avenues away（仅几条街之隔），突出城市热岛效应在极近距离内的显著温差。',
      },
      {
        number: 3,
        options: { A: 'prevents', B: 'resolves', C: 'drives', D: 'hides' },
        answer: 'C',
        tag: '熟词僻义',
        explanation:
          'drive 在社科与公共政策外刊中常作「助推、导致（费用攀升与急诊增加）」解，为高频熟词僻义。',
      },
      {
        number: 4,
        options: { A: 'to', B: 'for', C: 'from', D: 'with' },
        answer: 'D',
        tag: '固定搭配',
        explanation:
          'on par with... 为外刊核心介词短语，意为「与……同等重要、平起平坐」。',
      },
      {
        number: 5,
        options: { A: 'mildest', B: 'cheapest', C: 'sharpest', D: 'briefest' },
        answer: 'C',
        tag: '熟词僻义',
        explanation:
          'vulnerability is sharpest 意为「高温脆弱性最突出、最严峻之处」，sharp 引申为「剧烈的、尖锐的」。',
      },
      {
        number: 6,
        options: { A: 'fail', B: 'manage', C: 'agree', D: 'hasten' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          '前文列举土壤板结、融雪盐与干旱等严酷条件，缺乏头三年养护则大批树苗「无法存活扎根」（fail to establish）。',
      },
      {
        number: 7,
        options: { A: 'block', B: 'channel', C: 'evaporate', D: 'divert' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'channel 作动词意为「引导、输送（雨水直达根系）」，divert 多指「把水引开/改道避开」，与 straight to roots 语义相反。',
      },
      {
        number: 8,
        options: { A: 'in place of', B: 'by means of', C: 'on behalf of', D: 'in spite of' },
        answer: 'A',
        tag: '逻辑衔接',
        explanation:
          '选用混合乡土树种「取代」（in place of）单一树种列植，以防单一病虫害毁掉整条林荫道。',
      },
      {
        number: 9,
        options: { A: 'about', B: 'with', C: 'for', D: 'into' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'care for（照料、管护）的被动省略分词形式 When cared for consistently，呼应上文灌溉与修剪。',
      },
      {
        number: 10,
        options: { A: 'taxes', B: 'shrinks', C: 'questions', D: 'elevates' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '与前文 cleans air、calms traffic 形成正向三连排比，elevates neighborhood livability 意为「提升社区宜居度」。',
      },
    ],
    takeaway:
      '注意词性活用与精准辨析：channel（导向）vs divert（引开），on par with（与……同等），drive（助推/导致）。',
  },
  {
    id: 'cloze-09',
    title: 'Grid Flexibility as the Hidden Bottleneck of Energy Transition',
    titleZh: '电网灵活性：能源转型的隐形瓶颈',
    topic: '能源转型',
    sourceStyle: '仿英语一真题 · Financial Times 能源评论风',
    wordCount: 224,
    passage:
      'Plummeting prices for solar panels and wind turbines have transformed clean power from a niche ideal into the cheapest source of new electricity across much of the globe. Yet generating green electrons is only half the engineering puzzle; the harder challenge is delivering them reliably when clouds roll [1] or evening demand spikes.\n\n' +
      'Legacy power grids were built around a simple one-way bargain: giant central plants dialed output up or down to [2] passive household consumption. Renewable grids invert that logic. Because sunshine and wind fluctuate with the weather, operators can no longer rely [3] on adjusting supply; they must also make demand far more [4].\n\n' +
      'Smart tariffs and automated appliances are beginning to unlock that flexibility. Electric vehicle chargers, heat pumps, and industrial cold-storage warehouses can pause for an hour during peak stress and [5] power when midday solar output overflows—often earning owners measurable bill savings in [6]. Meanwhile, grid-scale batteries smooth second-by-second frequency swings, while high-voltage transmission links [7] surplus wind from coastal plains to distant factories.\n\n' +
      'The chief obstacle is rarely hardware; it is outdated regulation that still [8] utilities primarily for building physical poles and wires rather than orchestrating smarter load shifts. Updating those incentives will determine how smoothly economies [9] from fossil backup toward a nimble, clean-power [10].',
    blanks: [
      {
        number: 1,
        options: { A: 'out', B: 'in', C: 'back', D: 'off' },
        answer: 'B',
        tag: '固定搭配',
        explanation:
          'clouds roll in 是地道自然现象表达，意为「乌云涌来、遮蔽阳光」，与后文 evening demand spikes 同属光伏发电承压场景。',
      },
      {
        number: 2,
        options: { A: 'ignore', B: 'exceed', C: 'match', D: 'delay' },
        answer: 'C',
        tag: '词义复现',
        explanation:
          '传统电网由大型集中电厂增减出力以「匹配」（match）被动的居民用电需求，与下文需求侧响应形成对照。',
      },
      {
        number: 3,
        options: { A: 'solely', B: 'barely', C: 'rarely', D: 'calmly' },
        answer: 'A',
        tag: '逻辑衔接',
        explanation:
          'no longer rely solely on A; they must also B（不再仅仅依赖调节供给，还必须……），also 强烈暗示前空为「仅仅、单一地」solely。',
      },
      {
        number: 4,
        options: { A: 'rigid', B: 'costly', C: 'secretive', D: 'responsive' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '与前句 passive household consumption 反义对照，且与下段 flexibility 词义复现，选 responsive（可响应的、灵活互动的）。',
      },
      {
        number: 5,
        options: { A: 'refuse', B: 'draw', C: 'waste', D: 'ban' },
        answer: 'B',
        tag: '熟词僻义',
        explanation:
          'draw power 在电力与工程英语中意为「取电、消纳电力」，与高峰时段 pause（暂停充电）形成精准错峰对照。',
      },
      {
        number: 6,
        options: { A: 'doubt', B: 'vain', C: 'return', D: 'danger' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'in return（作为回报）：用户配合错峰用电，相应获得可观的电费节省。',
      },
      {
        number: 7,
        options: { A: 'ferry', B: 'trap', C: 'burn', D: 'halt' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'ferry 除「渡轮」外，在外刊能源与科技报道中常作动词表示「长距离输送、转运（盈余风电/数据）」。',
      },
      {
        number: 8,
        options: { A: 'punishes', B: 'forbids', C: 'replaces', D: 'rewards' },
        answer: 'D',
        tag: '词义复现',
        explanation:
          '下句立即复现 Updating those incentives（更新这些激励机制），说明旧规主要「激励、回报」（rewards）电力公司铺设硬件而非优化负荷调度。',
      },
      {
        number: 9,
        options: { A: 'retreat', B: 'transition', C: 'suffer', D: 'escape' },
        answer: 'B',
        tag: '词义复现',
        explanation:
          'transition from A toward B 与标题 Energy Transition 精准复现，意为「从化石能源备用平稳过渡至灵活清洁电力」。',
      },
      {
        number: 10,
        options: { A: 'backbone', B: 'rumor', C: 'deficit', D: 'relic' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'backbone 引申为「骨干网、支柱体系」，clean-power backbone 呼应电网作为现代经济底座的定位。',
      },
    ],
    takeaway:
      '能源经济类文章常以「供给侧—需求侧—制度激励」递进，关注 draw power、ferry、backbone 等科技外刊动词/名词引申。',
  },
  {
    id: 'cloze-10',
    title: 'Bridging Hidden Resource Gaps in Higher Education',
    titleZh: '弥合高等教育中的隐形资源鸿沟',
    topic: '教育公平',
    sourceStyle: '仿英语一真题 · The Chronicle of Higher Education 评论风',
    wordCount: 222,
    passage:
      'Expanding financial aid has opened university gates to millions of first-generation students, yet admission letters tell only part of the equity story. Once classes begin, newcomers often discover an unwritten curriculum of office hours, lab apprenticeships, and fellowship deadlines that peers from academic families already [1] for granted.\n\n' +
      'Sociologists describe this gap as a shortage of institutional navigation rather than intellectual [2]. A student working twenty hours a week to cover rent may assume that asking a professor for clarification signals weakness, [3] classmates coached at home treat office visits as routine mentoring. Over four years, those quiet differences [4] into striking divergences in research experience and graduate-school placement.\n\n' +
      'Encouragingly, campuses are discovering that modest structural tweaks can level the playing [5] far more reliably than pep talks alone. Replacing vague office-hour notices with brief, scheduled check-ins removes the stigma of seeking help. Embedding paid research modules directly [6] required sophomore seminars ensures that lab access does not hinge solely on personal [7].\n\n' +
      'Similarly, transparent syllabi that spell [8] grading rubrics and reading strategies demystify scholarly norms for everyone in the room. True educational equity does not [9] lowering academic rigor; it means making the pathways to mastery [10] to every learner who earns a seat.',
    blanks: [
      {
        number: 1,
        options: { A: 'hold', B: 'make', C: 'take', D: 'keep' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'take ... for granted（视作理所当然）是英语核心习语，此处定语从句关系代词 that 指代前文 unwritten curriculum。',
      },
      {
        number: 2,
        options: { A: 'aptitude', B: 'tuition', C: 'luxury', D: 'scandal' },
        answer: 'A',
        tag: '词义复现',
        explanation:
          'institutional navigation（制度熟悉度/导航能力）与 intellectual aptitude（智力潜能/学术天赋）构成对比，澄清并非第一代大学生能力不足。',
      },
      {
        number: 3,
        options: { A: 'unless', B: 'while', C: 'because', D: 'before' },
        answer: 'B',
        tag: '逻辑衔接',
        explanation:
          '前后两类学生对答疑时间的态度形成鲜明对照：打工学生怕显露薄弱，「而」受过家庭指点的同学将其视为常规指导，选 while。',
      },
      {
        number: 4,
        options: { A: 'evaporate', B: 'shrink', C: 'pause', D: 'compound' },
        answer: 'D',
        tag: '熟词僻义',
        explanation:
          'compound into... 在社科与经济真题中常作动词，意为「像复利般不断累积放大成为（显著分化）」。',
      },
      {
        number: 5,
        options: { A: 'field', B: 'stage', C: 'bridge', D: 'court' },
        answer: 'A',
        tag: '固定搭配',
        explanation:
          'level the playing field 是英语一高频习语，意为「营造公平竞争环境」。',
      },
      {
        number: 6,
        options: { A: 'from', B: 'into', C: 'over', D: 'against' },
        answer: 'B',
        tag: '固定搭配',
        explanation:
          'embed A into B（将有薪科研模块直接嵌入大二必修研讨课），介词搭配精准。',
      },
      {
        number: 7,
        options: { A: 'penalties', B: 'rumors', C: 'connections', D: 'excuses' },
        answer: 'C',
        tag: '词义复现',
        explanation:
          '呼应首段 academic families 与次段 institutional navigation，科研机会不再单靠个人「人脉关系」（personal connections）。',
      },
      {
        number: 8,
        options: { A: 'off', B: 'away', C: 'out', D: 'down' },
        answer: 'C',
        tag: '固定搭配',
        explanation:
          'spell out 为英语一完形必背动词短语，意为「清晰详尽地阐明（评分细则与阅读策略）」，呼应后文 demystify。',
      },
      {
        number: 9,
        options: { A: 'entail', B: 'prevent', C: 'escape', D: 'forbid' },
        answer: 'A',
        tag: '熟词僻义',
        explanation:
          'entail 在学术论证中意为「必然意味着、牵涉需要」，句意为「真正的教育公平并不意味着降低学术严谨标准」。',
      },
      {
        number: 10,
        options: { A: 'invisible', B: 'hostile', C: 'narrow', D: 'legible' },
        answer: 'D',
        tag: '熟词僻义',
        explanation:
          'legible 除「字迹清晰可辨」外，在社会学与教育评论中常引申为「清晰易懂、规则透明可循的」，与前文 unwritten curriculum 及 demystify 首尾呼应。',
      },
    ],
    takeaway:
      '教育社会学篇章重在追踪「隐形规则（unwritten）→ 显性透明（spell out / legible）」的全文线索闭环。',
  },
];

// ============================================================================
// PART II: 新题型 ENG1_NEW_TYPE_SETS (10 篇：4 篇 7选5 + 3 篇段落排序 + 3 篇小标题)
// ============================================================================

export const ENG1_NEW_TYPE_SETS: Eng1NewTypeSet[] = [
  // ---------- 1-4: 7选5 选句填空 (gap_fill) ----------
  {
    id: 'newtype-01',
    kind: 'gap_fill',
    kindLabel: '7选5 选句填空',
    title: 'How Citizen Science Accelerates Ecological Monitoring',
    titleZh: '公众科学如何加速生态监测',
    topic: '生态监测',
    intro:
      '阅读下面关于公众科学参与生物多样性监测的文章，从 A–G 七个选项中选出五个最恰当的段落/句子填入 [41]–[45] 处（有两项为多余干扰项）。',
    segments: [
      {
        type: 'paragraph',
        text: 'Tracking how migratory birds, coastal kelp, and native bees respond to rapid warming demands observations across thousands of kilometers every week. Professional research teams, however, rarely possess enough funding or field technicians to cover every valley and shoreline simultaneously.',
        clueKeywords: ['observations across thousands of kilometers', 'rarely possess enough funding'],
      },
      { type: 'slot', slotNumber: 41 },
      {
        type: 'paragraph',
        text: 'Skeptics initially worried that amateur records would drown databases in misidentified species and inconsistent measurements. A poorly calibrated count, they warned, could distort conservation priorities rather than sharpen them.',
        clueKeywords: ['Skeptics initially worried', 'amateur records', 'misidentified species'],
      },
      { type: 'slot', slotNumber: 42 },
      {
        type: 'paragraph',
        text: 'Beyond improving accuracy, smartphones have lowered the physical barrier to participation. Photographing a flowering plant or recording an amphibian call automatically stamps each entry with GPS coordinates, elevation, and local weather.',
        clueKeywords: ['smartphones', 'GPS coordinates', 'Photographing'],
      },
      { type: 'slot', slotNumber: 43 },
      {
        type: 'paragraph',
        text: 'Still, technology alone cannot sustain long-term volunteer enthusiasm. Projects that treat contributors merely as unpaid data collectors often suffer steep drop-off rates after the first summer.',
        clueKeywords: ['volunteer enthusiasm', 'unpaid data collectors', 'drop-off rates'],
      },
      { type: 'slot', slotNumber: 44 },
      {
        type: 'paragraph',
        text: 'As climate anomalies grow less predictable, combining professional modeling with hyper-local public observation is shifting from an experiment to standard ecological practice.',
        clueKeywords: ['professional modeling', 'public observation', 'standard ecological practice'],
      },
      { type: 'slot', slotNumber: 45 },
    ],
    options: [
      {
        key: 'A',
        text: 'To address those data-quality doubts, modern platforms now pair automated image recognition with two-tier verification by experienced taxonomists before any sighting enters research datasets.',
        clueKeywords: ['those data-quality doubts', 'two-tier verification', 'taxonomists'],
      },
      {
        key: 'B',
        text: 'By contrast, initiatives that share seasonal maps back with participants—showing how their neighborhood sightings informed a wetland protection bylaw—retain active contributors for years.',
        clueKeywords: ['By contrast', 'share seasonal maps back', 'retain active contributors'],
      },
      {
        key: 'C',
        text: 'That logistical shortfall is precisely why ecologists have increasingly turned to citizen science, enlisting hikers, anglers, and backyard gardeners as distributed sensors.',
        clueKeywords: ['That logistical shortfall', 'citizen science', 'distributed sensors'],
      },
      {
        key: 'D',
        text: 'Deep-sea hydrothermal vents remain largely inaccessible to commercial submersibles due to extreme pressure and prohibitive vessel costs.',
        clueKeywords: ['Deep-sea hydrothermal vents', 'commercial submersibles'],
      },
      {
        key: 'E',
        text: 'Such metadata turns casual afternoon walks into structured time-series evidence, revealing subtle shifts in blooming dates weeks before satellites can detect canopy changes.',
        clueKeywords: ['Such metadata', 'casual afternoon walks', 'structured time-series'],
      },
      {
        key: 'F',
        text: 'In this collaborative model, scientists supply rigorous statistical design while citizens provide the granular geographic reach no single laboratory could ever replicate.',
        clueKeywords: ['this collaborative model', 'statistical design', 'geographic reach'],
      },
      {
        key: 'G',
        text: 'Several museums have begun auctioning duplicate botanical specimens to offset rising heating bills inside historic exhibition halls.',
        clueKeywords: ['auctioning duplicate', 'heating bills'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'C',
        clueKeywords: ['That logistical shortfall', 'citizen science'],
        logicChain:
          '前段尾句指出专业科研团队缺人手缺经费覆盖全域，C 项首句用回指短语 That logistical shortfall（那种后勤人手短缺）精准承接，并引出全文核心主题 citizen science。',
      },
      {
        number: 42,
        answer: 'A',
        clueKeywords: ['those data-quality doubts', 'two-tier verification'],
        logicChain:
          '前段抛出怀疑论者对业余数据误识别与误差的担忧（misidentified species），A 项以 To address those data-quality doubts 直接回应，通过图像识别+分类学家双重核验化解质疑，同时自然过渡到下段 Beyond improving accuracy。',
      },
      {
        number: 43,
        answer: 'E',
        clueKeywords: ['Such metadata', 'GPS coordinates'],
        logicChain:
          '前段尾句列举智能手机自动写入的 GPS 坐标、海拔与天气信息，E 项以 Such metadata（这类元数据）回指前述定位时间戳，说明其如何转化为结构化时间序列证据。',
      },
      {
        number: 44,
        answer: 'B',
        clueKeywords: ['By contrast', 'retain active contributors'],
        logicChain:
          '前段指出把志愿者仅当免费数据采集员的项目流失率极高（steep drop-off rates），B 项用 By contrast 构成正反对照，展示反馈成果地图的项目更能留住长期参与者（retain active contributors）。',
      },
      {
        number: 45,
        answer: 'F',
        clueKeywords: ['this collaborative model', 'geographic reach'],
        logicChain:
          '前段总结专业建模与本地公众观测的结合正成为生态监测常规范式，F 项用 In this collaborative model 总结双方分工互补，完美收束全文。',
      },
    ],
    strategyNote:
      '7选5先圈定选项段首的回指信号词（That shortfall / those doubts / Such metadata / By contrast / this model），逐一向上文尾句精准锚定。',
  },
  {
    id: 'newtype-02',
    kind: 'gap_fill',
    kindLabel: '7选5 选句填空',
    title: 'The Hidden Economics of Open-Source Software Maintenance',
    titleZh: '开源软件维护背后的隐形经济学',
    topic: '数字基础设施',
    intro:
      '阅读下面关于开源软件公共基础设施维护困境的文章，从 A–G 中选择五项填入 [41]–[45] 处。',
    segments: [
      {
        type: 'paragraph',
        text: 'Nearly every modern bank, hospital, and smartphone app rests atop layers of freely available open-source code. Because anyone can download and modify these libraries without licensing fees, executives often assume the underlying software requires little collective upkeep.',
        clueKeywords: ['freely available open-source code', 'little collective upkeep'],
      },
      { type: 'slot', slotNumber: 41 },
      {
        type: 'paragraph',
        text: 'Economists classify open-source components as non-rival public goods: one company copying a cryptographic library does not diminish its availability to another. While that abundance accelerates innovation, it also invites classic free-riding.',
        clueKeywords: ['public goods', 'classic free-riding'],
      },
      { type: 'slot', slotNumber: 42 },
      {
        type: 'paragraph',
        text: 'The danger becomes painfully visible whenever a critical security flaw strikes a tiny, overlooked utility embedded inside millions of servers. Suddenly, enterprises scramble for emergency patches from a volunteer who maintains the project on weekends.',
        clueKeywords: ['critical security flaw', 'volunteer', 'emergency patches'],
      },
      { type: 'slot', slotNumber: 43 },
      {
        type: 'paragraph',
        text: 'Recognizing that fragility, technology consortia and public agencies are experimenting with steadier funding mechanisms. Rather than waiting for crises, they aim to treat core digital libraries much like municipal bridges.',
        clueKeywords: ['steadier funding mechanisms', 'municipal bridges'],
      },
      { type: 'slot', slotNumber: 44 },
      {
        type: 'paragraph',
        text: 'Money alone, however, is not the whole remedy. Maintainers also need institutional backing that shields them from burnout and hostile issue trackers.',
        clueKeywords: ['Money alone', 'burnout', 'institutional backing'],
      },
      { type: 'slot', slotNumber: 45 },
    ],
    options: [
      {
        key: 'A',
        text: 'In reality, digital code decays continuously as operating systems evolve, hardware changes, and new cyber threats emerge—demanding tireless patching by a surprisingly small circle of maintainers.',
        clueKeywords: ['In reality', 'decays continuously', 'small circle of maintainers'],
      },
      {
        key: 'B',
        text: 'One promising model pools modest annual dues from heavy corporate users to pay full-time fellowships and independent security audits for vital dependencies.',
        clueKeywords: ['One promising model', 'annual dues', 'independent security audits'],
      },
      {
        key: 'C',
        text: 'High-profile incidents of this kind have shattered the illusion that "free to use" means "costless to secure," pushing software supply-chain resilience onto boardroom agendas.',
        clueKeywords: ['incidents of this kind', 'costless to secure', 'supply-chain resilience'],
      },
      {
        key: 'D',
        text: 'Firms happily build billion-dollar products atop shared packages while postponing contributions back upstream, hoping rivals will shoulder the thankless maintenance work instead.',
        clueKeywords: ['postponing contributions', 'thankless maintenance work', 'hoping rivals'],
      },
      {
        key: 'E',
        text: 'Granting engineers dedicated paid hours within company time to co-maintain external dependencies spreads the workload and trains a younger generation of stewards.',
        clueKeywords: ['dedicated paid hours', 'spreads the workload', 'younger generation'],
      },
      {
        key: 'F',
        text: 'Early desktop spreadsheets relied on floppy disks whose magnetic coatings degraded rapidly under humid office storage conditions.',
        clueKeywords: ['floppy disks', 'humid office'],
      },
      {
        key: 'G',
        text: 'Most consumers prefer darker screen themes at night because reduced blue light makes reading emails before bedtime more comfortable.',
        clueKeywords: ['darker screen themes', 'blue light'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'A',
        clueKeywords: ['In reality', 'small circle of maintainers'],
        logicChain:
          '首段尾句提到高管误以为开源代码几乎无需维护（assume...little collective upkeep），A 项以 In reality 构成典型「假象—真相」反转，指出代码持续退化且依赖极少数维护者。',
      },
      {
        number: 42,
        answer: 'D',
        clueKeywords: ['postponing contributions', 'hoping rivals'],
        logicChain:
          '前段尾句引出经济学概念 classic free-riding（搭便车），D 项具体展开企业如何搭便车：一边构建高价值产品，一边指望竞争对手去承担吃力不讨好的上游维护。',
      },
      {
        number: 43,
        answer: 'C',
        clueKeywords: ['incidents of this kind', 'costless to secure'],
        logicChain:
          '前段描述百万服务器底层小工具爆出严重漏洞、企业急求兼职志愿者发补丁的危机场景，C 项用 High-profile incidents of this kind 精准回指，点明这类事件击碎了免费即无安全成本的幻觉。',
      },
      {
        number: 44,
        answer: 'B',
        clueKeywords: ['One promising model', 'annual dues'],
        logicChain:
          '前段指出行业联盟与公共机构正在探索更稳定的资助机制（steadier funding mechanisms），B 项以 One promising model 承接并具体举例「企业年费池资助全职研究员与安全审计」。',
      },
      {
        number: 45,
        answer: 'E',
        clueKeywords: ['dedicated paid hours', 'spreads the workload'],
        logicChain:
          '前段强调「仅靠资金不够，还需制度性支持分担倦怠（burnout）」，E 项给出非纯捐款式的制度方案——在公司工时内划出专职维护时间分担负载并培养接班人。',
      },
    ],
    strategyNote:
      '注意「概念抛出→具体阐释」与「误区→In reality 反转」两大英语一高频段落结构，D/F/G 中明显偏离开源维护主线的 F、G 可先划掉排除。',
  },
  {
    id: 'newtype-03',
    kind: 'gap_fill',
    kindLabel: '7选5 选句填空',
    title: 'Why Sleep Consolidation Matters for Creative Problem-Solving',
    titleZh: '睡眠记忆巩固为何决定创造性解题能力',
    topic: '认知神经科学',
    intro:
      '阅读下面关于睡眠与创造性问题解决关系的科普短文，从 A–G 中选出五项填入 [41]–[45] 处。',
    segments: [
      {
        type: 'paragraph',
        text: 'High-stakes exam preparation often glorifies late-night cramming as proof of discipline. Yet cognitive neuroscience suggests that trading sleep for extra review hours frequently backfires on tasks requiring flexible reasoning.',
        clueKeywords: ['late-night cramming', 'trading sleep', 'flexible reasoning'],
      },
      { type: 'slot', slotNumber: 41 },
      {
        type: 'paragraph',
        text: 'During deep non-REM sleep, synchronized slow waves replay newly acquired facts between the hippocampus and the neocortex, stabilizing raw notes into durable long-term memory.',
        clueKeywords: ['deep non-REM sleep', 'hippocampus', 'long-term memory'],
      },
      { type: 'slot', slotNumber: 42 },
      {
        type: 'paragraph',
        text: 'In one celebrated laboratory experiment, volunteers practiced a tedious number-reduction puzzle that secretly contained a hidden shortcut rule. Half the participants were retested after eight hours awake; the other half slept overnight before returning.',
        clueKeywords: ['number-reduction puzzle', 'hidden shortcut rule', 'slept overnight'],
      },
      { type: 'slot', slotNumber: 43 },
      {
        type: 'paragraph',
        text: 'Critically, these insight gains do not require marathon ten-hour slumbers, nor do they rescue material that was never actively engaged beforehand.',
        clueKeywords: ['insight gains', 'never actively engaged beforehand'],
      },
      { type: 'slot', slotNumber: 44 },
      {
        type: 'paragraph',
        text: 'For students tackling dense mathematics proofs or analytical essays, the takeaway is counterintuitive yet practical.',
        clueKeywords: ['takeaway', 'counterintuitive yet practical'],
      },
      { type: 'slot', slotNumber: 45 },
    ],
    options: [
      {
        key: 'A',
        text: 'More than twice as many rested volunteers suddenly spotted the underlying shortcut on the next morning, demonstrating that sleep restructured their mental representation of the task.',
        clueKeywords: ['rested volunteers', 'spotted the underlying shortcut', 'next morning'],
      },
      {
        key: 'B',
        text: 'Rather than being an idle pause, a full night of sleep acts as an active offline editing session in which the brain sorts, prunes, and reconnects the day’s learning.',
        clueKeywords: ['idle pause', 'offline editing session', 'sorts, prunes, and reconnects'],
      },
      {
        key: 'C',
        text: 'Sleep can only recombine patterns that were first encoded through focused wrestling with a problem; passive skimming leaves the overnight processor with thin raw material.',
        clueKeywords: ['encoded through focused wrestling', 'overnight processor', 'thin raw material'],
      },
      {
        key: 'D',
        text: 'REM sleep then adds a complementary twist: heightened associative activity links distant concepts across memory networks, paving the way for unexpected analogies.',
        clueKeywords: ['REM sleep', 'complementary twist', 'distant concepts'],
      },
      {
        key: 'E',
        text: 'Stopping an hour earlier to protect seven to eight hours of regular rest often yields sharper next-day synthesis than pushing fatigued eyes past midnight.',
        clueKeywords: ['Stopping an hour earlier', 'next-day synthesis', 'past midnight'],
      },
      {
        key: 'F',
        text: 'Commercial airlines adjust cabin lighting hues across time zones mainly to streamline meal service schedules for cabin crews.',
        clueKeywords: ['Commercial airlines', 'meal service'],
      },
      {
        key: 'G',
        text: 'Acoustic foam panels installed in recording studios absorb high-frequency echoes without altering room temperature.',
        clueKeywords: ['Acoustic foam panels', 'recording studios'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'B',
        clueKeywords: ['offline editing session', 'sorts, prunes, and reconnects'],
        logicChain:
          '首段指出熬夜刷题适得其反，B 项总起核心机制——睡眠并非停机休眠而是离线整理重连阶段，并为下两段分述非快速眼动睡眠与快速眼动睡眠做总纲铺垫。',
      },
      {
        number: 42,
        answer: 'D',
        clueKeywords: ['REM sleep', 'complementary twist'],
        logicChain:
          '前段介绍 deep non-REM sleep 负责巩固事实记忆，D 项以 REM sleep then adds a complementary twist 无缝衔接睡眠周期的下一阶段，阐明联想与类比洞察来源。',
      },
      {
        number: 43,
        answer: 'A',
        clueKeywords: ['rested volunteers', 'spotted the underlying shortcut'],
        logicChain:
          '前段交代「含隐藏捷径规则的数列实验」分组设计，A 项紧接公布实验结果：睡足的受试者次日发现隐藏捷径的比例高出两倍以上（underlying shortcut 精准词义复现）。',
      },
      {
        number: 44,
        answer: 'C',
        clueKeywords: ['encoded through focused wrestling', 'thin raw material'],
        logicChain:
          '前段强调睡眠顿悟无法挽救「事先从未主动深度投入学习的内容」，C 项顺势阐明原因：睡眠只能重组经专注钻研编码过的模式，浮皮潦草的浏览无法提供有效原料。',
      },
      {
        number: 45,
        answer: 'E',
        clueKeywords: ['Stopping an hour earlier', 'next-day synthesis'],
        logicChain:
          '前段提示「对备考学生的启示反直觉却极实用」，E 项给出具体可落地的作息策略（提前一小时收工保证 7–8 小时睡眠），与首段 late-night cramming 首尾呼应。',
      },
    ],
    strategyNote:
      '科学实验类 7选5 严循「现象反驳→机制分阶段(non-REM/REM)→实验设计→实验结果→前提边界→实践启示」六步逻辑链。',
  },
  {
    id: 'newtype-04',
    kind: 'gap_fill',
    kindLabel: '7选5 选句填空',
    title: 'Restoring Trust in Digital Archives and Historical Memory',
    titleZh: '在数字档案时代重建历史记忆信任',
    topic: '数字人文与档案',
    intro:
      '阅读下面关于数字档案保存与历史文献可信度的短文，从 A–G 中选出五项填入 [41]–[45] 处。',
    segments: [
      {
        type: 'paragraph',
        text: 'We often celebrate the digital era as an age of total recall, assuming that every report, photograph, and government decree uploaded online will remain permanently searchable. Archivists, however, warn that contemporary memory is surprisingly perishable.',
        clueKeywords: ['total recall', 'surprisingly perishable'],
      },
      { type: 'slot', slotNumber: 41 },
      {
        type: 'paragraph',
        text: 'Unlike paper manuscripts, which can survive centuries in a dry cellar with minimal intervention, digital files demand active stewardship. Storage media degrade within a decade, and proprietary file formats fall out of support even faster.',
        clueKeywords: ['Unlike paper manuscripts', 'active stewardship', 'proprietary file formats'],
      },
      { type: 'slot', slotNumber: 42 },
      {
        type: 'paragraph',
        text: 'A second challenge is provenance—proving that a preserved digital document has not been silently altered since its creation. In an era of convincing synthetic media, historians cannot rely on appearance alone.',
        clueKeywords: ['A second challenge', 'provenance', 'silently altered'],
      },
      { type: 'slot', slotNumber: 43 },
      {
        type: 'paragraph',
        text: 'Beyond technical standards, archivists also wrestle with selection. Saving every fleeting social post is neither feasible nor legally permissible, yet deciding what merits preservation inevitably reflects human judgment.',
        clueKeywords: ['selection', 'deciding what merits preservation'],
      },
      { type: 'slot', slotNumber: 44 },
      {
        type: 'paragraph',
        text: 'Protecting tomorrow’s history therefore depends less on buying bigger hard drives than on building durable civic institutions.',
        clueKeywords: ['durable civic institutions', 'bigger hard drives'],
      },
      { type: 'slot', slotNumber: 45 },
    ],
    options: [
      {
        key: 'A',
        text: 'To verify authenticity over decades, libraries now attach cryptographic checksums and transparent custody logs to every ingested record so even a single changed byte triggers an alert.',
        clueKeywords: ['verify authenticity', 'cryptographic checksums', 'changed byte'],
      },
      {
        key: 'B',
        text: 'Websites vanish when domains expire, news organizations reorganize databases, and broken hyperlinks routinely erase primary sources cited in court rulings and academic papers.',
        clueKeywords: ['Websites vanish', 'broken hyperlinks', 'erase primary sources'],
      },
      {
        key: 'C',
        text: 'Consequently, preservationists must periodically migrate collections onto open, non-proprietary formats and maintain geographically separated copies before old hardware disappears.',
        clueKeywords: ['Consequently', 'migrate collections', 'open, non-proprietary formats'],
      },
      {
        key: 'D',
        text: 'Openly documenting those appraisal criteria—and inviting diverse community voices into collection committees—helps guard against leaving marginalized histories blank.',
        clueKeywords: ['those appraisal criteria', 'collection committees', 'marginalized histories'],
      },
      {
        key: 'E',
        text: 'Publicly funded libraries, university repositories, and international web-archiving alliances ensure that collective evidence outlives the commercial platforms that first hosted it.',
        clueKeywords: ['Publicly funded libraries', 'outlives the commercial platforms', 'collective evidence'],
      },
      {
        key: 'F',
        text: 'Vintage mechanical typewriters have surged in popularity among interior designers seeking retro accents for boutique hotels.',
        clueKeywords: ['mechanical typewriters', 'boutique hotels'],
      },
      {
        key: 'G',
        text: 'Solar flare forecasting satellites orbit millions of kilometers from Earth to monitor sudden shifts in interplanetary magnetic fields.',
        clueKeywords: ['Solar flare', 'magnetic fields'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'B',
        clueKeywords: ['Websites vanish', 'broken hyperlinks'],
        logicChain:
          '首段尾句提出当代数字记忆出奇脆弱（surprisingly perishable），B 项立即用域名过期、数据库改版、死链吞噬文献等具体例证坐实「脆弱性」。',
      },
      {
        number: 42,
        answer: 'C',
        clueKeywords: ['Consequently', 'open, non-proprietary formats'],
        logicChain:
          '前段指出存储介质老化与专有格式（proprietary file formats）淘汰过快，C 项用 Consequently 引出对策：定期迁移至开放非专有格式（non-proprietary formats 原词反义复现）并异地备份。',
      },
      {
        number: 43,
        answer: 'A',
        clueKeywords: ['verify authenticity', 'cryptographic checksums'],
        logicChain:
          '前段引出第二个挑战「溯源与防篡改（provenance / silently altered）」，A 项给出加密校验和与监管链日志方案，哪怕改动一字节也能报警。',
      },
      {
        number: 44,
        answer: 'D',
        clueKeywords: ['those appraisal criteria', 'marginalized histories'],
        logicChain:
          '前段讨论筛选难题（deciding what merits preservation 不可避免带有人类主观判断），D 项用 those appraisal criteria 回指筛选标准，主张公开标准并吸纳多元声音。',
      },
      {
        number: 45,
        answer: 'E',
        clueKeywords: ['Publicly funded libraries', 'outlives the commercial platforms'],
        logicChain:
          '前段点明核心在于建设长久公共机构（durable civic institutions），E 项具体列举公立图书馆、高校典藏与国际网页归档联盟，呼应结篇主旨。',
      },
    ],
    strategyNote:
      '本篇体现典型「问题例证→因果对策(Consequently)→并列挑战(A second challenge)→制度收束」框架，紧盯复现词 proprietary / authenticity / criteria 即可零失误。',
  },

  // ---------- 5-7: 段落排序 (ordering) ----------
  {
    id: 'newtype-05',
    kind: 'ordering',
    kindLabel: '段落排序',
    title: 'From Lab Bench to Field Trial: The Evolution of Drought-Tolerant Crops',
    titleZh: '从实验台到大田试验：抗旱作物的育种演进',
    topic: '作物生物学与育种',
    intro:
      '下列 A–G 七个段落原本构成一篇完整文章，其中两个段落的顺序已固定。请将其余五个段落按逻辑顺序填入 [41]–[45] 处。',
    segments: [
      { type: 'fixed_order', fixedOptionKey: 'D', label: '第 1 段（已固定）' },
      { type: 'slot', slotNumber: 41, label: '第 2 段' },
      { type: 'slot', slotNumber: 42, label: '第 3 段' },
      { type: 'slot', slotNumber: 43, label: '第 4 段' },
      { type: 'fixed_order', fixedOptionKey: 'B', label: '第 5 段（已固定）' },
      { type: 'slot', slotNumber: 44, label: '第 6 段' },
      { type: 'slot', slotNumber: 45, label: '第 7 段' },
    ],
    options: [
      {
        key: 'A',
        text: 'To overcome those greenhouse illusions, modern breeding stations now deploy overhead rainout shelters and soil-moisture sensors across multi-year field plots, exposing candidate lines to authentic heat and wind.',
        clueKeywords: ['those greenhouse illusions', 'rainout shelters', 'multi-year field plots'],
      },
      {
        key: 'B',
        text: 'Even when a drought-hardy variety survives open-field testing, however, farmers rarely adopt it unless its grain yield matches standard cultivars during normal rainy seasons.',
        clueKeywords: ['Even when', 'open-field testing', 'normal rainy seasons'],
      },
      {
        key: 'C',
        text: 'At first, geneticists searched for a single "master switch" gene that might keep leaves green when rainfall disappeared. Potted plants engineered with such stress genes often looked impressive inside climate-controlled growth chambers.',
        clueKeywords: ['At first', 'master switch', 'growth chambers'],
      },
      {
        key: 'D',
        text: 'Prolonged dry spells across major grain belts have placed drought tolerance near the top of agricultural science agendas. Yet turning promising molecular discoveries into reliable harvests has proved far subtler than early optimists predicted.',
        clueKeywords: ['drought tolerance', 'molecular discoveries', 'early optimists'],
      },
      {
        key: 'E',
        text: 'Precision gene editing and genomic selection are now helping breeders break that painful yield trade-off by fine-tuning root architecture and stomatal timing rather than permanently throttling growth.',
        clueKeywords: ['that painful yield trade-off', 'root architecture', 'stomatal timing'],
      },
      {
        key: 'F',
        text: 'When those same modified lines were transplanted into real farmland, many stumbled: roots could not reach deep moisture through compacted subsoil, and defensive traits stunted ear development.',
        clueKeywords: ['those same modified lines', 'real farmland', 'stunted ear development'],
      },
      {
        key: 'G',
        text: 'Ultimately, resilient agriculture requires pairing these smarter seeds with local agronomy—mulching, timely sowing, and soil-carbon restoration—so genetic gains translate into steady harvests on the farm.',
        clueKeywords: ['Ultimately', 'these smarter seeds', 'local agronomy'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'C',
        clueKeywords: ['At first', 'early optimists'],
        logicChain:
          '固定第 1 段 D 尾句提到 early optimists（早期乐观者的预测），C 段以时间线索词 At first 顺承回溯早期基因学家寻找「单一主控开关基因」并在人工气候室看似成功的历程。',
      },
      {
        number: 42,
        answer: 'F',
        clueKeywords: ['those same modified lines', 'real farmland'],
        logicChain:
          'C 段尾句描述温室盆栽里的改良株系（Potted plants engineered...），F 段首句以 When those same modified lines were transplanted into real farmland 无缝承接并转折指出大田失利。',
      },
      {
        number: 43,
        answer: 'A',
        clueKeywords: ['those greenhouse illusions', 'multi-year field plots'],
        logicChain:
          'F 段揭露温室与大田落差后，A 段首句用 To overcome those greenhouse illusions 回指温室假象，引出防雨棚与多年大田试验，恰好为固定第 5 段 B 首句 Even when...survives open-field testing 做好铺垫。',
      },
      {
        number: 44,
        answer: 'E',
        clueKeywords: ['that painful yield trade-off', 'root architecture'],
        logicChain:
          '固定第 5 段 B 提出新瓶颈：抗旱品种在丰水年若减产，农民就不愿采用（产量权衡难题）；E 段以 break that painful yield trade-off 精准回指，介绍基因编辑微调根系与气孔节律。',
      },
      {
        number: 45,
        answer: 'G',
        clueKeywords: ['Ultimately', 'these smarter seeds'],
        logicChain:
          'G 段以总结信号词 Ultimately 开头，并用 these smarter seeds 回指 E 段培育的智能抗旱良种，升华至良种与农艺措施结合，完美收尾。',
      },
    ],
    strategyNote:
      '排序题黄金法则：先读固定段首尾句，锁定时间顺序（At first → Ultimately）与强指示代词链（those same modified lines → those greenhouse illusions → that painful yield trade-off → these smarter seeds）。',
  },
  {
    id: 'newtype-06',
    kind: 'ordering',
    kindLabel: '段落排序',
    title: 'How Municipal Libraries Reinvented Civic Space in the Digital Age',
    titleZh: '数字时代城市公共图书馆如何重塑公共空间',
    topic: '公共文化空间',
    intro:
      '下列 A–G 七个段落组成一篇论述城市图书馆转型的文章，其中第 1 段与第 4 段已固定。请将其余五段排入 [41]–[45] 处。',
    segments: [
      { type: 'fixed_order', fixedOptionKey: 'F', label: '第 1 段（已固定）' },
      { type: 'slot', slotNumber: 41, label: '第 2 段' },
      { type: 'slot', slotNumber: 42, label: '第 3 段' },
      { type: 'fixed_order', fixedOptionKey: 'A', label: '第 4 段（已固定）' },
      { type: 'slot', slotNumber: 43, label: '第 5 段' },
      { type: 'slot', slotNumber: 44, label: '第 6 段' },
      { type: 'slot', slotNumber: 45, label: '第 7 段' },
    ],
    options: [
      {
        key: 'A',
        text: 'Expanding beyond books, however, has placed unfamiliar pressure on frontline librarians who were never trained as social workers or digital-literacy counselors.',
        clueKeywords: ['Expanding beyond books', 'unfamiliar pressure', 'frontline librarians'],
      },
      {
        key: 'B',
        text: 'To ease that burden, progressive city councils are now co-locating specialized civic navigators and youth mentors inside branch buildings rather than expecting librarians to handle every social need alone.',
        clueKeywords: ['ease that burden', 'co-locating', 'civic navigators'],
      },
      {
        key: 'C',
        text: 'Yet foot-traffic data from North America and Europe told a surprising counter-story: while print circulation fluctuated, daily visits for study space, Wi-Fi access, and community workshops steadily climbed.',
        clueKeywords: ['surprising counter-story', 'foot-traffic data', 'steadily climbed'],
      },
      {
        key: 'D',
        text: 'Architecture followed that behavioral shift. Renovated branches replaced fortress-like reference desks with sunlit reading tables, soundproof podcast booths, and lending lockers stocked with tools and laptops.',
        clueKeywords: ['that behavioral shift', 'Renovated branches', 'lending lockers'],
      },
      {
        key: 'E',
        text: 'Funding these broader missions remains politically delicate, since municipal auditors still tend to measure library performance using outdated book-checkout tallies.',
        clueKeywords: ['Funding these broader missions', 'outdated book-checkout tallies'],
      },
      {
        key: 'F',
        text: 'When e-books and instant search engines gained mass adoption in the early 2000s, many commentators forecast the quiet obsolescence of neighborhood public libraries.',
        clueKeywords: ['early 2000s', 'forecast the quiet obsolescence', 'public libraries'],
      },
      {
        key: 'G',
        text: 'Cities that adopt fuller civic metrics—tracking digital training hours, heat-wave shelter visits, and quiet-study capacity—consistently discover that public libraries deliver one of the highest social returns per tax dollar.',
        clueKeywords: ['fuller civic metrics', 'highest social returns'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'C',
        clueKeywords: ['surprising counter-story', 'foot-traffic data'],
        logicChain:
          '固定第 1 段 F 交代千禧年初评论员预言图书馆将消亡（forecast...obsolescence），C 段以 Yet...told a surprising counter-story 立刻反驳该预言，指出到馆客流与社区研讨反而稳步上升。',
      },
      {
        number: 42,
        answer: 'D',
        clueKeywords: ['that behavioral shift', 'Renovated branches'],
        logicChain:
          'C 段揭示读者行为转向学习空间与社区活动，D 段以 Architecture followed that behavioral shift 承接，介绍空间改造与工具/笔记本借阅柜，并自然引出固定第 4 段 A 首句 Expanding beyond books。',
      },
      {
        number: 43,
        answer: 'B',
        clueKeywords: ['ease that burden', 'civic navigators'],
        logicChain:
          '固定第 4 段 A 指出超越图书业务给一线馆员带来陌生重压（unfamiliar pressure），B 段用 To ease that burden 精准回指，给出联合派驻社区辅导员的减负举措。',
      },
      {
        number: 44,
        answer: 'E',
        clueKeywords: ['Funding these broader missions', 'outdated book-checkout tallies'],
        logicChain:
          '完成职能与人力讨论后，E 段转向财政考核瓶颈：市政审计仍沿用陈旧的图书借阅量统计（outdated book-checkout tallies）。',
      },
      {
        number: 45,
        answer: 'G',
        clueKeywords: ['fuller civic metrics', 'highest social returns'],
        logicChain:
          'G 段以 adopt fuller civic metrics 直接回应 E 段「陈旧借阅指标」痛点，并用高社会回报率收束全文。',
      },
    ],
    strategyNote:
      '注意「A 固定在第 4 段」将文章天然切为上半场（转型事实与空间升级）和下半场（人员压力→减负→经费考核→新指标），分段求解效率翻倍。',
  },
  {
    id: 'newtype-07',
    kind: 'ordering',
    kindLabel: '段落排序',
    title: 'Tracing the Global Supply Chain of Recycled Battery Minerals',
    titleZh: '追踪再生电池矿产的全球供应链闭环',
    topic: '循环经济与材料',
    intro:
      '下列 A–G 七个段落构成一篇关于动力电池回收闭环的文章，其中第 2 段与第 6 段已固定。请排序填入 [41]–[45] 处。',
    segments: [
      { type: 'slot', slotNumber: 41, label: '第 1 段' },
      { type: 'fixed_order', fixedOptionKey: 'E', label: '第 2 段（已固定）' },
      { type: 'slot', slotNumber: 42, label: '第 3 段' },
      { type: 'slot', slotNumber: 43, label: '第 4 段' },
      { type: 'slot', slotNumber: 44, label: '第 5 段' },
      { type: 'fixed_order', fixedOptionKey: 'C', label: '第 6 段（已固定）' },
      { type: 'slot', slotNumber: 45, label: '第 7 段' },
    ],
    options: [
      {
        key: 'A',
        text: 'Before those materials reach chemical refineries, however, retired packs must first be safely discharged and disassembled—a labor-intensive hurdle complicated by dozens of incompatible glue-sealed casing designs.',
        clueKeywords: ['Before those materials', 'discharged and disassembled', 'incompatible'],
      },
      {
        key: 'B',
        text: 'Electric vehicles cut tailpipe emissions dramatically, yet their lithium-ion batteries still depend on intensive mining of lithium, nickel, and cobalt across ecologically sensitive regions.',
        clueKeywords: ['Electric vehicles', 'intensive mining', 'lithium, nickel, and cobalt'],
      },
      {
        key: 'C',
        text: 'Regulation is now accelerating that design convergence: Europe’s digital "battery passport" mandates QR-coded chemistry disclosures and rising quotas of recycled mineral content in every new vehicle pack.',
        clueKeywords: ['that design convergence', 'battery passport', 'recycled mineral content'],
      },
      {
        key: 'D',
        text: 'Automakers are starting to respond upstream by replacing permanent adhesives with standardized bolted modules, turning disassembly from an hour-long risk into a ten-minute automated sequence.',
        clueKeywords: ['respond upstream', 'standardized bolted modules', 'disassembly'],
      },
      {
        key: 'E',
        text: 'Closing this material loop through large-scale battery recycling promises to ease mining pressure while securing domestic supplies of refined battery metals.',
        clueKeywords: ['Closing this material loop', 'battery recycling', 'refined battery metals'],
      },
      {
        key: 'F',
        text: 'Once dismantled into shredded "black mass," hydrometallurgical plants can already recover over ninety percent of cobalt and nickel at purities rivaling newly mined ore.',
        clueKeywords: ['Once dismantled', 'black mass', 'hydrometallurgical plants'],
      },
      {
        key: 'G',
        text: 'As millions of early electric cars approach retirement in the coming decade, a circular battery economy will shift from an environmental aspiration to a cornerstone of industrial competitiveness.',
        clueKeywords: ['in the coming decade', 'circular battery economy', 'industrial competitiveness'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'B',
        clueKeywords: ['Electric vehicles', 'intensive mining'],
        logicChain:
          '固定第 2 段 E 首句出现 Closing this material loop...ease mining pressure，说明第 1 段必须引出电动车电池依赖高强度采矿的背景，B 段无任何前指词且精准抛出 mining 话题，必居首段。',
      },
      {
        number: 42,
        answer: 'A',
        clueKeywords: ['Before those materials', 'discharged and disassembled'],
        logicChain:
          'E 段尾句提及 refined battery metals（精炼电池金属），A 段首句 Before those materials reach chemical refineries 承接回指，并转折指出拆解前序工序因胶封设计不兼容而受阻。',
      },
      {
        number: 43,
        answer: 'F',
        clueKeywords: ['Once dismantled', 'black mass'],
        logicChain:
          'A 段提出拆解瓶颈（disassembled），F 段以 Once dismantled（一旦完成拆解）顺承工艺流程下一步：粉碎为黑粉后湿法冶金回收率已超九成。',
      },
      {
        number: 44,
        answer: 'D',
        clueKeywords: ['standardized bolted modules', 'respond upstream'],
        logicChain:
          '针对拆解与标准痛点，D 段引出车企上游设计趋同——用标准化螺栓模块替代永久胶粘，从而无缝衔接固定第 6 段 C 首句 accelerating that design convergence（加速这种设计趋同）。',
      },
      {
        number: 45,
        answer: 'G',
        clueKeywords: ['in the coming decade', 'circular battery economy'],
        logicChain:
          'G 段展望未来十年首批电动车退役潮，升华电池循环经济从环保愿景迈向产业竞争力基石，标准收束尾段。',
      },
    ],
    strategyNote:
      '当第 1 段未固定时，先找「零回指、大背景引入」且包含第 2 段回指对象的段落（B 的 mining → E 的 ease mining pressure），再顺工艺链逐段串接。',
  },

  // ---------- 8-10: 小标题匹配 (heading_match) ----------
  {
    id: 'newtype-08',
    kind: 'heading_match',
    kindLabel: '小标题匹配',
    title: 'Five Principles for Designing Resilient Urban Micro-Parks',
    titleZh: '设计高韧性城市口袋公园的五项原则',
    topic: '城市微更新',
    intro:
      '下面文章介绍了城市口袋公园设计的五项核心原则，请从 A–G 七个小标题中为 [41]–[45] 五个段落选出最贴切的标题（两项为干扰项）。',
    segments: [
      {
        type: 'paragraph',
        text: 'Dense cities rarely have vacant estates left for grand central parks. Instead, urbanists are transforming odd-shaped street corners, abandoned transit strips, and underused parking bays into pocket-sized green sanctuaries.',
        clueKeywords: ['pocket-sized green sanctuaries'],
      },
      {
        type: 'slot',
        slotNumber: 41,
        text: 'A micro-park fails if residents hesitate to cross its boundary. Designers therefore replace opaque perimeter hedges with low stone seating walls and open sightlines from adjacent sidewalks, allowing passersby to gauge shade, crowds, and safety at a single glance.',
        clueKeywords: ['open sightlines', 'single glance', 'hesitate to cross'],
      },
      {
        type: 'slot',
        slotNumber: 42,
        text: 'Rather than carpeting a tiny lot with ornamental turf that wilts in August, smart plans layer deep-rooted native perennials, drought-tolerant shrubs, and sunken rain gardens. These multi-tiered plantings cool pavement temperatures while absorbing heavy cloudbursts right where rain falls.',
        clueKeywords: ['native perennials', 'sunken rain gardens', 'absorbing heavy cloudbursts'],
      },
      {
        type: 'slot',
        slotNumber: 43,
        text: 'Fixed wooden benches bolted in rigid rows serve only one posture and quickly discourage conversation. Movable lightweight chairs, terraced steps, and shaded ledges let elderly neighbors form small circles while office workers eat lunch undisturbed nearby.',
        clueKeywords: ['Movable lightweight chairs', 'terraced steps', 'form small circles'],
      },
      {
        type: 'slot',
        slotNumber: 44,
        text: 'Even the most inventive landscape deteriorates within two years if responsibility disappears after ribbon-cutting. Successful neighborhoods pair municipal watering budgets with local shopkeeper associations or school eco-clubs that adopt simple seasonal upkeep tasks.',
        clueKeywords: ['responsibility disappears', 'local shopkeeper associations', 'seasonal upkeep'],
      },
      {
        type: 'slot',
        slotNumber: 45,
        text: 'A small square feels lifeless if it caters exclusively to midday sunbathers. Adding warm, low-glare path lighting, a sheltered bulletin board, and winter-blooming evergreens stretches daily use from dawn commutes into early evening strolls across all four seasons.',
        clueKeywords: ['low-glare path lighting', 'winter-blooming evergreens', 'all four seasons'],
      },
    ],
    options: [
      {
        key: 'A',
        text: 'Build flexible seating for diverse social rhythms',
        clueKeywords: ['flexible seating', 'social'],
      },
      {
        key: 'B',
        text: 'Guarantee long-term stewardship through shared governance',
        clueKeywords: ['long-term stewardship', 'shared governance'],
      },
      {
        key: 'C',
        text: 'Keep edges transparent so entry feels effortless',
        clueKeywords: ['edges transparent', 'entry'],
      },
      {
        key: 'D',
        text: 'Restrict commercial cafes within two blocks of public plazas',
        clueKeywords: ['Restrict commercial cafes'],
      },
      {
        key: 'E',
        text: 'Layer native ecology to handle heat and stormwater',
        clueKeywords: ['native ecology', 'stormwater'],
      },
      {
        key: 'F',
        text: 'Design for round-the-clock and four-season vitality',
        clueKeywords: ['round-the-clock', 'four-season'],
      },
      {
        key: 'G',
        text: 'Preserve underground utility cables for future metro tunnels',
        clueKeywords: ['underground utility cables'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'C',
        clueKeywords: ['open sightlines', 'edges transparent'],
        logicChain:
          '本段核心讲拆除遮挡视线的绿篱、保留通透边界视线（open sightlines）让路人一眼看清安全与树荫从而放心进入，与 C 项 edges transparent / entry 高度对应。',
      },
      {
        number: 42,
        answer: 'E',
        clueKeywords: ['native perennials', 'sunken rain gardens'],
        logicChain:
          '本段围绕多层乡土植被与下沉雨水花园降温滞洪展开，与 E 项 Layer native ecology / heat and stormwater 逐词同义改写。',
      },
      {
        number: 43,
        answer: 'A',
        clueKeywords: ['Movable lightweight chairs', 'flexible seating'],
        logicChain:
          '本段对比呆板固定长椅与可移动轻便座椅、台阶坐阶，满足老人围坐与上班族独处等多元社交节奏，精准匹配 A 项 flexible seating。',
      },
      {
        number: 44,
        answer: 'B',
        clueKeywords: ['seasonal upkeep', 'long-term stewardship'],
        logicChain:
          '本段强调剪彩后不能无人管护，需将市政浇水预算与沿街商户协会、校园生态社团共治结合，对应 B 项 long-term stewardship / shared governance。',
      },
      {
        number: 45,
        answer: 'F',
        clueKeywords: ['all four seasons', 'round-the-clock'],
        logicChain:
          '本段通过柔和夜灯与冬季常绿植物把使用时长延伸至早晚全天候和一年四季（dawn...evening / all four seasons），锁定 F 项。',
      },
    ],
    strategyNote:
      '小标题匹配忌盯局部细节词，要抓每段「核心对策主干 + 高频同义改写」（如 open sightlines → edges transparent、movable chairs → flexible seating）。',
  },
  {
    id: 'newtype-09',
    kind: 'heading_match',
    kindLabel: '小标题匹配',
    title: 'Rethinking University Assessment in an AI-Assisted Classroom',
    titleZh: '人工智能辅助课堂下的高校学业评估重构',
    topic: '高等教育评估',
    intro:
      '下面文章探讨生成式 AI 普及后高校重塑课程考核的五条路径，请从 A–G 中为 [41]–[45] 各段匹配最佳小标题。',
    segments: [
      {
        type: 'paragraph',
        text: 'When fluent essays can be drafted in seconds by language models, take-home writing prompts alone no longer guarantee that a student actually wrestled with the underlying ideas. Universities are moving past simple bans toward smarter assessment designs.',
        clueKeywords: ['smarter assessment designs'],
      },
      {
        type: 'slot',
        slotNumber: 41,
        text: 'Instead of grading only a polished final paper submitted on the last day of term, instructors increasingly evaluate staged milestones: raw reading annotations, early outlines, revision logs, and brief notes explaining why an initial hypothesis changed.',
        clueKeywords: ['staged milestones', 'revision logs', 'not only a polished final paper'],
      },
      {
        type: 'slot',
        slotNumber: 42,
        text: 'A ten-minute structured oral defense quickly separates genuine mastery from borrowed prose. When professors ask follow-up questions about why a particular dataset was filtered or how a counterargument undermines a claim, students must think on their feet.',
        clueKeywords: ['oral defense', 'follow-up questions', 'think on their feet'],
      },
      {
        type: 'slot',
        slotNumber: 43,
        text: 'Generic prompts such as "summarize the causes of inflation" invite effortless automation. Assignments anchored in local fieldwork, live laboratory anomalies, or specific class seminar debates require context that no off-the-shelf chatbot possesses.',
        clueKeywords: ['local fieldwork', 'live laboratory anomalies', 'class seminar debates'],
      },
      {
        type: 'slot',
        slotNumber: 44,
        text: 'Rather than pretending automated tools do not exist, some departments build critical AI auditing directly into coursework. Students generate a draft summary, then earn their grade by spotting subtle fabrications, verifying citations, and rewriting weak logic.',
        clueKeywords: ['critical AI auditing', 'spotting subtle fabrications', 'verifying citations'],
      },
      {
        type: 'slot',
        slotNumber: 45,
        text: 'Ambiguous policies leave conscientious learners anxious while bold shortcuts go unchecked. Effective syllabi publish a traffic-light table specifying exactly which tasks forbid assistance, which permit grammar checks, and how any tool use must be disclosed.',
        clueKeywords: ['Ambiguous policies', 'traffic-light table', 'must be disclosed'],
      },
    ],
    options: [
      {
        key: 'A',
        text: 'Anchor tasks in local data and shared classroom context',
        clueKeywords: ['local data', 'classroom context'],
      },
      {
        key: 'B',
        text: 'Turn AI critique and fact-checking into an explicit skill',
        clueKeywords: ['AI critique', 'fact-checking'],
      },
      {
        key: 'C',
        text: 'Shift weight from final products to visible thinking process',
        clueKeywords: ['final products', 'visible thinking process'],
      },
      {
        key: 'D',
        text: 'Eliminate all written homework in favor of multiple-choice quizzes',
        clueKeywords: ['multiple-choice quizzes'],
      },
      {
        key: 'E',
        text: 'Publish crystal-clear boundaries and disclosure rules',
        clueKeywords: ['crystal-clear boundaries', 'disclosure rules'],
      },
      {
        key: 'F',
        text: 'Use brief interactive conversations to verify real ownership',
        clueKeywords: ['interactive conversations', 'verify real ownership'],
      },
      {
        key: 'G',
        text: 'Mandate identical campus laptop hardware for every freshman',
        clueKeywords: ['identical campus laptop'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'C',
        clueKeywords: ['staged milestones', 'visible thinking process'],
        logicChain:
          '本段主张不单凭期末终稿打分，而是评估阅读批注、初纲、修改日志等分阶段过程材料，与 C 项 Shift weight from final products to visible thinking process 精准对应。',
      },
      {
        number: 42,
        answer: 'F',
        clueKeywords: ['oral defense', 'interactive conversations'],
        logicChain:
          '本段强调十分钟结构化口头答辩和现场追问能迅速检验真实掌握度，对应 F 项 brief interactive conversations / verify real ownership。',
      },
      {
        number: 43,
        answer: 'A',
        clueKeywords: ['local fieldwork', 'classroom context'],
        logicChain:
          '本段对比泛泛题目与扎根本地田野调查、实时实验异常和课堂研讨语境的作业，直接锁定 A 项 local data and shared classroom context。',
      },
      {
        number: 44,
        answer: 'B',
        clueKeywords: ['critical AI auditing', 'fact-checking'],
        logicChain:
          '本段介绍让学生给 AI 草稿挑刺、核查伪造引文并重写薄弱逻辑，对应 B 项 AI critique and fact-checking。',
      },
      {
        number: 45,
        answer: 'E',
        clueKeywords: ['traffic-light table', 'disclosure rules'],
        logicChain:
          '本段批判模糊政策并推荐在教学大纲中用红绿灯表格明晰禁用/允许边界与披露规范，匹配 E 项 crystal-clear boundaries and disclosure rules。',
      },
    ],
    strategyNote:
      '警惕绝对化干扰项（如 D 项 Eliminate all written homework），正文强调的是多维组合评估而非一刀切取消写作。',
  },
  {
    id: 'newtype-10',
    kind: 'heading_match',
    kindLabel: '小标题匹配',
    title: 'Practical Pathways to Cut Food Waste Across Modern Cities',
    titleZh: '现代城市减少食物浪费的五条务实路径',
    topic: '可持续食物系统',
    intro:
      '下面文章阐述城市削减食物浪费的五个切入点，请从 A–G 七个小标题中为 [41]–[45] 段选出最匹配的标题。',
    segments: [
      {
        type: 'paragraph',
        text: 'Roughly a third of edible food produced worldwide never reaches a plate, squandering farmland, irrigation water, and transport fuel while releasing methane in landfills. Cities are discovering practical levers along the entire food chain.',
        clueKeywords: ['entire food chain'],
      },
      {
        type: 'slot',
        slotNumber: 41,
        text: 'Confusing phrases such as "sell by," "display until," and "best before" prompt households to discard perfectly wholesome yogurt and dry pasta every day. Standardizing labels into just two plain terms—one for peak flavor and one for genuine safety—dramatically curbs unnecessary bin trips.',
        clueKeywords: ['Confusing phrases', 'Standardizing labels', 'genuine safety'],
      },
      {
        type: 'slot',
        slotNumber: 42,
        text: 'Supermarkets traditionally wait until produce starts wilting before slashing prices. Dynamic barcode systems now automatically trim prices by twenty to fifty percent as items near their freshness window, matching budget-conscious shoppers with surplus goods before closure.',
        clueKeywords: ['Dynamic barcode systems', 'trim prices', 'freshness window'],
      },
      {
        type: 'slot',
        slotNumber: 43,
        text: 'University cafeterias and hotel buffets frequently discover that simply shrinking tray sizes and offering half-portion defaults cuts plate leftovers by nearly a quarter without lowering diner satisfaction.',
        clueKeywords: ['shrinking tray sizes', 'half-portion defaults', 'plate leftovers'],
      },
      {
        type: 'slot',
        slotNumber: 44,
        text: 'Restaurants and bakeries often hesitate to donate unsold evening meals out of fear of lawsuits. Clear "Good Samaritan" liability shields paired with refrigerated mobile apps connect surplus kitchens to neighborhood shelters within minutes.',
        clueKeywords: ['fear of lawsuits', 'liability shields', 'neighborhood shelters'],
      },
      {
        type: 'slot',
        slotNumber: 45,
        text: 'Even the tightest prevention leaves coffee grounds, fruit peels, and unavoidable kitchen scraps. Curbside organic collection feeds anaerobic digesters that convert those unavoidable residues into clean biogas and nutrient-rich compost for regional farms.',
        clueKeywords: ['unavoidable kitchen scraps', 'anaerobic digesters', 'biogas and nutrient-rich compost'],
      },
    ],
    options: [
      {
        key: 'A',
        text: 'Use smart markdowns to clear perishable stock early',
        clueKeywords: ['smart markdowns', 'perishable stock'],
      },
      {
        key: 'B',
        text: 'Remove legal friction from surplus food donations',
        clueKeywords: ['legal friction', 'donations'],
      },
      {
        key: 'C',
        text: 'Turn unavoidable scraps into energy and soil nutrients',
        clueKeywords: ['unavoidable scraps', 'energy and soil nutrients'],
      },
      {
        key: 'D',
        text: 'Simplify date labels so safety and quality stay distinct',
        clueKeywords: ['date labels', 'safety and quality'],
      },
      {
        key: 'E',
        text: 'Redesign dining defaults to prevent oversized servings',
        clueKeywords: ['dining defaults', 'oversized servings'],
      },
      {
        key: 'F',
        text: 'Replace urban grocery stores with centralized grain silos',
        clueKeywords: ['centralized grain silos'],
      },
      {
        key: 'G',
        text: 'Ban home refrigerators larger than three hundred liters',
        clueKeywords: ['Ban home refrigerators'],
      },
    ],
    blanks: [
      {
        number: 41,
        answer: 'D',
        clueKeywords: ['Standardizing labels', 'date labels'],
        logicChain:
          '本段聚焦混乱保质期措辞导致误扔食物，主张统一简化为「最佳赏味」与「真正安全」两类简明标签，与 D 项 Simplify date labels 精准契合。',
      },
      {
        number: 42,
        answer: 'A',
        clueKeywords: ['Dynamic barcode systems', 'smart markdowns'],
        logicChain:
          '本段介绍动态条码临期自动阶梯降价（trim prices），让临期生鲜提前售出，同义改写为 A 项 smart markdowns。',
      },
      {
        number: 43,
        answer: 'E',
        clueKeywords: ['half-portion defaults', 'dining defaults'],
        logicChain:
          '本段通过缩小餐盘与默认半份选项减少食堂和自助餐剩菜，直接对应 E 项 Redesign dining defaults。',
      },
      {
        number: 44,
        answer: 'B',
        clueKeywords: ['liability shields', 'legal friction'],
        logicChain:
          '本段指出餐厅因畏惧诉讼不敢捐赠余餐，以好撒玛利亚人免责条款扫除法律顾虑，对应 B 项 Remove legal friction from surplus food donations。',
      },
      {
        number: 45,
        answer: 'C',
        clueKeywords: ['unavoidable kitchen scraps', 'biogas and nutrient-rich compost'],
        logicChain:
          '本段处理咖啡渣、果皮等不可避免的厨余残渣，借厌氧消化转化为沼气能源与堆肥养分，精准匹配 C 项。',
      },
    ],
    strategyNote:
      '本篇五段按「家庭标签→商超定价→餐饮分量→公益捐赠→末端转化」全链条展开，抓准每段核心动词即可稳拿满分。',
  },
];

// ============================================================================
// PART III: Part C 篇章翻译 ENG1_TRANSLATION_SETS (10 套 × 5 句 = 50 句)
// ============================================================================

export const ENG1_TRANSLATION_SETS: Eng1TranslationSet[] = [
  {
    id: 'trans-01',
    title: 'The Myth of Purely Neutral Observation in Science',
    titleZh: '科学中「纯粹中立观察」的迷思',
    topic: '科学哲学与方法论',
    contextPassage:
      'Popular accounts of discovery often depict researchers as passive cameras who simply record facts before drawing conclusions. (46) Yet historians of science have repeatedly demonstrated that the selection of which phenomena merit close measurement is always guided by theoretical assumptions already held in the observer’s mind. Even instrument design reflects prior bets about what signals matter and what counts as background noise. (47) Data that appear self-evident to a modern biologist would once have been dismissed as irrelevant distortion by scholars working within an older conceptual framework. This does not mean scientific evidence is merely subjective opinion. (48) Rather, objectivity is achieved not by stripping researchers of every expectation, but by exposing those expectations to disciplined scrutiny from independent peers. When different laboratories test the same claim with distinct tools, hidden biases gradually surface. (49) Consequently, the reliability of scientific knowledge rests far less on the flawless neutrality of any single individual than on the collective correction built into open inquiry. (50) Students who grasp this dynamic learn to read textbooks not as finished monuments of certainty, but as living records of arguments that have survived rigorous testing.',
    discourseTip:
      '科学哲学类翻译常见大量抽象名词作主语（selection, reliability, neutrality）与被动结构（is achieved, would have been dismissed），翻译时务必化静为动、被动转主动，避免欧化直译。',
    sentences: [
      {
        id: 'trans-01-46',
        number: 46,
        english:
          'Yet historians of science have repeatedly demonstrated that the selection of which phenomena merit close measurement is always guided by theoretical assumptions already held in the observer’s mind.',
        referenceZh:
          '然而，科学史学家一再证明，选择哪些现象值得严密测量，始终受观察者头脑中既有理论假设的引导。',
        scoringKeywords: ['科学史学家', '现象值得严密测量', '既有理论假设', '引导'],
        keywordAliases: {
          科学史学家: ['科学史学家', '科学史学者', '科学史研究者'],
          现象值得严密测量: ['现象值得', '严密测量', '仔细测量', '精确测量', '深入测量'],
          既有理论假设: ['理论假设', '既有假设', '先入理论', '已有理论假设'],
          引导: ['引导', '指导', '支配', '主导'],
        },
        techniques: ['抽象名词动译', '被动转主动', '定语从句前置拆分'],
        techniqueNote:
          'the selection of... 抽象名词动译为「选择……」；already held in the observer’s mind 后置分词定语前置为「观察者头脑中既有的」；is guided by 译作「受……引导」避免生硬「被引导」。',
      },
      {
        id: 'trans-01-47',
        number: 47,
        english:
          'Data that appear self-evident to a modern biologist would once have been dismissed as irrelevant distortion by scholars working within an older conceptual framework.',
        referenceZh:
          '在现代生物学家看来显而易见的数据，曾会被身处旧有概念框架内的学者斥为无关的失真干扰。',
        scoringKeywords: ['显而易见', '现代生物学家', '旧有概念框架', '斥为无关'],
        keywordAliases: {
          显而易见: ['显而易见', '不言自明', '一目了然', '理所当然'],
          现代生物学家: ['现代生物学家', '当代生物学家', '现代生物学者'],
          旧有概念框架: ['概念框架', '旧框架', '旧观念框架', '旧有理论框架'],
          斥为无关: ['斥为', '视作无关', '当成无关', '当作无关', '排除', '忽略'],
        },
        techniques: ['定语从句前置拆分', '被动转主动'],
        techniqueNote:
          '定语从句 that appear self-evident to a modern biologist 前置为「在现代生物学家看来显而易见的」；working within... 作 scholars 定语前置，保留虚拟语气「曾会被……斥为」。',
      },
      {
        id: 'trans-01-48',
        number: 48,
        english:
          'Rather, objectivity is achieved not by stripping researchers of every expectation, but by exposing those expectations to disciplined scrutiny from independent peers.',
        referenceZh:
          '相反，客观性的实现并非靠剥夺研究者的所有预期，而是将那些预期置于独立同行的严格审视之下。',
        scoringKeywords: ['客观性', '并非', '剥夺', '独立同行', '严格审视'],
        keywordAliases: {
          客观性: ['客观性', '客观'],
          并非: ['并非', '不是', '并不是'],
          剥夺: ['剥夺', '清除', '消除', '去除', '剥离'],
          独立同行: ['独立同行', '独立学者', '同行'],
          严格审视: ['严格审视', '严谨审查', '严格检验', '规范审查', '审视'],
        },
        techniques: ['被动转主动', '熟词僻义与引申'],
        techniqueNote:
          '精准识别 not by ... but by ... 递进否定对照，strip sb. of sth. 译作「剥夺某人的……」，disciplined scrutiny 译为「严格/规范审视」而非机械「有纪律的」。',
      },
      {
        id: 'trans-01-49',
        number: 49,
        english:
          'Consequently, the reliability of scientific knowledge rests far less on the flawless neutrality of any single individual than on the collective correction built into open inquiry.',
        referenceZh:
          '因此，科学知识的可靠性远不在于任何单个个体的绝对中立，而更多取决于开放探究中内嵌的集体纠错机制。',
        scoringKeywords: ['科学知识的可靠性', '单个个体', '绝对中立', '集体纠错', '开放探究'],
        keywordAliases: {
          科学知识的可靠性: ['可靠性', '可信度', '科学知识'],
          单个个体: ['单个个体', '单个研究者', '某个人', '单个人', '个体'],
          绝对中立: ['绝对中立', '完美中立', '毫无瑕疵的中立', '完全中立', '中立'],
          集体纠错: ['集体纠错', '共同纠错', '集体修正', '群体纠错'],
          开放探究: ['开放探究', '公开探索', '开放研究', '公开探究'],
        },
        techniques: ['否定转移与反译', '抽象名词动译'],
        techniqueNote:
          'rests far less on A than on B 译为「远不在于 A，而更多取决于 B」；flawless neutrality 意译为「绝对中立」；built into 译为「内嵌于……的」。',
      },
      {
        id: 'trans-01-50',
        number: 50,
        english:
          'Students who grasp this dynamic learn to read textbooks not as finished monuments of certainty, but as living records of arguments that have survived rigorous testing.',
        referenceZh:
          '理解这一动态过程的学生会学会不再将教科书视作确定无疑的既成丰碑，而是将其读作经受住严苛检验的鲜活论证记录。',
        scoringKeywords: ['动态过程', '教科书', '丰碑', '严苛检验', '鲜活论证记录'],
        keywordAliases: {
          动态过程: ['动态过程', '动态机制', '运作规律', '这一规律', '这一动态'],
          教科书: ['教科书', '教材', '课本'],
          丰碑: ['丰碑', '纪念碑', '定论', '终极定论'],
          严苛检验: ['严苛检验', '严格检验', '严格测试', '严密检验', '考验'],
          鲜活论证记录: ['鲜活记录', '鲜活的论证', '论证记录', '活记录', '鲜活'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          'this dynamic 作名词指「这一动态过程/互动机制」；living records 译作「鲜活记录」，定语从句 that have survived rigorous testing 前置作修饰语。',
      },
    ],
  },
  {
    id: 'trans-02',
    title: 'Why Literary Translation Always Reshapes Meaning',
    titleZh: '文学翻译为何总在重塑意义',
    topic: '语言与翻译文化',
    contextPassage:
      'Readers who encounter a foreign novel in translation often imagine the translator as an invisible pane of glass transmitting the original untouched. (46) In practice, every language divides human experience along slightly different seams, forcing translators to make constant interpretive choices that no dictionary can settle automatically. Even simple pronouns encode hierarchy, intimacy, or regional rhythm that vanish if rendered mechanically. (47) A version that clings rigidly to surface word order frequently betrays the emotional cadence that made the source text compelling in the first place. Good translators therefore negotiate between fidelity and vitality. (48) What is lost in literal equivalence can often be recovered through imaginative shifts in syntax, imagery, or pacing that echo the author’s intent. Because cultural expectations also evolve over decades, no single rendering remains final forever. (49) Re-translating a classic every generation is not an admission that earlier scholars failed, but a reminder that living works speak differently to changing audiences. (50) Seen in this light, translation ceases to be a pale copy of literature and emerges instead as a creative bridge across time and language.',
    discourseTip:
      '人文评论类篇章善用隐喻（seams, cadence, pale copy），切忌生硬字面直译，要把比喻自然融入流畅汉语表达。',
    sentences: [
      {
        id: 'trans-02-46',
        number: 46,
        english:
          'In practice, every language divides human experience along slightly different seams, forcing translators to make constant interpretive choices that no dictionary can settle automatically.',
        referenceZh:
          '在实践中，每种语言都沿着略微不同的脉络切分人类经验，迫使译者不断做出任何词典都无法自动裁决的阐释性抉择。',
        scoringKeywords: ['切分人类经验', '迫使译者', '无法自动裁决', '阐释性抉择'],
        keywordAliases: {
          切分人类经验: ['切分人类经验', '划分人类经验', '切割人类经验', '人类经验'],
          迫使译者: ['迫使译者', '迫使翻译者', '让译者不得不', '促使译者'],
          无法自动裁决: ['词典无法', '字典无法', '词典都无法', '自动解决', '自动裁决'],
          阐释性抉择: ['阐释性抉择', '解释性选择', '阐释选择', '诠释选择', '抉择'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          'seams 原指「接缝」，此处引申为「脉络/界线」；forcing... 现在分词短语表结果顺译；定语从句 that no dictionary can settle automatically 前置修饰 choices。',
      },
      {
        id: 'trans-02-47',
        number: 47,
        english:
          'A version that clings rigidly to surface word order frequently betrays the emotional cadence that made the source text compelling in the first place.',
        referenceZh:
          '死守表层词序的译本，往往会背离最初令原文动人心弦的情感韵律。',
        scoringKeywords: ['死守表层词序', '译本', '背离', '情感韵律', '动人心弦'],
        keywordAliases: {
          死守表层词序: ['表层词序', '字面词序', '僵化遵循词序', '拘泥于词序', '词序'],
          译本: ['译本', '译文', '翻译版本'],
          背离: ['背离', '背叛', '破坏', '丧失', '违背'],
          情感韵律: ['情感韵律', '情感节奏', '情绪节奏', '韵律'],
          动人心弦: ['动人心弦', '引人入胜', '有感染力', '打动人心', '有吸引力'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          'cling rigidly to 译为四字结构「死守/拘泥于」；betray 译为「背离/辜负」；in the first place 译为「最初/原本」。',
      },
      {
        id: 'trans-02-48',
        number: 48,
        english:
          'What is lost in literal equivalence can often be recovered through imaginative shifts in syntax, imagery, or pacing that echo the author’s intent.',
        referenceZh:
          '字面对应中所损失的韵味，往往可以通过呼应作者意图的句法、意象或节奏上的巧妙变通加以弥补。',
        scoringKeywords: ['字面对应', '损失', '巧妙变通', '句法', '呼应作者意图'],
        keywordAliases: {
          字面对应: ['字面对应', '字面对等', '直译对等', '字面等价'],
          损失: ['损失', '失去', '丢失', '流失'],
          巧妙变通: ['巧妙变通', '富有想象力的转换', '创造性调整', '灵活转换', '弥补', '挽回'],
          句法: ['句法', '意象', '节奏'],
          呼应作者意图: ['呼应作者意图', '契合作者意图', '体现作者意图', '作者意图'],
        },
        techniques: ['被动转主动', '定语从句前置拆分'],
        techniqueNote:
          'What is lost 主语从句按汉语习惯补出范畴词「韵味/意味」；can be recovered 译为「得以弥补」；尾部的定语从句前置修饰 shifts。',
      },
      {
        id: 'trans-02-49',
        number: 49,
        english:
          'Re-translating a classic every generation is not an admission that earlier scholars failed, but a reminder that living works speak differently to changing audiences.',
        referenceZh:
          '每隔一代人重译经典，并非承认前辈学者失败了，而是提醒我们：鲜活的作品会对不断变化的读者诉说不同的心声。',
        scoringKeywords: ['重译经典', '并非承认', '前辈学者失败', '鲜活的作品', '不断变化的读者'],
        keywordAliases: {
          重译经典: ['重译经典', '重新翻译经典', '重译名著'],
          并非承认: ['并非承认', '不是承认', '并不是承认'],
          前辈学者失败: ['前辈学者', '早期学者', '前人', '失败'],
          鲜活的作品: ['鲜活的作品', '有生命力的作品', '活的作品', '经典作品'],
          不断变化的读者: ['不断变化的读者', '不同时代的读者', '变化的受众', '变化的读者'],
        },
        techniques: ['抽象名词动译', '否定转移与反译'],
        techniqueNote:
          'not an admission that... but a reminder that... 两个抽象名词动译为「并非承认……而是提醒……」；两个同位语从句顺译成清晰中文小句。',
      },
      {
        id: 'trans-02-50',
        number: 50,
        english:
          'Seen in this light, translation ceases to be a pale copy of literature and emerges instead as a creative bridge across time and language.',
        referenceZh:
          '从这一角度来看，翻译不再是文学苍白的摹本，反而成为跨越时间与语言的创造性桥梁。',
        scoringKeywords: ['从这一角度', '不再是', '苍白的摹本', '跨越时间与语言', '创造性桥梁'],
        keywordAliases: {
          从这一角度: ['从这一角度', '由此看来', '从这个角度', '以此观之'],
          不再是: ['不再是', '不再只是', '不再成为'],
          苍白的摹本: ['苍白的摹本', '苍白的复制品', '乏味的仿制品', '苍白副本'],
          跨越时间与语言: ['跨越时间与语言', '跨越时空与语言', '时间与语言'],
          创造性桥梁: ['创造性桥梁', '富有创造力的桥梁', '创意桥梁', '桥梁'],
        },
        techniques: ['熟词僻义与引申', '被动转主动'],
        techniqueNote:
          'Seen in this light 为英语一高频状语，固定译作「从这一角度来看/由此观之」；ceases to be 译为「不再是」，emerges as 译为「显现为/成为」。',
      },
    ],
  },
  {
    id: 'trans-03',
    title: 'How Digital Archives Redefine Collective Memory',
    titleZh: '数字档案如何重新定义集体记忆',
    topic: '数字人文与社会记忆',
    contextPassage:
      'For centuries, writing history meant sifting through fragile letters and official ledgers locked inside capital-city vaults. (46) The mass digitization of newspapers, diaries, and parish registers has widened historical inquiry to voices that traditional chronicles routinely left out. Yet abundance introduces puzzles of its own. (47) Keyword search allows researchers to locate a single phrase across millions of pages in seconds, but it can also tempt them to tear quotations out of their wider social context. Algorithms quietly rank what appears on the first screen, shaping which stories feel central and which fade into obscurity. (48) Unless scholars remain attentive to what was never scanned in the first place, digital convenience may create the illusion of completeness where deep archival gaps persist. Preservation requires equally deliberate care. (49) Ensuring that today’s electronic records remain readable fifty years from now demands sustained public investment rather than reliance on short-lived commercial platforms. (50) Ultimately, technology can multiply our access to the past, yet only critical human judgment can turn raw records into trustworthy collective memory.',
    discourseTip:
      '本篇逻辑围绕「数字化扩容→检索去语境风险→遗漏盲区→长期保存投资→人的判断」递进，注意把抽象主语（abundance, convenience, reliance）化为动词短语。',
    sentences: [
      {
        id: 'trans-03-46',
        number: 46,
        english:
          'The mass digitization of newspapers, diaries, and parish registers has widened historical inquiry to voices that traditional chronicles routinely left out.',
        referenceZh:
          '报纸、日记与教区登记册的大规模数字化，将历史探究的视野拓宽至传统编年史惯常遗漏的群体声音。',
        scoringKeywords: ['大规模数字化', '历史探究', '传统编年史', '惯常遗漏'],
        keywordAliases: {
          大规模数字化: ['大规模数字化', '批量数字化', '数字化'],
          历史探究: ['历史探究', '历史研究', '历史调查'],
          传统编年史: ['传统编年史', '传统史书', '传统记载', '编年史'],
          惯常遗漏: ['惯常遗漏', '常常遗漏', '往往忽略', '一贯忽视', '遗漏', '忽略'],
        },
        techniques: ['定语从句前置拆分', '抽象名词动译'],
        techniqueNote:
          'widened...to voices 补出搭配词「视野拓宽至……群体声音」；定语从句 that traditional chronicles routinely left out 前置译为「传统编年史惯常遗漏的」。',
      },
      {
        id: 'trans-03-47',
        number: 47,
        english:
          'Keyword search allows researchers to locate a single phrase across millions of pages in seconds, but it can also tempt them to tear quotations out of their wider social context.',
        referenceZh:
          '关键词检索让研究者能在几秒内从数百万页文献中定位单个词组，但也可能诱使他们将引文从更广阔的社会语境中割裂出来。',
        scoringKeywords: ['关键词检索', '数百万页', '诱使', '割裂', '更广阔的社会语境'],
        keywordAliases: {
          关键词检索: ['关键词检索', '关键词搜索'],
          数百万页: ['数百万页', '百万页'],
          诱使: ['诱使', '诱导', '促使', '引诱'],
          割裂: ['割裂', '剥离', '抽离', '脱离', '断章取义'],
          更广阔的社会语境: ['社会语境', '社会背景', '广阔语境'],
        },
        techniques: ['熟词僻义与引申', '长状语语序重组'],
        techniqueNote:
          '时间状语 in seconds 与地点状语 across millions of pages 前置到动词「定位」之前；tear...out of context 译为「从……语境中割裂/剥离出来」。',
      },
      {
        id: 'trans-03-48',
        number: 48,
        english:
          'Unless scholars remain attentive to what was never scanned in the first place, digital convenience may create the illusion of completeness where deep archival gaps persist.',
        referenceZh:
          '除非学者始终留意那些起初就未被扫描的文献，否则数字化便利可能会在档案缺口依然深重之处制造出完整无缺的错觉。',
        scoringKeywords: ['除非', '未被扫描', '数字化便利', '完整无缺的错觉', '档案缺口'],
        keywordAliases: {
          除非: ['除非', '如果学者不', '若不'],
          未被扫描: ['未被扫描', '从未扫描', '没被扫描', '未扫描'],
          数字化便利: ['数字化便利', '数字便利', '数字化的便捷'],
          完整无缺的错觉: ['完整的错觉', '完整无缺的错觉', '全面性的假象', '完整假象', '错觉'],
          档案缺口: ['档案缺口', '档案空白', '资料缺口', '严重空白'],
        },
        techniques: ['长状语语序重组', '被动转主动'],
        techniqueNote:
          'where deep archival gaps persist 为地点状语从句，前置到「制造出」之前译为「在档案缺口依然深重之处」，中文语流更自然。',
      },
      {
        id: 'trans-03-49',
        number: 49,
        english:
          'Ensuring that today’s electronic records remain readable fifty years from now demands sustained public investment rather than reliance on short-lived commercial platforms.',
        referenceZh:
          '要确保今天的电子记录在五十年后依然可读，需要持续的公共投入，而不是依赖短命的商业平台。',
        scoringKeywords: ['电子记录', '五十年后依然可读', '持续的公共投入', '短命的商业平台'],
        keywordAliases: {
          电子记录: ['电子记录', '电子档案', '数字记录'],
          五十年后依然可读: ['五十年后', '50年后', '依然可读', '仍然可读', '可读'],
          持续的公共投入: ['公共投入', '公共投资', '持续投入', '持续投资'],
          短命的商业平台: ['短命的商业平台', '短暂的商业平台', '寿命短暂的商业平台', '商业平台'],
        },
        techniques: ['抽象名词动译', '长状语语序重组'],
        techniqueNote:
          '主语动名词短语 Ensuring that... 可译为目的条件句「要确保……，需要……」；rather than reliance on 抽象名词动译为「而不是依赖」。',
      },
      {
        id: 'trans-03-50',
        number: 50,
        english:
          'Ultimately, technology can multiply our access to the past, yet only critical human judgment can turn raw records into trustworthy collective memory.',
        referenceZh:
          '归根结底，技术能够成倍拓宽我们接触过去的渠道，但唯有审慎的批判性人类判断，才能将原始记录转化为值得信赖的集体记忆。',
        scoringKeywords: ['成倍拓宽', '接触过去', '批判性人类判断', '原始记录', '值得信赖的集体记忆'],
        keywordAliases: {
          成倍拓宽: ['成倍', '大大拓宽', '极大扩展', '倍增', '增加'],
          接触过去: ['接触过去', '了解过去', '获取历史', '触及过去'],
          批判性人类判断: ['批判性判断', '人类判断', '批判性思维判断', '人的判断'],
          原始记录: ['原始记录', '原始档案', '原始资料'],
          值得信赖的集体记忆: ['值得信赖', '可信的集体记忆', '可靠的集体记忆', '集体记忆'],
        },
        techniques: ['抽象名词动译', '熟词僻义与引申'],
        techniqueNote:
          'multiply our access to 意译为「成倍拓宽我们接触……的渠道」；critical 在学术翻译中常译「批判性的/审慎辨析的」而非「批评的」。',
      },
    ],
  },
  {
    id: 'trans-04',
    title: 'Sidewalks, Friction, and Everyday Civic Trust',
    titleZh: '人行道、日常交集与社区公共信任',
    topic: '城市社会学',
    contextPassage:
      'Urban planners once judged street efficiency almost exclusively by how rapidly vehicles could pass through intersections. (46) What that narrow engineering standard overlooked was the subtle civic value generated whenever strangers share slow, predictable sidewalks every morning. Brief nods at a corner bakery or watching children walk safely to school rarely appear on municipal balance sheets. (47) Nevertheless, sociologists have found that such casual daily encounters quietly lower mutual suspicion and encourage residents to care about neighborhood upkeep. When streets are stripped of benches, shade, and ground-floor storefronts, public space shrinks into a corridor people hurry to escape. (48) Cities that prioritize rapid private commuting at the expense of walkable streets often pay a hidden social price in growing isolation. Reversing that pattern does not require monumental budgets. (49) Simple measures—widening crosswalks, planting street trees, and calming evening traffic—can restore the human scale that makes public life feel welcoming again. (50) In the long run, a city’s vitality is measured not merely by the height of its skyline, but by how comfortably ordinary citizens inhabit the spaces between buildings.',
    discourseTip:
      '城市社会学文章充满「空间形态→社会信任」因果链，注意将 engineering standard、human scale、civic value 等译出地道中文质感。',
    sentences: [
      {
        id: 'trans-04-46',
        number: 46,
        english:
          'What that narrow engineering standard overlooked was the subtle civic value generated whenever strangers share slow, predictable sidewalks every morning.',
        referenceZh:
          '那种狭隘的工程标准所忽视的，正是陌生人每天清晨共享步履从容、秩序可期的人行道时所催生的微妙公共价值。',
        scoringKeywords: ['狭隘的工程标准', '忽视', '微妙公共价值', '陌生人', '人行道'],
        keywordAliases: {
          狭隘的工程标准: ['狭隘的工程标准', '狭窄的工程标准', '片面的工程标准', '工程标准'],
          忽视: ['忽视', '忽略', '遗漏'],
          微妙公共价值: ['公共价值', '公民价值', '社会价值', '微妙'],
          陌生人: ['陌生人', '素不相识的人'],
          人行道: ['人行道', '步行道'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          'What 主语从句译为「……所忽视的，正是……」突出强调焦点；slow, predictable sidewalks 切忌直译「缓慢的可预测人行道」，引申为「步履从容、秩序可期的人行道」。',
      },
      {
        id: 'trans-04-47',
        number: 47,
        english:
          'Nevertheless, sociologists have found that such casual daily encounters quietly lower mutual suspicion and encourage residents to care about neighborhood upkeep.',
        referenceZh:
          '尽管如此，社会学家发现，这类随意的日常照面会悄然消解彼此猜忌，并激励居民关心社区环境的维护。',
        scoringKeywords: ['社会学家', '日常照面', '消解彼此猜忌', '社区环境的维护'],
        keywordAliases: {
          社会学家: ['社会学家', '社会学者'],
          日常照面: ['日常照面', '日常相遇', '日常邂逅', '日常接触', '偶遇'],
          消解彼此猜忌: ['猜忌', '疑虑', '怀疑', '戒心', '降低相互怀疑'],
          社区环境的维护: ['社区维护', '邻里维护', '社区环境', '街区维护', '环境维护'],
        },
        techniques: ['熟词僻义与引申', '抽象名词动译'],
        techniqueNote:
          'casual daily encounters 译作「随意的日常照面」比「偶然遭遇」更贴近街区语境；neighborhood upkeep 译为「社区环境的维护」。',
      },
      {
        id: 'trans-04-48',
        number: 48,
        english:
          'Cities that prioritize rapid private commuting at the expense of walkable streets often pay a hidden social price in growing isolation.',
        referenceZh:
          '以牺牲宜步行街道为代价、一味优先保障私人快速通勤的城市，往往会在日益加剧的孤立感中付出隐形的社会代价。',
        scoringKeywords: ['牺牲宜步行街道', '私人快速通勤', '隐形的社会代价', '日益加剧的孤立'],
        keywordAliases: {
          牺牲宜步行街道: ['步行街道', '宜步行', '可步行街道', '牺牲'],
          私人快速通勤: ['私人通勤', '快速通勤', '私家车通勤', '通勤'],
          隐形的社会代价: ['隐形社会代价', '隐蔽的社会代价', '隐藏的社会代价', '社会代价'],
          日益加剧的孤立: ['孤立', '孤独', '疏离', '隔阂'],
        },
        techniques: ['定语从句前置拆分', '长状语语序重组'],
        techniqueNote:
          'at the expense of 提前译为「以牺牲……为代价」；in growing isolation 表代价的具体体现，可译为「在日益加剧的孤立感中付出……」。',
      },
      {
        id: 'trans-04-49',
        number: 49,
        english:
          'Simple measures—widening crosswalks, planting street trees, and calming evening traffic—can restore the human scale that makes public life feel welcoming again.',
        referenceZh:
          '拓宽人行横道、栽种行道树以及减缓夜间车流等简明举措，就能重塑人性化尺度，让公共生活重新充满亲切感。',
        scoringKeywords: ['拓宽人行横道', '减缓夜间车流', '重塑人性化尺度', '公共生活'],
        keywordAliases: {
          拓宽人行横道: ['拓宽人行横道', '加宽斑马线', '人行横道', '斑马线'],
          减缓夜间车流: ['夜间车流', '夜间交通', '晚上交通', '缓和交通', '减速'],
          重塑人性化尺度: ['人性化尺度', '人的尺度', '宜人尺度', '人性尺度', '恢复'],
          公共生活: ['公共生活', '亲切感', '宜人', '友好', '舒适'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          '破折号内三个并列动名词前置收拢为「……等简明举措」；calming traffic 为城市规划专业说法，意为「交通稳静化/减缓车流」；定语从句顺拆为连动句「让公共生活……」。',
      },
      {
        id: 'trans-04-50',
        number: 50,
        english:
          'In the long run, a city’s vitality is measured not merely by the height of its skyline, but by how comfortably ordinary citizens inhabit the spaces between buildings.',
        referenceZh:
          '从长远来看，衡量一座城市的活力，不仅要看天际线的高度，更要看普通市民在楼宇之间的公共空间里生活得是否自在舒心。',
        scoringKeywords: ['从长远来看', '城市的活力', '天际线的高度', '普通市民', '楼宇之间'],
        keywordAliases: {
          从长远来看: ['从长远来看', '长远来看', '长远而言'],
          城市的活力: ['城市活力', '城市的活力', '活力'],
          天际线的高度: ['天际线', '摩天大楼高度', '建筑高度'],
          普通市民: ['普通市民', '普通居民', '普通民众'],
          楼宇之间: ['楼宇之间', '建筑之间', '高楼之间', '公共空间'],
        },
        techniques: ['被动转主动', '抽象名词动译'],
        techniqueNote:
          'is measured not merely by... 化被动为主动「衡量一座城市的活力，不仅要看……更要看……」；inhabit 灵活译作「生活/栖居得是否自在舒心」。',
      },
    ],
  },
  {
    id: 'trans-05',
    title: 'Crossing Disciplinary Boundaries Without Losing Rigor',
    titleZh: '跨越学科边界而不失学术严谨',
    topic: '科研协作与跨学科',
    contextPassage:
      'Complex challenges such as antimicrobial resistance, urban heat islands, and pandemic modeling rarely respect the boundaries of university departments. (46) Yet bringing specialists from different fields around a single table does not automatically yield insight when each discipline speaks a distinct technical dialect. Terms like "model," "stability," or "significance" carry subtly different obligations in physics, ecology, and economics. (47) Without patient translation at the outset, teams may spend months debating apparent disagreements that actually stem from mismatched definitions. Institutional incentives complicate matters further. (48) Early-career scientists are often discouraged from pursuing interdisciplinary work because promotion committees still favor single-field journals with familiar prestige rankings. Overcoming that structural hesitation requires leadership that values shared problem-solving as highly as narrow specialization. (49) Crucially, true cross-disciplinary collaboration does not blur foundational standards; instead, it forces every contributor to explain why their evidence holds up under unfamiliar scrutiny. (50) When depth within a core craft is paired with curiosity beyond it, boundaries cease to be walls and become fertile zones of discovery.',
    discourseTip:
      '学术体制类翻译要准确拿捏学术术语（dialect 引申为「专业行话/术语体系」、promotion committees 译为「职称评审委员会」、prestige rankings 译为「声望排名」）。',
    sentences: [
      {
        id: 'trans-05-46',
        number: 46,
        english:
          'Yet bringing specialists from different fields around a single table does not automatically yield insight when each discipline speaks a distinct technical dialect.',
        referenceZh:
          '然而，当各个学科各自使用截然不同的专业行话时，把不同领域的专家聚在同一张桌旁并不会自动催生洞见。',
        scoringKeywords: ['不同领域的专家', '自动催生洞见', '截然不同', '专业行话'],
        keywordAliases: {
          不同领域的专家: ['不同领域专家', '不同领域的专家', '各领域专家'],
          自动催生洞见: ['自动产生洞见', '自动催生洞见', '自动带来洞察', '洞见', '洞察'],
          截然不同: ['截然不同', '各自不同', '独特', '不同'],
          专业行话: ['专业行话', '技术方言', '专业术语', '术语体系'],
        },
        techniques: ['长状语语序重组', '熟词僻义与引申'],
        techniqueNote:
          'when 引导的条件时间状语从句前置，先交代背景再出主干结论；technical dialect 意译为「专业行话/术语体系」，yield insight 译为「催生洞见」。',
      },
      {
        id: 'trans-05-47',
        number: 47,
        english:
          'Without patient translation at the outset, teams may spend months debating apparent disagreements that actually stem from mismatched definitions.',
        referenceZh:
          '如果起初缺乏耐心的概念转译，团队可能会耗时数月争论那些表面分歧，而这些分歧实际上仅仅源于彼此不匹配的定义。',
        scoringKeywords: ['起初缺乏', '概念转译', '表面分歧', '源于', '不匹配的定义'],
        keywordAliases: {
          起初缺乏: ['起初', '一开始', '最初', '缺乏'],
          概念转译: ['耐心翻译', '概念转译', '耐心转译', '耐心沟通', '转译'],
          表面分歧: ['表面分歧', '看似分歧', '表面的争议', '分歧'],
          源于: ['源于', '来自', '源自', '起因于'],
          不匹配的定义: ['不匹配的定义', '定义不一致', '定义错位', '定义不匹配'],
        },
        techniques: ['定语从句前置拆分', '抽象名词动译'],
        techniqueNote:
          'Without... 介词短语展开为假设条件分句「如果起初缺乏……」；尾部定语从句信息较重，采用「后置拆分法」拆成并列转折小句「而这些分歧实际上源于……」。',
      },
      {
        id: 'trans-05-48',
        number: 48,
        english:
          'Early-career scientists are often discouraged from pursuing interdisciplinary work because promotion committees still favor single-field journals with familiar prestige rankings.',
        referenceZh:
          '职业生涯早期的科学家往往在从事跨学科研究方面备受掣肘，因为职称评审委员会仍偏爱那些声望排名耳熟能详的单一学科期刊。',
        scoringKeywords: ['早期科学家', '跨学科研究', '职称评审委员会', '单一学科期刊', '声望排名'],
        keywordAliases: {
          早期科学家: ['早期科学家', '青年科学家', '初入职场的科学家', '年轻学者'],
          跨学科研究: ['跨学科研究', '跨学科工作'],
          职称评审委员会: ['晋升委员会', '职称评审委员会', '评审委员会'],
          单一学科期刊: ['单一学科期刊', '单领域期刊', '专业期刊'],
          声望排名: ['声望排名', '影响因子排名', '权威排名', '知名排名'],
        },
        techniques: ['被动转主动', '定语从句前置拆分'],
        techniqueNote:
          'be discouraged from 译作「备受掣肘/往往不敢从事/不被鼓励从事」；with familiar prestige rankings 介词短语前置修饰「单一学科期刊」。',
      },
      {
        id: 'trans-05-49',
        number: 49,
        english:
          'Crucially, true cross-disciplinary collaboration does not blur foundational standards; instead, it forces every contributor to explain why their evidence holds up under unfamiliar scrutiny.',
        referenceZh:
          '关键在于，真正的跨学科协作并不会模糊基础学术标准；相反，它迫使每一位参与者说明，自己的证据为何能在陌生领域的审视下站得住脚。',
        scoringKeywords: ['跨学科协作', '模糊基础学术标准', '迫使', '证据', '站得住脚'],
        keywordAliases: {
          跨学科协作: ['跨学科协作', '跨学科合作'],
          模糊基础学术标准: ['模糊基础', '淡化基础标准', '降低基础标准', '基础学术标准', '基础标准'],
          迫使: ['迫使', '促使', '要求'],
          证据: ['证据', '论据'],
          站得住脚: ['站得住脚', '经得起检验', '经得起推敲', '成立'],
        },
        techniques: ['熟词僻义与引申', '否定转移与反译'],
        techniqueNote:
          'hold up 在论证语境中是经典熟词僻义，意为「站得住脚、经得起推敲」；unfamiliar scrutiny 译为「陌生领域的审视」。',
      },
      {
        id: 'trans-05-50',
        number: 50,
        english:
          'When depth within a core craft is paired with curiosity beyond it, boundaries cease to be walls and become fertile zones of discovery.',
        referenceZh:
          '当深耕本行的专业功底与跨越边界的好奇心相结合时，学科界线便不再是阻隔的高墙，而会化作孕育发现的沃土。',
        scoringKeywords: ['专业功底', '好奇心', '不再是阻隔的高墙', '孕育发现的沃土'],
        keywordAliases: {
          专业功底: ['专业功底', '核心技艺', '核心专业深度', '本行深度', '专业深度'],
          好奇心: ['好奇心', '求知欲'],
          不再是阻隔的高墙: ['不再是墙', '不再是高墙', '不再是壁垒', '不再成为高墙', '阻隔的高墙'],
          孕育发现的沃土: ['沃土', '丰饶地带', '发现的温床', '肥沃地带'],
        },
        techniques: ['被动转主动', '熟词僻义与引申'],
        techniqueNote:
          'is paired with 化被动为主动「与……相结合」；core craft 灵活译作「本行专业功底」，fertile zones of discovery 意译为「孕育发现的沃土」。',
      },
    ],
  },
  {
    id: 'trans-06',
    title: 'Keeping Human Judgment Inside Automated Systems',
    titleZh: '在自动化系统中保留人类判断',
    topic: '技术伦理与人机协同',
    contextPassage:
      'Software engineers frequently promise that automating complex decisions will eliminate fatigue, error, and delay in hospitals, courts, and hiring offices. (46) Yet empirical studies of cockpit automation and clinical alerts reveal a subtle paradox: the more reliably a system performs during routine tasks, the slower human operators become at catching rare, catastrophic failures. Over time, staff who merely click "approve" lose the tacit instincts built through hands-on practice. (47) This erosion of skill should not be dismissed as a private shortcoming of careless workers, because it is systematically produced by interfaces designed to minimize human intervention. Effective automation therefore aims to augment rather than sideline expertise. (48) Well-crafted decision tools present uncertainty intervals and alternative hypotheses explicitly so clinicians remain active interpreters rather than passive spectators. Accountability matters just as much as accuracy. (49) When a high-stakes outcome affects a citizen’s freedom or health, responsibility must never be dissolved into a vague claim that "the computer made the call." (50) Designing trustworthy machines ultimately requires deciding in advance which judgments deserve human empathy and moral deliberation even when software runs faster.',
    discourseTip:
      '人机协同类翻译常出现 the more..., the more... 比较级句式与被动语态，注意把 erosion / intervention / deliberation 等抽象名词转化为动词短语。',
    sentences: [
      {
        id: 'trans-06-46',
        number: 46,
        english:
          'Yet empirical studies of cockpit automation and clinical alerts reveal a subtle paradox: the more reliably a system performs during routine tasks, the slower human operators become at catching rare, catastrophic failures.',
        referenceZh:
          '然而，针对驾驶舱自动化与临床警报的实证研究揭示了一个微妙的悖论：系统在常规任务中运行得越可靠，人类操作员在察觉罕见且灾难性的故障时反应就越迟缓。',
        scoringKeywords: ['实证研究', '微妙的悖论', '常规任务', '灾难性的故障', '反应越迟缓'],
        keywordAliases: {
          实证研究: ['实证研究', '经验研究'],
          微妙的悖论: ['微妙的悖论', '悖论', '矛盾现象'],
          常规任务: ['常规任务', '日常任务', '例行任务'],
          灾难性的故障: ['灾难性故障', '灾难性的故障', '致命故障', '灾难性失灵'],
          反应越迟缓: ['越迟缓', '越慢', '就越迟缓', '反应就越迟缓'],
        },
        techniques: ['长状语语序重组', '熟词僻义与引申'],
        techniqueNote:
          'empirical studies 译作「实证研究」；catching failures 译作「察觉/捕捉故障」；the more..., the slower... 保持对称节奏。',
      },
      {
        id: 'trans-06-47',
        number: 47,
        english:
          'This erosion of skill should not be dismissed as a private shortcoming of careless workers, because it is systematically produced by interfaces designed to minimize human intervention.',
        referenceZh:
          '这种技能退化不应被轻率地归咎于粗心员工的个人缺陷，因为它是由那些旨在将人工干预降至最低的交互界面系统性地催生的。',
        scoringKeywords: ['技能退化', '个人缺陷', '交互界面', '人工干预降至最低', '系统性'],
        keywordAliases: {
          技能退化: ['技能退化', '技能侵蚀', '技能衰退', '技能流失'],
          个人缺陷: ['个人缺陷', '个人不足', '个人缺点', '私人缺陷'],
          交互界面: ['交互界面', '界面', '接口'],
          人工干预降至最低: ['人工干预', '人类干预', '人为干预', '降至最低', '最小化'],
          系统性: ['系统性', '系统地'],
        },
        techniques: ['抽象名词动译', '定语从句前置拆分', '被动转主动'],
        techniqueNote:
          'erosion of skill 意译为「技能退化」；interfaces designed to... 后置分词定语前置为「旨在将人工干预降至最低的交互界面」。',
      },
      {
        id: 'trans-06-48',
        number: 48,
        english:
          'Well-crafted decision tools present uncertainty intervals and alternative hypotheses explicitly so clinicians remain active interpreters rather than passive spectators.',
        referenceZh:
          '精良的决策工具会清晰呈现不确定区间与备选假设，使临床医生始终充当积极的研判者，而非被动的旁观者。',
        scoringKeywords: ['决策工具', '不确定区间', '备选假设', '临床医生', '被动的旁观者'],
        keywordAliases: {
          决策工具: ['决策工具', '辅助决策工具'],
          不确定区间: ['不确定区间', '不确定性区间', '误差区间'],
          备选假设: ['备选假设', '替代假设', '其他假设'],
          临床医生: ['临床医生', '医生', '临床医师'],
          被动的旁观者: ['旁观者', '被动旁观者', '被动的旁观者'],
        },
        techniques: ['熟词僻义与引申', '抽象名词动译'],
        techniqueNote:
          'Well-crafted 译为「精良的/精心设计的」；active interpreters 在医疗语境中意译为「积极的研判者/解读者」，与 passive spectators 形成工整对仗。',
      },
      {
        id: 'trans-06-49',
        number: 49,
        english:
          'When a high-stakes outcome affects a citizen’s freedom or health, responsibility must never be dissolved into a vague claim that "the computer made the call."',
        referenceZh:
          '当重大决策结果关乎公民的自由或健康时，绝不能将责任消解于一句含糊的「这是电脑做的决定」之中。',
        scoringKeywords: ['重大决策结果', '公民的自由或健康', '绝不能', '消解责任', '电脑做的决定'],
        keywordAliases: {
          重大决策结果: ['重大结果', '高风险结果', '重大决策结果', '利害攸关的结果'],
          公民的自由或健康: ['自由或健康', '自由和健康', '公民'],
          绝不能: ['绝不能', '决不能', '绝对不能', '不可'],
          消解责任: ['将责任消解', '责任消解', '推卸责任', '化解责任', '责任'],
          电脑做的决定: ['电脑做的决定', '计算机做的决定', '电脑决定', '系统做的决定'],
        },
        techniques: ['被动转主动', '熟词僻义与引申'],
        techniqueNote:
          'responsibility must never be dissolved into... 化被动为无主主动句「绝不能将责任消解于……」；make the call 为习语，译作「做出决定/拍板」。',
      },
      {
        id: 'trans-06-50',
        number: 50,
        english:
          'Designing trustworthy machines ultimately requires deciding in advance which judgments deserve human empathy and moral deliberation even when software runs faster.',
        referenceZh:
          '设计值得信赖的机器，归根结底需要我们预先界定：即便软件运行得更快，哪些判断仍必须留给人类以同理心和道德审慎去权衡。',
        scoringKeywords: ['值得信赖的机器', '预先界定', '软件运行得更快', '同理心', '道德审慎'],
        keywordAliases: {
          值得信赖的机器: ['值得信赖的机器', '可信机器', '可靠机器'],
          预先界定: ['预先决定', '提前决定', '预先界定', '事先决定'],
          软件运行得更快: ['软件运行得更快', '软件更快', '软件速度更快'],
          同理心: ['同理心', '共情', '同情心'],
          道德审慎: ['道德审慎', '道德考量', '伦理思考', '道德权衡', '审慎'],
        },
        techniques: ['长状语语序重组', '抽象名词动译'],
        techniqueNote:
          'even when 让步从句前置至宾语从句内部更贴合中文语序；moral deliberation 抽象名词动译为「以道德审慎去权衡」。',
      },
    ],
  },
  {
    id: 'trans-07',
    title: 'Seed Diversity as Ecological Insurance',
    titleZh: '作为生态保险的种子多样性',
    topic: '农业生态与遗传资源',
    contextPassage:
      'Industrial farming achieved remarkable harvests over the past century by concentrating on a handful of uniform, high-yielding crop varieties. (46) Yet genetic uniformity leaves entire food regions dangerously exposed whenever an unfamiliar blight or sudden heatwave breaches a cultivar’s narrow defenses. For generations, smallholder farmers quietly maintained thousands of locally adapted landraces in mountain valleys and arid plains. (47) Far from being quaint relics of a pre-scientific past, these diverse seeds embody centuries of practical experimentation across shifting soils and microclimates. Global seed vaults play an essential backup role by freezing duplicate collections beneath permafrost. (48) However, cold storage alone cannot allow plants to keep co-evolving alongside fast-mutating pests and warming springs in the open air. Dynamic conservation therefore requires supporting living seed networks directly on working farms. (49) Public breeding programs that invite growers to evaluate diverse lines under local conditions consistently produce harvests that withstand weather extremes more gracefully. (50) Safeguarding agricultural diversity is ultimately less about nostalgia for old farming ways than about keeping our biological options open for an uncertain century.',
    discourseTip:
      '农业与生物学题材贴近南大生物方向语料：landraces 译为「地方农家种」，co-evolving 译为「协同进化」，permafrost 译为「永久冻土」。',
    sentences: [
      {
        id: 'trans-07-46',
        number: 46,
        english:
          'Yet genetic uniformity leaves entire food regions dangerously exposed whenever an unfamiliar blight or sudden heatwave breaches a cultivar’s narrow defenses.',
        referenceZh:
          '然而，每当陌生的枯萎病或突发热浪突破某一栽培品种狭隘的防御屏障时，遗传单一性就会使整个粮食产区陷入危险的暴露境地。',
        scoringKeywords: ['遗传单一性', '整个粮食产区', '枯萎病', '突发热浪', '狭隘的防御'],
        keywordAliases: {
          遗传单一性: ['遗传单一性', '基因单一性', '遗传均一性', '基因趋同'],
          整个粮食产区: ['粮食产区', '粮食区域', '整个产区', '产粮区'],
          枯萎病: ['枯萎病', '病害', '疫病', '植物病害'],
          突发热浪: ['突发热浪', '骤然热浪', '热浪'],
          狭隘的防御: ['狭隘的防御', '狭窄防御', '薄弱防线', '防线', '防御'],
        },
        techniques: ['长状语语序重组', '熟词僻义与引申'],
        techniqueNote:
          'whenever 引导的时间条件从句前置；leaves...dangerously exposed 译作「使……陷入危险的暴露境地」；breach defenses 译为「突破防御屏障」。',
      },
      {
        id: 'trans-07-47',
        number: 47,
        english:
          'Far from being quaint relics of a pre-scientific past, these diverse seeds embody centuries of practical experimentation across shifting soils and microclimates.',
        referenceZh:
          '这些多样的种子绝非前科学时代古雅的遗物，而是凝聚了数百年来在多变土壤与微气候中进行实践探索的结晶。',
        scoringKeywords: ['绝非', '前科学时代', '多样的种子', '数百年实践探索', '多变土壤与微气候'],
        keywordAliases: {
          绝非: ['绝非', '远非', '决不是', '并非'],
          前科学时代: ['前科学时代', '前科学过去', '科学时代之前'],
          多样的种子: ['多样的种子', '多样化种子', '丰富的种子'],
          数百年实践探索: ['数百年', '几百年', '实践实验', '实践探索', '实地试验'],
          多变土壤与微气候: ['土壤', '微气候', '小气候'],
        },
        techniques: ['否定转移与反译', '抽象名词动译'],
        techniqueNote:
          'Far from being... 强烈否定短语译为「绝非/远非……」；embody centuries of experimentation 动译增润为「凝聚了数百年……实践探索的结晶」。',
      },
      {
        id: 'trans-07-48',
        number: 48,
        english:
          'However, cold storage alone cannot allow plants to keep co-evolving alongside fast-mutating pests and warming springs in the open air.',
        referenceZh:
          '然而，仅靠低温冷藏无法让植物在露天环境中与快速变异的病虫害以及日趋变暖的春季持续协同进化。',
        scoringKeywords: ['低温冷藏', '露天环境', '快速变异的病虫害', '变暖的春季', '协同进化'],
        keywordAliases: {
          低温冷藏: ['低温冷藏', '冷库保存', '冷藏', '冷冻保存'],
          露天环境: ['露天', '自然环境', '野外', '大田'],
          快速变异的病虫害: ['病虫害', '害虫', '快速变异', '迅速突变'],
          变暖的春季: ['变暖的春季', '变暖的春天', '春季变暖'],
          协同进化: ['协同进化', '共同进化', '同步进化'],
        },
        techniques: ['长状语语序重组', '熟词僻义与引申'],
        techniqueNote:
          '地点状语 in the open air 前置译为「在露天环境中」；co-evolving alongside 准确译作生物学术语「与……协同进化」。',
      },
      {
        id: 'trans-07-49',
        number: 49,
        english:
          'Public breeding programs that invite growers to evaluate diverse lines under local conditions consistently produce harvests that withstand weather extremes more gracefully.',
        referenceZh:
          '那些邀请种植者在当地条件下评估多样化品系的公共育种项目，始终能够培育出更从容抵御极端天气的作物收成。',
        scoringKeywords: ['邀请种植者', '当地条件', '多样化品系', '公共育种项目', '抵御极端天气'],
        keywordAliases: {
          邀请种植者: ['邀请种植者', '邀请农户', '邀请农民', '种植者'],
          当地条件: ['当地条件', '本地条件', '当地环境'],
          多样化品系: ['多样化品系', '多样株系', '不同品系', '品系', '品种'],
          公共育种项目: ['公共育种项目', '公益育种项目', '育种项目'],
          抵御极端天气: ['极端天气', '极端气候', '抵御', '经受住'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          'lines 在育种学中指「品系/株系」而非「线条」；句中嵌套两个定语从句，前置紧凑处理，使主谓宾「项目—培育出—收成」一目了然。',
      },
      {
        id: 'trans-07-50',
        number: 50,
        english:
          'Safeguarding agricultural diversity is ultimately less about nostalgia for old farming ways than about keeping our biological options open for an uncertain century.',
        referenceZh:
          '守护农业多样性归根结底与其说是出于对古老农耕方式的怀旧，不如说是为了在充满不确定性的世纪里为人类保留敞开的生物选择余地。',
        scoringKeywords: ['守护农业多样性', '与其说是', '古老农耕方式的怀旧', '不确定性的世纪', '保留生物选择余地'],
        keywordAliases: {
          守护农业多样性: ['保护农业多样性', '守护农业多样性', '农业多样性'],
          与其说是: ['与其说是', '不如说是', '并非', '而在于'],
          古老农耕方式的怀旧: ['怀旧', '怀念', '古老农耕', '旧农耕方式'],
          不确定性的世纪: ['不确定', '充满变数', '世纪'],
          保留生物选择余地: ['生物选择', '生物学选择', '选择余地', '选择空间'],
        },
        techniques: ['否定转移与反译', '抽象名词动译'],
        techniqueNote:
          'less about A than about B 固定采用经典反译句式「与其说是出于 A，不如说是为了 B」；keep options open 译作「保留敞开的选择余地」。',
      },
    ],
  },
  {
    id: 'trans-08',
    title: 'From Print Margins to Endless Feeds',
    titleZh: '从纸页留白到无尽信息流',
    topic: '媒介史与注意力机制',
    contextPassage:
      'Every communication technology quietly reorganizes how societies value silence, speed, and reflection. (46) Printed books once forced ideas to pass through slow cycles of drafting, editing, and typesetting that naturally rewarded sustained coherence over immediate impulse. Modern social feeds operate on an opposite tempo, converting every spare minute in an elevator or transit line into a stream of micro-reactions. (47) While instant publishing has lowered barriers for voices historically excluded from mainstream press, its commercial engine still measures success largely by how fiercely a post holds fleeting attention. Nuanced essays rarely spark instant outrage. (48) Under such relentless competition for eyeballs, complex public issues are routinely compressed into polarized slogans that leave little room for honest uncertainty. Restoring healthier civic conversation will not happen by nostalgic rejection of smartphones. (49) Instead, it calls for digital environments where deliberate friction—such as chronological feeds and pause prompts before sharing—gives reflection a fair chance to catch up with emotion. (50) How we design the rhythms of everyday media ultimately shapes whether citizens practice patient reasoning or merely react to the loudest signal.',
    discourseTip:
      '媒介评论篇章句式紧凑、隐喻鲜明，注意把 commercial engine、polarized slogans、deliberate friction 译得准确且克制。',
    sentences: [
      {
        id: 'trans-08-46',
        number: 46,
        english:
          'Printed books once forced ideas to pass through slow cycles of drafting, editing, and typesetting that naturally rewarded sustained coherence over immediate impulse.',
        referenceZh:
          '纸质书籍曾迫使思想历经起草、编辑与排版的缓慢周期，这一过程天然青睐持久的逻辑连贯，而非一时冲动。',
        scoringKeywords: ['纸质书籍', '缓慢周期', '起草编辑排版', '持久的逻辑连贯', '一时冲动'],
        keywordAliases: {
          纸质书籍: ['纸质书籍', '印刷书籍', '纸质书', '印刷书'],
          缓慢周期: ['缓慢周期', '漫长周期', '缓慢流程'],
          起草编辑排版: ['起草', '编辑', '排版'],
          持久的逻辑连贯: ['持久', '持续', '连贯', '连贯性'],
          一时冲动: ['一时冲动', '即时冲动', '瞬间冲动', '冲动'],
        },
        techniques: ['定语从句前置拆分', '熟词僻义与引申'],
        techniqueNote:
          '定语从句 that naturally rewarded... 较长且带因果承接，采用「后置拆分法」增补「这一过程」顺译；reward A over B 意译为「青睐 A 而非 B」。',
      },
      {
        id: 'trans-08-47',
        number: 47,
        english:
          'While instant publishing has lowered barriers for voices historically excluded from mainstream press, its commercial engine still measures success largely by how fiercely a post holds fleeting attention.',
        referenceZh:
          '尽管即时发布为历史上被主流报刊排斥的声音降低了门槛，但其商业引擎仍主要以一条帖子能多么牢牢攫住转瞬即逝的注意力来衡量成功。',
        scoringKeywords: ['尽管即时发布', '主流报刊排斥', '降低门槛', '商业引擎', '转瞬即逝的注意力'],
        keywordAliases: {
          尽管即时发布: ['尽管', '虽然', '即时发布', '实时发布'],
          主流报刊排斥: ['主流媒体', '主流报刊', '主流新闻', '排斥', '排除在外'],
          降低门槛: ['降低门槛', '降低了门槛', '降低壁垒'],
          商业引擎: ['商业引擎', '商业机制', '商业模式'],
          转瞬即逝的注意力: ['转瞬即逝', '短暂的注意力', '注意力'],
        },
        techniques: ['定语从句前置拆分', '长状语语序重组'],
        techniqueNote:
          'historically excluded from mainstream press 分词后置定语前置修饰 voices；how fiercely...holds fleeting attention 译为「多么牢牢攫住转瞬即逝的注意力」。',
      },
      {
        id: 'trans-08-48',
        number: 48,
        english:
          'Under such relentless competition for eyeballs, complex public issues are routinely compressed into polarized slogans that leave little room for honest uncertainty.',
        referenceZh:
          '在如此不懈的眼球争夺战下，复杂的公共议题动辄被压缩为两极化的口号，几乎不给坦诚的不确定性留出空间。',
        scoringKeywords: ['眼球争夺', '复杂的公共议题', '压缩为两极化的口号', '坦诚的不确定性', '留出空间'],
        keywordAliases: {
          眼球争夺: ['眼球', '争夺注意力', '注意力竞争', '竞争'],
          复杂的公共议题: ['公共议题', '公共问题', '复杂'],
          压缩为两极化的口号: ['压缩', '两极化', '极端化', '口号'],
          坦诚的不确定性: ['坦诚', '诚实', '不确定性'],
          留出空间: ['留出空间', '留下空间', '余地'],
        },
        techniques: ['被动转主动', '定语从句前置拆分'],
        techniqueNote:
          'competition for eyeballs 意译为「眼球争夺战」；routinely 译作「动辄/惯常」；that leave little room... 后置拆分为结果小句「几乎不给……留出空间」。',
      },
      {
        id: 'trans-08-49',
        number: 49,
        english:
          'Instead, it calls for digital environments where deliberate friction—such as chronological feeds and pause prompts before sharing—gives reflection a fair chance to catch up with emotion.',
        referenceZh:
          '相反，它呼唤这样的数字环境：在其中，按时间排序的信息流和转发前停顿提示等刻意设计的阻力，能让理性反思有公平的机会赶上情绪波动。',
        scoringKeywords: ['数字环境', '刻意设计的阻力', '按时间排序', '转发前停顿提示', '反思赶上情绪'],
        keywordAliases: {
          数字环境: ['数字环境', '网络环境'],
          刻意设计的阻力: ['刻意阻力', '刻意设计的阻力', '有意识的阻力', '适度阻力', '阻力'],
          按时间排序: ['按时间排序', '时间顺序', '时间线'],
          转发前停顿提示: ['转发前', '分享前', '停顿提示', '暂停提示'],
          反思赶上情绪: ['反思', '思考', '赶上情绪', '追上情绪', '情绪'],
        },
        techniques: ['定语从句前置拆分', '抽象名词动译'],
        techniqueNote:
          'where 引导的长定语从句采用冒号后置拆分；破折号内的举例前置为「……等刻意设计的阻力」，句脉清晰不臃肿。',
      },
      {
        id: 'trans-08-50',
        number: 50,
        english:
          'How we design the rhythms of everyday media ultimately shapes whether citizens practice patient reasoning or merely react to the loudest signal.',
        referenceZh:
          '我们如何设计日常媒介的节奏，最终决定了公民是践行耐心的理性推演，还是仅仅对最喧嚣的信号做出本能反应。',
        scoringKeywords: ['日常媒介的节奏', '最终决定', '耐心的理性推演', '最喧嚣的信号', '本能反应'],
        keywordAliases: {
          日常媒介的节奏: ['媒介节奏', '日常媒介的节奏', '媒体节奏'],
          最终决定: ['最终决定', '最终塑造', '归根结底决定', '决定'],
          耐心的理性推演: ['耐心推理', '耐心的理性推演', '耐心思考', '理性推演', '推理'],
          最喧嚣的信号: ['最响亮的信号', '最喧嚣的信号', '声音最大的信号', '信号'],
          本能反应: ['做出反应', '本能反应', '被动反应', '反应'],
        },
        techniques: ['熟词僻义与引申', '抽象名词动译'],
        techniqueNote:
          '主语从句 How we design... 顺译为话题主语；shapes 译作「决定/塑造」；loudest signal 意译为「最喧嚣的信号」切合舆论生态语境。',
      },
    ],
  },
  {
    id: 'trans-09',
    title: 'Why Long-Term Public Goods Resist Short-Term Metrics',
    titleZh: '长期公共品为何难以被短期指标衡量',
    topic: '公共经济与治理评估',
    contextPassage:
      'Modern finance and public administration prize quarterly dashboards that reduce complex performance into tidy numbers. (46) While clear indicators help curb waste in routine procurement, applying short-term scorecards indiscriminately to basic science, watershed restoration, or early education often distorts the very mission they aim to serve. A forest watershed planted today may take twenty years before flood peaks noticeably decline downstream. (47) Projects whose chief benefits materialize decades later consistently look uncompetitive when judged solely through annual cost-benefit snapshots. Equally troubling is how rigid metrics reshape human behavior inside institutions. (48) Once a single proxy number becomes the sole target for funding or promotion, organizations predictably optimize for what is easiest to count rather than what matters most to the public. Overcoming this myopia does not mean abandoning accountability. (49) Rather, wise governance blends quantitative tracking with narrative peer reviews that ask whether long-horizon capacity is genuinely strengthening over time. (50) Societies prosper most when they protect spaces where patient stewardship can outlast the narrow horizon of a single budget cycle.',
    discourseTip:
      '公共经济学文章高频出现指标、绩效、周期等抽象表达，翻译时注意将 proxy number（替代指标）、myopia（短视）、stewardship（审慎托管/长远管护）精准传达。',
    sentences: [
      {
        id: 'trans-09-46',
        number: 46,
        english:
          'While clear indicators help curb waste in routine procurement, applying short-term scorecards indiscriminately to basic science, watershed restoration, or early education often distorts the very mission they aim to serve.',
        referenceZh:
          '尽管清晰的指标有助于遏制常规采购中的浪费，但将短期评分卡不加区分地套用于基础科学、流域修复或早期教育，往往会扭曲其原本旨在服务的使命。',
        scoringKeywords: ['遏制浪费', '常规采购', '短期评分卡', '不加区分', '扭曲原本使命'],
        keywordAliases: {
          遏制浪费: ['遏制浪费', '减少浪费', '抑制浪费', '浪费'],
          常规采购: ['常规采购', '日常采购'],
          短期评分卡: ['短期评分卡', '短期记分卡', '短期考核表', '短期指标'],
          不加区分: ['不加区分', '盲目', '一概', '不分青红皂白'],
          扭曲原本使命: ['扭曲', '使命', '宗旨'],
        },
        techniques: ['定语从句前置拆分', '长状语语序重组'],
        techniqueNote:
          'indiscriminately 译作「不加区分地」；the very mission they aim to serve 定语从句前置译为「其原本旨在服务的使命」，保留 the very 的强调语气。',
      },
      {
        id: 'trans-09-47',
        number: 47,
        english:
          'Projects whose chief benefits materialize decades later consistently look uncompetitive when judged solely through annual cost-benefit snapshots.',
        referenceZh:
          '如果仅凭年度成本收益快照来评判，那些主要效益要数十年后才会显现的项目，往往显得毫无竞争力。',
        scoringKeywords: ['仅凭年度成本收益快照', '主要效益', '数十年后显现', '毫无竞争力'],
        keywordAliases: {
          仅凭年度成本收益快照: ['年度成本收益', '成本效益', '快照', '仅凭'],
          主要效益: ['主要效益', '核心收益', '主要好处', '主要利益'],
          数十年后显现: ['数十年后', '几十年后', '显现', '实现', '体现'],
          毫无竞争力: ['缺乏竞争力', '毫无竞争力', '没有竞争力', '不具竞争力'],
        },
        techniques: ['长状语语序重组', '定语从句前置拆分', '被动转主动'],
        techniqueNote:
          '尾部省略状语从句 when judged solely... 提前译为假设条件分句「如果仅凭……来评判」，全句重心自然落到「显得毫无竞争力」。',
      },
      {
        id: 'trans-09-48',
        number: 48,
        english:
          'Once a single proxy number becomes the sole target for funding or promotion, organizations predictably optimize for what is easiest to count rather than what matters most to the public.',
        referenceZh:
          '一旦单一替代数字成为经费拨付或晋升的唯一目标，机构便会不出所料地只去优化最容易量化统计的项目，而非对公众最重要的事情。',
        scoringKeywords: ['单一替代数字', '经费或晋升', '唯一目标', '最容易量化统计', '对公众最重要'],
        keywordAliases: {
          单一替代数字: ['替代数字', '代理指标', '替代指标', '单一数字'],
          经费或晋升: ['经费', '资金', '拨款', '晋升'],
          唯一目标: ['唯一目标', '唯一标准'],
          最容易量化统计: ['最容易统计', '最容易计数', '最易量化', '容易量化'],
          对公众最重要: ['对公众最重要', '公众最关切', '对社会最重要'],
        },
        techniques: ['熟词僻义与引申', '抽象名词动译'],
        techniqueNote:
          'proxy number 是经济学高频术语（Goodhart 定律语境），译为「替代数字/代理指标」；easiest to count 译为「最容易量化统计的」。',
      },
      {
        id: 'trans-09-49',
        number: 49,
        english:
          'Rather, wise governance blends quantitative tracking with narrative peer reviews that ask whether long-horizon capacity is genuinely strengthening over time.',
        referenceZh:
          '相反，明智的治理会将定量追踪与叙述性同行评议结合起来，以此追问长期能力是否在随时间推移而真正增强。',
        scoringKeywords: ['明智的治理', '定量追踪', '叙述性同行评议', '长期能力', '真正增强'],
        keywordAliases: {
          明智的治理: ['明智的治理', '智慧治理', '审慎治理'],
          定量追踪: ['定量追踪', '量化追踪', '定量跟踪'],
          叙述性同行评议: ['同行评议', '同行评审', '叙述性', '定性'],
          长期能力: ['长期能力', '长远能力', '长期承载力'],
          真正增强: ['真正增强', '切实增强', '不断增强', '持续提升'],
        },
        techniques: ['定语从句前置拆分', '抽象名词动译'],
        techniqueNote:
          'that ask whether... 拆分为后置连动分句「以此追问……是否……」；long-horizon capacity 译为「长期能力」。',
      },
      {
        id: 'trans-09-50',
        number: 50,
        english:
          'Societies prosper most when they protect spaces where patient stewardship can outlast the narrow horizon of a single budget cycle.',
        referenceZh:
          '当社会悉心保护这样一片空间，让耐心的长远管护得以超越单一预算周期的狭隘视野时，社会方能实现最大程度的繁荣。',
        scoringKeywords: ['保护空间', '耐心的长远管护', '超越', '单一预算周期', '狭隘视野'],
        keywordAliases: {
          保护空间: ['保护空间', '守护空间', '保留空间', '保护这样一片空间'],
          耐心的长远管护: ['耐心管护', '长远管护', '耐心守护', '审慎管理', '管护'],
          超越: ['超越', '长久于', '持续超过', '跨越'],
          单一预算周期: ['单一预算周期', '单个预算周期', '预算周期'],
          狭隘视野: ['狭隘视野', '短浅视野', '局限视野', '视野'],
        },
        techniques: ['定语从句前置拆分', '长状语语序重组'],
        techniqueNote:
          'when 引导的条件时间从句前置，内部嵌套的 where 定语从句顺拆成「让……得以……」递进结构，主句收尾落脚「实现最大程度的繁荣」。',
      },
    ],
  },
  {
    id: 'trans-10',
    title: 'Learning a Second Language as Cognitive Reframing',
    titleZh: '作为认知重构的第二语言学习',
    topic: '语言习得与认知科学',
    contextPassage:
      'Now that pocket translation apps can render travel menus and business emails almost instantaneously, skeptics occasionally ask whether investing years in learning a foreign language still makes sense. (46) That question mistakes language for a mere code-switching utility, overlooking how fluency in another tongue restructures the habits of attention through which we interpret the world. Every language invites its speakers to notice different facets of timing, responsibility, and nuance. (47) Experiments in psycholinguistics suggest that bilingual adults who deliberate over a moral dilemma in their second language often show less impulsive emotional bias than when reasoning in their native tongue. Navigating a slightly less automatic vocabulary introduces a productive pause. (48) Far from slowing thought down to no purpose, that brief cognitive distance helps speakers weigh trade-offs more calmly and spot hidden assumptions. Equally valuable is the humility forged through early awkwardness. (49) Struggling to express subtle ideas with limited words teaches learners to listen more closely to intent rather than judging others solely by surface polish. (50) Even in an age of effortless machine translation, earning real competence in a second language remains one of the surest ways to expand both empathy and mental agility.',
    discourseTip:
      '认知语言学压轴篇，兼顾「技术替代质疑—认知深层价值—心理实验证据—谦逊倾听—总结升华」完整论证，注意处理 mistake A for B、through which 介词定从及抽象主语动译。',
    sentences: [
      {
        id: 'trans-10-46',
        number: 46,
        english:
          'That question mistakes language for a mere code-switching utility, overlooking how fluency in another tongue restructures the habits of attention through which we interpret the world.',
        referenceZh:
          '这一疑问将语言误当作单纯的编码转换工具，忽视了熟练掌握另一门语言如何重构我们用来解读世界的注意力习惯。',
        scoringKeywords: ['误当作', '编码转换工具', '熟练掌握另一门语言', '重构注意力习惯', '解读世界'],
        keywordAliases: {
          误当作: ['误当作', '误以为', '错当成', '误认为'],
          编码转换工具: ['编码转换工具', '代码转换工具', '符号转换工具', '转换工具'],
          熟练掌握另一门语言: ['熟练掌握', '流利掌握', '另一门语言', '外语'],
          重构注意力习惯: ['重构', '重塑', '注意力习惯'],
          解读世界: ['解读世界', '理解世界', '诠释世界'],
        },
        techniques: ['定语从句前置拆分', '抽象名词动译'],
        techniqueNote:
          'fluency in another tongue 抽象名词动译为「熟练掌握另一门语言」；介词定语从句 through which we interpret the world 前置修饰「注意力习惯」。',
      },
      {
        id: 'trans-10-47',
        number: 47,
        english:
          'Experiments in psycholinguistics suggest that bilingual adults who deliberate over a moral dilemma in their second language often show less impulsive emotional bias than when reasoning in their native tongue.',
        referenceZh:
          '心理语言学实验表明，使用第二语言权衡道德困境的双语成年人，往往比用母语推理时表现出更少的冲动性情绪偏差。',
        scoringKeywords: ['心理语言学实验', '第二语言权衡道德困境', '双语成年人', '冲动性情绪偏差', '母语推理'],
        keywordAliases: {
          心理语言学实验: ['心理语言学实验', '心理语言学研究'],
          第二语言权衡道德困境: ['道德困境', '道德两难', '第二语言', '权衡', '思考'],
          双语成年人: ['双语成年人', '双语成人', '懂双语的成年人'],
          冲动性情绪偏差: ['情绪偏差', '情感偏差', '冲动性', '冲动情绪'],
          母语推理: ['母语推理', '母语思考', '使用母语'],
        },
        techniques: ['定语从句前置拆分', '长状语语序重组'],
        techniqueNote:
          'who deliberate over a moral dilemma in their second language 前置修饰「双语成年人」；deliberate over 译为「审慎权衡」；native tongue 译为「母语」。',
      },
      {
        id: 'trans-10-48',
        number: 48,
        english:
          'Far from slowing thought down to no purpose, that brief cognitive distance helps speakers weigh trade-offs more calmly and spot hidden assumptions.',
        referenceZh:
          '那段短暂的认知距离绝非毫无意义地拖慢思维，而是有助于说话者更冷静地权衡利弊并察觉隐藏的前提假设。',
        scoringKeywords: ['短暂的认知距离', '绝非毫无意义', '拖慢思维', '冷静地权衡利弊', '隐藏的前提假设'],
        keywordAliases: {
          短暂的认知距离: ['认知距离', '短暂的认知距离'],
          绝非毫无意义: ['绝非', '远非', '毫无意义', '徒劳', '无益'],
          拖慢思维: ['拖慢思维', '放慢思考', '减缓思维'],
          冷静地权衡利弊: ['冷静', '权衡利弊', '权衡取舍', '权衡得失'],
          隐藏的前提假设: ['隐藏假设', '隐含假设', '隐藏的前提假设', '潜在假设'],
        },
        techniques: ['否定转移与反译', '熟词僻义与引申'],
        techniqueNote:
          'Far from doing sth. 译作「绝非……而是……」；weigh trade-offs 意译为四字搭配「权衡利弊/权衡取舍」；spot 译为「察觉/识破」。',
      },
      {
        id: 'trans-10-49',
        number: 49,
        english:
          'Struggling to express subtle ideas with limited words teaches learners to listen more closely to intent rather than judging others solely by surface polish.',
        referenceZh:
          '在词汇有限的情况下努力表达微妙想法的经历，会教会学习者更细心地倾听对方意图，而不是仅凭表层辞藻的圆滑来评判他人。',
        scoringKeywords: ['词汇有限', '微妙想法', '倾听意图', '表层辞藻', '评判他人'],
        keywordAliases: {
          词汇有限: ['词汇有限', '有限的词汇', '词量有限'],
          微妙想法: ['微妙想法', '细微想法', '微妙思想', '微妙观点'],
          倾听意图: ['倾听', '意图', '本意'],
          表层辞藻: ['表层辞藻', '表面修饰', '表面圆滑', '表面文采', '表面润饰'],
          评判他人: ['评判他人', '评价他人', '评判别人', '判断他人'],
        },
        techniques: ['抽象名词动译', '熟词僻义与引申'],
        techniqueNote:
          '动名词短语作主语补出「……的经历」更自然；surface polish 是熟词僻义难点，polish 此处指语言「辞藻的圆滑/表面修饰」。',
      },
      {
        id: 'trans-10-50',
        number: 50,
        english:
          'Even in an age of effortless machine translation, earning real competence in a second language remains one of the surest ways to expand both empathy and mental agility.',
        referenceZh:
          '即便在机器翻译轻而易举的时代，真正习得一门第二语言的驾驭能力，依然是同时拓展同理心与思维敏捷度最可靠的方式之一。',
        scoringKeywords: ['机器翻译轻而易举', '真正习得第二语言', '最可靠的方式之一', '同理心', '思维敏捷度'],
        keywordAliases: {
          机器翻译轻而易举: ['机器翻译', '轻而易举', '毫不费力', '便捷'],
          真正习得第二语言: ['第二语言', '真正能力', '真正掌握', '真正习得', '驾驭能力'],
          最可靠的方式之一: ['最可靠的方式', '最稳妥的方式', '最有效途径之一', '方式之一'],
          同理心: ['同理心', '共情', '共情能力'],
          思维敏捷度: ['思维敏捷', '心智敏捷', '思维灵活', '敏捷度'],
        },
        techniques: ['抽象名词动译', '熟词僻义与引申'],
        techniqueNote:
          'effortless 意译为「轻而易举的」；earning real competence 动译为「真正习得……驾驭能力」；mental agility 译作「思维敏捷度」。',
      },
    ],
  },
];

// ============================================================================
// PART IV: 轻量离线采分评估纯函数（0–2 分/句，全套 0–10 分）
// ============================================================================

const CJK_STOPWORDS = new Set(
  Array.from('的了是在和与为对把将被之其这那也而但等中于以所不就都很更最则却且或并及向从到给由让使使之个种些来去上下')
);

function normalizeZhText(raw: string): string {
  return raw
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，。！？、；：“”‘’（）()《》〈〉「」『』【】[\]—…·,.;:!?'"-]/g, '')
    .trim();
}

function extractCjkChars(raw: string): string[] {
  const matches = raw.match(/[\u4e00-\u9fff]/g);
  return matches ?? [];
}

function matchesScoringKeyword(
  normalizedUser: string,
  keyword: string,
  aliases?: string[]
): boolean {
  const candidates = [keyword, ...(aliases ?? [])]
    .map((item) => normalizeZhText(item))
    .filter((item) => item.length > 0);

  for (const cand of candidates) {
    if (normalizedUser.includes(cand)) {
      return true;
    }
  }

  // Soft CJK semantic tolerance for 4+ char phrases (e.g. "制度的约束" matching "制度约束")
  const kwChars = extractCjkChars(keyword).filter((ch) => !CJK_STOPWORDS.has(ch));
  if (kwChars.length >= 4) {
    const uniqueKw = Array.from(new Set(kwChars));
    let hit = 0;
    for (const ch of uniqueKw) {
      if (normalizedUser.includes(ch)) hit += 1;
    }
    const charRatio = hit / uniqueKw.length;
    let hasBigram = false;
    const normKw = normalizeZhText(keyword);
    for (let i = 0; i < normKw.length - 1; i += 1) {
      const bg = normKw.slice(i, i + 2);
      if (normalizedUser.includes(bg)) {
        hasBigram = true;
        break;
      }
    }
    if (charRatio >= 0.75 && hasBigram) {
      return true;
    }
  }

  return false;
}

/**
 * Evaluate a student's Chinese translation attempt for a single Part C sentence.
 * Pure offline function: scores 0.0 to 2.0 in 0.5-point increments (official Kaoyan Part C step)
 * based on scoring keyword hits + Chinese length completeness ratio.
 */
export function evaluateTranslationAttempt(
  userText: string,
  sentence: TranslationSentence
): TranslationEvalResult {
  const trimmed = (userText ?? '').trim();
  const normalizedUser = normalizeZhText(trimmed);
  const userCjk = extractCjkChars(trimmed);
  const refCjk = extractCjkChars(sentence.referenceZh);
  const totalKeywords = sentence.scoringKeywords.length;

  if (trimmed.length === 0 || userCjk.length === 0) {
    return {
      score: 0,
      maxScore: 2,
      matchedKeywords: [],
      missingKeywords: [...sentence.scoringKeywords],
      keywordCoverage: 0,
      completenessRatio: 0,
      bandLabel: '待作答',
      feedback:
        '请先输入完整中文译文，系统将依据采分关键词命中率与译文完整度给出 0–2 分离线估算。',
    };
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const kw of sentence.scoringKeywords) {
    if (
      matchesScoringKeyword(normalizedUser, kw, sentence.keywordAliases?.[kw])
    ) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const keywordCoverage =
    totalKeywords > 0 ? matchedKeywords.length / totalKeywords : 0;

  const refLen = Math.max(14, refCjk.length);
  const lenRatio = userCjk.length / refLen;

  let completenessRatio: number;
  if (lenRatio < 0.35) {
    completenessRatio = Math.min(0.65, lenRatio / 0.55);
  } else if (lenRatio < 0.6) {
    completenessRatio = 0.65 + ((lenRatio - 0.35) / 0.25) * 0.35;
  } else if (lenRatio <= 1.85) {
    completenessRatio = 1.0;
  } else {
    completenessRatio = Math.max(0.75, 1.0 - (lenRatio - 1.85) * 0.15);
  }
  completenessRatio = Number(completenessRatio.toFixed(3));

  let rawScore = 0;

  if (matchedKeywords.length === 0) {
    // Give at most 0.5 only if meaningful CJK content characters show genuine paraphrase overlap
    const refContent = Array.from(
      new Set(refCjk.filter((ch) => !CJK_STOPWORDS.has(ch)))
    );
    const userSet = new Set(userCjk);
    const overlapCount = refContent.filter((ch) => userSet.has(ch)).length;
    const contentRecall =
      refContent.length > 0 ? overlapCount / refContent.length : 0;
    rawScore = contentRecall >= 0.32 && lenRatio >= 0.45 ? 0.5 : 0;
  } else if (
    matchedKeywords.length === totalKeywords &&
    completenessRatio >= 0.85
  ) {
    rawScore = 2.0;
  } else {
    const weighted = keywordCoverage * 0.78 + completenessRatio * 0.22;
    rawScore = weighted * 2;
    // Prevent brief keyword-stuffing fragments from inflating score
    if (lenRatio < 0.35) {
      rawScore = Math.min(rawScore, 0.5);
    } else if (lenRatio < 0.5) {
      rawScore = Math.min(rawScore, 1.0);
    }
  }

  const snapped = Math.max(0, Math.min(2, Math.round(rawScore * 2) / 2));

  let bandLabel: TranslationEvalResult['bandLabel'];
  if (snapped >= 2) {
    bandLabel = '高分精译';
  } else if (snapped >= 1.5) {
    bandLabel = '较为准确';
  } else if (snapped >= 1) {
    bandLabel = '基本达意';
  } else {
    bandLabel = '要点缺失';
  }

  let feedback: string;
  if (missingKeywords.length === 0 && snapped >= 2) {
    feedback =
      '核心采分点全部命中且句式完整，已达 2.0 分高分档，可对照参考精译进一步打磨汉语语流。';
  } else if (missingKeywords.length === 0) {
    feedback =
      '采分关键词已覆盖，但译文篇幅偏短或信息不够饱满，建议补全修饰与逻辑衔接词。';
  } else if (lenRatio < 0.4) {
    feedback = `译文明显偏短（完整度 ${Math.round(
      completenessRatio * 100
    )}%），缺失采分点：${missingKeywords.join('、')}。`;
  } else {
    feedback = `已命中 ${matchedKeywords.length}/${totalKeywords} 个采分点，建议补充或精准传达：${missingKeywords.join(
      '、'
    )}。`;
  }

  return {
    score: snapped,
    maxScore: 2,
    matchedKeywords,
    missingKeywords,
    keywordCoverage: Number(keywordCoverage.toFixed(3)),
    completenessRatio,
    bandLabel,
    feedback,
  };
}

export function evaluateTranslationSet(
  attempts: Record<string, string>,
  set: Eng1TranslationSet
): TranslationSetEvalResult {
  const results: Record<string, TranslationEvalResult> = {};
  let totalScore = 0;
  let completedCount = 0;

  for (const sentence of set.sentences) {
    const userText = attempts[sentence.id] ?? '';
    const evaluated = evaluateTranslationAttempt(userText, sentence);
    results[sentence.id] = evaluated;
    totalScore += evaluated.score;
    if (userText.trim().length > 0) {
      completedCount += 1;
    }
  }

  return {
    totalScore: Number(totalScore.toFixed(1)),
    maxScore: 10,
    completedCount,
    results,
  };
}
