import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from '@tanstack/react-router';
import { toast } from 'sonner';
import { useCurrentUser } from '../auth/authQueries';
import {
  buildPhaseSteps,
  type LiveTestStepDefinition,
  type PhaseNumber,
} from './phaseSuites';

export type StepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

export interface LiveTestStepState {
  id: string;
  phase: PhaseNumber;
  title: string;
  route: string;
  status: StepStatus;
  detail?: string;
  apiSummary?: string;
  durationMs?: number;
}

export interface PhaseScorecard {
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  ranAt: string;
}

export type TestScope = 'phase1' | 'phase2' | 'phase3' | 'phase4' | 'full';

interface LiveTestRunnerContextValue {
  isOpen: boolean;
  isMinimized: boolean;
  isRunning: boolean;
  isPaused: boolean;
  activeScope: TestScope | null;
  steps: LiveTestStepState[];
  spotlightLabel: string | null;
  recordEnabled: boolean;
  isRecording: boolean;
  elapsedMs: number;
  phaseScores: Partial<Record<PhaseNumber, PhaseScorecard>>;
  setRecordEnabled: (enabled: boolean) => void;
  setIsMinimized: (minimized: boolean) => void;
  closeHud: () => void;
  runPhase: (phase: PhaseNumber) => Promise<void>;
  runFullSuite: () => Promise<void>;
  togglePause: () => void;
  stopRun: () => void;
  exportReport: () => void;
}

const LiveTestRunnerContext = createContext<LiveTestRunnerContextValue | null>(null);

export function LiveTestRunnerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: currentUser } = useCurrentUser();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeScope, setActiveScope] = useState<TestScope | null>(null);
  const [steps, setSteps] = useState<LiveTestStepState[]>([]);
  const [spotlightLabel, setSpotlightLabel] = useState<string | null>(null);
  const [recordEnabled, setRecordEnabled] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [phaseScores, setPhaseScores] = useState<Partial<Record<PhaseNumber, PhaseScorecard>>>({});

  const stopRef = useRef(false);
  const pauseRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopScreenRecording = useCallback((scopeLabel: string) => {
    const rec = recorderRef.current;
    const stream = streamRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `esycod-live-test-${scopeLabel}-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          toast.success('Live test screen recording (.webm) downloaded.');
        }
        chunksRef.current = [];
        stream?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setIsRecording(false);
      };
      rec.stop();
    } else if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setIsRecording(false);
    }
  }, []);

  const startScreenRecording = useCallback(async () => {
    if (!navigator.mediaDevices || !('getDisplayMedia' in navigator.mediaDevices)) {
      toast.info('Tab recording is not supported in this browser; running live test without video.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser' } as MediaTrackConstraints,
        audio: false,
        preferCurrentTab: true,
      } as DisplayMediaStreamOptions);
      streamRef.current = displayStream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(displayStream, { mimeType });
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.start(500);
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      toast.info('Screen recording cancelled — continuing live test without video.');
      setIsRecording(false);
    }
  }, []);

  const waitWithPause = useCallback(async (ms: number) => {
    const stepMs = 50;
    let waited = 0;
    while (waited < ms) {
      if (stopRef.current) return;
      while (pauseRef.current && !stopRef.current) {
        await new Promise((r) => setTimeout(r, 100));
      }
      await new Promise((r) => setTimeout(r, stepMs));
      waited += stepMs;
    }
  }, []);

  const highlightElement = useCallback(
    async (selector: string, label?: string) => {
      const el = document.querySelector(selector);
      if (!el || !(el instanceof HTMLElement)) return;
      setSpotlightLabel(label ?? null);
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('e2e-spotlight');
      await waitWithPause(650);
      el.classList.remove('e2e-spotlight');
      setSpotlightLabel(null);
    },
    [waitWithPause],
  );

  const executeSteps = useCallback(
    async (scope: TestScope, definitions: LiveTestStepDefinition[]) => {
      if (isRunning) return;
      stopRef.current = false;
      pauseRef.current = false;
      setIsPaused(false);
      setIsOpen(true);
      setIsMinimized(false);
      setActiveScope(scope);
      setIsRunning(true);
      setElapsedMs(0);

      const initial: LiveTestStepState[] = definitions.map((d) => ({
        id: d.id,
        phase: d.phase,
        title: d.title,
        route: d.route,
        status: 'pending',
      }));
      setSteps(initial);

      if (recordEnabled) {
        await startScreenRecording();
      }

      const runStart = performance.now();
      const timer = window.setInterval(() => {
        setElapsedMs(Math.round(performance.now() - runStart));
      }, 200);

      const shared = new Map<string, unknown>();
      const working = [...initial];

      try {
        for (let i = 0; i < definitions.length; i++) {
          if (stopRef.current) break;
          while (pauseRef.current && !stopRef.current) {
            await new Promise((r) => setTimeout(r, 100));
          }
          if (stopRef.current) break;

          const def = definitions[i];
          working[i] = { ...working[i], status: 'running' };
          setSteps([...working]);

          const stepStart = performance.now();
          try {
            const res = await def.run({
              navigate: async (to: string) => {
                await router.navigate({ to: to as never });
              },
              wait: waitWithPause,
              highlight: highlightElement,
              assertNoOverflow: () => {
                const overflow =
                  document.documentElement.scrollWidth > window.innerWidth + 1;
                if (overflow) {
                  throw new Error(
                    `Horizontal overflow detected (${document.documentElement.scrollWidth}px > ${window.innerWidth}px).`,
                  );
                }
              },
              setShared: (k, v) => shared.set(k, v),
              getShared: <T,>(k: string) => shared.get(k) as T | undefined,
              currentUser: currentUser ?? null,
            });
            working[i] = {
              ...working[i],
              status: res.skipped ? 'skipped' : 'passed',
              detail: res.detail,
              apiSummary: res.apiSummary,
              durationMs: Math.round(performance.now() - stepStart),
            };
          } catch (err) {
            working[i] = {
              ...working[i],
              status: 'failed',
              detail: err instanceof Error ? err.message : String(err),
              durationMs: Math.round(performance.now() - stepStart),
            };
          }
          setSteps([...working]);
          await waitWithPause(250);
        }

        // Return smoothly to Dashboard so the user sees the updated scorecards
        if (!stopRef.current) {
          await router.navigate({ to: '/' });
        }
      } finally {
        window.clearInterval(timer);
        setElapsedMs(Math.round(performance.now() - runStart));
        setIsRunning(false);
        setIsPaused(false);
        setSpotlightLabel(null);

        // Compute per-phase scorecards for phases covered in this run
        const coveredPhases = Array.from(new Set(working.map((s) => s.phase)));
        setPhaseScores((prev) => {
          const next = { ...prev };
          for (const ph of coveredPhases) {
            const phSteps = working.filter((s) => s.phase === ph);
            next[ph] = {
              passed: phSteps.filter((s) => s.status === 'passed').length,
              failed: phSteps.filter((s) => s.status === 'failed').length,
              skipped: phSteps.filter((s) => s.status === 'skipped').length,
              total: phSteps.length,
              ranAt: new Date().toLocaleTimeString(),
            };
          }
          return next;
        });

        const failedCount = working.filter((s) => s.status === 'failed').length;
        const passedCount = working.filter((s) => s.status === 'passed').length;
        if (stopRef.current) {
          toast.info(`Live test stopped (${passedCount}/${working.length} passed).`);
        } else if (failedCount === 0) {
          toast.success(`Live E2E passed: ${passedCount}/${working.length} checks green!`);
        } else {
          toast.error(`Live E2E finished with ${failedCount} failure(s). Inspect the runner HUD.`);
        }

        stopScreenRecording(scope);
      }
    },
    [
      currentUser,
      highlightElement,
      isRunning,
      recordEnabled,
      router,
      startScreenRecording,
      stopScreenRecording,
      waitWithPause,
    ],
  );

  const runPhase = useCallback(
    async (phase: PhaseNumber) => {
      const scope: TestScope = `phase${phase}`;
      await executeSteps(scope, buildPhaseSteps(phase));
    },
    [executeSteps],
  );

  const runFullSuite = useCallback(async () => {
    const allSteps = [
      ...buildPhaseSteps(1),
      ...buildPhaseSteps(2),
      ...buildPhaseSteps(3),
      ...buildPhaseSteps(4),
    ];
    await executeSteps('full', allSteps);
  }, [executeSteps]);

  const togglePause = useCallback(() => {
    pauseRef.current = !pauseRef.current;
    setIsPaused(pauseRef.current);
  }, []);

  const stopRun = useCallback(() => {
    stopRef.current = true;
    pauseRef.current = false;
    setIsPaused(false);
  }, []);

  const closeHud = useCallback(() => {
    if (isRunning) return;
    setIsOpen(false);
  }, [isRunning]);

  const exportReport = useCallback(() => {
    const payload = {
      scope: activeScope,
      generatedAt: new Date().toISOString(),
      elapsedMs,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      summary: {
        passed: steps.filter((s) => s.status === 'passed').length,
        failed: steps.filter((s) => s.status === 'failed').length,
        skipped: steps.filter((s) => s.status === 'skipped').length,
        total: steps.length,
      },
      steps,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `esycod-live-test-report-${activeScope ?? 'run'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [activeScope, elapsedMs, steps]);

  const value = useMemo<LiveTestRunnerContextValue>(
    () => ({
      isOpen,
      isMinimized,
      isRunning,
      isPaused,
      activeScope,
      steps,
      spotlightLabel,
      recordEnabled,
      isRecording,
      elapsedMs,
      phaseScores,
      setRecordEnabled,
      setIsMinimized,
      closeHud,
      runPhase,
      runFullSuite,
      togglePause,
      stopRun,
      exportReport,
    }),
    [
      activeScope,
      closeHud,
      elapsedMs,
      exportReport,
      isMinimized,
      isOpen,
      isPaused,
      isRecording,
      isRunning,
      phaseScores,
      recordEnabled,
      runFullSuite,
      runPhase,
      spotlightLabel,
      steps,
      stopRun,
      togglePause,
    ],
  );

  return (
    <LiveTestRunnerContext.Provider value={value}>
      {children}
    </LiveTestRunnerContext.Provider>
  );
}

export function useLiveTestRunner() {
  const ctx = useContext(LiveTestRunnerContext);
  if (!ctx) {
    throw new Error('useLiveTestRunner must be used inside LiveTestRunnerProvider');
  }
  return ctx;
}
