import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { loadArsenalPack } from '../../data/arsenal/index';
import {
  decomposeCourseSyllabus,
  generateQuizFromDocumentText,
} from '../../services/aiAgent';
import { desktopBridge } from '../../services/desktopBridge';
import {
  buildParsedDocFromSelectedChapters,
  parseDocumentFile,
  parseDocumentFromBase64,
  parsePlainTextSyllabus,
} from '../../services/documentParser';
import { exportNotesMarkdown } from '../../services/exportService';
import {
  buildLocalRagIndex,
  getRagIndexStats,
  loadLocalRagIndex,
  saveLocalRagIndex,
  searchLocalRagIndex,
  type LocalRagIndex,
  type RagBuildSourceItem,
} from '../../services/localRag';
import { formatDateKey, scheduleCourseNodes } from '../../services/planner';
import type {
  ActiveRoute,
  ArsenalPackId,
  CourseImportInput,
  CourseImportResult,
  ExperimentalDesignScenario,
  LocalVaultFile,
  LocalVaultFileExt,
  LocalVaultScanResult,
  ParsedDocumentResult,
  QuizSession,
  RagIndexStats,
  RagSearchHit,
  StudyAppState,
} from '../../types';
import {
  SUPPORTED_VAULT_EXTS,
  applyAiAttributionToConfig,
  buildCurriculumRagSources,
  deduplicateArsenalQuestions,
  getMimeTypeForExt,
  hydrateArsenalFlashcards,
  inferCourseCategoryFromText,
  isImageVaultExt,
  makeId,
  readBrowserFileAsDataUrl,
  stripFileExtension,
  type ExamSubTab,
  type PushToastFn,
  type SetStudyStateFn,
} from './storeHelpers';

export interface VaultRagArsenalSliceDeps {
  prepareQuizLaunch: (title: string) => boolean;
  state: StudyAppState;
  stateRef: React.MutableRefObject<StudyAppState>;
  setState: SetStudyStateFn;
  isHydrated: boolean;
  pushToast: PushToastFn;
  selectedCourseId: string | null;
  setSelectedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsGeneratingCourse: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveRoute: (route: ActiveRoute) => void;
  setExamSubTab: (tab: ExamSubTab) => void;
  addCustomCourse: (input: CourseImportInput) => Promise<CourseImportResult>;
}

export function useVaultRagArsenalSlice({
  prepareQuizLaunch,
  state,
  stateRef,
  setState,
  isHydrated,
  pushToast,
  selectedCourseId,
  setSelectedCourseId,
  setIsGeneratingCourse,
  setActiveRoute,
  setExamSubTab,
  addCustomCourse,
}: VaultRagArsenalSliceDeps) {
  const [isScanningVault, setIsScanningVault] = useState(false);
  const [isIndexingRag, setIsIndexingRag] = useState(false);
  const ragIndexRef = useRef<LocalRagIndex | null>(null);
  if (ragIndexRef.current === null) {
    ragIndexRef.current = loadLocalRagIndex();
  }
  const [ragStats, setRagStats] = useState<RagIndexStats>(() =>
    getRagIndexStats(ragIndexRef.current)
  );
  const [extraExperimentalScenarios, setExtraExperimentalScenarios] = useState<
    ExperimentalDesignScenario[]
  >([]);
  const webVaultFilesRef = useRef<Map<string, File>>(new Map());

  const clearWebVaultFiles = useCallback(() => {
    webVaultFilesRef.current.clear();
  }, []);

  const clearExtraScenarios = useCallback(() => {
    setExtraExperimentalScenarios([]);
  }, []);

  // Bootstrap baseline offline Local RAG index from curriculum notes if empty on first boot
  useEffect(() => {
    if (!isHydrated) return;
    if (ragIndexRef.current && ragIndexRef.current.chunks.length > 0) {
      return;
    }
    const baselineSources = buildCurriculumRagSources(
      stateRef.current.courses,
      stateRef.current.nodes
    );
    if (baselineSources.length === 0) return;
    const built = buildLocalRagIndex(baselineSources);
    ragIndexRef.current = built;
    saveLocalRagIndex(built);
    setRagStats(getRagIndexStats(built));
  }, [isHydrated]);

  // Hydrate persisted nju_bio_exp_20 scenarios lazily after reload if previously installed
  useEffect(() => {
    if (!isHydrated) return;
    const hasExp20 = Array.isArray(state.installedArsenalPacks)
      ? state.installedArsenalPacks.includes('nju_bio_exp_20')
      : false;
    if (!hasExp20 || extraExperimentalScenarios.length > 0) return;
    let cancelled = false;
    void loadArsenalPack('nju_bio_exp_20')
      .then((loaded) => {
        if (!cancelled && loaded.packId === 'nju_bio_exp_20') {
          setExtraExperimentalScenarios(loaded.scenarios);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isHydrated, state.installedArsenalPacks, extraExperimentalScenarios.length]);

  const selectAndMountLocalFolder =
    useCallback(async (): Promise<LocalVaultScanResult | null> => {
      if (!desktopBridge.isElectron()) {
        pushToast({
          kind: 'info',
          title: '浏览器模式文件夹挂载',
          detail: '请直接通过页面中的文件夹选择器导入本地学习资料目录。',
        });
        return null;
      }

      const picked = await desktopBridge.selectLocalFolder();
      if (!picked.ok || picked.canceled || !picked.path) {
        if (!picked.canceled && picked.message) {
          pushToast({
            kind: 'warning',
            title: '选择本地文件夹失败',
            detail: picked.message,
          });
        }
        return null;
      }

      setIsScanningVault(true);
      try {
        const scanRes = await desktopBridge.scanLocalFolder(picked.path);
        if (!scanRes.ok) {
          pushToast({
            kind: 'warning',
            title: '扫描本地学习文件夹失败',
            detail: scanRes.message || '请确认目录存在且具有读取权限。',
          });
          return scanRes;
        }

        webVaultFilesRef.current.clear();
        setState((prev) => ({
          ...prev,
          localVaultPath: scanRes.rootPath || picked.path,
          localVaultFiles: scanRes.files,
          localVaultSyncedAt: scanRes.scannedAt,
        }));

        pushToast({
          kind: 'success',
          title: '已挂载本地学习文件夹',
          detail: `${scanRes.rootPath} · 扫描到 ${scanRes.files.length} 份学习资料`,
        });
        return scanRes;
      } finally {
        setIsScanningVault(false);
      }
    }, [pushToast]);

  const mountWebDirectoryFiles = useCallback(
    (folderName: string, filesInput: File[] | FileList): LocalVaultScanResult => {
      const filesArr = Array.from(filesInput || []);
      const ignoredSegments = new Set(['.git', 'node_modules', '__MACOSX']);
      const scannedAt = new Date().toISOString();

      let inferredRoot = folderName?.trim() || '';
      if (!inferredRoot && filesArr.length > 0) {
        const firstRel = (
          (filesArr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || ''
        )
          .replace(/\\/g, '/')
          .replace(/^\/+/, '');
        const firstParts = firstRel.split('/').filter(Boolean);
        if (firstParts.length >= 2) {
          inferredRoot = firstParts[0];
        }
      }
      const rootPath = inferredRoot || '本地学习资料文件夹';

      const nextMap = new Map<string, File>();
      const collected: LocalVaultFile[] = [];

      filesArr.forEach((file, idx) => {
        const rawRel = (
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name ||
          ''
        )
          .replace(/\\/g, '/')
          .replace(/^\/+/, '');
        if (!rawRel) return;

        const segments = rawRel.split('/').filter(Boolean);
        if (segments.length === 0) return;

        const fileName = segments[segments.length - 1];
        if (
          fileName === '.DS_Store' ||
          fileName.startsWith('.') ||
          fileName.startsWith('~$')
        ) {
          return;
        }
        if (
          segments
            .slice(0, -1)
            .some((seg) => ignoredSegments.has(seg) || seg.startsWith('.'))
        ) {
          return;
        }

        const extMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
        const ext = extMatch?.[1] as LocalVaultFileExt | undefined;
        if (!ext || !SUPPORTED_VAULT_EXTS.has(ext)) return;

        const relSegments =
          segments.length >= 2 && segments[0] === rootPath
            ? segments.slice(1)
            : segments;
        const relativePath = relSegments.join('/');
        const folderGroup = relSegments.length >= 2 ? relSegments[0] : '根目录';
        const absolutePath = `web-vault://${rootPath}/${relativePath}`;
        const id = `vault-web-${idx}-${relativePath}`;
        const modifiedMs =
          typeof file.lastModified === 'number' && file.lastModified > 0
            ? file.lastModified
            : Date.now();

        const entry: LocalVaultFile = {
          id,
          name: fileName,
          relativePath,
          absolutePath,
          folderGroup,
          ext,
          sizeBytes: file.size || 0,
          modifiedAt: new Date(modifiedMs).toISOString(),
        };

        nextMap.set(id, file);
        nextMap.set(absolutePath, file);
        collected.push(entry);
      });

      collected.sort((a, b) => {
        if (a.folderGroup !== b.folderGroup) {
          if (a.folderGroup === '根目录') return 1;
          if (b.folderGroup === '根目录') return -1;
          return a.folderGroup.localeCompare(b.folderGroup, 'zh-CN');
        }
        return b.modifiedAt.localeCompare(a.modifiedAt);
      });

      const capped = collected.slice(0, 500);
      webVaultFilesRef.current = nextMap;

      setState((prev) => ({
        ...prev,
        localVaultPath: rootPath,
        localVaultFiles: capped,
        localVaultSyncedAt: scannedAt,
      }));

      const result: LocalVaultScanResult = {
        ok: true,
        rootPath,
        files: capped,
        scannedAt,
        message: `已加载浏览器目录「${rootPath}」，发现 ${capped.length} 份学习资料`,
      };

      pushToast({
        kind: capped.length > 0 ? 'success' : 'info',
        title: `已挂载文件夹「${rootPath}」`,
        detail:
          capped.length > 0
            ? `共扫描到 ${capped.length} 份学习资料（PDF / Word .docx / PPT .pptx / Markdown / TXT / 图片）。`
            : '目录中未发现 .pdf / .docx / .pptx / .md / .txt / 图片文件。',
      });

      return result;
    },
    [pushToast]
  );

  const rescanLocalFolder =
    useCallback(async (): Promise<LocalVaultScanResult | null> => {
      const currentPath = stateRef.current.localVaultPath;
      if (!currentPath) {
        pushToast({
          kind: 'info',
          title: '尚未挂载本地学习文件夹',
          detail: '请先点击「挂载电脑学习文件夹」选择您的 28 考研资料目录。',
        });
        return null;
      }

      if (!desktopBridge.isElectron()) {
        const memFiles = Array.from(new Set(webVaultFilesRef.current.values()));
        if (memFiles.length > 0) {
          return mountWebDirectoryFiles(currentPath, memFiles);
        }
        pushToast({
          kind: 'info',
          title: '请重新选择文件夹以刷新内容',
          detail: '浏览器安全沙盒无法在后台重新读取硬盘，请点击「更换文件夹」重新选择。',
        });
        return null;
      }

      setIsScanningVault(true);
      try {
        const scanRes = await desktopBridge.scanLocalFolder(currentPath);
        if (!scanRes.ok) {
          pushToast({
            kind: 'warning',
            title: '刷新本地文件夹失败',
            detail: scanRes.message || '目录可能已被移动或移除。',
          });
          return scanRes;
        }
        setState((prev) => ({
          ...prev,
          localVaultFiles: scanRes.files,
          localVaultSyncedAt: scanRes.scannedAt,
        }));
        pushToast({
          kind: 'success',
          title: '本地学习资料库已刷新',
          detail: `当前共索引 ${scanRes.files.length} 份学习文件`,
        });
        return scanRes;
      } finally {
        setIsScanningVault(false);
      }
    }, [mountWebDirectoryFiles, pushToast]);

  const disconnectLocalFolder = useCallback(() => {
    webVaultFilesRef.current.clear();
    setState((prev) => ({
      ...prev,
      localVaultPath: undefined,
      localVaultFiles: undefined,
      localVaultSyncedAt: undefined,
    }));
    pushToast({
      kind: 'info',
      title: '已断开本地文件夹挂载',
      detail: '不会删除电脑上的任何原始文件，可随时重新挂载。',
    });
  }, [pushToast]);

  const readLocalVaultFileContent = useCallback(
    async (
      file: LocalVaultFile
    ): Promise<ParsedDocumentResult | { imageDataUrl: string; fileName: string } | null> => {
      try {
        // 1) Check in-memory Web File map first (when mounted via <input webkitdirectory>)
        const memFile =
          webVaultFilesRef.current.get(file.id) ||
          webVaultFilesRef.current.get(file.absolutePath);
        if (memFile) {
          if (isImageVaultExt(file.ext)) {
            const imageDataUrl = await readBrowserFileAsDataUrl(memFile);
            return { imageDataUrl, fileName: file.name };
          }
          return await parseDocumentFile(memFile);
        }

        // 2) Electron native disk read via authorized vault IPC
        if (desktopBridge.isElectron()) {
          const readRes = await desktopBridge.readLocalFile(file.absolutePath);
          if (!readRes.ok) {
            pushToast({
              kind: 'warning',
              title: `读取文件「${file.name}」失败`,
              detail: readRes.message || '请确认文件仍在挂载的本地文件夹内。',
            });
            return null;
          }

          const resolvedName = readRes.fileName || file.name;
          const resolvedExt = (readRes.ext || file.ext || '').toLowerCase().replace(/^\./, '');

          if (isImageVaultExt(resolvedExt)) {
            if (!readRes.base64) {
              pushToast({
                kind: 'warning',
                title: `图片「${resolvedName}」内容为空`,
              });
              return null;
            }
            const mime = getMimeTypeForExt(resolvedExt);
            const imageDataUrl = readRes.base64.startsWith('data:')
              ? readRes.base64
              : `data:${mime};base64,${readRes.base64}`;
            return { imageDataUrl, fileName: resolvedName };
          }

          if (
            resolvedExt === 'pdf' ||
            resolvedExt === 'docx' ||
            resolvedExt === 'pptx'
          ) {
            if (readRes.base64) {
              try {
                return await parseDocumentFromBase64(readRes.base64, resolvedName);
              } catch (docErr) {
                if (
                  resolvedExt === 'pdf' &&
                  typeof readRes.text === 'string' &&
                  readRes.text.trim().length > 0
                ) {
                  return {
                    ...parsePlainTextSyllabus(readRes.text, resolvedName),
                    fileType: 'pdf',
                  };
                }
                throw docErr;
              }
            }
            if (typeof readRes.text === 'string') {
              return {
                ...parsePlainTextSyllabus(readRes.text, resolvedName),
                fileType: resolvedExt,
              };
            }
            return null;
          }

          // Markdown / plain text
          if (typeof readRes.text === 'string') {
            return parsePlainTextSyllabus(readRes.text, resolvedName);
          }
          if (readRes.base64) {
            return await parseDocumentFromBase64(readRes.base64, resolvedName);
          }
          return null;
        }

        // 3) Web mode after page reload (in-memory File references cleared by browser)
        pushToast({
          kind: 'warning',
          title: '需要重新选择本地文件夹',
          detail: '浏览器刷新后安全沙盒会重置文件句柄，请点击「更换文件夹」重新授权（桌面端永久有效）。',
        });
        return null;
      } catch (err) {
        pushToast({
          kind: 'danger',
          title: `解析「${file.name}」失败`,
          detail: err instanceof Error ? err.message : String(err),
        });
        return null;
      }
    },
    [pushToast]
  );

  const importLocalVaultFileAsCourse = useCallback(
    async (
      file: LocalVaultFile,
      opts?: {
        title?: string;
        courseId?: string;
        parsedDocument?: ParsedDocumentResult;
        selectedChapterIds?: string[];
      }
    ): Promise<CourseImportResult | null> => {
      const rawContent = opts?.parsedDocument ?? (await readLocalVaultFileContent(file));
      if (!rawContent) return null;

      if ('imageDataUrl' in rawContent) {
        pushToast({
          kind: 'info',
          title: '图片暂不支持拆解为大纲课程',
          detail: '手写演草或题图请在「测评中心」作答区或「拍纸质错题入库」上传，由多模态 AI 逐行识图批改。',
        });
        return null;
      }

      if (rawContent.isScannedPdf && rawContent.extractedText.trim().length < 20) {
        pushToast({
          kind: 'warning',
          title: '检测到扫描版 / 图片型 PDF',
          detail:
            rawContent.diagnosticNote ||
            '请点击「逐页转高清图并送入 AI 识题」渲染清晰白底 PNG 后交由多模态模型拆题。',
        });
        return null;
      }

      const content =
        opts?.selectedChapterIds && opts.selectedChapterIds.length > 0
          ? buildParsedDocFromSelectedChapters(rawContent, opts.selectedChapterIds)
          : rawContent;

      const courseName = opts?.title?.trim() || stripFileExtension(file.name);
      const category = inferCourseCategoryFromText(
        `${file.folderGroup} ${courseName} ${content.extractedText.slice(0, 600)}`
      );

      const targetCourse = opts?.courseId
        ? stateRef.current.courses.find((c) => c.id === opts.courseId)
        : undefined;

      if (targetCourse) {
        setIsGeneratingCourse(true);
        try {
          const decomposed = await decomposeCourseSyllabus(
            {
              courseName: targetCourse.name,
              shortName: targetCourse.shortName,
              category: targetCourse.category,
              examDate: targetCourse.examDate,
              dailyMinutes: targetCourse.dailyMinutes,
              syllabusText: `来自本地资料库《${file.relativePath}》`,
              parsedDocument: content,
            },
            stateRef.current.aiConfig,
            content
          );

          const reboundNodes = decomposed.nodes.map((n) => ({
            ...n,
            courseId: targetCourse.id,
          }));
          const reboundQuestions = decomposed.questions.map((q) => ({
            ...q,
            courseId: targetCourse.id,
          }));
          const scheduledTasks = scheduleCourseNodes(
            targetCourse,
            reboundNodes,
            stateRef.current.tasks,
            stateRef.current.supervision.dailyBudgetMinutes,
            formatDateKey()
          );

          setState((prev) => ({
            ...prev,
            nodes: [...prev.nodes, ...reboundNodes],
            questions: [...prev.questions, ...reboundQuestions],
            tasks: [...prev.tasks, ...scheduledTasks],
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, decomposed.attribution),
            lastAiAttribution: decomposed.attribution ?? prev.lastAiAttribution,
          }));

          setSelectedCourseId(targetCourse.id);
          pushToast({
            kind: decomposed.attribution?.fallbackReason ? 'warning' : 'success',
            title: `已从《${file.name}》扩充「${targetCourse.shortName}」`,
            detail: `新增 ${reboundNodes.length} 个专题节点、${reboundQuestions.length} 道测评题并排入 ${scheduledTasks.length} 项任务。`,
          });

          return {
            ...decomposed,
            course: targetCourse,
            nodes: reboundNodes,
            questions: reboundQuestions,
          };
        } finally {
          setIsGeneratingCourse(false);
        }
      }

      return addCustomCourse({
        courseName,
        category,
        syllabusText: `来自本地学习资料库：${file.relativePath}`,
        parsedDocument: content,
      });
    },
    [addCustomCourse, pushToast, readLocalVaultFileContent]
  );

  const startQuizFromLocalVaultFile = useCallback(
    async (
      file: LocalVaultFile,
      opts?: {
        parsedDocument?: ParsedDocumentResult;
        selectedChapterIds?: string[];
      }
    ): Promise<QuizSession | null> => {
      const rawContent = opts?.parsedDocument ?? (await readLocalVaultFileContent(file));
      if (!rawContent) return null;

      if ('imageDataUrl' in rawContent) {
        pushToast({
          kind: 'info',
          title: '图片文件暂不支持直接自动出卷',
          detail: '请选择 .pdf / .docx / .pptx / .md / .txt 讲义或笔记文件生成随堂测评。',
        });
        return null;
      }

      if (rawContent.isScannedPdf && rawContent.extractedText.trim().length < 20) {
        pushToast({
          kind: 'warning',
          title: '扫描版 PDF 请先逐页转高清图识题',
          detail:
            rawContent.diagnosticNote ||
            '请点击「逐页转高清图并送入 AI 识题」渲染白底 PNG 后交由多模态模型或本机 Gemini CLI 拆题。',
        });
        return null;
      }

      const content =
        opts?.selectedChapterIds && opts.selectedChapterIds.length > 0
          ? buildParsedDocFromSelectedChapters(rawContent, opts.selectedChapterIds)
          : rawContent;

      setIsGeneratingCourse(true);
      try {
        const current = stateRef.current;
        const cleanTitle = stripFileExtension(file.name);
        const inferredCategory = inferCourseCategoryFromText(
          `${file.folderGroup} ${cleanTitle} ${content.extractedText.slice(0, 600)}`
        );

        const matchedCourse =
          current.courses.find(
            (c) =>
              file.folderGroup.includes(c.shortName) ||
              cleanTitle.includes(c.shortName)
          ) ||
          current.courses.find((c) => c.category === inferredCategory) ||
          current.courses.find((c) => c.id === selectedCourseId) ||
          current.courses[0];

        const courseId = matchedCourse?.id || 'course-custom';
        const courseNodes = current.nodes.filter((n) => n.courseId === courseId);
        const matchedNode =
          courseNodes.find((n) =>
            cleanTitle.includes(n.title.slice(0, 4))
          ) ||
          courseNodes[0] ||
          current.nodes[0];
        const nodeId = matchedNode?.id || 'node-vault';

        const genResult = await generateQuizFromDocumentText(
          content.extractedText,
          cleanTitle,
          courseId,
          nodeId,
          current.aiConfig
        );

        const session: QuizSession = {
          id: makeId('quiz-vault'),
          mode: 'after_class',
          title: `本地讲义随堂考 · ${cleanTitle}`,
          courseId,
          nodeIds: [nodeId],
          questions: genResult.questions,
          answers: {},
          passThreshold: current.supervision.passThreshold,
          startedAt: new Date().toISOString(),
          status: 'in_progress',
          triggerReason: `基于本地文件《${file.relativePath}》智能命制`,
          attribution: genResult.attribution,
        };

        if (stateRef.current.profileMode !== current.profileMode || !prepareQuizLaunch(session.title)) return null;
        setState((prev) => ({
          ...prev,
          questions: [...genResult.questions, ...prev.questions],
          activeQuiz: session,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, genResult.attribution),
          lastAiAttribution: genResult.attribution,
        }));

        setExamSubTab('after_class');
        setActiveRoute('exam');
        pushToast({
          kind: genResult.attribution.fallbackReason ? 'warning' : 'success',
          title: `已基于《${file.name}》生成 ${genResult.questions.length} 道随堂考题`,
          detail: genResult.attribution.isLiveExternal
            ? `由真实 ${genResult.attribution.model} 实时命制，已自动跳转测评中心。`
            : genResult.attribution.fallbackReason
              ? `外部 AI 调用失败，已降级内置离线引擎出题：${genResult.attribution.fallbackReason}`
              : '由内置 28 考研出题引擎生成，已自动跳转测评中心。',
        });

        return session;
      } finally {
        setIsGeneratingCourse(false);
      }
    },
    [prepareQuizLaunch, pushToast, readLocalVaultFileContent, selectedCourseId, setActiveRoute]
  );

  const syncNotesToLocalFolder = useCallback(async (): Promise<{
    ok: boolean;
    savedPath?: string;
    fileName?: string;
    message: string;
  }> => {
    const current = stateRef.current;
    const targetLabel = `${current.studentProfile.examCohort} · ${current.studentProfile.targetUniversity}${current.studentProfile.targetMajor}`;

    if (desktopBridge.isElectron() && current.localVaultPath) {
      const generated = exportNotesMarkdown(
        current.courses,
        current.nodes,
        current.formulas,
        {
          studentName: current.studentProfile.name,
          targetLabel,
          longSentences: current.longSentences,
          essayTemplates: current.essayTemplates,
          triggerDownload: false,
        }
      );

      const writeRes = await desktopBridge.writeLocalMarkdown(
        current.localVaultPath,
        '28考研笔记归档.md',
        generated.markdown
      );

      if (!writeRes.ok) {
        const msg = writeRes.message || '写入本地学习文件夹失败';
        pushToast({
          kind: 'danger',
          title: '同步笔记到本地文件夹失败',
          detail: msg,
        });
        return { ok: false, message: msg };
      }

      const syncedAt = new Date().toISOString();
      const scanRes = await desktopBridge
        .scanLocalFolder(current.localVaultPath)
        .catch(() => null);

      setState((prev) => ({
        ...prev,
        localVaultSyncedAt: syncedAt,
        localVaultFiles: scanRes?.ok ? scanRes.files : prev.localVaultFiles,
      }));

      const msg = `已直接写入 ${writeRes.savedPath || `${current.localVaultPath}/青禾同步笔记/28考研笔记归档.md`}（含 ${generated.nodeCount} 节点 · ${generated.formulaCount} 条公式）`;
      pushToast({
        kind: 'success',
        title: '笔记已同步至本地学习文件夹',
        detail: msg,
      });
      return {
        ok: true,
        savedPath: writeRes.savedPath,
        fileName: '28考研笔记归档.md',
        message: msg,
      };
    }

    // Browser mode fallback: trigger clean Markdown download
    const downloaded = exportNotesMarkdown(
      current.courses,
      current.nodes,
      current.formulas,
      {
        studentName: current.studentProfile.name,
        targetLabel,
        longSentences: current.longSentences,
        essayTemplates: current.essayTemplates,
        triggerDownload: true,
      }
    );
    const syncedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      localVaultSyncedAt: syncedAt,
    }));
    const msg = `浏览器模式已自动下载 ${downloaded.fileName}（含 ${downloaded.nodeCount} 节点 · ${downloaded.formulaCount} 条公式），可放入您的本地学习文件夹。`;
    pushToast({
      kind: 'success',
      title: '已导出 Markdown 笔记归档',
      detail: msg,
    });
    return {
      ok: true,
      fileName: downloaded.fileName,
      message: msg,
    };
  }, [pushToast]);

  const openLocalVaultInExplorer = useCallback(
    async (targetPath?: string): Promise<{ ok: boolean; message?: string }> => {
      const resolved = targetPath || stateRef.current.localVaultPath;
      if (!resolved) {
        return { ok: false, message: '尚未挂载本地学习文件夹' };
      }
      if (!desktopBridge.isElectron()) {
        const msg =
          '浏览器沙盒不支持直接唤起系统资源管理器，请使用 Windows / macOS 桌面客户端。';
        pushToast({
          kind: 'info',
          title: '仅桌面客户端支持打开本地目录',
          detail: msg,
        });
        return { ok: false, message: msg };
      }
      const res = await desktopBridge.openPathInExplorer(resolved);
      if (!res.ok) {
        pushToast({
          kind: 'warning',
          title: '打开文件夹失败',
          detail: res.message || '目标路径不存在或无访问权限。',
        });
      }
      return res;
    },
    [pushToast]
  );

  const rebuildLocalRagIndex = useCallback(async (): Promise<RagIndexStats> => {
    setIsIndexingRag(true);
    try {
      const current = stateRef.current;
      const sources: RagBuildSourceItem[] = [];
      let vaultDocsIndexed = 0;

      const textVaultFiles = (current.localVaultFiles || [])
        .filter((f) => !isImageVaultExt(f.ext))
        .slice(0, 60);

      for (const file of textVaultFiles) {
        try {
          const parsed = await readLocalVaultFileContent(file);
          if (
            parsed &&
            'extractedText' in parsed &&
            typeof parsed.extractedText === 'string' &&
            parsed.extractedText.trim().length > 0
          ) {
            sources.push({
              fileName: file.name,
              relativePath: file.relativePath || file.name,
              text: parsed.extractedText,
              updatedAt: file.modifiedAt || new Date().toISOString(),
            });
            vaultDocsIndexed += 1;
          }
        } catch {
          // Skip unreadable files during batch local RAG indexing
        }
      }

      const curriculumSources = buildCurriculumRagSources(
        current.courses,
        current.nodes
      );
      sources.push(...curriculumSources);

      const nextIndex = buildLocalRagIndex(sources);
      ragIndexRef.current = nextIndex;
      saveLocalRagIndex(nextIndex);
      const nextStats = getRagIndexStats(nextIndex);
      setRagStats(nextStats);

      pushToast({
        kind: 'success',
        title: '离线 RAG 讲义索引已更新',
        detail: `已收录 ${nextStats.totalFiles} 份文档（含 ${vaultDocsIndexed} 份本地讲义与课程笔记）· 共 ${nextStats.totalChunks} 个 BM25 切片。`,
      });
      return nextStats;
    } finally {
      setIsIndexingRag(false);
    }
  }, [pushToast, readLocalVaultFileContent]);

  const searchLocalRag = useCallback(
    (query: string, limit = 6): RagSearchHit[] => {
      return searchLocalRagIndex(ragIndexRef.current, query, limit);
    },
    []
  );

  const installArsenalPack = useCallback(
    async (
      packId: ArsenalPackId,
      options?: { listNumbers?: number[] }
    ): Promise<{
      addedQuestions: number;
      addedFlashcards: number;
      message: string;
    }> => {
      const loaded = await loadArsenalPack(packId, options);
      const current = stateRef.current;

      const markInstalled = (prevPacks?: string[]): string[] => {
        const set = new Set(Array.isArray(prevPacks) ? prevPacks : []);
        set.add(packId);
        return Array.from(set);
      };

      switch (loaded.packId) {
        case 'eng1_vocab_1200': {
          const newCards = hydrateArsenalFlashcards(
            loaded.flashcards,
            current.flashcards
          );
          setState((prev) => ({
            ...prev,
            flashcards:
              newCards.length > 0
                ? [...prev.flashcards, ...newCards]
                : prev.flashcards,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const listLabel =
            loaded.selectedLists.length === loaded.listCount
              ? '全部 30 个 List'
              : `${loaded.selectedLists.length} 个所选 List`;
          const message =
            newCards.length > 0
              ? `已按需装入 ${listLabel} 共新增 ${newCards.length} 张英语一核心词闪卡（已自动去重）。`
              : `${listLabel} 词汇均已在你的英语一词库中，无需重复装入。`;
          pushToast({
            kind: 'success',
            title: '英语一 1,200 词库装入完成',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: newCards.length,
            message,
          };
        }

        case 'eng1_readings_20': {
          const newQs = deduplicateArsenalQuestions(
            loaded.questions,
            current.questions
          );
          setState((prev) => ({
            ...prev,
            questions:
              newQs.length > 0 ? [...prev.questions, ...newQs] : prev.questions,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newQs.length > 0
              ? `已装入 ${loaded.passagesCount} 篇全新外刊精读（新增 ${newQs.length} 道精读题，现已扩充至 20 篇全套）。`
              : '英语一 14 篇扩展外刊题库均已在当前档案中。';
          pushToast({
            kind: 'success',
            title: '英语一 20 篇外刊精读已就绪',
            detail: message,
          });
          return {
            addedQuestions: newQs.length,
            addedFlashcards: 0,
            message,
          };
        }

        case 'math2_mother_120': {
          const newQs = deduplicateArsenalQuestions(
            loaded.questions,
            current.questions
          );
          setState((prev) => ({
            ...prev,
            questions:
              newQs.length > 0 ? [...prev.questions, ...newQs] : prev.questions,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newQs.length > 0
              ? `已装入 ${newQs.length} 道数学二一题多解母题（含考场巧解 / 稳妥通法 / 命题陷阱，现扩充至 125 题）。`
              : '数学二 45 道一题多解母题均已在当前题库中。';
          pushToast({
            kind: 'success',
            title: '数学二 125 道一题多解母题已就绪',
            detail: message,
          });
          return {
            addedQuestions: newQs.length,
            addedFlashcards: 0,
            message,
          };
        }

        case 'nju_bio_500_cards': {
          const newCards = hydrateArsenalFlashcards(
            loaded.flashcards,
            current.flashcards
          );
          setState((prev) => ({
            ...prev,
            flashcards:
              newCards.length > 0
                ? [...prev.flashcards, ...newCards]
                : prev.flashcards,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newCards.length > 0
              ? `已装入 ${newCards.length} 张南大生物学深度闪卡（覆盖生化 / 分子 / 细胞 / 组学，已无缝进入 FSRS 队列）。`
              : '南大生物 500 张深度闪卡均已在当前词库中。';
          pushToast({
            kind: 'success',
            title: '南大生物 500 深度闪卡已就绪',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: newCards.length,
            message,
          };
        }

        case 'nju_bio_exp_20': {
          setExtraExperimentalScenarios(loaded.scenarios);
          setState((prev) => ({
            ...prev,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message = `已解锁全部 ${6 + loaded.scenarios.length} 套南大生物学实验设计全案（新增 ${loaded.scenarios.length} 套压轴 5 步实验范式）。`;
          pushToast({
            kind: 'success',
            title: '南大生物 20 套实验设计全案已解锁',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: 0,
            message,
          };
        }

        case 'politics_traps_150': {
          const newQs = deduplicateArsenalQuestions(
            loaded.questions,
            current.questions
          );
          setState((prev) => ({
            ...prev,
            questions:
              newQs.length > 0 ? [...prev.questions, ...newQs] : prev.questions,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newQs.length > 0
              ? `已装入 ${newQs.length} 道考研政治易混多选陷阱题（马原/新思想/史纲/思修/时政全覆盖），并解锁 ${loaded.frameworks.length} 大分析题万能框架。`
              : `考研政治 150 道易混多选陷阱题均已在当前题库中，${loaded.frameworks.length} 大分析题万能框架可随时在军火库展开复制。`;
          pushToast({
            kind: 'success',
            title: '考研政治 150 易混多选与 5 大分析框架已就绪',
            detail: message,
          });
          return {
            addedQuestions: newQs.length,
            addedFlashcards: 0,
            message,
          };
        }
      }
    },
    [pushToast]
  );

  const installedArsenalPacks = useMemo(
    () => (Array.isArray(state.installedArsenalPacks) ? state.installedArsenalPacks : []),
    [state.installedArsenalPacks]
  );

  return useMemo(
    () => ({
      isScanningVault,
      isIndexingRag,
      ragStats,
      extraExperimentalScenarios,
      installedArsenalPacks,
      clearWebVaultFiles,
      clearExtraScenarios,
      selectAndMountLocalFolder,
      mountWebDirectoryFiles,
      rescanLocalFolder,
      disconnectLocalFolder,
      readLocalVaultFileContent,
      importLocalVaultFileAsCourse,
      startQuizFromLocalVaultFile,
      syncNotesToLocalFolder,
      openLocalVaultInExplorer,
      rebuildLocalRagIndex,
      searchLocalRag,
      installArsenalPack,
    }),
    [
      isScanningVault,
      isIndexingRag,
      ragStats,
      extraExperimentalScenarios,
      installedArsenalPacks,
      clearWebVaultFiles,
      clearExtraScenarios,
      selectAndMountLocalFolder,
      mountWebDirectoryFiles,
      rescanLocalFolder,
      disconnectLocalFolder,
      readLocalVaultFileContent,
      importLocalVaultFileAsCourse,
      startQuizFromLocalVaultFile,
      syncNotesToLocalFolder,
      openLocalVaultInExplorer,
      rebuildLocalRagIndex,
      searchLocalRag,
      installArsenalPack,
    ]
  );
}
