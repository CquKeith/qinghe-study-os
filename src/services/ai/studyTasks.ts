import type {
  AiConfig,
  AiRuntimeAttribution,
  AiStreamCallbacks,
  AnswerRecord,
  Course,
  CourseImportInput,
  CourseImportResult,
  ErrorReason,
  ExamReport,
  FeynmanFollowUpResult,
  FeynmanTurn,
  FlashcardItem,
  KnowledgeNode,
  MistakeItem,
  PaperMistakeIngestInput,
  PaperMistakeIngestResult,
  ParsedDocumentResult,
  Question,
  QuestionSubjectKind,
  QuizGradingSummary,
  WordLookupResult,
} from '../../types';
import {
  formatActionableAiError,
  makeBuiltinAttribution,
  makeExternalAttribution,
  makeId,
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
import {
  GLOSSARY_MAP,
  buildBuiltinFeynmanFollowUpReply,
  buildOfflineMorphologicalHint,
  buildOfflinePaperMistakeBundle,
  buildWordLookupCandidates,
  deriveCourseShortName,
  evaluateFeynmanBuiltin,
  extractStreamingJsonStringField,
  generateQuizFromDocumentBuiltin,
  gradeObjectiveQuestion,
  gradeSubjectiveBuiltin,
  inferCourseSubjectKind,
  inferNodeDomain,
  inferPaperSubjectKind,
  inferSubjectKind,
  isFeynmanUserTurn,
  normalizeChoiceAnswer,
  normalizeChoiceOptions,
  normalizeKaoyanTag,
  normalizeMistakeErrorTag,
  parseSyllabusBuiltin,
  pickBestNodeForPaperMistake,
  stripMarkdownBold,
} from './offlineEngines';

export async function decomposeCourseSyllabus(
  input: CourseImportInput,
  aiConfig: AiConfig,
  parsedDoc?: ParsedDocumentResult
): Promise<CourseImportResult> {
  const started = Date.now();
  const doc = parsedDoc ?? input.parsedDocument;
  const effectiveInput: CourseImportInput = doc
    ? { ...input, parsedDocument: doc }
    : input;

  if (aiConfig.provider === 'builtin') {
    const builtin = parseSyllabusBuiltin(effectiveInput, doc);
    return {
      ...builtin,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const combinedText = [
    input.syllabusText?.trim() || '',
    doc
      ? `【导入文档元数据】文件名：${doc.fileName}（${doc.fileType.toUpperCase()}，共 ${doc.pageCount} 页，${doc.charCount} 字）\n【检测章节目录】${
          doc.detectedChapters.slice(0, 12).join(' | ') || '未显式分章'
        }\n【提取正文摘录】\n${doc.extractedText.slice(0, 8000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const subjectKind = inferCourseSubjectKind({
    ...effectiveInput,
    syllabusText: combinedText,
  });
  const prompt = `你是 28 考研（目标南京大学生物学）课程规划专家。请根据学生提供的自选课程与学习大纲/上传文档，输出严格 JSON（不要包含任何额外解释文字），数学公式请规范使用 LaTeX（行内 $...$）：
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
要求：拆解 ${doc && doc.detectedChapters.length >= 4 ? '4~8' : '3~5'} 个知识点，每个知识点配套 2 道题（1道 single/multi 选择题 + 1道 short_answer/feynman 主观题）。
课程名称：${input.courseName}
考试/目标截止日期：${input.examDate || '2027-12-18'}
每日可用时间：${input.dailyMinutes || 45} 分钟
学习内容/大纲：
${combinedText}`;

  try {
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    const { text, provider, model } = providerRes;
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

    const nodes: KnowledgeNode[] = parsed.nodes.slice(0, 8).map((n, idx) => ({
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
      const fallback = parseSyllabusBuiltin(effectiveInput, doc);
      nodes.forEach((n, idx) => {
        if (!questions.some((q) => q.nodeId === n.id)) {
          const fbQ = fallback.questions[idx * 2];
          if (fbQ) {
            questions.push({ ...fbQ, courseId, nodeId: n.id });
          }
        }
      });
    }

    const attribution: AiRuntimeAttribution = makeExternalAttribution(providerRes);

    return {
      course,
      nodes,
      questions,
      providerUsed: provider,
      notes: doc
        ? `已通过真实 ${model} 解析《${doc.fileName}》并生成 ${nodes.length} 个知识点与 ${questions.length} 道配套题。`
        : `已通过真实 ${model} 智能拆解生成 ${nodes.length} 个知识点与 ${questions.length} 道配套题。`,
      attribution,
    };
  } catch (err) {
    if (!aiConfig.fallbackToBuiltin) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallback = parseSyllabusBuiltin(effectiveInput, doc);
    return {
      ...fallback,
      notes: `外部 AI 调用失败（${reason}），已降级为内置离线引擎完成拆解：共 ${fallback.nodes.length} 个专题、${fallback.questions.length} 道题。`,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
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
  const started = Date.now();
  const gradingImage = aiConfig.enableMultimodalGrading ? imageDataUrl : undefined;
  if (
    (question.type === 'single' || question.type === 'multi') &&
    (!gradingImage || aiConfig.provider === 'builtin')
  ) {
    return {
      ...gradeObjectiveQuestion(question, userAnswer, imageDataUrl),
      attribution: makeBuiltinAttribution(undefined, Math.max(1, Date.now() - started)),
    };
  }

  const answerText = (Array.isArray(userAnswer) ? userAnswer.join('、') : userAnswer).trim();
  if (aiConfig.provider === 'builtin' || (!answerText && !gradingImage)) {
    return {
      ...gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl),
      attribution: makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started)),
    };
  }

  const subjectKind = inferSubjectKind(question);
  const prompt = buildMultimodalKaoyanPrompt(
    question,
    answerText || '（仅上传了演草纸/手写照片）',
    Boolean(gradingImage)
  );

  try {
    const providerRes = await invokeConfiguredProvider(
      aiConfig,
      prompt,
      gradingImage
    );
    const { text } = providerRes;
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
      aiFeedback: (parsed.feedback?.trim() || question.explanation) +
        (imageDataUrl && !gradingImage ? ' 图片已保留，未识别图片内容，仅按文字评分。' : ''),
      errorReason,
      errorTag,
      stepBreakdown:
        Array.isArray(parsed.stepBreakdown) && parsed.stepBreakdown.length > 0
          ? parsed.stepBreakdown.slice(0, 5)
          : undefined,
      bandEstimate: parsed.bandEstimate?.trim() || undefined,
      answeredAt: new Date().toISOString(),
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallbackRec =
      question.type === 'single' || question.type === 'multi'
        ? gradeObjectiveQuestion(question, userAnswer, imageDataUrl)
        : gradeSubjectiveBuiltin(question, userAnswer, imageDataUrl);
    return {
      ...fallbackRec,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

/**
 * Grade an entire quiz session and return aggregate score, pass verdict, and honest engine attribution.
 */
export async function gradeQuizWithAi(
  questions: Question[],
  answersInput: Record<
    string,
    { userAnswer: string | string[]; imageDataUrl?: string }
  >,
  aiConfig: AiConfig,
  passThreshold = 80
): Promise<QuizGradingSummary> {
  const started = Date.now();
  const gradedAnswers: Record<string, AnswerRecord> = {};
  let liveAttribution: AiRuntimeAttribution | undefined;
  let fallbackAttribution: AiRuntimeAttribution | undefined;

  for (const question of questions) {
    const entry = answersInput[question.id];
    const rec = await gradeAnswer(
      question,
      entry?.userAnswer ?? '',
      aiConfig,
      entry?.imageDataUrl
    );
    gradedAnswers[question.id] = rec;
    if (rec.attribution?.isLiveExternal && !liveAttribution) {
      liveAttribution = rec.attribution;
    } else if (rec.attribution?.fallbackReason && !fallbackAttribution) {
      fallbackAttribution = rec.attribution;
    }
  }

  const records = Object.values(gradedAnswers);
  const totalQuestions = Math.max(1, questions.length);
  const totalScore = Math.round(
    records.reduce((sum, r) => sum + r.score, 0) / totalQuestions
  );
  const passed = totalScore >= passThreshold;

  const attribution: AiRuntimeAttribution = liveAttribution
    ? { ...liveAttribution, latencyMs: Date.now() - started }
    : fallbackAttribution
      ? { ...fallbackAttribution, latencyMs: Date.now() - started }
      : makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started));

  return {
    answers: gradedAnswers,
    totalScore,
    passed,
    attribution,
  };
}


/**
 * Generate 3-4 targeted Kaoyan exam questions (single + short_answer) directly from
 * a local vault or uploaded .pdf / .md / .txt document's extracted text.
 */
export async function generateQuizFromDocumentText(
  docText: string,
  title: string,
  courseId: string,
  nodeId: string,
  aiConfig: AiConfig
): Promise<{ questions: Question[]; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const cleanTitle = title.trim() || '本地学习讲义';
  const cleanText = docText.trim();
  const subjectKind = inferCourseSubjectKind({
    courseName: cleanTitle,
    syllabusText: cleanText.slice(0, 1200),
  });

  if (aiConfig.provider === 'builtin') {
    const questions = generateQuizFromDocumentBuiltin(cleanText, cleanTitle, courseId, nodeId);
    return {
      questions,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const prompt = `你是 28 考研（目标南京大学生物学）命题与阅卷专家。请**严格基于**下面这份本地学习资料的正文内容，直接命制 4 道高质量随堂测评题（前 2 道为 single 单选题，后 2 道为 short_answer 简答/推导题；数学表达式规范使用行内 $...$ LaTeX）。
请仅输出严格 JSON（不要包含任何额外解释）：
{
  "questions": [
    {
      "type": "single",
      "prompt": "紧扣文档具体知识点的题干",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "explanation": "基于文档内容的详细解析",
      "difficulty": 3
    },
    {
      "type": "short_answer",
      "prompt": "紧扣文档核心公式/机制/长难句的简答或推导题",
      "correctAnswer": "完整标准答案",
      "rubricKeywords": ["关键词1", "关键词2", "关键词3"],
      "gradingRubric": ["采分点1（35分）", "采分点2（40分）", "采分点3（25分）"],
      "explanation": "标准解析与失分提醒",
      "difficulty": 3
    }
  ]
}
文档标题：${cleanTitle}
文档正文（节选）：
${cleanText.slice(0, 9000)}`;

  try {
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    const { text } = providerRes;
    const parsed = JSON.parse(stripJsonFence(text)) as {
      questions?: Array<{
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

    const nowIso = new Date().toISOString();
    const mapped: Question[] = (parsed.questions || [])
      .filter((q) => Boolean(q.prompt?.trim()) && Boolean(q.correctAnswer))
      .slice(0, 4)
      .map((q, idx) => {
        const type: Question['type'] =
          q.type === 'single' || q.type === 'multi' || q.type === 'short_answer' || q.type === 'feynman'
            ? q.type
            : Array.isArray(q.options) && q.options.length >= 2
              ? 'single'
              : 'short_answer';
        return {
          id: makeId(`q-doc-ai${idx + 1}`),
          courseId,
          nodeId,
          type,
          subjectKind,
          prompt: q.prompt!.trim(),
          options: type === 'single' || type === 'multi' ? q.options : undefined,
          correctAnswer: q.correctAnswer!,
          rubricKeywords: q.rubricKeywords,
          gradingRubric: q.gradingRubric,
          explanation: q.explanation?.trim() || `参考《${cleanTitle}》对应章节要点。`,
          difficulty: Math.min(5, Math.max(1, Number(q.difficulty) || 3)) as 1 | 2 | 3 | 4 | 5,
          source: 'ai_generated',
          createdAt: nowIso,
        };
      });

    if (mapped.length < 2) {
      throw new Error('外部 AI 生成的有效题目不足 2 道');
    }

    return {
      questions: mapped,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    if (!aiConfig.fallbackToBuiltin) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    const fallbackQuestions = generateQuizFromDocumentBuiltin(
      cleanText,
      cleanTitle,
      courseId,
      nodeId
    );
    return {
      questions: fallbackQuestions,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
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

export async function generateExamSummaryWithAttribution(
  report: Omit<ExamReport, 'aiSummary' | 'planAdjustments'>,
  nodes: KnowledgeNode[],
  courses: Course[],
  aiConfig: AiConfig
): Promise<{ summary: string; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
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
          : '这组练习已达标。隔几天再做一次，看看还能不能独立答对。'
      }`
    : `本次「${report.title}」得分 ${report.score} 分（低于 ${report.passThreshold} 分达标线，答对 ${report.correctCount}/${report.totalQuestions} 题）。薄弱环节集中在「${
        weakTitles.join('」「') || '核心计算与主干拆解'
      }」。建议立即点击“根据薄弱点重排下阶段计划”，在 48 小时内完成定向错题复测。`;

  if (aiConfig.provider === 'builtin') {
    return {
      summary: builtinSummary,
      attribution: makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started)),
    };
  }

  try {
    const prompt = `你是 28 考研（目标南京大学生物学）督学严师，请用 80~120 字中文对以下成绩单给出精准诊断与可执行复习建议（纯文本，不要 Markdown 列表）：
考试名称：${report.title}
总分：${report.score} / 100（及格线 ${report.passThreshold}，${report.passed ? '已达标' : '未达标'}）
学科细分：${courseSummary}
薄弱知识点：${weakTitles.join('、') || '无'}
所涉课程数：${courses.length}`;
    const providerRes = await invokeConfiguredProvider(aiConfig, prompt);
    return {
      summary: providerRes.text.replace(/\n+/g, ' ').slice(0, 220) || builtinSummary,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    return {
      summary: builtinSummary,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

export async function generateExamSummary(
  report: Omit<ExamReport, 'aiSummary' | 'planAdjustments'>,
  nodes: KnowledgeNode[],
  courses: Course[],
  aiConfig: AiConfig
): Promise<string> {
  const res = await generateExamSummaryWithAttribution(report, nodes, courses, aiConfig);
  return res.summary;
}


/**
 * Multi-turn (2-3 turn) Socratic Feynman tutor conversation for a KnowledgeNode.
 * Uses real configured Gemini / OpenAI / Gemini CLI when available (with incremental
 * SSE streaming when `callbacks` is provided), with rich domain-aware Socratic
 * fallback for Math II / English I / NJU Biology / Politics.
 */
export async function generateFeynmanFollowUp(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  studentInput: string,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<FeynmanFollowUpResult> {
  const started = Date.now();
  const builtinResult = evaluateFeynmanBuiltin(node, history, studentInput);

  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  if (aiConfig.provider === 'builtin') {
    if (callbacks?.onChunk) {
      const streamPreview = builtinResult.probingQuestion
        ? `${builtinResult.teacherReply}\n\n追问：${builtinResult.probingQuestion}`
        : builtinResult.teacherReply;
      await streamTextProgressively(streamPreview, callbacks, 11);
    }
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const domain = inferNodeDomain(node);
  const turnNumber = history.filter((t) => isFeynmanUserTurn(t)).length + 1;
  const domainHint: Record<QuestionSubjectKind, string> = {
    math2: '考研数学二（注重定理前提条件、泰勒阶数、积分换元边界、矩阵秩与步骤分严谨性）',
    english1: '考研英语一（注重长难句主干剥离、熟词僻义、同义替换与作者态度逻辑）',
    biology: '南京大学生物学专业课（注重生化/分子生物学因果链条、关键酶调控与实验扰动分析）',
    politics: '考研政治（注重核心原理、方法论映射与高频干扰项辨析）',
    general: '28 考研通用高效费曼复述',
  };

  const transcript = [
    ...history.map((t) => `${isFeynmanUserTurn(t) ? '学生' : '导师'}：${t.content}`),
    `学生（第 ${turnNumber} 轮）：${studentInput}`,
  ].join('\n');

  const prompt = `你是青禾学律（QingHe StudyOS）的苏格拉底费曼导师，当前辅导学科：${domainHint[domain]}。
知识点：${node.chapter} · ${node.title}
摘要：${node.summary}
核心要点：${node.keyPoints.join('；')}
核心公式/术语：${(node.formulasOrTerms || []).join('；') || '无'}
当前是学生的第 ${turnNumber} 轮回答（共 2~3 轮对话闭环）。

对话历史：
${transcript}

请严格按如下 JSON 格式输出（不要输出多余文字，数学公式使用行内 $...$ LaTeX）：
{
  "teacherReply": "60~140字中文点评：先具体肯定学生说对的点，再精准指出遗漏或模糊之处",
  "probingQuestion": "若 isComplete 为 false，提出 1 个直击本质/边界条件/反例的苏格拉底追问；若 isComplete 为 true，填空字符串",
  "understandingScore": 0到100的整数,
  "masterTip": "1条可立即在考场落地的避坑/踩分锦囊（35~80字）",
  "isComplete": ${turnNumber >= 3 ? 'true' : 'false（仅当第2轮已极完整>=88分时可为true）'}
}`;

  let emittedReadable = '';

  try {
    const providerResult = callbacks
      ? await invokeConfiguredProviderStream(
          aiConfig,
          prompt,
          {
            signal: callbacks.signal,
            onChunk: (rawDelta, rawAccumulated) => {
              if (!callbacks.onChunk) return;
              const trimmedStart = rawAccumulated.trimStart();
              const looksJson =
                trimmedStart.startsWith('{') ||
                trimmedStart.startsWith('```') ||
                rawAccumulated.includes('"teacherReply"');
              if (looksJson) {
                const replyPart = extractStreamingJsonStringField(
                  rawAccumulated,
                  'teacherReply'
                );
                const probePart = extractStreamingJsonStringField(
                  rawAccumulated,
                  'probingQuestion'
                );
                const combined = probePart
                  ? `${replyPart}\n\n追问：${probePart}`
                  : replyPart;
                if (combined.length > emittedReadable.length) {
                  const delta = combined.slice(emittedReadable.length);
                  emittedReadable = combined;
                  callbacks.onChunk(delta, emittedReadable);
                }
              } else {
                emittedReadable += rawDelta;
                callbacks.onChunk(rawDelta, emittedReadable);
              }
            },
          },
          { maxOutputTokens: 1600, temperature: 0.25 }
        )
      : await invokeConfiguredProvider(aiConfig, prompt);

    const { text } = providerResult;
    let parsed: Partial<FeynmanFollowUpResult> | null = null;
    try {
      parsed = JSON.parse(stripJsonFence(text)) as Partial<FeynmanFollowUpResult>;
    } catch {
      parsed = null;
    }

    if (!parsed) {
      const plainReply = text.trim() || builtinResult.teacherReply;
      return {
        ...builtinResult,
        teacherReply: plainReply,
        attribution: makeExternalAttribution(providerResult),
      };
    }

    const score = Math.max(
      10,
      Math.min(100, Math.round(Number(parsed.understandingScore) || builtinResult.understandingScore))
    );
    const isComplete =
      turnNumber >= 3
        ? true
        : typeof parsed.isComplete === 'boolean'
          ? parsed.isComplete
          : builtinResult.isComplete;

    return {
      teacherReply: parsed.teacherReply?.trim() || builtinResult.teacherReply,
      probingQuestion: isComplete
        ? ''
        : parsed.probingQuestion?.trim() || builtinResult.probingQuestion,
      understandingScore: score,
      masterTip: parsed.masterTip?.trim() || builtinResult.masterTip,
      isComplete,
      attribution: makeExternalAttribution(providerResult),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (callbacks?.onChunk && !emittedReadable) {
      const streamPreview = builtinResult.probingQuestion
        ? `${builtinResult.teacherReply}\n\n追问：${builtinResult.probingQuestion}`
        : builtinResult.teacherReply;
      await streamTextProgressively(streamPreview, callbacks, 10);
    }
    return {
      ...builtinResult,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}

/**
 * Alias for `generateFeynmanFollowUp` with optional streaming callbacks (`AiStreamCallbacks`).
 */
export const evaluateFeynmanExplanation = generateFeynmanFollowUp;


/**
 * Multi-turn streaming Socratic follow-up dialogue for a KnowledgeNode.
 * Supports true SSE streaming for Gemini (`streamGenerateContent?alt=sse`) and
 * OpenAI-compatible (`stream: true`) APIs, with incremental word/phrase streaming
 * and honest `builtin` attribution when offline or falling back.
 */
export async function askFeynmanFollowUpStream(
  node: KnowledgeNode,
  history: FeynmanTurn[],
  userQuestion: string,
  aiConfig: AiConfig,
  callbacks?: AiStreamCallbacks
): Promise<{ reply: string; attribution: AiRuntimeAttribution }> {
  const started = Date.now();
  const cleanQuestion = userQuestion.trim();

  if (callbacks?.signal?.aborted) {
    throw createAbortError();
  }

  const builtinReply = buildBuiltinFeynmanFollowUpReply(node, history, cleanQuestion);

  if (aiConfig.provider === 'builtin') {
    const streamed = await streamTextProgressively(builtinReply, callbacks, 12);
    return {
      reply: streamed,
      attribution: makeBuiltinAttribution(undefined, Math.max(4, Date.now() - started)),
    };
  }

  const domain = inferNodeDomain(node);
  const domainHint: Record<QuestionSubjectKind, string> = {
    math2: '考研数学二（高数/线代严密推导、泰勒展开与步骤分规范）',
    english1: '考研英语一（长难句主干拆解、熟词僻义、同义替换与逻辑态度）',
    biology: '南京大学生物学专业课（生化/分子生物学因果链条、关键酶调控与实验扰动）',
    politics: '考研政治（原理精准表述、方法论落脚与干扰项辨析）',
    general: '28 考研深度费曼理解与举一反三',
  };

  const recentHistory = history.slice(-8);
  const historyTranscript =
    recentHistory.length > 0
      ? recentHistory
          .map((t) => `${isFeynmanUserTurn(t) ? '学生' : '导师'}：${t.content}`)
          .join('\n')
      : '（本轮为直接追问）';

  const systemPrompt = `你是青禾学律（QingHe StudyOS）的 28 考研苏格拉底费曼导师，当前辅导学科：${domainHint[domain]}。
知识点：${node.chapter} · ${node.title}
核心摘要：${node.summary}
核心要点：${node.keyPoints.join('；')}
核心公式/术语：${(node.formulasOrTerms || []).join('；') || '无'}

回答要求：
1. 直接用清晰凝练的中文分点回答（约 150~320 字），不要输出 JSON，不要使用多余的 ** 加粗星号或 Emoji；
2. 所有数学公式与符号严格使用行内 $...$ 或块级 $$...$$ LaTeX 格式；
3. 精准回应学生的具体追问，必要时给出具体反例、步骤对比或考场避坑点；
4. 结尾附 1 句简短的“小追问：...”启发学生主动思考。`;

  const userPrompt = `近期对话记录：
${historyTranscript}

学生的新追问：${cleanQuestion}`;

  const messages: StreamChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map<StreamChatMessage>((t) => ({
      role: isFeynmanUserTurn(t) ? 'user' : 'assistant',
      content: t.content,
    })),
    { role: 'user', content: cleanQuestion },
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
        maxOutputTokens: 1600,
        temperature: 0.35,
      }
    );

    return {
      reply: res.text,
      attribution: makeExternalAttribution(res),
    };
  } catch (err) {
    if (isAbortError(err) && callbacks?.signal?.aborted) {
      throw err;
    }
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (!emittedAnyChunk) {
      await streamTextProgressively(builtinReply, callbacks, 11);
    }
    return {
      reply: builtinReply,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}


/**
 * OCR a photographed / clipboard-pasted paper mistake (plus optional text hint & note)
 * into a structured KaTeX Question + MistakeItem + 2 isomorphic variant Questions.
 */
export async function ocrAndIngestPaperMistake(
  input: PaperMistakeIngestInput,
  courseName: string,
  nodes: KnowledgeNode[],
  aiConfig: AiConfig
): Promise<PaperMistakeIngestResult> {
  const started = Date.now();
  const subjectKind = inferPaperSubjectKind(
    input.courseId,
    courseName,
    input.hintText,
    input.userNote
  );
  const targetNode = pickBestNodeForPaperMistake(input, nodes);
  const offlineBundle = buildOfflinePaperMistakeBundle(
    input,
    courseName,
    targetNode,
    subjectKind
  );

  if (aiConfig.provider === 'builtin') {
    return {
      ...offlineBundle,
      attribution: makeBuiltinAttribution(undefined, Math.max(8, Date.now() - started)),
    };
  }

  const courseNodes = nodes
    .filter((n) => n.courseId === input.courseId)
    .slice(0, 18)
    .map((n) => `- ${n.id}: ${n.chapter} · ${n.title}`)
    .join('\n');

  const prompt = `你是青禾学律（QingHe StudyOS）的 28 考研纸质错题多模态 OCR 与变式出题引擎。
所属科目：${courseName}（courseId: ${input.courseId}）
可选知识点列表（请尽量选择最匹配的 nodeId）：
${courseNodes || `- ${targetNode?.id || 'node-general'}: ${targetNode?.title || courseName}`}

用户补充题干/关键词：${input.hintText?.trim() || '（无，请主要从上传图片中精准识别题干）'}
用户错因笔记/卡壳点：${input.userNote?.trim() || '（无）'}
是否附带错题照片：${input.imageDataUrl ? '是，请先精准 OCR 图片中的完整题干、条件与手写错解' : '否，请基于用户题干整理'}

请严格输出 JSON（不要输出任何 Markdown 之外的多余文字；数学公式一律使用行内 $...$ 或块级 $$...$$ LaTeX，JSON 字符串内反斜杠需双写 \\\\）：
{
  "ocrSummary": "1~2句简洁中文总结：识别到了什么题型/核心考点与主要错因",
  "matchedNodeId": "上面列表中最匹配的 nodeId",
  "errorTag": "必须从以下10项选1个：计算失误 | 思路卡壳 | 公式忘背 | 审题漏条件 | 长难句拆解 | 词汇辨析 | 概念混淆 | 粗心大意 | 推导缺步 | 记忆模糊",
  "aiDiagnosis": "40~100字精准错因诊断与下次避坑动作",
  "mainQuestion": {
    "prompt": "完整清晰、排版规范的原题题干（含 LaTeX 公式）",
    "correctAnswer": "精准标准答案",
    "explanation": "按考研评分标准分步骤解析（①②③）",
    "gradingRubric": ["踩分点1", "踩分点2", "踩分点3"],
    "difficulty": 4
  },
  "variantQuestions": [
    {
      "prompt": "【变式 1】考核完全相同核心方法/陷阱、但更换数据或设问角度的单选题",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "explanation": "变式 1 完整解析",
      "difficulty": 3
    },
    {
      "prompt": "【变式 2】考核同一考点不同易错边界的单选题",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "C",
      "explanation": "变式 2 完整解析",
      "difficulty": 4
    }
  ]
}`;

  try {
    // Always enable multimodal payload for paper mistake photo OCR when an image is provided
    const effectiveConfig: AiConfig = input.imageDataUrl
      ? { ...aiConfig, enableMultimodalGrading: true }
      : aiConfig;

    const providerRes = await invokeConfiguredProvider(
      effectiveConfig,
      prompt,
      input.imageDataUrl,
      3072
    );
    const { text, model } = providerRes;

    const parsed = JSON.parse(stripJsonFence(text)) as {
      ocrSummary?: string;
      matchedNodeId?: string;
      errorTag?: string;
      aiDiagnosis?: string;
      mainQuestion?: {
        prompt?: string;
        correctAnswer?: string;
        explanation?: string;
        gradingRubric?: string[];
        difficulty?: number;
      };
      variantQuestions?: Array<{
        prompt?: string;
        options?: string[];
        correctAnswer?: string;
        explanation?: string;
        difficulty?: number;
      }>;
    };

    const nowIso = new Date().toISOString();
    const matchedNode =
      (parsed.matchedNodeId && nodes.find((n) => n.id === parsed.matchedNodeId)) ||
      targetNode;
    const resolvedNodeId = matchedNode?.id || offlineBundle.mainQuestion.nodeId;
    const resolvedErrorTag = normalizeMistakeErrorTag(parsed.errorTag, subjectKind);

    const clampDiff = (d: unknown, fallback: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 => {
      const n = Math.round(Number(d));
      if (n >= 1 && n <= 5) return n as 1 | 2 | 3 | 4 | 5;
      return fallback;
    };

    const mainQuestion: Question = {
      id: makeId('q-paper-ai'),
      courseId: input.courseId,
      nodeId: resolvedNodeId,
      type: 'short_answer',
      subjectKind,
      prompt: parsed.mainQuestion?.prompt?.trim() || offlineBundle.mainQuestion.prompt,
      correctAnswer:
        parsed.mainQuestion?.correctAnswer?.trim() ||
        String(offlineBundle.mainQuestion.correctAnswer),
      gradingRubric:
        Array.isArray(parsed.mainQuestion?.gradingRubric) &&
        parsed.mainQuestion.gradingRubric.length > 0
          ? parsed.mainQuestion.gradingRubric.map((s) => String(s).trim()).filter(Boolean)
          : offlineBundle.mainQuestion.gradingRubric,
      explanation: stripMarkdownBold(
        parsed.mainQuestion?.explanation?.trim() || offlineBundle.mainQuestion.explanation
      ),
      difficulty: clampDiff(parsed.mainQuestion?.difficulty, 4),
      source: 'ai_generated',
      createdAt: nowIso,
    };

    const mistake: MistakeItem = {
      id: makeId('mistake-paper-ai'),
      questionId: mainQuestion.id,
      courseId: input.courseId,
      nodeId: resolvedNodeId,
      wrongAnswer:
        input.userNote?.trim() ||
        (input.imageDataUrl ? '纸质错题拍照 OCR 入库' : '纸质错题文本整理入库'),
      errorTag: resolvedErrorTag,
      aiDiagnosis: parsed.aiDiagnosis?.trim() || offlineBundle.mistake.aiDiagnosis,
      wrongCount: 1,
      resolved: false,
      lastWrongAt: nowIso,
      nextReviewAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };

    const aiVariants: Question[] = Array.isArray(parsed.variantQuestions)
      ? parsed.variantQuestions
          .filter((v) => v && typeof v.prompt === 'string' && v.prompt.trim().length > 6)
          .slice(0, 2)
          .map((v, idx) => {
            const fallbackVar =
              offlineBundle.variantQuestions[idx] || offlineBundle.variantQuestions[0];
            return {
              id: makeId(`q-paper-var-ai-${idx + 1}`),
              courseId: input.courseId,
              nodeId: resolvedNodeId,
              type: 'single',
              subjectKind,
              prompt: v.prompt!.trim(),
              options: normalizeChoiceOptions(v.options, fallbackVar.options || []),
              correctAnswer: normalizeChoiceAnswer(
                v.correctAnswer,
                String(fallbackVar.correctAnswer || 'B')
              ),
              explanation: v.explanation?.trim() || fallbackVar.explanation,
              difficulty: clampDiff(v.difficulty, fallbackVar.difficulty),
              source: 'mistake_variant',
              createdAt: nowIso,
            };
          })
      : [];

    // Always guarantee 2 isomorphic variant questions
    const variantQuestions: Question[] = [...aiVariants];
    while (variantQuestions.length < 2) {
      const fb =
        offlineBundle.variantQuestions[variantQuestions.length] ||
        offlineBundle.variantQuestions[0];
      variantQuestions.push({
        ...fb,
        id: makeId(`q-paper-var-fb-${variantQuestions.length + 1}`),
        nodeId: resolvedNodeId,
      });
    }

    return {
      mainQuestion,
      mistake,
      variantQuestions,
      ocrSummary:
        parsed.ocrSummary?.trim() ||
        `已由 ${model} 完成纸质错题识别并归档（错因：${resolvedErrorTag}），生成 2 道同源变式题。`,
      attribution: makeExternalAttribution(providerRes),
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    if (!aiConfig.fallbackToBuiltin) {
      throw new Error(reason);
    }
    return {
      ...offlineBundle,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
    };
  }
}


/**
 * Look up an English word clicked/selected inside a Kaoyan English I reading passage:
 * 1) Instant 0ms hit against the user's FSRS Flashcard deck (168+ built-in + custom cards)
 * 2) Instant hit against the built-in 160+ academic reading mini-glossary (covering all 6 passages)
 * 3) Live Gemini / OpenAI / CLI contextual lookup when configured
 * 4) Graceful offline morphological fallback
 */
export async function lookupEnglishWord(
  word: string,
  contextSentence: string,
  existingCards: FlashcardItem[],
  aiConfig: AiConfig
): Promise<WordLookupResult> {
  const started = Date.now();
  const cleaned = word.trim().replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, '');
  const normalized = cleaned.toLowerCase();
  if (!cleaned) {
    return {
      word: word.trim() || 'word',
      phonetic: '',
      pos: '',
      meaning: '请选择有效的英文单词进行划词查询。',
      alreadyInDeck: false,
      attribution: makeBuiltinAttribution(undefined, 0),
    };
  }

  const candidates = buildWordLookupCandidates(normalized);

  // Build fast lookup map of existing English flashcards
  const deckMap = new Map<string, FlashcardItem>();
  for (const card of existingCards) {
    if (card.deck === 'english_vocab' || card.courseId === 'course-eng1') {
      const key = card.front.trim().toLowerCase();
      if (key && !deckMap.has(key)) {
        deckMap.set(key, card);
      }
    }
  }

  // 1) Instant 0ms hit in existing FSRS flashcard deck
  for (const cand of candidates) {
    const matchedCard = deckMap.get(cand);
    if (matchedCard) {
      return {
        word: matchedCard.front,
        phonetic: matchedCard.phonetic || '',
        pos: matchedCard.pos || 'word',
        meaning: matchedCard.back,
        secondaryMeaning: matchedCard.secondaryMeaning,
        example: matchedCard.example || (contextSentence ? contextSentence.slice(0, 180) : undefined),
        exampleZh: matchedCard.exampleZh,
        alreadyInDeck: true,
        attribution: makeBuiltinAttribution(undefined, 0),
      };
    }
  }

  // 2) Instant hit in built-in 160+ academic reading mini-glossary
  for (const cand of candidates) {
    const entry = GLOSSARY_MAP.get(cand);
    if (entry) {
      const inDeck =
        deckMap.has(entry.word.toLowerCase()) || deckMap.has(normalized);
      return {
        word: entry.word,
        phonetic: entry.phonetic,
        pos: entry.pos,
        meaning: entry.meaning,
        secondaryMeaning: entry.secondaryMeaning,
        example: entry.example,
        exampleZh: entry.exampleZh,
        alreadyInDeck: inDeck,
        attribution: makeBuiltinAttribution(undefined, Math.max(1, Date.now() - started)),
      };
    }
  }

  const alreadyInDeck = candidates.some((cand) => deckMap.has(cand));

  // 3) Live AI contextual lookup when external provider is configured
  if (aiConfig.provider !== 'builtin') {
    const prompt = `你是考研英语一阅读划词词典助手。请结合给定真题上下文，给出单词 "${cleaned}" 的精准考研释义（若为变形词可还原为标准词元），严格输出 JSON（不要多余文字）：
上下文例句：${contextSentence ? contextSentence.slice(0, 320) : '（无上下文）'}
{
  "word": "标准英文词元或原词",
  "phonetic": "标准国际音标，如 /.../",
  "pos": "词性，如 v. / n. / adj.",
  "meaning": "简洁精准的考研中文核心释义（15~40字）",
  "secondaryMeaning": "若该词有重要考研熟词僻义则填写，否则留空字符串",
  "example": "1句地道学术英文例句",
  "exampleZh": "例句中文翻译"
}`;

    try {
      const providerRes = await invokeConfiguredProvider(
        aiConfig,
        prompt,
        undefined,
        512
      );
      const parsed = JSON.parse(stripJsonFence(providerRes.text)) as Partial<WordLookupResult>;
      const resolvedWord = parsed.word?.trim() || cleaned;
      const inDeckNow =
        alreadyInDeck || deckMap.has(resolvedWord.toLowerCase());

      return {
        word: resolvedWord,
        phonetic: parsed.phonetic?.trim() || '',
        pos: parsed.pos?.trim() || 'word',
        meaning:
          parsed.meaning?.trim() || '已获取实时解析，建议结合上下文加入闪卡复习。',
        secondaryMeaning: parsed.secondaryMeaning?.trim() || undefined,
        example:
          parsed.example?.trim() ||
          (contextSentence ? contextSentence.slice(0, 180) : undefined),
        exampleZh: parsed.exampleZh?.trim() || undefined,
        alreadyInDeck: inDeckNow,
        attribution: makeExternalAttribution(providerRes),
      };
    } catch (err) {
      const { message: reason } = formatActionableAiError(err, aiConfig);
      return buildOfflineMorphologicalHint(
        cleaned,
        contextSentence,
        alreadyInDeck,
        reason,
        Date.now() - started
      );
    }
  }

  // 4) Graceful offline morphological fallback
  return buildOfflineMorphologicalHint(
    cleaned,
    contextSentence,
    alreadyInDeck,
    undefined,
    Math.max(1, Date.now() - started)
  );
}
