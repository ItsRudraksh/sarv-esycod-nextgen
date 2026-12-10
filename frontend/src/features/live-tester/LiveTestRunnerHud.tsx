import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Loader2,
  Pause,
  Play,
  SkipForward,
  Square,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { useLiveTestRunner } from './LiveTestRunnerContext';

export function LiveTestRunnerHud() {
  const {
    isOpen,
    isMinimized,
    isRunning,
    isPaused,
    activeScope,
    steps,
    spotlightLabel,
    isRecording,
    elapsedMs,
    setIsMinimized,
    closeHud,
    togglePause,
    stopRun,
    exportReport,
  } = useLiveTestRunner();

  if (!isOpen) return null;

  const passed = steps.filter((s) => s.status === 'passed').length;
  const failed = steps.filter((s) => s.status === 'failed').length;
  const skipped = steps.filter((s) => s.status === 'skipped').length;
  const completed = passed + failed + skipped;
  const total = steps.length || 1;
  const pct = Math.round((completed / total) * 100);
  const currentStep = steps.find((s) => s.status === 'running');

  const scopeTitle =
    activeScope === 'full'
      ? 'Full Suite (Phase 1 → 5)'
      : activeScope === 'phase1'
        ? 'Phase 1 Live Test'
        : activeScope === 'phase2'
          ? 'Phase 2 Live Test'
          : activeScope === 'phase3'
            ? 'Phase 3 Live Test'
            : activeScope === 'phase4'
              ? 'Phase 4 Live Test'
              : 'Phase 5 Live Test';

  return (
    <aside
      aria-label="Live Automated Test Runner"
      data-testid="live-test-hud"
      className="fixed right-2 bottom-2 z-50 w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-primary/30 bg-background/95 shadow-2xl backdrop-blur-md sm:right-4 sm:bottom-4"
    >
      {/* Top Status Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {isRunning ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          ) : failed > 0 ? (
            <XCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-foreground">{scopeTitle}</p>
            <p className="font-mono-tabular truncate text-[11px] text-muted-foreground">
              {passed} passed{failed > 0 ? ` • ${failed} failed` : ''}
              {skipped > 0 ? ` • ${skipped} skipped` : ''} • {(elapsedMs / 1000).toFixed(1)}s
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isRecording && (
            <Badge variant="destructive" className="gap-1 px-1.5 py-0.5 text-[10px]">
              <Video className="size-3" /> REC
            </Badge>
          )}
          {isRunning && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={togglePause}
                title={isPaused ? 'Resume' : 'Pause'}
                aria-label={isPaused ? 'Resume test run' : 'Pause test run'}
              >
                {isPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-destructive"
                onClick={stopRun}
                title="Stop run"
                aria-label="Stop test run"
              >
                <Square className="size-3.5" />
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={() => setIsMinimized(!isMinimized)}
            aria-label={isMinimized ? 'Expand test HUD' : 'Minimize test HUD'}
          >
            {isMinimized ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </Button>
          {!isRunning && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={closeHud}
              aria-label="Close test HUD"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Progress Strip */}
      <div className="h-1.5 w-full bg-surface-subtle">
        <div
          className={`h-full transition-[width] duration-300 ease-out ${
            failed > 0 ? 'bg-destructive' : 'bg-primary'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Active Action Banner */}
      {isRunning && (currentStep || spotlightLabel) && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-sarv-cyan-soft/50 px-3 py-1.5 text-[11px]">
          <span className="truncate font-medium text-foreground">
            {spotlightLabel ? `Inspecting: ${spotlightLabel}` : currentStep?.title}
          </span>
          <span className="font-mono-tabular shrink-0 text-primary">{currentStep?.route}</span>
        </div>
      )}

      {/* Step Feed */}
      {!isMinimized && (
        <>
          <div className="max-h-64 space-y-1.5 overflow-y-auto p-2.5">
            {steps.map((step) => (
              <div
                key={step.id}
                className={`rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                  step.status === 'running'
                    ? 'border-primary/50 bg-sarv-cyan-soft/40'
                    : step.status === 'failed'
                      ? 'border-destructive/40 bg-destructive-soft/50'
                      : 'border-border bg-surface/50'
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 shrink-0">
                    {step.status === 'running' ? (
                      <Loader2 className="size-3.5 animate-spin text-primary" />
                    ) : step.status === 'passed' ? (
                      <CheckCircle2 className="size-3.5 text-success" />
                    ) : step.status === 'failed' ? (
                      <XCircle className="size-3.5 text-destructive" />
                    ) : step.status === 'skipped' ? (
                      <SkipForward className="size-3.5 text-muted-foreground" />
                    ) : (
                      <Circle className="size-3.5 text-muted-foreground/50" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-foreground">
                        <span className="font-mono-tabular mr-1 text-[10px] text-primary">
                          P{step.phase}
                        </span>
                        {step.title}
                      </span>
                      {step.durationMs !== undefined && (
                        <span className="font-mono-tabular shrink-0 text-[10px] text-muted-foreground">
                          {step.durationMs}ms
                        </span>
                      )}
                    </div>
                    {step.detail && (
                      <p
                        className={`break-words text-[11px] leading-snug ${
                          step.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'
                        }`}
                      >
                        {step.detail}
                      </p>
                    )}
                    {step.apiSummary && (
                      <p className="font-mono-tabular truncate text-[10px] text-primary/90">
                        {step.apiSummary}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {!isRunning && steps.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-border bg-surface px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                {failed === 0 ? 'All live checks verified.' : `${failed} check(s) need attention.`}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 text-xs"
                onClick={exportReport}
              >
                <Download className="size-3" />
                JSON Report
              </Button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
