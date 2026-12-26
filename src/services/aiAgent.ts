// ============================================================================
// 青禾学律 · QingHe StudyOS — AI Agent Barrel (100% Backward-Compatible Exports)
// Modularized under src/services/ai/ with zero circular dependencies.
// ============================================================================

export {
  BUILTIN_MODEL_ID,
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODELS,
  buildMixedGeminiQuickPicks,
  classifyGeminiModel,
  discoverGeminiModels,
  enrichDiscoveredGeminiModels,
  fetchAvailableModels,
  getConfiguredModelId,
  normalizeGeminiBaseUrl,
  parseGeminiGeneration,
  parseGeminiHttpError,
  pickGeminiFallbackModel,
  probeWorkingGeminiModel,
  scoreGeminiModelRank,
  selectProbeCandidates,
  type GeminiModelGenerationInfo,
} from './ai/geminiModels';

export {
  DEFAULT_GEMINI_RETRY_DELAY_MS,
  callGeminiApi,
  callGeminiApiStream,
  callOpenAiCompatible,
  callOpenAiCompatibleStream,
  invokeConfiguredProvider,
  invokeConfiguredProviderStream,
  isAbortError,
  runAiDiagnosticChat,
  runLiveAiDiagnostic,
  setGeminiRetryDelayMsForTests,
  testAiConnection,
  type GeminiCallOptions,
  type ProviderStreamOptions,
  type StreamChatMessage,
} from './ai/providers';

export { truncateLatexSafe } from './ai/offlineEngines';

export {
  askFeynmanFollowUpStream,
  decomposeCourseSyllabus,
  evaluateFeynmanExplanation,
  generateExamSummary,
  generateExamSummaryWithAttribution,
  generateFeynmanFollowUp,
  generateQuizFromDocumentText,
  generateVariantQuestions,
  gradeAnswer,
  gradeQuizWithAi,
  lookupEnglishWord,
  ocrAndIngestPaperMistake,
} from './ai/studyTasks';

export {
  askInterviewFollowUpStream,
  evaluateInterviewSession,
} from './ai/interviewEngine';
