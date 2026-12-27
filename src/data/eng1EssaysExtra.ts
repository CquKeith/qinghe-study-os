import type { EssayTemplateItem } from '../types';

// ============================================================================
// Wave 9 (v3.5.0) — 考研英语一新增 8 篇五档高分作文模板（与既有 8 篇合为 16 篇）
// Part A (essay-a-5..8): 告示 Notice / 会议纪要 Minutes / 邀请函 Invitation / 道歉说明信 Apology
// Part B (essay-b-5..8): 2024 图画+图表 / 2025 柱状折线 / 2026 多维表格 / 经典哲理双图对比
// 严格 0 裸露 **、0 Emoji，严格对齐 EssayTemplateItem 契约。
// ============================================================================

export const ENG1_ESSAY_TEMPLATES_EXTRA: EssayTemplateItem[] = [
  // ======================== Part A 新增 4 篇 (essay-a-5..8) ========================
  {
    id: 'essay-a-5',
    kind: 'part_a',
    title: '告示（Notice）：生命科学学术讲座与开放实验室志愿招募',
    scenario:
      '以学院研究生会名义发布公开告示，通知全校同学参加生态分子前沿讲座并招募双语讲解志愿者，须交代时间地点、岗位要求与报名截止日期（正式精炼语域，80–120 词）。',
    structure: [
      '格式规范：顶行居中标注 Notice，次行右对齐日期（如 October 18, 2027），文末落款发布组织名称（Graduate Student Union）。',
      '第一段（2 句）：开门见山说明举办讲座与开放日的目的、具体日期、起止时段及场馆地点。',
      '第二段（2~3 句）：明确志愿者名额、英语与专业基础条件及核心服务职责（嘉宾接待、实验展台引导）。',
      '第三段（1~2 句）：提供统一报名邮箱与截止时间，热情呼吁积极参与。',
    ],
    highScoreSentences: [
      'To spark interdisciplinary curiosity and showcase recent advances in molecular ecology, the School of Life Sciences will host an Open Lab Lecture Series on Saturday, November 13.',
      'Running from 9:00 a.m. to 3:30 p.m. in Biology Building Hall B, the program features two keynote talks and guided tours of four research laboratories.',
      'We are recruiting 12 enthusiastic volunteers who possess strong spoken English skills, basic laboratory safety awareness, and a reliable team spirit.',
      'Selected members will assist with bilingual sign-in, visitor orientation, and Q&A coordination throughout the day.',
      'Interested students should email a brief resume to openlab@nju-bio.edu before 5:00 p.m. on November 5.',
    ],
    sampleEssay: `Notice
October 18, 2027

To spark interdisciplinary curiosity and showcase recent advances in molecular ecology, the School of Life Sciences will host an Open Lab Lecture Series from 9:00 a.m. to 3:30 p.m. on Saturday, November 13, in Biology Building Hall B.

We are currently recruiting 12 enthusiastic volunteers to support the event. Eligible applicants should demonstrate fluent spoken English, solid laboratory safety awareness, and a collaborative attitude. Primary duties include welcoming guest speakers, guiding visiting undergraduates through exhibition booths, and assisting with Q&A sessions.

Interested candidates are kindly requested to send a brief resume to openlab@university.edu before 5:00 p.m. on November 5. Your active participation is warmly welcomed.

The Graduate Student Union`,
  },
  {
    id: 'essay-a-6',
    kind: 'part_a',
    title: '会议纪要（Minutes）：跨学科科研项目例会纪要',
    scenario:
      '作为项目组秘书撰写跨学科科研推进例会纪要（Minutes），简明记录会议时间地点、出席人员、核心议题决议及下一步分工与时间节点（客观条理语域，80–120 词）。',
    structure: [
      '格式规范：标题标明 Minutes of ... Meeting，顶部简列 Date / Venue / Chair / Attendees 要素。',
      '第一段（2 句）：概述本次例会的核心目的及上阶段实验数据复核结论。',
      '第二段（2~3 句）：使用分条或紧凑递进句明确两项核心决议、责任分工与交付截止日期。',
      '第三段（1~2 句）：确认下次例会时间并落款记录人姓名（Recorded by Li Ming）。',
    ],
    highScoreSentences: [
      'The biweekly meeting of the Interdisciplinary Bio-AI Research Project convened at 2:00 p.m. on April 10 in Conference Room 405, chaired by Professor Lin.',
      'All six team members reviewed the preliminary transcriptome dataset and confirmed that baseline quality controls met publication standards.',
      'After focused discussion, two key decisions were finalized regarding wet-lab validation and computational modeling.',
      'Specifically, the biology subgroup will complete independent qPCR replicates by April 24, while the data subgroup will benchmark the revised prediction pipeline.',
      'The meeting adjourned at 3:30 p.m., with the next progress review scheduled for April 28 in the same room.',
    ],
    sampleEssay: `Minutes of the Interdisciplinary Research Project Meeting
Date: April 10, 2027 | Venue: Room 405, Science Building
Attendees: Prof. Lin (Chair) and five project members

The meeting opened at 2:00 p.m. to review first-quarter progress on the Bio-AI crop resilience study. Members examined the preliminary RNA-seq outputs and verified that sequencing quality met target benchmarks.

Following thorough discussion, two action items were approved. First, the molecular team will finish three biological qPCR replicates before April 24 to validate candidate stress genes. Second, the modeling group will refine cross-validation scripts and circulate a draft methods note by April 26.

The next review meeting is scheduled for 2:00 p.m. on April 28.

Recorded by Li Ming`,
  },
  {
    id: 'essay-a-7',
    kind: 'part_a',
    title: '邀请函（Invitation）：国际生命科学论坛主旨发言邀请',
    scenario:
      '代表国际学术论坛组委会致函海外知名科学家，正式邀请其担任「国际生命科学前沿论坛」主旨发言嘉宾，并说明议题契合度、日程及接待保障（尊崇正式语域，80–120 词）。',
    structure: [
      '第一段（2 句）：礼貌称呼并代表组委会发出正式邀请，点明论坛名称、举办日期及地点。',
      '第二段（2~3 句）：高度赞誉对方在合成生物学/粮食安全领域的权威成果，说明主旨演讲时长与听众背景，并承诺全额承担差旅食宿。',
      '第三段（1~2 句）：礼貌请求对方尽早确认档期并致以诚挚敬意。',
    ],
    highScoreSentences: [
      'On behalf of the Organizing Committee, I have the distinct honor of inviting you to deliver a keynote speech at the 2027 International Forum on Life Sciences.',
      'Scheduled for October 22 to 24 in Nanjing, the symposium will gather over 300 scholars exploring synthetic biology and sustainable food security.',
      'Given your seminal publications on stress-tolerant crop genetics, your perspective would tremendously enrich our plenary dialogue.',
      'The 40-minute address, followed by a brief discussion, is tentatively slated for the opening morning, and our committee will gladly cover all international airfare and hotel expenses.',
      'We would be deeply grateful if you could confirm your availability before August 15 so we may finalize the program.',
    ],
    sampleEssay: `Dear Dr. Vance,

On behalf of the Organizing Committee, I am honored to invite you to deliver a keynote address at the 2027 International Forum on Life Sciences, to be held from October 22 to 24 in Nanjing.

Widely admired for your pioneering research on synthetic biology and climate-resilient crops, you would bring invaluable insight to our audience of 300 researchers and graduate students. Your 40-minute keynote talk is tentatively scheduled for the opening morning, followed by a brief exchange with young scholars. Naturally, our university will cover all round-trip airfare and local accommodation expenses.

We would be deeply grateful if you could confirm your availability by August 15.

Yours sincerely,
Li Ming`,
  },
  {
    id: 'essay-a-8',
    kind: 'part_a',
    title: '道歉/说明信（Apology）：因实验日程冲突调整交流安排',
    scenario:
      '因不可抗力的关键实验采样时间冲突，致信来访学者或合作同学诚挚致歉并说明原委，同时主动提出两个具体可行的新交流时段以表尊重与诚意（礼貌得体语域，80–120 词）。',
    structure: [
      '第一段（2 句）：开门见山表达诚挚歉意，明确需要调整的原定交流/参观时间。',
      '第二段（2~3 句）：客观诚恳地说明实验冲突缘由（如时间敏感的细胞采样/仪器维护），紧接着主动给出两个备选时段并尊重对方便利。',
      '第三段（1~2 句）：再次为不便致歉，表达对顺利会面交流的热切期待。',
    ],
    highScoreSentences: [
      'I am writing with sincere apologies to ask whether we might reschedule our laboratory exchange originally arranged for this Thursday afternoon.',
      'Unfortunately, a time-sensitive cell-harvesting assay in our shared facility has been shifted to that exact slot, requiring my continuous on-site supervision.',
      'To minimize any inconvenience to your itinerary, I would be delighted to meet either on Friday morning at 10:00 a.m. or next Monday afternoon at 2:30 p.m.',
      'Should neither option suit your schedule, please feel free to suggest an alternative time that works best for you.',
      'Once again, please accept my heartfelt apologies for the sudden adjustment, and I look forward eagerly to our academic discussion.',
    ],
    sampleEssay: `Dear Professor Bennett,

I am writing with sincere apologies to request a brief adjustment to our laboratory discussion originally scheduled for 2:00 p.m. this Thursday.

Unfortunately, a time-sensitive enzyme assay booked on our department's shared analyzer was unexpectedly moved to Thursday afternoon, requiring my continuous on-site monitoring to preserve the sample batch. To minimize any disruption to your plans, I would be grateful if we could meet either at 10:00 a.m. this Friday or at 2:30 p.m. next Monday instead. If neither slot fits your agenda, I will gladly accommodate another time of your choice.

Please accept my heartfelt apologies for the inconvenience. I very much look forward to our upcoming conversation.

Yours sincerely,
Li Ming`,
  },

  // ======================== Part B 新增 4 篇 (essay-b-5..8) ========================
  {
    id: 'essay-b-5',
    kind: 'part_b',
    title: '大作文框架 5（2024 风格双栏图画+图表）：城市公园热与青年解压',
    scenario:
      '仿 2024 考研英语一新题型「生活场景图画 + 简洁统计图表」结合题：左栏展示年轻人在社区口袋公园散步阅读，右栏折线图显示近五年城市公园数量与青年每周游园频率同步攀升（160–200 词）。',
    structure: [
      '第一段（图文融合描述 + 点题，3 句）：兼顾左侧画面细节与右侧关键数据增势，提炼“亲近城市绿地正成为当代青年重建身心韧性的日常处方”。',
      '第二段（双维深层动因，4~5 句）：从宏观城市更新（15 分钟公园生活圈降低亲近自然门槛）与微观青年心理需求（远离高压屏幕、通过“20 分钟公园效应”恢复专注力）两方面展开剖析。',
      '第三段（多方展望收尾，2~3 句）：呼吁市政规划兼顾生态微空间与公共可达性，并倡导青年将规律户外呼吸融入快节奏学习与工作。',
    ],
    highScoreSentences: [
      'Pairing a lively urban scene with an upward statistical chart, the visual illustrates a heartening trend: as neighborhood pocket parks have multiplied over the past five years, young residents\' weekly park visits have climbed correspondingly.',
      'What underlies this booming enthusiasm for urban greenery is a shared quest for accessible psychological restoration amid relentless metropolitan pressure.',
      'On the one hand, municipal efforts to weave compact green corridors into dense residential districts have lowered the time cost of stepping into nature.',
      'On the other hand, fatigued by ceaseless digital notifications and academic competition, young adults increasingly discover that even twenty minutes beneath shade trees can noticeably ease anxiety and replenish attention.',
      'Sustaining this virtuous cycle calls for thoughtful urban design that treats public green space not as an ornamental afterthought, but as vital civic health infrastructure.',
    ],
    sampleEssay: `Pairing a vibrant street scene with an upward chart, the visual captures a notable social shift: while young citizens relax along shaded lawns, the accompanying data show a steady five-year climb in both municipal pocket parks and youth weekly visits. Behind this rising "park fever" lies a deeper search for everyday mental restoration.

Two complementary forces propel this trend. First, forward-looking urban renewal has embedded compact green spaces within walking distance of campuses and apartments, dramatically lowering the threshold for touching nature after demanding schedules. Second, constantly exposed to intense academic competition and relentless screen notifications, young adults have recognized the quiet healing power of natural environments. Even a brief twenty-minute stroll among trees lowers cognitive fatigue, fosters genuine offline companionship, and restores emotional balance far more effectively than endless scrolling.

Looking ahead, city planners should safeguard ecological diversity and barrier-free access within community parks rather than chasing costly decorative landmarks. Meanwhile, young people can embrace these nearby oases as an affordable anchor of resilience, allowing urban vitality and inner calm to flourish side by side.`,
  },
  {
    id: 'essay-b-6',
    kind: 'part_b',
    title: '大作文框架 6（2025 风格柱状/折线图表）：高校科研经费与青年跨学科创新',
    scenario:
      '仿 2025 考研英语一纯数据图表大作文：柱状/折线复合图呈现 2018–2025 年高校跨学科科研投入持续增长，以及 35 岁以下青年学者联合攻关成果占比显著跃升（160–200 词）。',
    structure: [
      '第一段（精准读图 + 宏观定调，3 句）：提炼图表起止年份、核心增长曲线及青年跨学科产出占比跃升，点出“资源倾斜与学科交叉正释放青年原创潜能”。',
      '第二段（因果机制论证，4~5 句）：阐述为何现代科学前沿（如生物+计算、生态+材料）高度依赖跨界协作，以及稳定资金如何赋予青年学者容错空间、敢啃基础硬骨头。',
      '第三段（制度完善与行动倡议，2~3 句）：提出改革唯短期论文评价体系、建设开放共享实验平台，让跨学科资助转化为长远科技竞争力。',
    ],
    highScoreSentences: [
      'As is clearly demonstrated in the combined bar and line chart, university funding dedicated to interdisciplinary research expanded markedly between 2018 and 2025, mirrored by a sharp rise in joint publications led by scholars under thirty-five.',
      'This parallel upward trajectory confirms that strategic institutional investment is unlocking a new wave of youth-driven scientific creativity.',
      'Today\'s most complex puzzles—from decoding cellular networks to engineering low-carbon materials—rarely yield to isolated expertise confined within a single department.',
      'By providing stable seed grants and shared analytical platforms, universities empower early-career researchers to bridge disciplinary boundaries and pursue high-risk, foundational inquiries without fearing immediate failure.',
      'To maximize these encouraging returns, academic institutions should further pair generous funding with patient, quality-oriented evaluation mechanisms that reward original discovery over hasty output.',
    ],
    sampleEssay: `As is clearly illustrated in the chart, university funding for interdisciplinary programs rose steadily between 2018 and 2025, accompanied by a marked surge in joint breakthroughs led by researchers under thirty-five. This parallel ascent underscores a pivotal reality: empowering young scholars across disciplinary boundaries has become an essential engine of scientific progress.

Several structural factors explain this encouraging momentum. First, frontier challenges—ranging from computational biology to sustainable energy storage—defy the narrow toolkit of any single traditional field, making cross-departmental collaboration indispensable. Second, targeted institutional grants cushion early-career scientists against short-term financial pressure, granting them the intellectual freedom to test bold hypotheses and share costly laboratory instruments. Consequently, young researchers are no longer confined to incremental tasks; instead, they increasingly serve as agile bridges translating theoretical advances into practical solutions.

To sustain this trajectory, universities and funding agencies must pair financial support with patient, long-horizon evaluation standards. By valuing methodological rigor and genuine originality over sheer publication counts, higher education can cultivate an ecosystem where youthful curiosity consistently matures into transformative innovation.`,
  },
  {
    id: 'essay-b-7',
    kind: 'part_b',
    title: '大作文框架 7（2026 风格多维对比表格）：AI 辅助科研效率与批判性思维平衡',
    scenario:
      '仿 2026 考研英语一多维对比表格题：表格从文献检索耗时、初稿整理效率、假说误判排查率与原创实验设计深度四个维度，对比「纯人工」「无审视依赖 AI」与「人机协同审慎核验」三类科研习惯（160–200 词）。',
    structure: [
      '第一段（提炼表格极值与反差 + 亮明观点，3 句）：概括表格中三类模式的关键反差——无审视依赖 AI 虽速度最快但误判率最高，而人机协同兼顾效率与严谨度。',
      '第二段（深度对比剖析，4~5 句）：分析为何算法擅长模式归纳却缺乏真实世界的实验证伪能力，论证批判性思维才是识别模型幻觉、守住学术诚信的核心防线。',
      '第三段（平衡落地建议，2~3 句）：从科研人员规范使用边界与高校更新学术训练两方面提出建设性方案。',
    ],
    highScoreSentences: [
      'The comparative table reveals a striking trade-off across three research workflows: whereas uncritical reliance on artificial intelligence halves preliminary drafting time, it registers the highest error rate and weakest experimental originality.',
      'By contrast, scholars who combine algorithmic assistance with rigorous human verification achieve both high efficiency and superior analytical accuracy.',
      'While large models excel at synthesizing vast literature and formatting routine code, they remain blind to subtle experimental artifacts and prone to plausible yet fabricated citations.',
      'Only disciplined critical thinking enables researchers to treat automated outputs as testable drafts rather than infallible verdicts.',
      'Ultimately, universities should embed AI literacy and transparent verification standards into graduate curricula so technology amplifies rather than replaces independent inquiry.',
    ],
    sampleEssay: `The comparative table reveals an illuminating contrast across three research workflows. Although uncritical reliance on AI tools slashes literature-sorting time, it suffers the highest factual error rate and the lowest originality in experimental design. By contrast, human-AI collaboration anchored in independent verification achieves both substantial efficiency gains and the strongest analytical rigor.

This divergence highlights a fundamental truth about modern scholarship: speed without scrutiny is illusory progress. Large language models excel at scanning dense bibliographies and accelerating routine drafting, yet they lack empirical accountability and can fabricate subtle details with deceptive fluency. When researchers delegate judgment wholesale to algorithms, they weaken the exact analytical habits required to spot flawed assumptions or unexpected laboratory anomalies. Conversely, pairing computational speed with human skepticism transforms AI into a reliable sounding board that frees mental energy for deeper mechanistic questioning.

Therefore, cultivating intelligent scholarship demands clear boundaries rather than blanket rejection. Academic institutions should teach transparent AI-verification protocols alongside classical research ethics, ensuring that rising scholars harness emerging tools while keeping critical reasoning firmly in human hands.`,
  },
  {
    id: 'essay-b-8',
    kind: 'part_b',
    title: '大作文框架 8（经典哲理双图对比）：急功近利 vs 长期深耕',
    scenario:
      '经典考研英语一双幅哲理漫画对比：左图人物每隔几步浅尝辄止挖了五口浅井仍无水可饮，满头大汗；右图人物认准一处潜心深挖，终获清泉涌出（配文：Shallow Sprints vs. Deep Roots，160–200 词）。',
    structure: [
      '第一段（双图对比描摹 + 点明寓意，3 句）：用 while / by contrast 简洁生动勾勒左右两幅画面的鲜明反差，揭示“专注深耕胜过浮躁多变”的哲理主题。',
      '第二段（正反思辨论证，4~5 句）：剖析为何急功近利让人总在临界突破前放弃（沉没努力无法叠加），而长期主义深耕通过持续反馈积累质变优势。',
      '第三段（联系青年学业与科研收尾，2~3 句）：结合考研备考或学术探索，号召选准方向后保持定力、在寂静积累中静待水到渠成。',
    ],
    highScoreSentences: [
      'Presented in the two-panel cartoon is a vivid contrast: on the left, a frantic digger abandons five shallow pits in exhaustion without finding a drop of water, whereas on the right, a patient worker persists in one spot until a clear spring bursts forth.',
      'Simple as the imagery appears, it conveys a timeless lesson: concentrated perseverance succeeds where restless opportunism repeatedly stalls.',
      'In a hyper-competitive environment obsessed with instant payoffs, many people mistake busy motion for genuine advancement, abandoning promising paths just before cumulative effort reaches a tipping point.',
      'Deep mastery, whether in academic research or personal craft, operates like groundwater that rewards depth rather than scattered surface scratches.',
      'For ambitious young learners, wisdom lies in choosing a worthy direction thoughtfully and committing the steady patience required to see it through.',
    ],
    sampleEssay: `Presented in the two-panel cartoon is a vivid contrast. On the left, a restless digger abandons five shallow pits in frustration without reaching water; on the right, a composed worker persists steadily in a single spot until a clear spring surges upward. Beneath the caption "Shallow Sprints vs. Deep Roots" lies a timeless truth: focused perseverance achieves what impatient opportunism never can.

Modern life frequently lures individuals into confusing constant switching with rapid progress. Seduced by promises of effortless shortcuts, many learners and professionals jump anxiously from one trend to another, quitting the moment initial enthusiasm fades. Yet scattered effort resets momentum to zero each time, preventing modest gains from compounding into genuine expertise. By contrast, committing deeply to a well-chosen discipline allows errors to turn into structured feedback, steadily building the rare competence that superficial dabbling cannot replicate.

As young scholars preparing for demanding academic journeys, we should calibrate our direction wisely and then resist the noise of short-term distraction. Only by digging patiently past the dry upper layers can we unlock enduring breakthroughs and harvest meaningful growth.`,
  },
];
