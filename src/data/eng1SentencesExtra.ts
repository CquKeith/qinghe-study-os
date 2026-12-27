import type { LongSentenceItem } from '../types';

// ============================================================================
// Wave 9 (v3.5.0) 考研英语一高难长难句扩容（50 句：ls-eng-33 ~ ls-eng-82）
// 覆盖科技与AI / 生命科学 / 法律与治理 / 经济与商业 / 文化与传媒 / 教育与认知六大英一高频母题
// 100% 互异且与前 32 句零重复，0 裸露 **
// ============================================================================

export const ENG1_LONG_SENTENCES_EXTRA: LongSentenceItem[] = [
  // ======================== 1. 科技与AI（9 句：ls-eng-33 ~ ls-eng-41） ========================
  {
    id: 'ls-eng-33',
    source: '科技与AI · 仿英语一 Text 1',
    sentence:
      'What troubles safety engineers most about frontier neural networks is less that they occasionally fabricate plausible citations than that their internal decision pathways remain opaque even to the architects who trained them.',
    mainClause: 'What troubles safety engineers most is less that ... than that ...',
    clauseBreakdown: [
      '主语从句：What troubles safety engineers most about frontier neural networks（最令安全工程师担忧前沿神经网络的一点）',
      '比较级并列表语从句：is less that ... than that ...（与其说是……，不如说是……）',
      '限制性定语从句：who trained them 修饰 the architects（训练出这些模型的架构师）',
    ],
    translation:
      '最令安全工程师对前沿神经网络感到担忧的，与其说是它们偶尔会编造看似可信的引文，不如说是其内部决策路径即便对训练它们的架构师而言也依然晦暗难明。',
    scoringPoints: [
      'less A than B 译为“与其说是 A，不如说是 B”',
      'fabricate plausible citations（编造看似合理的引文）精准传神',
      'opaque（不透明/晦暗难明）学术词汇准确落地',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-34',
    source: '科技与AI · 仿英语一 Text 2',
    sentence:
      'Because advanced lithography machines depend on thousands of specialized optical mirrors and precision valves sourced across three continents, no single nation—however generous its industrial subsidies—can replicate the entire semiconductor supply chain overnight.',
    mainClause: 'no single nation can replicate the entire semiconductor supply chain overnight',
    clauseBreakdown: [
      '原因状语从句：Because advanced lithography machines depend on ...，内嵌过去分词后置定语 sourced across three continents',
      '双破折号让步插入语：however generous its industrial subsidies（无论其产业补贴多么慷慨，省略系动词 may be）',
      '主句否定结构：no single nation ... can replicate ... overnight',
    ],
    translation:
      '由于先进光刻机依赖于采购自三大洲的数千枚特种光学镜片和精密阀门，因此无论产业补贴多么慷慨，没有任何单一国家能够在一夜之间复制整条半导体供应链。',
    scoringPoints: [
      'sourced across 过去分词短语译为“采购自/源自”',
      'however + adj. 省略插入语流畅前置为让步分句',
      'replicate ... overnight（一夜之间复制）地道衔接',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-35',
    source: '科技与AI · 仿英语一 Part C',
    sentence:
      'Long before fault-tolerant quantum computers become commercially practical, governments and financial clearinghouses must migrate sensitive archives to post-quantum encryption standards lest adversaries harvest encrypted traffic today only to decrypt it a decade later.',
    mainClause: 'governments and financial clearinghouses must migrate sensitive archives to post-quantum encryption standards',
    clauseBreakdown: [
      '时间状语从句：Long before fault-tolerant quantum computers become commercially practical（早在容错量子计算机实现商业实用之前很久）',
      '主句动词短语：migrate A to B（将 A 迁移至 B）',
      'lest 引导虚拟语气目的状语从句：lest adversaries harvest ... only to decrypt it a decade later（以免对手如今窃取加密流量，却在十年后将其破解）',
    ],
    translation:
      '早在容错量子计算机具备商业实用价值之前很久，各国政府和金融清算机构就必须将敏感档案迁移至后量子加密标准，以免对手如今先行截获加密流量，待十年后再将其破解。',
    scoringPoints: [
      'lest + 动词原形（虚拟语气）译为“以免/以防”',
      'only to do 表示出人意料或令人担忧的后续结果',
      'harvest 在网安语境中熟词僻义译为“截获/收集”',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-36',
    source: '科技与AI · 仿英语一 Text 3',
    sentence:
      'When generative models are repeatedly trained on synthetic text scraped from an internet already saturated with machine-written prose, researchers observe a progressive collapse in linguistic diversity that mirrors genetic inbreeding in isolated populations.',
    mainClause: 'researchers observe a progressive collapse in linguistic diversity',
    clauseBreakdown: [
      '时间状语从句内嵌两层过去分词定语：synthetic text [scraped from an internet (already saturated with machine-written prose)]',
      '主句：researchers observe a progressive collapse in linguistic diversity',
      '定语从句类比：that mirrors genetic inbreeding in isolated populations 修饰 collapse',
    ],
    translation:
      '当生成式模型反复利用抓取自互联网的合成文本进行训练，而网络空间本就充斥着机器撰写的文章时，研究人员观察到语言多样性正逐步坍塌，这一现象恰如孤立种群中的近亲繁殖。',
    scoringPoints: [
      '两层过去分词后置定语 scraped from / saturated with 拆分顺译',
      'mirror 作动词译为“宛如/映照出”',
      'progressive collapse（渐进式坍塌）与 genetic inbreeding（基因近亲繁殖）精准对应',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-37',
    source: '科技与AI · 仿英语一 Part C',
    sentence:
      'Were municipalities to deploy autonomous shuttle fleets without first redesigning curbside drop-off lanes and pedestrian signals, the promised reduction in traffic congestion could easily evaporate amid chaotic intersections.',
    mainClause: 'the promised reduction in traffic congestion could easily evaporate amid chaotic intersections',
    clauseBreakdown: [
      '省略 if 的虚拟条件倒装句：Were municipalities to deploy ...（相当于 If municipalities were to deploy ...）',
      '伴随否定条件：without first redesigning curbside drop-off lanes and pedestrian signals',
      '主句隐喻谓语：could easily evaporate（很容易化为乌有）',
    ],
    translation:
      '倘若各城市在未先行重新设计路边上下客车道和行人信号灯的情况下就贸然部署自动驾驶接驳车队，所承诺的交通拥堵缓解效果很可能在混乱的路口中化为乌有。',
    scoringPoints: [
      '识别 Were + 主语 + to do 虚拟语气倒装结构',
      'evaporate 熟词僻义译为“化为乌有/消散”而非“蒸发”',
      'without first doing 顺畅转为“若不先……”',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-38',
    source: '科技与AI · 仿英语一 Text 4',
    sentence:
      'Proponents of open-weight artificial intelligence argue that restricting model parameters to a handful of corporate giants would concentrate geopolitical power without guaranteeing safety, whereas transparent scrutiny allows independent labs to patch vulnerabilities rapidly.',
    mainClause: 'Proponents argue that restricting model parameters ... would concentrate geopolitical power ..., whereas transparent scrutiny allows independent labs to patch vulnerabilities',
    clauseBreakdown: [
      '宾语从句 1：that [restricting model parameters to a handful of corporate giants]（动名词主语）would concentrate geopolitical power',
      '对比连词 whereas 引出并列宾语从句 2：whereas transparent scrutiny allows independent labs to patch vulnerabilities rapidly',
      '核心词组：a handful of（寥寥数家）、patch vulnerabilities（修补漏洞）',
    ],
    translation:
      '开放权重人工智能的支持者认为，将模型参数限制在寥寥数家企业巨头手中只会使地缘政治权力高度集中，却无法保障安全；相反，透明审查能让独立实验室迅速修补漏洞。',
    scoringPoints: [
      'whereas 引导鲜明对比译为“而/相反”',
      'restrict A to B 与 concentrate power 精准还原',
      'without guaranteeing 译为转折语义“却不能保证”',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-39',
    source: '科技与AI · 仿英语一 Text 1',
    sentence:
      'Implantable brain-computer interfaces have already enabled paralyzed patients to type messages through decoded motor intent, yet translating such laboratory triumphs into durable everyday prosthetics hinges on solving tissue scarring around microscopic electrodes.',
    mainClause: 'Implantable brain-computer interfaces have enabled paralyzed patients to type ..., yet translating such triumphs ... hinges on solving tissue scarring',
    clauseBreakdown: [
      '前分句：enabled paralyzed patients to type messages through decoded motor intent（通过解码运动意图输入信息）',
      'yet 转折后动名词主语：translating such laboratory triumphs into durable everyday prosthetics',
      '核心动词短语：hinges on solving tissue scarring around microscopic electrodes（取决于解决微电极周围的组织瘢痕问题）',
    ],
    translation:
      '植入式脑机接口已经使瘫痪患者能够通过解码运动意图来键入信息，然而要将这些实验室胜利转化为耐用的日常假体，关键取决于解决微型电极周围的组织瘢痕问题。',
    scoringPoints: [
      'translate A into B 熟词僻义译为“将 A 转化为 B”',
      'hinge on 译为“取决于/关键在于”',
      'decoded motor intent（经解码的运动意图）科技专业表达准确',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-40',
    source: '科技与AI · 仿英语一 Text 3',
    sentence:
      'With data-center electricity consumption projected to double in several regional grids within five years, chipmakers can no longer treat energy efficiency as an afterthought secondary to raw peak throughput.',
    mainClause: 'chipmakers can no longer treat energy efficiency as an afterthought',
    clauseBreakdown: [
      'with 复合独立结构作原因/背景状语：With data-center electricity consumption [projected to double ...]（过去分词短语作宾补）',
      '主句核心结构：treat A as an afterthought（把 A 当作事后才考虑的次要事项）',
      '形容词短语后置定语：secondary to raw peak throughput 修饰 afterthought（次于单纯峰值吞吐量的）',
    ],
    translation:
      '随着多个区域电网中数据中心的耗电量预计将在五年内翻一番，芯片制造商再也不能把能效当作次于单纯峰值吞吐量的事后考量。',
    scoringPoints: [
      'With + 宾语 + projected to do 复合结构准确译为“随着……预计将……”',
      'afterthought（事后才想到的次要问题）精准传神',
      'secondary to 后置形容词短语前置修饰',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-41',
    source: '科技与AI · 仿英语一 Part C',
    sentence:
      'Only when real-time sensor streams are continuously reconciled with physical laws can a digital twin of an aging suspension bridge provide reliable early warnings rather than visually persuasive but misleading animations.',
    mainClause: 'a digital twin of an aging suspension bridge can provide reliable early warnings',
    clauseBreakdown: [
      'Only when 引导时间/条件状语从句置于句首引发主句部分倒装：can a digital twin ... provide ...',
      '核心熟词僻义动词：reconcile A with B（使 A 与 B 协调一致/相互校验）',
      '对比宾语：reliable early warnings rather than [visually persuasive but misleading animations]',
    ],
    translation:
      '唯有当实时传感器数据流持续与物理规律相互校验一致时，老化悬索桥的数字孪生系统才能提供可靠的早期预警，而不是生成视觉上颇具说服力却具误导性的动画。',
    scoringPoints: [
      'Only when ... can ... 部分倒装译为“唯有当……时，才能……”',
      'reconcile with 精准译为“与……相协调/校验一致”',
      'rather than 对比结构清晰收束',
    ],
    difficulty: 5,
  },

  // ======================== 2. 生命科学（9 句：ls-eng-42 ~ ls-eng-50） ========================
  {
    id: 'ls-eng-42',
    source: '生命科学 · 仿英语一 Text 4',
    sentence:
      'Ingenious as CRISPR base editors have become at rewriting single DNA letters without snapping both strands of the double helix, delivering these molecular machines safely to target tissues beyond the liver remains the defining hurdle of clinical translation.',
    mainClause: 'delivering these molecular machines safely ... remains the defining hurdle of clinical translation',
    clauseBreakdown: [
      'as 引导形容词前置让步倒装：Ingenious as CRISPR base editors have become at rewriting ...（尽管 CRISPR 碱基编辑器在……方面已变得如此精巧）',
      '动名词短语作主语：delivering these molecular machines safely to target tissues beyond the liver',
      '主句系表结构：remains the defining hurdle of clinical translation（仍是临床转化的决定性障碍）',
    ],
    translation:
      '尽管 CRISPR 碱基编辑器在不切断双螺旋双链的情况下改写单个 DNA 碱基方面已变得极为精巧，但如何将这些分子机器安全递送至肝脏以外的靶组织，依然是临床转化面临的决定性障碍。',
    scoringPoints: [
      'Ingenious as ... have become 倒装让步结构精准识别',
      'snapping both strands（切断双链）与 clinical translation（临床转化）生化术语地道',
      '动名词长主语自然切分',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-43',
    source: '生命科学 · 仿英语一 Text 3',
    sentence:
      'Far from residing solely in a tiny hypothalamic pacemaker, circadian oscillators operate inside nearly every peripheral organ, meaning that erratic late-night eating can desynchronize hepatic metabolism from the brain\'s master light-dark clock.',
    mainClause: 'circadian oscillators operate inside nearly every peripheral organ',
    clauseBreakdown: [
      '句首否定对比状语：Far from residing solely in a tiny hypothalamic pacemaker（远非仅仅存在于下丘脑一个微小的起搏器中）',
      '主句：circadian oscillators operate inside nearly every peripheral organ',
      '现在分词结果状语套宾语从句：meaning that [erratic late-night eating can desynchronize A from B]',
    ],
    translation:
      '昼夜节律振荡器远非仅仅存在于下丘脑的一个微小起搏器中，而是在几乎每一个外周器官内部运转；这意味着不规律的深夜进食会使肝脏代谢与大脑的主明暗生物钟失步。',
    scoringPoints: [
      'peripheral organ（外周器官）与 hepatic metabolism（肝脏代谢）专业术语精准',
      'desynchronize A from B 译为“使 A 与 B 失同步/脱节”',
      'meaning that 分词结果状语顺译为“这意味着”',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-44',
    source: '生命科学 · 仿英语一 Part C',
    sentence:
      'That gut-dwelling bacteria synthesize neurotransmitters capable of signaling to the central nervous system via the vagus nerve has prompted psychiatrists to reexamine mood disorders as whole-body physiological states rather than isolated cranial malfunctions.',
    mainClause: 'That gut-dwelling bacteria synthesize neurotransmitters ... has prompted psychiatrists to reexamine mood disorders ...',
    clauseBreakdown: [
      'That 引导完整主语从句：That gut-dwelling bacteria synthesize neurotransmitters [capable of signaling ... via the vagus nerve]',
      '形容词短语后置定语：capable of signaling to the central nervous system via the vagus nerve 修饰 neurotransmitters',
      '主句动词短语：prompt sb. to reexamine A as B rather than C',
    ],
    translation:
      '肠道寄生细菌能够合成可经由迷走神经向中枢神经系统传递信号的神经递质，这一发现促使精神科医生重新审视情绪障碍，将其视为全身性的生理状态，而非孤立的颅内功能失调。',
    scoringPoints: [
      'That 主语从句补出“这一发现/事实”自然衔接谓语',
      'vagus nerve（迷走神经）与 cranial malfunctions（颅内功能失调）精准对应',
      'reexamine A as B rather than C 逻辑清晰',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-45',
    source: '生命科学 · 仿英语一 Text 4',
    sentence:
      'As multidrug-resistant pathogens outpace the sluggish pipeline of conventional antibiotics, clinicians are reviving bacteriophage therapy—deploying naturally occurring viruses that evolve alongside their bacterial prey and spare beneficial commensal microbes.',
    mainClause: 'clinicians are reviving bacteriophage therapy',
    clauseBreakdown: [
      '时间/原因状语从句：As multidrug-resistant pathogens outpace the sluggish pipeline of conventional antibiotics',
      '破折号解释性现在分词短语：deploying naturally occurring viruses ... 解释 bacteriophage therapy',
      '定语从句含并列谓语：that evolve alongside their bacterial prey and spare beneficial commensal microbes',
    ],
    translation:
      '随着多重耐药病原体的演进速度超过传统抗生素迟缓的研发管线，临床医生正重新启用噬菌体疗法——即部署天然存在的病毒，它们既能伴随细菌宿主协同进化，又不会伤及有益的共生微生物。',
    scoringPoints: [
      'sluggish pipeline（迟缓的研发管线）与 bacteriophage（噬菌体）专业表达',
      'spare 熟词僻义译为“放过/不伤及”',
      'commensal microbes（共生微生物）生物学词汇准确',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-46',
    source: '生命科学 · 仿英语一 Part C',
    sentence:
      'Whereas earlier single-cell RNA sequencing required dissociating tissues into anonymous suspensions, spatial transcriptomics preserves each cell\'s exact anatomical coordinates, revealing how tumor cells converse with adjacent immune sentinels.',
    mainClause: 'spatial transcriptomics preserves each cell\'s exact anatomical coordinates',
    clauseBreakdown: [
      '对比状语从句：Whereas earlier single-cell RNA sequencing required dissociating tissues into anonymous suspensions',
      '主句：spatial transcriptomics preserves each cell\'s exact anatomical coordinates',
      '现在分词结果状语套 how 宾语从句：revealing how tumor cells converse with adjacent immune sentinels',
    ],
    translation:
      '早期的单细胞 RNA 测序需要将组织解离成丧失位置信息的细胞悬液，而空间转录组学则保留了每个细胞精确的解剖学坐标，从而揭示了肿瘤细胞如何与邻近的免疫哨兵细胞“对话”。',
    scoringPoints: [
      'Whereas 引导句首鲜明对比',
      'anonymous suspensions（失去空间身份的悬液）准确传神意译',
      'anatomical coordinates（解剖学坐标）与 spatial transcriptomics（空间转录组学）精准',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-47',
    source: '生命科学 · 仿英语一 Text 4',
    sentence:
      'Cellular senescence embodies an evolutionary trade-off: although arresting damaged cells from dividing halts early tumor formation in youth, the chronic accumulation of those same non-dividing cells later secretes inflammatory signals that accelerate tissue degeneration.',
    mainClause: 'Cellular senescence embodies an evolutionary trade-off',
    clauseBreakdown: [
      '冒号总分结构：先总述 Cellular senescence embodies an evolutionary trade-off（细胞衰老体现了演化上的权衡）',
      '让步状语从句（动名词主语）：although [arresting damaged cells from dividing] halts early tumor formation in youth',
      '主分句含定语从句：the chronic accumulation ... secretes inflammatory signals [that accelerate tissue degeneration]',
    ],
    translation:
      '细胞衰老体现了一种演化上的权衡：尽管阻止受损细胞分裂能够在年轻时遏制早期肿瘤形成，但这些不分裂细胞的长期累积会在晚年分泌促炎信号，从而加速组织退化。',
    scoringPoints: [
      'trade-off（权衡/此消彼长的取舍）与 arrest ... from（阻止/阻滞）熟词僻义',
      'halt（遏制）与 tissue degeneration（组织退化）精准落地',
      '冒号后让步与转折对比层次分明',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-48',
    source: '生命科学 · 仿英语一 Part C',
    sentence:
      'Not until genomicists compared the surprisingly modest gene count of humans with that of simple invertebrates did they appreciate how heavily vertebrate complexity depends on alternative RNA splicing and combinatorial regulatory switches.',
    mainClause: 'genomicists did not appreciate how heavily vertebrate complexity depends on ... until they compared ...',
    clauseBreakdown: [
      'Not until + 时间状语从句置于句首引发主句部分倒装：Not until ... did they appreciate ...',
      '比较结构代词 that 指代 the gene count（避免名词重复）',
      'how 引导宾语从句：how heavily vertebrate complexity depends on alternative RNA splicing and combinatorial regulatory switches',
    ],
    translation:
      '直到基因组学家将人类出人意料之少的基因数量与简单无脊椎动物的基因数量加以比较，他们才真正认识到脊椎动物的复杂性在多大程度上依赖于可变 RNA 剪接与组合调控开关。',
    scoringPoints: [
      'Not until ... did ... 部分倒装译为“直到……，才……”',
      '识别 that 指代前文单数名词 gene count',
      'alternative RNA splicing（可变 RNA 剪接）分子生物学精准术语',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-49',
    source: '生命科学 · 仿英语一 Text 3',
    sentence:
      'Beneath forest floors, symbiotic mycorrhizal fungi operate less like charitable donors than like shrewd commodity brokers, allocating scarce soil phosphorus preferentially to host trees that supply the richest streams of photosynthetic carbon.',
    mainClause: 'symbiotic mycorrhizal fungi operate less like charitable donors than like shrewd commodity brokers',
    clauseBreakdown: [
      '核心对比句型：less like A than like B（与其说像 A，不如说像 B）',
      '现在分词伴随/方式状语：allocating scarce soil phosphorus preferentially to host trees',
      '定语从句：that supply the richest streams of photosynthetic carbon 修饰 host trees',
    ],
    translation:
      '在森林地表之下，共生菌根真菌的运作方式与其说像慈善捐赠者，不如说更像精明的大宗商品经纪人——它们会优先将稀缺的土壤磷元素分配给那些提供最丰沛光合碳流的宿主树木。',
    scoringPoints: [
      'less like A than like B 结构精准对应',
      'shrewd（精明的）与 preferentially（优先地）准确选词',
      'mycorrhizal fungi（菌根真菌）与 photosynthetic carbon（光合碳）术语专业',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-50',
    source: '生命科学 · 仿英语一 Text 4',
    sentence:
      'Just as oil droplets coalesce spontaneously in water, intrinsically disordered proteins undergo liquid-liquid phase separation inside living cells to form membraneless organelles whose sudden solidification into rigid fibrils is now implicated in several neurodegenerative disorders.',
    mainClause: 'intrinsically disordered proteins undergo liquid-liquid phase separation inside living cells to form membraneless organelles',
    clauseBreakdown: [
      '方式类比从句：Just as oil droplets coalesce spontaneously in water（正如油滴在水中自发聚并一样）',
      '不定式结果/目的状语：to form membraneless organelles（形成无膜细胞器）',
      'whose 引导定语从句：whose sudden solidification into rigid fibrils is now implicated in ... 修饰 organelles',
    ],
    translation:
      '正如油滴会在水中自发聚并一样，本质无序蛋白在活细胞内也会发生液-液相分离以形成无膜细胞器；而这些液滴一旦骤然固化为坚硬纤维，如今被认为与多种神经退行性疾病密切相关。',
    scoringPoints: [
      'coalesce（聚并/融合）与 liquid-liquid phase separation（液-液相分离）前沿术语',
      'be implicated in 熟词僻义译为“与……有关联/牵涉其中”',
      'whose 长定语从句拆分为独立后置分句',
    ],
    difficulty: 5,
  },

  // ======================== 3. 法律与治理（8 句：ls-eng-51 ~ ls-eng-58） ========================
  {
    id: 'ls-eng-51',
    source: '法律与治理 · 仿英语一 Text 1',
    sentence:
      'Whether ingesting copyrighted books to extract statistical patterns constitutes transformative fair use or wholesale commercial appropriation has emerged as the defining intellectual-property test of the generative era.',
    mainClause: 'Whether ingesting copyrighted books ... constitutes A or B has emerged as the defining intellectual-property test',
    clauseBreakdown: [
      'Whether 引导长主语从句，内含动名词主语 ingesting copyrighted books [to extract statistical patterns]',
      '选择并列表语：transformative fair use（转换性合理使用）or wholesale commercial appropriation（大规模商业挪用）',
      '主句谓语：has emerged as the defining intellectual-property test（已成为标志性的知识产权考验）',
    ],
    translation:
      '为提取统计规律而“吞入”受版权保护的书籍，究竟构成转换性合理使用，还是构成大规模商业挪用，这已成为生成式时代最具标志性的知识产权考验。',
    scoringPoints: [
      'Whether ... or ... 主语从句译为“究竟是……还是……，这已成为……”',
      'fair use（合理使用）与 appropriation（挪用/侵占）法律术语精准',
      'wholesale 熟词僻义作形容词“大规模的/全盘的”',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-52',
    source: '法律与治理 · 仿英语一 Text 2',
    sentence:
      'Rooted in an era when monopolistic abuse manifested chiefly through inflated retail prices, traditional antitrust doctrine struggles to police digital platforms whose core services are offered free of charge in exchange for personal behavioral data.',
    mainClause: 'traditional antitrust doctrine struggles to police digital platforms',
    clauseBreakdown: [
      '句首过去分词原因状语 + when 定语从句：Rooted in an era [when monopolistic abuse manifested chiefly through inflated retail prices]',
      '熟词僻义动词：police（监管/约束）',
      'whose 定语从句：whose core services are offered free of charge in exchange for personal behavioral data',
    ],
    translation:
      '传统反垄断学说植根于垄断滥用主要表现为虚高零售价格的时代，因而难以有效监管那些以个人行为数据为对价、免费提供核心服务的数字平台。',
    scoringPoints: [
      'police 作动词熟词僻义译为“监管/规范”',
      'manifest through（通过……显现）与 inflated（虚高的）精准翻译',
      'in exchange for 流畅融入定语前置',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-53',
    source: '法律与治理 · 仿英语一 Part C',
    sentence:
      'Little did drafters of twentieth-century telecommunications treaties anticipate that cross-border cloud infrastructure would force sovereign states to choose daily between seamless global commerce and domestic jurisdiction over citizens\' records.',
    mainClause: 'drafters of twentieth-century telecommunications treaties little anticipated that ...',
    clauseBreakdown: [
      '否定副词 Little 置于句首引发部分倒装：Little did drafters ... anticipate that ...（几乎未曾预料到）',
      'that 引导宾语从句：cross-border cloud infrastructure would force sovereign states to choose daily between A and B',
      '核心词组：domestic jurisdiction over citizens\' records（对本国公民数据记录的国内管辖权）',
    ],
    translation:
      '二十世纪电信条约的起草者们几乎未曾预料到，跨境云基础设施会迫使主权国家每天都在顺畅的全球商业往来与对本国公民数据记录的国内管辖权之间艰难抉择。',
    scoringPoints: [
      'Little did ... anticipate 部分倒装精准还原否定意味',
      'sovereign states（主权国家）与 jurisdiction（管辖权）法律词汇到位',
      'between A and B 长并列流畅处理',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-54',
    source: '法律与治理 · 仿英语一 Text 4',
    sentence:
      'Even when proprietary risk-scoring algorithms used in bail hearings are audited for surface neutrality, defendants frequently lack the legal standing to inspect the underlying code that shaped their detention.',
    mainClause: 'defendants frequently lack the legal standing to inspect the underlying code',
    clauseBreakdown: [
      '让步状语从句含过去分词定语：Even when proprietary risk-scoring algorithms [used in bail hearings] are audited for surface neutrality',
      '法律专业短语：legal standing（法定诉讼资格/合法权利）',
      '定语从句：that shaped their detention 修饰 the underlying code',
    ],
    translation:
      '即便用于保释听证会的专有风险评分算法经过了表面中立性审计，被告人仍常常缺乏审阅影响其羁押裁决的底层代码的法定资格。',
    scoringPoints: [
      'proprietary（专有的/受产权保护的）与 bail hearings（保释听证会）',
      'legal standing（法定资格/主体资格）法律熟词僻义拿分',
      'Even when 引导强烈让步转折',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-55',
    source: '法律与治理 · 仿英语一 Text 2',
    sentence:
      'By requiring publicly listed corporations to disclose verifiable supply-chain emissions alongside audited financial statements, securities regulators aim to curb greenwashing without dictating which specific decarbonization technologies firms must adopt.',
    mainClause: 'securities regulators aim to curb greenwashing',
    clauseBreakdown: [
      '句首方式状语：By requiring publicly listed corporations to disclose ... alongside audited financial statements',
      '主句：securities regulators aim to curb greenwashing（证券监管机构旨在遏制“漂绿”行为）',
      '伴随否定限定：without dictating [which specific decarbonization technologies firms must adopt]',
    ],
    translation:
      '通过要求上市公司在经审计的财务报表之外同步披露可核查的供应链排放数据，证券监管机构旨在遏制“漂绿”行为，同时并不强行规定企业必须采用哪一种具体脱碳技术。',
    scoringPoints: [
      'curb greenwashing（遏制“漂绿”/虚假环保宣传）外刊超高频词',
      'dictate 熟词僻义译为“强行规定/发号施令”',
      'without doing 译为“同时不……”逻辑自然',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-56',
    source: '法律与治理 · 仿英语一 Text 3',
    sentence:
      'When pharmaceutical companies surround a blockbuster medicine with dozens of overlapping secondary patents covering minor dosage tweaks, generic rivals may be delayed for years after the original molecule\'s exclusivity should have expired.',
    mainClause: 'generic rivals may be delayed for years',
    clauseBreakdown: [
      '时间/条件状语从句含现在分词后置定语：overlapping secondary patents [covering minor dosage tweaks]',
      '核心医药法律词汇：blockbuster medicine（重磅畅销药）、generic rivals（仿制药竞争对手）',
      '时间状语从句含虚拟完成式：after the original molecule\'s exclusivity should have expired（在原研分子独占期本应届满之后）',
    ],
    translation:
      '当制药企业用涵盖细微剂量调整的数十项重叠次级专利将一款重磅畅销药团团围住时，仿制药竞争对手即便在原研分子独占期本应届满之后，仍可能被拖延数年无法入市。',
    scoringPoints: [
      'generic rivals（仿制药对手）与 exclusivity（市场独占期）精准对应',
      'should have done 译出“本应……”的隐含批判语气',
      'minor dosage tweaks（细微剂量微调）生动传神',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-57',
    source: '法律与治理 · 仿英语一 Part C',
    sentence:
      'No matter how thoroughly financial statutes codify disclosure rules, systemic fraud tends to fester unless internal whistleblowers enjoy ironclad protection against retaliatory dismissal and career blacklisting.',
    mainClause: 'systemic fraud tends to fester unless internal whistleblowers enjoy ironclad protection',
    clauseBreakdown: [
      '让步状语从句：No matter how thoroughly financial statutes codify disclosure rules（无论金融法规将披露规则法典化得多么周密）',
      '主句核心动词：fester（滋生恶化/溃烂蔓延）',
      '条件状语从句：unless internal whistleblowers enjoy ironclad protection against ...',
    ],
    translation:
      '无论金融法规将信息披露规则制定得多么周密，除非内部吹哨人享有防范报复性解雇和行业封杀的铁壁般保护，否则系统性欺诈仍往往会滋生蔓延。',
    scoringPoints: [
      'codify（编纂成法/明文规定）与 fester（滋生恶化）高阶动词准确译出',
      'ironclad（铁打的/坚不可摧的）与 retaliatory dismissal（报复性解雇）',
      'unless 译为“除非……，否则……”',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-58',
    source: '法律与治理 · 仿英语一 Text 1',
    sentence:
      'Restrictive zoning ordinances originally defended as safeguards of neighborhood tranquility have increasingly come under fire from economists who contend that barring multifamily housing near transit hubs inflates rents and widens regional inequality.',
    mainClause: 'Restrictive zoning ordinances have increasingly come under fire from economists',
    clauseBreakdown: [
      '过去分词后置定语：originally defended as safeguards of neighborhood tranquility 修饰 zoning ordinances',
      '核心习语：come under fire from（遭到……的猛烈抨击）',
      '定语从句套宾语从句：who contend that [barring multifamily housing near transit hubs] inflates rents and widens regional inequality',
    ],
    translation:
      '最初被辩护为社区宁静保障的限制性分区规划法规，正日益遭到经济学家的猛烈抨击——他们认为，禁止在交通枢纽附近修建多户住宅推高了租金，并扩大了地区不平等。',
    scoringPoints: [
      'come under fire（遭到抨击）高频外刊习语',
      'zoning ordinances（分区规划法规）与 bar（禁止）熟词僻义',
      '长定语从句后置破折号拆译避免句式头重脚轻',
    ],
    difficulty: 4,
  },

  // ======================== 4. 经济与商业（8 句：ls-eng-59 ~ ls-eng-66） ========================
  {
    id: 'ls-eng-59',
    source: '经济与商业 · 仿英语一 Text 2',
    sentence:
      'Central-bank independence matters not because unelected technocrats are infallible, but because insulating monetary policy from short-term electoral cycles anchors long-term inflation expectations and lowers borrowing costs across the economy.',
    mainClause: 'Central-bank independence matters not because ..., but because ...',
    clauseBreakdown: [
      '对比原因状语从句：not because unelected technocrats are infallible, but because ...',
      '动名词短语作从句主语：insulating monetary policy from short-term electoral cycles（使货币政策免受短期选举周期干扰）',
      '并列谓语：anchors long-term inflation expectations and lowers borrowing costs',
    ],
    translation:
      '央行独立性之所以重要，并非因为未经选举的技术官僚不会犯错，而是因为使货币政策免受短期选举周期的干扰能够锚定长期通胀预期，并降低全社会的借贷成本。',
    scoringPoints: [
      'matter 作动词译为“之所以重要”',
      'insulate A from B（使 A 免受 B 影响）与 infallible（绝无谬误的）',
      'anchor expectations（锚定预期）经济学标准表达',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-60',
    source: '经济与商业 · 仿英语一 Text 2',
    sentence:
      'Classifying app-based couriers as independent contractors rather than salaried employees allows delivery platforms to shift vehicle depreciation, accident risk, and idle waiting time onto workers who rarely enjoy genuine pricing autonomy.',
    mainClause: 'Classifying app-based couriers as independent contractors ... allows delivery platforms to shift ... onto workers',
    clauseBreakdown: [
      '动名词长主语：Classifying app-based couriers as independent contractors rather than salaried employees',
      '核心动词搭配：shift A, B, and C onto workers（将 A、B、C 转嫁给劳动者）',
      '定语从句：who rarely enjoy genuine pricing autonomy 修饰 workers',
    ],
    translation:
      '将依托应用程序接单的骑手归类为独立承包商而非受薪雇员，使配送平台得以将车辆折旧、事故风险和空等时间转嫁给那些几乎不享有真正定价自主权的劳动者。',
    scoringPoints: [
      'independent contractors（独立承包商）与 vehicle depreciation（车辆折旧）',
      'shift ... onto 译为“将……转嫁给”',
      'pricing autonomy（定价自主权）劳动经济术语准确',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-61',
    source: '经济与商业 · 仿英语一 Part C',
    sentence:
      'As shrinking working-age cohorts collide with rising eldercare obligations, advanced economies face a stark fiscal arithmetic in which postponing pension reforms merely transfers a steeper adjustment burden onto smaller future generations.',
    mainClause: 'advanced economies face a stark fiscal arithmetic',
    clauseBreakdown: [
      '时间/背景状语从句：As shrinking working-age cohorts collide with rising eldercare obligations',
      '核心比喻表达：a stark fiscal arithmetic（严峻的财政算术题/收支困局）',
      '介词 + which 定语从句（动名词作主语）：in which [postponing pension reforms] merely transfers a steeper adjustment burden onto smaller future generations',
    ],
    translation:
      '随着萎缩的劳动年龄人口群体与不断攀升的养老照护义务迎面相撞，发达经济体正面临严峻的财政困局：推迟养老金改革无非是将更加沉重的调整负担转嫁给人口规模更小的后代。',
    scoringPoints: [
      'in which 定语从句用冒号自然展开解释 arithmetic',
      'working-age cohorts（劳动年龄群体）与 steeper burden（更沉重的负担）',
      'collide with 生动译出结构性矛盾冲突',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-62',
    source: '经济与商业 · 仿英语一 Text 2',
    sentence:
      'Skeptics of state-led industrial policy point out that while targeted grants can nurture strategic infant industries, politicians rarely possess either the timely market feedback or the political will needed to terminate failing projects promptly.',
    mainClause: 'Skeptics point out that politicians rarely possess either the timely market feedback or the political will',
    clauseBreakdown: [
      '宾语从句中嵌套 while 让步状语从句：that [while targeted grants can nurture strategic infant industries], politicians ...',
      'either ... or ... 并列宾语 + 过去分词后置定语：needed to terminate failing projects promptly',
      '经济学专有词：infant industries（幼稚产业/新兴孵化产业）',
    ],
    translation:
      '对国家主导型产业政策持怀疑态度的人指出，尽管定向拨款能够培育具有战略意义的新兴产业，但政客们很少同时具备及时叫停失败项目所需的敏锐市场反馈或政治意愿。',
    scoringPoints: [
      'infant industries（幼稚/新兴产业）经济学固定译法',
      '宾语从句内嵌 while 让步从句清晰断句',
      'terminate failing projects promptly（及时叫停失败项目）准确简洁',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-63',
    source: '经济与商业 · 仿英语一 Text 3',
    sentence:
      'Evidence from regional hospital acquisitions suggests that when private-equity funds load acquired clinics with leveraged debt, management often trims nursing ratios and raises out-of-network billing to meet aggressive repayment schedules.',
    mainClause: 'Evidence suggests that management often trims nursing ratios and raises out-of-network billing',
    clauseBreakdown: [
      '宾语从句内嵌 when 条件从句：when private-equity funds load acquired clinics with leveraged debt（给收购来的诊所背上高杠杆债务）',
      '并列谓语：trims nursing ratios and raises out-of-network billing（缩减护患比并提高医保网络外收费）',
      '目的状语：to meet aggressive repayment schedules（以应付激进的偿债时间表）',
    ],
    translation:
      '来自区域医院并购的证据表明，当私募股权基金令所收购的诊所背负高额杠杆债务时，管理层往往会为了应付激进的偿债时间表而削减护理人员配比并提高医保网络外收费。',
    scoringPoints: [
      'load A with B（使 A 背负 B）与 leveraged debt（杠杆债务）金融英语精准',
      'trim（削减/缩减）熟词僻义准确把握',
      'to meet目的状语前置符合中文表达习惯',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-64',
    source: '经济与商业 · 仿英语一 Part C',
    sentence:
      'Designed to prevent domestic manufacturers from relocating emissions-intensive plants to lax jurisdictions, carbon border adjustments nonetheless risk provoking trade retaliation unless accompanied by transparent accounting and green-technology transfers to developing exporters.',
    mainClause: 'carbon border adjustments nonetheless risk provoking trade retaliation',
    clauseBreakdown: [
      '句首过去分词目的/设计状语：Designed to prevent domestic manufacturers from relocating ... to lax jurisdictions',
      '转折副词 nonetheless 衔接主句：risk provoking trade retaliation（依然存在引发贸易报复的风险）',
      '省略主系动词的 unless 条件状语从句：unless [they are] accompanied by ...',
    ],
    translation:
      '尽管碳边境调节机制的设计初衷是防止本国制造商将高排放工厂迁往监管宽松的司法管辖区，但若不辅以透明的碳核算和对发展中出口国的绿色技术转让，该机制仍可能引发贸易报复。',
    scoringPoints: [
      '句首 Designed to ... 过去分词短语译为让步背景“尽管设计初衷是……”',
      'lax jurisdictions（监管宽松的管辖区）与 carbon border adjustments（碳边境调节机制）',
      'unless accompanied by 省略从句精准补全逻辑',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-65',
    source: '经济与商业 · 仿英语一 Text 2',
    sentence:
      'Because national accounting frameworks were originally calibrated to track tangible factory output such as steel and grain, they systematically understate both the value of free digital utilities and the hidden ecological cost of resource depletion.',
    mainClause: 'they systematically understate both the value of free digital utilities and the hidden ecological cost',
    clauseBreakdown: [
      '原因状语从句：Because national accounting frameworks were originally calibrated to track tangible factory output ...',
      '主句并列宾语：both [the value of free digital utilities] and [the hidden ecological cost of resource depletion]',
      '核心词：calibrate（校准/设定）、understate（低估）、depletion（枯竭/耗竭）',
    ],
    translation:
      '由于国民经济核算体系最初是为追踪钢铁和粮食等有形工厂产出而校准设计的，它们系统性地低估了免费数字公共服务的价值以及资源耗竭背后潜藏的生态成本。',
    scoringPoints: [
      'national accounting frameworks（国民核算体系）与 tangible（有形的）精准对应',
      'understate（低估）与 resource depletion（资源耗竭）',
      'both ... and ... 平行宾语清晰利落',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-66',
    source: '经济与商业 · 仿英语一 Part C',
    sentence:
      'Modest behavioral nudges such as automatic enrollment in retirement accounts can meaningfully raise participation among indecisive savers, yet behavioral economists themselves concede that clever defaults are no substitute for adequate base wages.',
    mainClause: 'Modest behavioral nudges can meaningfully raise participation ..., yet behavioral economists concede that clever defaults are no substitute for adequate base wages',
    clauseBreakdown: [
      '前分句主语含举例：Modest behavioral nudges [such as automatic enrollment in retirement accounts]',
      '转折后宾语从句：that clever defaults are no substitute for adequate base wages',
      '高频行为经济词汇：behavioral nudges（行为助推）、defaults（默认选项）',
    ],
    translation:
      '诸如养老金账户自动加入之类的温和行为助推措施，能够显著提高犹豫不决的储蓄者的参与率；然而行为经济学家本人也承认，再巧妙的默认选项也无法替代充足的基本工资。',
    scoringPoints: [
      'behavioral nudges（行为助推）与 defaults（默认选项）行为经济学高频核心词',
      'be no substitute for（绝非……的替代品/无法替代）地道译法',
      'concede 准确译为“承认/让步表示”',
    ],
    difficulty: 4,
  },

  // ======================== 5. 文化与传媒（8 句：ls-eng-67 ~ ls-eng-74） ========================
  {
    id: 'ls-eng-67',
    source: '文化与传媒 · 仿英语一 Text 1',
    sentence:
      'Paradoxically, while streaming platforms boast catalogs containing tens of millions of tracks, recommendation engines optimized to prevent immediate skips subtly nudge listeners toward a narrowing band of familiar acoustic formulas.',
    mainClause: 'recommendation engines subtly nudge listeners toward a narrowing band of familiar acoustic formulas',
    clauseBreakdown: [
      '让步状语从句含现在分词定语：while streaming platforms boast catalogs [containing tens of millions of tracks]',
      '过去分词后置定语：optimized to prevent immediate skips 修饰 recommendation engines',
      '核心词：boast（以拥有……而自豪）、nudge ... toward（悄然推向）、acoustic formulas（声音套路/曲风模板）',
    ],
    translation:
      '颇具悖论意味的是，尽管流媒体平台号称坐拥数千万首曲目库，但那些为防止用户立刻切歌而优化的推荐引擎，却悄然将听众引向日益狭窄的熟悉曲风套路。',
    scoringPoints: [
      'boast 熟词僻义译为“坐拥/以拥有……为傲”',
      'prevent immediate skips（防止立刻切歌）贴合流媒体语境',
      'Paradoxically 统领全句点明悖论反差',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-68',
    source: '文化与传媒 · 仿英语一 Text 1',
    sentence:
      'Debates over repatriating disputed artifacts from encyclopedic Western museums rarely hinge on legal ownership alone; they compel institutions to confront whether universalist stewardship can remain credible when divorced from historical consent.',
    mainClause: 'Debates rarely hinge on legal ownership alone; they compel institutions to confront whether ...',
    clauseBreakdown: [
      '前分句：Debates over repatriating disputed artifacts ... rarely hinge on legal ownership alone',
      '后分句套 whether 宾语从句：confront whether universalist stewardship can remain credible',
      '省略主系动词的状语从句：when [it is] divorced from historical consent（一旦脱离历史同意）',
    ],
    translation:
      '围绕从西方百科全书式博物馆归还争议文物的争论，很少仅仅关乎法律所有权；它们更迫使这些机构直面一个问题：一旦脱离历史上的知情同意，所谓普世托管理念是否还能保有公信力。',
    scoringPoints: [
      'repatriate（归还/遣返文物）与 stewardship（托管职责）文化议题高阶词',
      'divorced from 熟词僻义译为“脱离/割裂于”',
      '分号后递进层次分明',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-69',
    source: '文化与传媒 · 仿英语一 Part C',
    sentence:
      'Literary translation is never a mechanical substitution of dictionary equivalents; rather, it is an act of cultural negotiation in which every gain in domestic fluency carries the subtle risk of erasing the foreign text\'s distinctive cadence.',
    mainClause: 'Literary translation is never a mechanical substitution ...; rather, it is an act of cultural negotiation',
    clauseBreakdown: [
      '分号对比结构：never A; rather, it is B（绝非 A；相反，它是 B）',
      '介词 + which 定语从句：in which [every gain in domestic fluency] carries the subtle risk of ...',
      '核心词：domestic fluency（本土语境的流畅度）、distinctive cadence（独特韵律/语调）',
    ],
    translation:
      '文学翻译绝非词典对应词的机械替换；相反，它是一种文化协商行为——在其中，本土阅读流畅度的每一分提升，都潜藏着抹去原作独特韵律的微妙风险。',
    scoringPoints: [
      'never ...; rather, ... 强对比句式准确传达',
      'in which 定语从句拆译为破折号补充说明',
      'cadence（韵律/节奏）与 cultural negotiation（文化协商）优雅地道',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-70',
    source: '文化与传媒 · 仿英语一 Text 3',
    sentence:
      'Where local newspapers have folded under the collapse of print advertising, political scientists document not merely lower voter turnout in municipal elections, but also higher municipal borrowing costs stemming from diminished scrutiny of city budgets.',
    mainClause: 'political scientists document not merely lower voter turnout ..., but also higher municipal borrowing costs',
    clauseBreakdown: [
      '地点/条件状语从句：Where local newspapers have folded under the collapse of print advertising（在地方报纸因纸媒广告崩盘而倒闭的地区）',
      '递进宾语结构：not merely A, but also B',
      '现在分词后置定语：stemming from diminished scrutiny of city budgets 修饰 higher municipal borrowing costs',
    ],
    translation:
      '在地方报纸因纸媒广告崩盘而停刊倒闭的地区，政治学家记录到的不仅是市政选举投票率的下降，还有因对城市预算监督减弱而导致的市政借贷成本上升。',
    scoringPoints: [
      'fold 熟词僻义译为“倒闭/停刊”而非“折叠”',
      'Where 引导地点状语从句译为“在……的地区”',
      'stemming from（源于）准确理顺因果关系',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-71',
    source: '文化与传媒 · 仿英语一 Text 1',
    sentence:
      'In an entertainment economy engineered around ten-second algorithmic hooks, the quiet resurgence of repertory cinema among twenty-somethings hints at a growing hunger for unhurried, communal storytelling free from constant phone notifications.',
    mainClause: 'the quiet resurgence of repertory cinema among twenty-somethings hints at a growing hunger',
    clauseBreakdown: [
      '句首背景状语含过去分词定语：In an entertainment economy [engineered around ten-second algorithmic hooks]',
      '主句动词短语：hints at a growing hunger for ...（暗示出对……日益增长的渴望）',
      '形容词短语后置定语：free from constant phone notifications 修饰 storytelling',
    ],
    translation:
      '在一个围绕十秒算法“钩子”精心打造的娱乐经济中，经典重映影院在二十多岁年轻人中的悄然复兴，折射出人们对摆脱手机频繁推送、从容共享集体叙事的日益渴望。',
    scoringPoints: [
      'repertory cinema（经典重映/艺术影院）与 algorithmic hooks（算法吸睛钩子）',
      'hint at（暗示/折射出）与 hunger for（对……的渴望）精准表达',
      'free from 后置定语自然融入中文定语',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-72',
    source: '文化与传媒 · 仿英语一 Part C',
    sentence:
      'Every time an endangered indigenous language ceases to be spoken by children, humanity forfeits not only an irreplaceable oral archive of botanical and medicinal taxonomy, but also a distinct grammatical lens through which reality was categorized for millennia.',
    mainClause: 'humanity forfeits not only an irreplaceable oral archive ..., but also a distinct grammatical lens',
    clauseBreakdown: [
      '时间/条件状语从句：Every time an endangered indigenous language ceases to be spoken by children',
      '主句核心动词：forfeit（丧失/痛失）',
      '介词 + which 定语从句：through which reality was categorized for millennia 修饰 grammatical lens',
    ],
    translation:
      '每当一种濒危原住民语言不再有孩童使用，人类丧失的不仅是一座关于植物与药用分类学的不可替代的口头档案馆，更是一面数千年来用以归类现实世界的独特语法透镜。',
    scoringPoints: [
      'forfeit（丧失/失去）与 taxonomy（分类学）高阶词精准落地',
      'through which 定语从句化为“用以……”流畅修饰',
      'not only ... but also ... 气势递进完整还原',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-73',
    source: '文化与传媒 · 仿英语一 Text 3',
    sentence:
      'Far from passively absorbing whatever studios broadcast, online fan communities actively reinterpret fictional worlds through collaborative commentary and derivative works, blurring the neat twentieth-century boundary between commercial producers and amateur audiences.',
    mainClause: 'online fan communities actively reinterpret fictional worlds',
    clauseBreakdown: [
      '句首否定状语套 whatever 宾语从句：Far from passively absorbing [whatever studios broadcast]',
      '主句：online fan communities actively reinterpret fictional worlds through ...',
      '现在分词结果状语：blurring the neat twentieth-century boundary between A and B',
    ],
    translation:
      '网络粉丝社群远非被动全盘接受制片厂播出的任何内容，而是通过协作评论与二次创作积极重释虚构世界，从而模糊了二十世纪商业制作方与业余受众之间清晰的界限。',
    scoringPoints: [
      'derivative works（衍生/二次创作作品）文化传媒精准表达',
      'blur the boundary（模糊界限）与 neat（清晰的/泾渭分明的）熟词僻义',
      'whatever 宾语从句顺译自然',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-74',
    source: '文化与传媒 · 仿英语一 Text 4',
    sentence:
      'Adaptive reuse of decommissioned power stations and brick warehouses succeeds best when architects honor the rugged industrial scars of the original structure instead of sanding away every trace of working-class history to satisfy boutique aesthetics.',
    mainClause: 'Adaptive reuse ... succeeds best when architects honor the rugged industrial scars',
    clauseBreakdown: [
      '主句主语：Adaptive reuse of decommissioned power stations and brick warehouses（退役发电站和砖砌仓库的适应性再利用）',
      '时间/条件状语从句：when architects honor the rugged industrial scars of the original structure',
      '对比状语：instead of sanding away every trace of working-class history to satisfy boutique aesthetics',
    ],
    translation:
      '对退役发电站和砖砌仓库的适应性改造之所以最易成功，在于建筑师尊重原有建筑粗粝的工业印记，而非为了迎合精品化审美而将工人阶级的历史痕迹打磨殆尽。',
    scoringPoints: [
      'decommissioned（退役的）与 adaptive reuse（适应性再利用）建筑文化术语',
      'sand away（打磨抹去）形象动词传神译出',
      'instead of 引导对比逻辑鲜明',
    ],
    difficulty: 4,
  },

  // ======================== 6. 教育与认知（8 句：ls-eng-75 ~ ls-eng-82） ========================
  {
    id: 'ls-eng-75',
    source: '教育与认知 · 仿英语一 Text 3',
    sentence:
      'Why students persist in rereading highlighted chapters despite decades of memory research favoring spaced retrieval stems largely from a metacognitive trap: effortless recognition feels deceptively like durable mastery.',
    mainClause: 'Why students persist in rereading highlighted chapters stems largely from a metacognitive trap',
    clauseBreakdown: [
      'Why 引导主语从句 + despite 让步介词短语：Why students persist in ... [despite decades of memory research favoring spaced retrieval]',
      '主句核心动词短语：stems largely from a metacognitive trap（很大程度上源于一种元认知陷阱）',
      '冒号同位解释：effortless recognition feels deceptively like durable mastery（毫不费力的眼熟感会极具欺骗性地让人误以为是持久掌握）',
    ],
    translation:
      '尽管数十年的记忆研究都力挺间隔提取，学生们却依然执着于反复重读标亮章节，这很大程度上源于一种元认知陷阱：毫不费力的“眼熟感”极具欺骗性地给人以牢固掌握的错觉。',
    scoringPoints: [
      'Why 引导长主语从句转化为“……，这源于……”',
      'favoring spaced retrieval（支持间隔提取）现在分词定语准确处理',
      'deceptively（极具欺骗性地）与 recognition（再认/眼熟）认知心理精准表达',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-76',
    source: '教育与认知 · 仿英语一 Part C',
    sentence:
      'Superficially combining courses from disparate faculties under a trendy interdisciplinary label yields little intellectual synthesis unless students are explicitly trained to translate methods and standards of evidence across disciplinary borders.',
    mainClause: 'Superficially combining courses ... yields little intellectual synthesis',
    clauseBreakdown: [
      '动名词短语作主语：Superficially combining courses from disparate faculties under a trendy interdisciplinary label',
      '主句否定语义：yields little intellectual synthesis（几乎产生不了真正的知识融合）',
      '条件状语从句：unless students are explicitly trained to translate methods and standards of evidence ...',
    ],
    translation:
      '在时髦的跨学科标签下把不同院系的课程生硬拼凑在一起，几乎产生不了真正的思维融合——除非学校明确训练学生在学科边界之间转化研究方法与证据标准。',
    scoringPoints: [
      'disparate faculties（迥然不同的院系）与 intellectual synthesis（知识/思维融合）',
      'yield little（收效甚微/几乎产生不了）精准把握否定语气',
      'unless 破折号后置增强中文可读性',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-77',
    source: '教育与认知 · 仿英语一 Text 1',
    sentence:
      'Critics who advocate abolishing standardized entrance exams altogether often overlook the uncomfortable empirical finding that subjective admissions essays and extracurricular portfolios can be even more easily gamed by affluent families with private coaches.',
    mainClause: 'Critics often overlook the uncomfortable empirical finding',
    clauseBreakdown: [
      '限制性定语从句：who advocate abolishing standardized entrance exams altogether 修饰 Critics',
      '主句：often overlook the uncomfortable empirical finding',
      '同位语从句解释 finding：that subjective admissions essays ... can be even more easily gamed by affluent families with private coaches',
    ],
    translation:
      '那些主张彻底废除标准化入学考试的批评者，常常忽视了一项令人不安的实证发现：主观性强的申请文书和课外履历档案，反而更容易被聘有私人顾问的富裕家庭钻空子操纵。',
    scoringPoints: [
      'game 作动词熟词僻义译为“钻空子/操纵规则”',
      '同位语从句 the finding that ... 用冒号流畅引出',
      'affluent families（富裕家庭）与 extracurricular portfolios（课外履历档案）精准对应',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-78',
    source: '教育与认知 · 仿英语一 Text 4',
    sentence:
      'When conversational AI tutors furnish polished step-by-step solutions on demand, novice learners frequently mistake the smoothness of reading an explanation for the far more demanding capacity to reconstruct that proof unassisted under exam pressure.',
    mainClause: 'novice learners frequently mistake A for B',
    clauseBreakdown: [
      '时间状语从句：When conversational AI tutors furnish polished step-by-step solutions on demand',
      '主句核心搭配：mistake A (the smoothness of reading an explanation) for B (the far more demanding capacity ...)',
      '不定式后置定语：to reconstruct that proof unassisted under exam pressure 修饰 capacity',
    ],
    translation:
      '当对话式人工智能导师随时按需提供精致的分步解答时，初学者常常会把读懂解析时的顺滑体验，错当成在考场压力下独立重现推导过程这一艰巨得多的能力。',
    scoringPoints: [
      'mistake A for B（把 A 误当成 B）长宾语骨架锁定',
      'furnish（提供）与 on demand（按需/随时）地道译法',
      'unassisted（无辅助/独立地）准确落位',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-79',
    source: '教育与认知 · 仿英语一 Part C',
    sentence:
      'Longitudinal neuroimaging suggests that regularly switching between two active languages does not prevent age-related structural decline in the cortex so much as it builds compensatory neural reserve that delays clinical symptoms of cognitive impairment.',
    mainClause: 'regularly switching between two active languages does not prevent ... so much as it builds compensatory neural reserve',
    clauseBreakdown: [
      '宾语从句核心句型：not A so much as B（与其说是 A，不如说是 B）',
      '动名词主语：regularly switching between two active languages',
      '定语从句：that delays clinical symptoms of cognitive impairment 修饰 compensatory neural reserve',
    ],
    translation:
      '纵向神经影像学研究表明，在两种常用语言间频繁切换，与其说是阻止了大脑皮层与年龄相关的结构性衰退，不如说是建立起代偿性神经储备，从而推迟了认知障碍临床症状的显现。',
    scoringPoints: [
      'not A so much as B 高难比较结构译为“与其说是 A，不如说是 B”',
      'compensatory neural reserve（代偿性神经储备）神经科学术语精准',
      'longitudinal（纵向追踪的）科研词汇到位',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-80',
    source: '教育与认知 · 仿英语一 Text 2',
    sentence:
      'Countries whose vocational tracks combine paid industrial apprenticeships with rigorous theoretical instruction tend to post markedly lower youth unemployment rates than systems that treat technical schooling as a stigmatized fallback for academic strugglers.',
    mainClause: 'Countries tend to post markedly lower youth unemployment rates than systems ...',
    clauseBreakdown: [
      'whose 定语从句：whose vocational tracks combine A with B 修饰 Countries',
      '熟词僻义动词：post（录得/公布……数据）',
      '比较对象定语从句：systems [that treat technical schooling as a stigmatized fallback for academic strugglers]',
    ],
    translation:
      '那些将带薪企业学徒制与严谨理论教学相结合的职业教育体系国家，其青年失业率往往显著低于将技术学校视为学业受挫者耻辱备胎的体制。',
    scoringPoints: [
      'post 作动词熟词僻义译为“录得/呈现（指标数据）”',
      'stigmatized fallback（被污名化的退路/备胎）极具画面感',
      '双长定语从句平衡对称翻译',
    ],
    difficulty: 5,
  },
  {
    id: 'ls-eng-81',
    source: '教育与认知 · 仿英语一 Text 3',
    sentence:
      'Structured disagreement inside research teams—far from signaling personal hostility—often serves as an epistemic safeguard that exposes fragile experimental assumptions before months of laboratory funding are sunk into a dead end.',
    mainClause: 'Structured disagreement inside research teams often serves as an epistemic safeguard',
    clauseBreakdown: [
      '双破折号否定插入语：far from signaling personal hostility（远非意味着个人敌意）',
      '主句：serves as an epistemic safeguard（充当认知安全阀/防错机制）',
      '定语从句套 before 时间状语：that exposes fragile experimental assumptions [before months of laboratory funding are sunk into a dead end]',
    ],
    translation:
      '科研团队内部有组织的建设性异议，远非个人敌意的信号，反而常常充当一道认知防错屏障——在数月实验室经费投入死胡同之前，及早暴露出脆弱的实验假设。',
    scoringPoints: [
      'epistemic safeguard（认知防错屏障/认识论保障）学术词汇准确',
      'be sunk into（沉没/投入于）经济科研双义动词精准',
      '破折号插入语平滑融入主语后',
    ],
    difficulty: 4,
  },
  {
    id: 'ls-eng-82',
    source: '教育与认知 · 仿英语一 Part C',
    sentence:
      'Because handwriting is inherently slower than verbatim laptop transcription, students who take notes with pen and paper are compelled to distill lectures into conceptual summaries in real time—a generative effort that consistently deepens long-term recall.',
    mainClause: 'students who take notes with pen and paper are compelled to distill lectures into conceptual summaries in real time',
    clauseBreakdown: [
      '原因状语从句：Because handwriting is inherently slower than verbatim laptop transcription（逐字逐句的电脑听写记录）',
      '主句核心动词：be compelled to distill A into B（被迫将 A 提炼浓缩为 B）',
      '破折号同位语 + 定语从句：a generative effort [that consistently deepens long-term recall] 总结前句行为',
    ],
    translation:
      '由于手写速度天生慢于用笔记本电脑逐字记录，用纸笔做笔记的学生被迫实时将课堂内容提炼为概念摘要——而正是这种主动生成的认知努力，持续加深了长期记忆提取。',
    scoringPoints: [
      'verbatim（逐字的）与 distill ... into ...（提炼浓缩为）高阶精准选词',
      'be compelled to 译为“被迫/不得不”体现正向约束机制',
      '破折号总结性同位语自然转折升华',
    ],
    difficulty: 4,
  },
];
