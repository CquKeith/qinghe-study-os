import type {
  AiConfig,
  AiRuntimeAttribution,
  AiStreamCallbacks,
  InterviewPolishTip,
  InterviewScorecard,
  InterviewTrackId,
  InterviewTurn,
} from '../../types';
import {
  formatActionableAiError,
  makeBuiltinAttribution,
  makeExternalAttribution,
} from './geminiModels';
import {
  createAbortError,
  invokeConfiguredProvider,
  invokeConfiguredProviderStream,
  isAbortError,
  streamTextProgressively,
  stripJsonFence,
  type StreamChatMessage,
} from './providers';

const TRACK_META: Record<
  InterviewTrackId,
  {
    roleTitle: string;
    language: 'en' | 'bilingual' | 'zh';
    rubricFocus: string;
  }
> = {
  en_intro: {
    roleTitle: 'Nanjing University School of Life Sciences English Re-Exam Chair',
    language: 'en',
    rubricFocus:
      'Academic English fluency, Southwest University Agronomy to NJU Biology research narrative, experimental rigor, and motivation clarity',
  },
  nature_abstract: {
    roleTitle: '南京大学生命科学学院分子与细胞生物学复试主考官',
    language: 'bilingual',
    rubricFocus:
      'Nature / Cell 英文摘要术语精准度、学术英译汉忠实度、核心分子机制拆解与验证实验设计深度',
  },
  agronomy_pressure: {
    roleTitle: '南京大学生命科学学院跨考压力面试评审组长',
    language: 'zh',
    rubricFocus:
      '农学跨考生物学湿实验补齐方案、连续阴性/不可复现实验的排障抗压逻辑、AI 结构生物学时代定位与择校动机的逻辑自洽度',
  },
};

function clampScore(value: number, min = 35, max = 98): number {
  if (!Number.isFinite(value)) return 72;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function gradeFromOverall(score: number): InterviewScorecard['grade'] {
  if (score >= 92) return 'A+';
  if (score >= 84) return 'A';
  if (score >= 75) return 'B+';
  if (score >= 65) return 'B';
  return 'C';
}

function sanitizePlainProse(text: string): string {
  return (text || '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .trim();
}

function extractFirstSentence(text: string, maxLen = 96): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const parts = cleaned
    .split(/(?<=[.!?。！？])\s+|[\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  const chosen = parts[0] || cleaned;
  return chosen.length > maxLen ? `${chosen.slice(0, maxLen - 1)}...` : chosen;
}

function buildOfflineInterviewFollowUp(
  trackId: InterviewTrackId,
  trackTitle: string,
  promptContext: string,
  history: InterviewTurn[],
  candidateAnswer: string
): string {
  const answer = candidateAnswer.trim();
  const lower = answer.toLowerCase();
  const candidateTurns = history.filter((t) => t.role === 'candidate').length + 1;
  const ctxLower = (promptContext || '').toLowerCase();

  if (trackId === 'en_intro') {
    const englishWordCount = (answer.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || []).length;
    const mentionsBioTerms =
      /(crispr|pcr|qpcr|rna-seq|western|protein|gene|arabidopsis|rice|enzyme|control|phenotype|pathway|molecular|cell|bioinformatics|agronomy|nanjing|southwest)/i.test(
        answer
      );
    const mentionsQuantitative = /(\d+%|fold|replicate|p\s*<|n\s*=|three|two|month|year)/i.test(
      answer
    );

    if (englishWordCount < 14) {
      return `Thank you for starting. However, your response is still quite brief for the Nanjing University School of Life Sciences interview panel. Could you elaborate in English using a clear three-part structure: your undergraduate research background at Southwest University, one specific wet-lab or analytical challenge you solved, and why your long-term interest aligns with molecular biology at NJU?`;
    }

    if (candidateTurns === 1) {
      const ack = mentionsBioTerms
        ? 'Your introduction clearly connects your agricultural science training with molecular life sciences.'
        : 'You presented a clear overview of your background, though adding specific molecular biology techniques or model organisms would make it stronger.';
      return `${ack} Let us drill into your research rigor: in the project you mentioned, what were your positive and negative controls, and how did you rule out environmental confounding factors when interpreting the phenotype?`;
    }

    if (candidateTurns === 2) {
      const ack = mentionsQuantitative
        ? 'Good attention to experimental controls and concrete details.'
        : 'Your experimental reasoning is on track, though the panel prefers quantitative criteria such as biological replicates and statistical thresholds.';
      return `${ack} Suppose you join an NJU molecular biology lab this autumn and your key cloning or expression assay fails for six consecutive weeks with inconsistent bands. Walk me through, step by step in English, how you would systematically troubleshoot the protocol.`;
    }

    return `Thank you for the structured troubleshooting logic. For our closing question in this English round: beyond coursework, which specific research direction at Nanjing University School of Life Sciences excites you most, and what concrete preparation will you finish in the six months before enrollment?`;
  }

  if (trackId === 'nature_abstract') {
    const isCrispr = /(crispr|prime editing|pegrna|cas9|crop|rice)/i.test(
      `${ctxLower} ${lower}`
    );
    const isMito = /(mitochond|cristae|atp synthase|oxphos|proton|opa1|mic10)/i.test(
      `${ctxLower} ${lower}`
    );
    const isLlps = /(phase|condensate|llps|idr|transcriptional|mediator|enhancer)/i.test(
      `${ctxLower} ${lower}`
    );
    const hasMechanismWords =
      /(机制|调控|抑制|激活|复合物|修饰|对照|敲除|过表达|位点|通路|表型|翻译|摘要|效率|突变|结构|相分离|线粒体|编辑)/.test(
        answer
      );

    if (answer.length < 22) {
      return `你刚才的作答还偏简略。在南大复试的顶刊摘要环节，评委既看英文核心句的准确转化，更看你能否把“科学问题 → 关键分子机制 → 生物学意义”讲透。请把这段摘要最核心的发现与分子机理再完整梳理一遍。`;
    }

    if (candidateTurns === 1) {
      const ack = hasMechanismWords
        ? '你抓住了摘要里的核心分子概念，主干意思表达比较准确。'
        : '大意基本对上了，但在专业术语的精准对应上还可以更贴近分子生物学标准表述。';
      if (isCrispr) {
        return `${ack} 进一步深挖机制：在作物引导编辑（Prime Editing）体系中，除了提升 pegRNA 稳定性，如果我们在水稻原生质体中测得编辑效率偏低且出现副产物 indel，你会从逆转录酶活性、PBS/RTT 长度还是错配修复通路（MMR）切入排查，并设计哪两组关键对照？`;
      }
      if (isMito) {
        return `${ack} 进一步深挖机制：线粒体嵴（cristae）超微结构重塑会直接影响氧化磷酸化超复合物组装与质子梯度维持。如果实验观察到某嵴调控蛋白敲除后 ATP 合成速率骤降但电子传递链蛋白总量未变，你如何用实验区分“复合物组装解偶联”与“内膜质子漏增加”？`;
      }
      if (isLlps) {
        return `${ack} 进一步深挖机制：摘要提到的转录凝聚体（transcriptional condensates）常依赖本质无序区（IDR）驱动液-液相分离。请回答：在活细胞水平，你会联合哪两种手段（如 FRAP 荧光漂白恢复、1,6-己二醇扰动或关键芳香族残基点突变）证明该凝聚体确实通过相分离而非普通高亲和力静态结合调控转录？`;
      }
      return `${ack} 结合刚才的《${trackTitle}》摘要，如果让你设计一个后续验证实验来确立“因果关系”而非“相关性”，你会选择哪类遗传扰动与表型挽救（rescue）对照？`;
    }

    if (candidateTurns === 2) {
      return `你的机制拆解有较清晰的因果链条。最后追问一个南大复试高频拔高题：如果把这篇论文的方法论迁移到你本科接触过的作物抗逆或代谢调控场景中，最大的技术瓶颈会出在体内递送、物种保守性还是下游表型定量？你会如何设计第一阶段的预实验来快速止损？`;
    }

    return `感谢你的完整回答。这一轮顶刊摘要精读与机理追问已覆盖核心考核维度，建议点击下方「结束面试并生成南大复试评分单」查看三维度量化诊断与逐句学术润色建议。`;
  }

  // Track 3: agronomy_pressure
  const mentionsWetLab =
    /(pcr|qpcr|western|wb|克隆|电泳|质粒|细胞培养|rna-seq|生信|python|r语言|文献|实验室|轮转|师兄|基础操作|规范)/.test(
      lower
    );
  const mentionsTrouble =
    /(对照|阳性|阴性|重复|排查|文献|试剂|引物|污染|降解|假设|止损|记录|复盘|导师|讨论)/.test(
      answer
    );

  if (answer.length < 24) {
    return `先停一下——在南大生科院的复试现场，这样笼统的表态很难说服面试组。请你把具体证据摆出来：针对农学跨考生物学这一客观现实，你到底已经补齐了哪些分子实验或定量分析基础，以及未来 3 个月可验证的落地方案是什么？`;
  }

  if (candidateTurns === 1) {
    const ack = mentionsWetLab
      ? '你没有回避跨专业背景，且给出了具体可落地的实验与技能衔接点，这是诚实且加分的态度。'
      : '你的动机很真诚，但压力面试看重“可验证的行动证据”而非口号，建议直接报出你掌握或正在系统补齐的具体技术栈。';
    return `${ack} 现在我把压力拉高一点：南大基础生物学课题组经常面临连续 4 到 6 个月实验结果全部阴性、或者重复不出顶刊关键图表的阶段。很多跨考同学在这时候会产生强烈自我怀疑。假设你研一的第一个核心课题连续半年没有阳性结果，你会按什么优先级排查技术问题与科学假设本身，并如何向导师汇报？`;
  }

  if (candidateTurns === 2) {
    const ack = mentionsTrouble
      ? '你的排障框架逻辑很稳，懂得先用阳性/阴性对照区分系统误差与假说偏差。'
      : '你的抗压心态不错，但汇报给 PI 时必须先呈上完整的对照排查清单与原始数据趋势，再讨论假说修正。';
    return `${ack} 最后一个尖锐问题：如今 AlphaFold 3 与生成式生物大模型已经能秒级预测蛋白复合物结构，既然传统农学育种也在快速结合 AI，为什么你一定要跨考南京大学基础生物学，而不是留在农学体系直接做智慧农业？请用逻辑自洽的科研视角回答。`;
  }

  return `你的回应在压力情境下保持了冷静与清晰的科研立场。本轮跨考压力面试问答已经达到完整评估轮次，可以点击「结束面试并生成南大复试评分单」，获取三维度量化打分与高分应答润色。`;
}

export async function askInterviewFollowUpStream(
  trackId: InterviewTrackId,
  trackTitle: string,
  promptContext: string,
  history: InterviewTurn[],
  candidateAnswer: string,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<{ reply: string; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const cleanAnswer = candidateAnswer.trim();

  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const offlineReply = buildOfflineInterviewFollowUp(
    trackId,
    trackTitle,
    promptContext,
    history,
    cleanAnswer
  );

  if (aiConfig.provider === 'builtin') {
    const streamed = await streamTextProgressively(offlineReply, callbacks, 10);
    return {
      reply: streamed,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const meta = TRACK_META[trackId] || TRACK_META.agronomy_pressure;
  const recentHistory = history.slice(-10);
  const roundIndex = history.filter((t) => t.role === 'candidate').length + 1;
  const languageDirective =
    meta.language === 'en'
      ? 'Respond strictly in crisp, formal academic English (90-170 words). First give a 1-2 sentence pointed academic critique of the candidate answer, then ask ONE probing follow-up question.'
      : meta.language === 'bilingual'
        ? '请使用严谨凝练的中文（120~240字），自然嵌入必要英文分子生物学专业术语。先用 1~2 句精准点评考生翻译/机理回答的亮点与不足，再提出 1 个直击实验对照或分子机理的追问。'
        : '请使用专业、犀利但尊重考生的中文面试官口吻（120~240字）。先精准点评考生回答中的逻辑强项或漏洞，再提出 1 个更具深度的南大生科院追问。';

  const systemPrompt = `你是${meta.roleTitle}，正在对一名「西南大学农学本科 → 跨考南京大学生物学（28考研）」的候选人进行高保真研究生复试模拟。
当前面试轨道：${trackTitle}（${trackId}）
考核重点：${meta.rubricFocus}
当前背景材料 / 题目上下文：
${promptContext.slice(0, 1800)}

当前是考生第 ${roundIndex} 轮作答。
输出要求：
1. ${languageDirective}
2. 禁止输出 JSON、禁止使用 ** 加粗星号、禁止使用任何 Emoji。
3. 提问必须紧扣考生刚刚说出的具体内容，体现真实南大生科院教授的学术敏锐度。`;

  const historyTranscript =
    recentHistory.length > 0
      ? recentHistory
          .map((t) => `${t.role === 'professor' ? '考官' : '考生'}：${t.content}`)
          .join('\n')
      : '（开场首轮作答）';

  const userPrompt = `近期面试对话：
${historyTranscript}

考生本轮最新回答：
${cleanAnswer}`;

  const messages: StreamChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map<StreamChatMessage>((t) => ({
      role: t.role === 'professor' ? 'assistant' : 'user',
      content: t.content,
    })),
    { role: 'user', content: cleanAnswer },
  ];

  let emittedAnyChunk = false;
  const wrappedCallbacks: AiStreamCallbacks = {
    signal: callbacks?.signal,
    onChunk: (delta, accumulated) => {
      emittedAnyChunk = true;
      callbacks?.onChunk?.(delta, accumulated);
    },
  };

  try {
    const res = await invokeConfiguredProviderStream(
      aiConfig,
      `${systemPrompt}\n\n${userPrompt}`,
      wrappedCallbacks,
      {
        messages,
        maxOutputTokens: 1200,
        temperature: 0.35,
      }
    );

    return {
      reply: sanitizePlainProse(res.text) || offlineReply,
      attribution: makeExternalAttribution(res),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (!emittedAnyChunk) {
      await streamTextProgressively(offlineReply, callbacks, 10);
    }
    return {
      reply: offlineReply,
      attribution: makeBuiltinAttribution(reason, Math.max(4, Date.now() - started)),
    };
  }
}

function evaluateInterviewOffline(
  trackId: InterviewTrackId,
  trackTitle: string,
  history: InterviewTurn[],
  attribution: AiRuntimeAttribution
): InterviewScorecard {
  const candidateTurns = history
    .filter((t) => t.role === 'candidate')
    .map((t) => t.content.trim())
    .filter(Boolean);

  const combined = candidateTurns.join(' ');
  const totalChars = combined.length;
  const englishWords = (combined.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || []).length;

  const domainRegex =
    /(crispr|pegrna|cas9|pcr|qpcr|rna-seq|western|chip-seq|ip-ms|frap|llps|idr|atp|oxphos|cristae|arabidopsis|rice|gene|protein|enzyme|promoter|epigenetic|methylation|knockout|rescue|control|replicate|alphafold|bioinformatics|分子|细胞|生化|对照|阳性|阴性|敲除|过表达|挽救|相分离|线粒体|氧化磷酸化|转录|调控|机制|机理|通路|表型|实验|假说|重复|统计|农学|生物学|南大|湿实验|生信|引物|克隆)/gi;
  const domainMatches = combined.match(domainRegex) || [];
  const uniqueDomainTerms = new Set(domainMatches.map((m) => m.toLowerCase())).size;

  const logicRegex =
    /(first|second|third|finally|however|therefore|because|although|specifically|control|hypothesis|step|validate|troubleshoot|in addition|首先|其次|第三|最后|因为|所以|因此|然而|但是|具体来说|前提|对照|验证|排查|假设|一方面|另一方面|综上)/gi;
  const logicHits = (combined.match(logicRegex) || []).length;

  const fillerRegex = /(嗯+|那个|就是说|随便|大概吧|不知道|uh+|um+|like,\s+like)/gi;
  const fillerHits = (combined.match(fillerRegex) || []).length;

  const turnBonus = Math.min(12, candidateTurns.length * 4);
  const lengthFactor =
    trackId === 'en_intro'
      ? Math.min(28, Math.round(englishWords * 0.45))
      : Math.min(28, Math.round(totalChars * 0.14));

  const fluencyScore = clampScore(
    46 + lengthFactor + turnBonus + Math.min(10, logicHits * 2) - Math.min(12, fillerHits * 3)
  );
  const depthScore = clampScore(
    42 +
      Math.min(34, uniqueDomainTerms * 5.5) +
      Math.min(12, domainMatches.length * 1.2) +
      Math.min(8, candidateTurns.length * 2.5)
  );
  const logicScore = clampScore(
    45 +
      Math.min(24, logicHits * 4.5) +
      Math.min(16, Math.round(totalChars / 22)) +
      Math.min(10, candidateTurns.length * 3)
  );

  const overallScore = clampScore(
    Math.round(fluencyScore * 0.3 + depthScore * 0.4 + logicScore * 0.3),
    35,
    98
  );
  const grade = gradeFromOverall(overallScore);

  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (candidateTurns.length >= 2) {
    strengths.push(`完成了 ${candidateTurns.length} 轮完整问答互动，面对教授追问具备持续承接能力。`);
  } else {
    weaknesses.push('本场作答轮次偏少，建议至少完整经历 3 轮连环追问以检验临场抗压稳定性。');
  }

  if (uniqueDomainTerms >= 4) {
    strengths.push(
      `能够主动调用分子/细胞生物学与实验设计术语（命中 ${uniqueDomainTerms} 类核心专业锚点），体现了跨考后的专业过渡意识。`
    );
  } else {
    weaknesses.push(
      '专业术语密度偏低：建议在回答中显式落到具体分子通路、对照设置（阳性/阴性/Rescue）或定量表征手段（qPCR / WB / RNA-seq / FRAP）。'
    );
  }

  if (logicHits >= 3) {
    strengths.push('表述具备清晰的分点与因果衔接意识（如前提—机制—验证递进），便于评审教授快速抓取重点。');
  } else {
    weaknesses.push('回答结构偏平铺直叙：建议采用“结论先行 → 2~3 条分层证据 → 实验对照或后续计划”的三段式框架。');
  }

  if (trackId === 'en_intro' && englishWords < 45) {
    weaknesses.push('英文口语输出总量偏短，易被考官判定为准备不足；建议把自我介绍扩充至 180~260 词并脱稿控时在 2.5 分钟内。');
  } else if (trackId === 'en_intro' && englishWords >= 45) {
    strengths.push('英文作答具备一定篇幅与学术语境意识，能够围绕个人科研经历展开叙述。');
  }

  if (strengths.length === 0) {
    strengths.push('敢于在模拟复试场景下开口输出，迈出了从“纸面刷题”到“学术口述”的关键一步。');
  }
  if (weaknesses.length === 0) {
    weaknesses.push('可进一步补充具体量化指标（如样本量、生物学重复次数或文献出处），让南大评委感受到更成熟的科研训练度。');
  }

  const firstSample = extractFirstSentence(candidateTurns[0] || '');
  const secondSample = extractFirstSentence(candidateTurns[1] || candidateTurns[0] || '');

  const polishTips: InterviewPolishTip[] =
    trackId === 'en_intro'
      ? [
          {
            original:
              firstSample ||
              'I am an agronomy student and I really like biology, so I want to study at Nanjing University.',
            improved:
              'Trained in Agronomy at Southwest University, I developed a strong foundation in crop physiology and quantitative field genetics, which motivated me to pursue mechanistic molecular biology at Nanjing University.',
            reason:
              '将宽泛的个人喜好升级为“学科训练背景 → 科研问题驱动 → 目标院校匹配”的学术叙事，显著提升南大教授好感度。',
          },
          {
            original:
              secondSample ||
              'When my experiment failed, I checked the steps and did it again until it worked.',
            improved:
              'When the assay produced inconsistent signals, I first verified our positive and negative controls to separate reagent degradation from biological variation, then systematically tuned primer annealing temperature and RNA integrity.',
            reason:
              '用“对照排除法 + 具体变量控制”替代泛泛重做，直接展现湿实验排障的严谨度。',
          },
        ]
      : trackId === 'nature_abstract'
        ? [
            {
              original:
                firstSample ||
                '这段摘要主要讲了一个基因编辑/蛋白机制，说明这个通路对细胞很重要。',
              improved:
                '该研究揭示了目标分子复合体通过调控特定表观/构象状态重塑下游表型的因果机制，并以遗传敲除与功能挽救实验验证了其充分必要性。',
              reason:
                '南大顶刊摘要考核极看重“因果动词 + 验证范式”，把“很重要”替换为具体分子事件与验证闭环立显专业厚度。',
            },
            {
              original:
                secondSample ||
                '如果要验证的话，我可以再多做几次实验看看结果是不是一样的。',
              improved:
                '为区分直接调控与间接效应，我会先设置野生型、突变体及回补株系三组独立生物学重复，并辅以特异性抑制剂或点突变实验检验核心结构域的必要性。',
              reason:
                '补充完整对照组设计与直接/间接效应区分，是南大生科院复试拉开高分差距的关键踩分点。',
            },
          ]
        : [
            {
              original:
                firstSample ||
                '虽然我是农学跨考的，但我学习能力很强，进组以后一定会努力补齐实验。',
              improved:
                '农学训练赋予了我对作物宏观表型与田间统计设计的直觉；同时我已系统梳理分子克隆、qPCR 与 RNA-seq 基础分析流程，入组前可按课题组常用 protocol 完成预演，把“跨专业”转化为“宏观表型 + 微观机制”的交叉优势。',
              reason:
                '避免防御式表态，用“已有交叉优势 + 可验证补齐路径”把跨考短板转化为差异化竞争力。',
            },
            {
              original:
                secondSample ||
                '如果半年没做出阳性结果，我会坚持继续做下去，不轻易放弃。',
              improved:
                '面对连续阴性结果，我会在第 2 周起即按“阳性对照确认体系有效 → 逐步核查样本与试剂 → 复核文献边界条件”三层排查，并携带结构化数据复盘表定期与导师对齐，必要时及时修正假说避免无效内耗。',
              reason:
                '导师最担心的不是遇到阴性结果，而是盲目重复；展示“早期对照止损 + 结构化汇报”能显著增强信任感。',
            },
          ];

  const summary = `本次「${trackTitle}」模拟复试综合评定 ${overallScore} 分（${grade} 档）：表达流利度 ${fluencyScore}、专业深度 ${depthScore}、逻辑自洽度 ${logicScore}。${
    overallScore >= 84
      ? '整体已具备南大生科院复试高分竞争力，重点打磨高频追问的定量细节与英文脱稿节奏即可。'
      : '主线方向清晰，建议结合下方逐句润色建议强化“实验对照 + 分子机制因果链 + 跨考证据链”，再进行一轮限时复练。'
  }`;

  return {
    fluencyScore,
    depthScore,
    logicScore,
    overallScore,
    grade,
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    polishTips,
    summary,
    attribution,
  };
}

export async function evaluateInterviewSession(
  trackId: InterviewTrackId,
  trackTitle: string,
  history: InterviewTurn[],
  aiConfig: AiConfig
): Promise<InterviewScorecard> {
  const started = Date.now();
  const offlineBaseline = evaluateInterviewOffline(
    trackId,
    trackTitle,
    history,
    makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started))
  );

  if (aiConfig.provider === 'builtin') {
    return offlineBaseline;
  }

  const meta = TRACK_META[trackId] || TRACK_META.agronomy_pressure;
  const transcript = history
    .map((t, idx) => `[第 ${idx + 1} 句 · ${t.role === 'professor' ? '南大考官' : '考生'}] ${t.content}`)
    .join('\n');

  const prompt = `你是南京大学生命科学学院研究生复试评审委员会主席，请对以下模拟复试记录给出客观、严格、可落地的结构化评分单。
面试轨道：${trackTitle}（${trackId}）
评审维度：${meta.rubricFocus}

完整面试记录：
${transcript || '（暂无对话记录）'}

请严格输出 JSON（不要包含任何额外解释文字、不要使用 ** 加粗星号或 Emoji）：
{
  "fluencyScore": 0到100整数（表达流利度与学术语言规范性）,
  "depthScore": 0到100整数（分子/细胞生物学专业深度与实验设计严谨度）,
  "logicScore": 0到100整数（结构层次、抗压逻辑与科研叙事自洽度）,
  "overallScore": 0到100整数,
  "grade": "A+ | A | B+ | B | C",
  "strengths": ["具体亮点1", "具体亮点2"],
  "weaknesses": ["具体失分点与改进动作1", "具体失分点与改进动作2"],
  "polishTips": [
    {
      "original": "引用考生原句或薄弱表述",
      "improved": "可直接复用的南大高分学术润色升级版",
      "reason": "为什么这样改更受南大教授认可"
    }
  ],
  "summary": "80~150字中文总评"
}`;

  try {
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt, undefined, 2048);
    const parsed = JSON.parse(stripJsonFence(providerRes.text)) as Partial<InterviewScorecard>;

    const fluencyScore = clampScore(Number(parsed.fluencyScore), 0, 100);
    const depthScore = clampScore(Number(parsed.depthScore), 0, 100);
    const logicScore = clampScore(Number(parsed.logicScore), 0, 100);
    const computedOverall = clampScore(
      Number.isFinite(Number(parsed.overallScore))
        ? Number(parsed.overallScore)
        : Math.round(fluencyScore * 0.3 + depthScore * 0.4 + logicScore * 0.3),
      0,
      100
    );

    const validGrades = new Set<InterviewScorecard['grade']>(['A+', 'A', 'B+', 'B', 'C']);
    const grade =
      typeof parsed.grade === 'string' && validGrades.has(parsed.grade as InterviewScorecard['grade'])
        ? (parsed.grade as InterviewScorecard['grade'])
        : gradeFromOverall(computedOverall);

    const strengths =
      Array.isArray(parsed.strengths) && parsed.strengths.length > 0
        ? parsed.strengths.map((s) => sanitizePlainProse(String(s))).filter(Boolean).slice(0, 4)
        : offlineBaseline.strengths;

    const weaknesses =
      Array.isArray(parsed.weaknesses) && parsed.weaknesses.length > 0
        ? parsed.weaknesses.map((s) => sanitizePlainProse(String(s))).filter(Boolean).slice(0, 4)
        : offlineBaseline.weaknesses;

    const polishTips: InterviewPolishTip[] =
      Array.isArray(parsed.polishTips) && parsed.polishTips.length > 0
        ? parsed.polishTips
            .filter(
              (tip): tip is InterviewPolishTip =>
                Boolean(tip) &&
                typeof tip.original === 'string' &&
                typeof tip.improved === 'string'
            )
            .map((tip) => ({
              original: sanitizePlainProse(tip.original),
              improved: sanitizePlainProse(tip.improved),
              reason: sanitizePlainProse(tip.reason || '强化专业术语精准度与实验逻辑闭环。'),
            }))
            .slice(0, 4)
        : offlineBaseline.polishTips;

    return {
      fluencyScore,
      depthScore,
      logicScore,
      overallScore: computedOverall,
      grade,
      strengths,
      weaknesses,
      polishTips: polishTips.length > 0 ? polishTips : offlineBaseline.polishTips,
      summary: sanitizePlainProse(parsed.summary || '') || offlineBaseline.summary,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    return {
      ...offlineBaseline,
      attribution: makeBuiltinAttribution(reason, Math.max(4, Date.now() - started)),
    };
  }
}
