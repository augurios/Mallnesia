"use client";

import { useEffect, useRef, useState } from "react";
import { createRuntime, type ElevatorPanel, type PlayerStatus, type Runtime } from "@/engine/runtime";
import type { CarButton } from "@/engine/elevators-geom";
import TouchControls from "./TouchControls";
import BugReport from "./BugReport";
import { installErrorLog, REPORTS_ON } from "./bug-report";
import { QUALITY_LEVELS, type QualityLevel } from "@/engine/quality";
import { SENSITIVITY_MAX, SENSITIVITY_MIN, SENSITIVITY_STEP, type ViewSettings } from "@/engine/view";
import { es } from "@/strings/es-CR";

export default function GameCanvas() {
  const rootRef = useRef<HTMLDivElement>(null);
  const hudOff = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("hud") === "off"; // debug: ?hud=off hides the overlays (screenshots)
  const runtimeRef = useRef<Runtime | null>(null);
  const [locked, setLocked] = useState(false);
  const [started, setStarted] = useState(false);
  const [quality, setQuality] = useState<QualityLevel>("high");
  const [view, setView] = useState<ViewSettings>({ sensitivity: 1, motion: true });
  const [status, setStatus] = useState<PlayerStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [touchRuntime, setTouchRuntime] = useState<Runtime | null>(null); // the runtime, for the touch controls (a ref cannot be read while rendering)
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const [tip, setTip] = useState<"move" | "flashlight" | null>(null);
  const [ended, setEnded] = useState<"guard" | "main" | null>(null);
  const [note, setNote] = useState<{ title: string; body: string[] } | null>(null);
  const [elevPanel, setElevPanel] = useState<ElevatorPanel | null>(null);
  const [monitor, setMonitor] = useState<{ label: string; index: number; total: number; glitch: number; clock: string } | null>(null);
  // Loading (the runtime reports it). ?loading=<0 to 1> holds the screen at that progress, for screenshots and design.
  const hold = typeof window !== "undefined" ? parseFloat(new URLSearchParams(window.location.search).get("loading") ?? "") : NaN;
  const [load, setLoad] = useState<{ progress: number; ready: boolean; error: boolean }>({ progress: 0, ready: false, error: false });
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [savedTimes, setSavedTimes] = useState<{ manual: number | null; checkpoint: number | null }>({ manual: null, checkpoint: null });
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reporting, setReporting] = useState<Runtime | null>(null); // the pause menu's bug report form is open (dev and alpha)

  useEffect(() => {
    installErrorLog(); // dev and alpha: keeps the last errors for a bug report
    const root = rootRef.current;
    if (!root) return;
    const runtime = createRuntime(root, {
      onLockChange: (isLocked) => {
        setLocked(isLocked);
        if (isLocked) {
          setStarted(true);
          setReporting(null);
        }
      },
      onStatus: setStatus,
      onSubtitle: setSubtitle,
      onTip: setTip,
      onNote: setNote,
      onEnding: setEnded,
      onMonitor: setMonitor,
      onElevatorPanel: setElevPanel,
      onLoad: setLoad,
      onQualityChange: (level) => {
        setQuality(level);
        setNotice(`${es.qualityLowered} ${es.qualityLevels[level]}`);
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => setNotice(null), 3500);
      },
      onNotice: (key) => {
        setNotice(es[key]);
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => setNotice(null), key === "keyTaken" ? 3600 : 1800);
      },
    });
    runtimeRef.current = runtime;
    setIsTouch(runtime.isTouch);
    if (runtime.isTouch) setTouchRuntime(runtime);
    setQuality(runtime.getQuality());
    setView(runtime.getView());
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      runtime.dispose();
      runtimeRef.current = null;
    };
  }, []);

  // Debug: ?autoplay=1 starts playing by itself once everything is loaded (touch only: a desktop browser needs a click for the pointer lock).
  const autoplay = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("autoplay") === "1";
  useEffect(() => {
    if (autoplay && load.ready && isTouch) runtimeRef.current?.requestLock();
  }, [autoplay, load.ready, isTouch]);

  // The pause menu reads the saved times each time it opens (a checkpoint may have been written while playing).
  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!locked && runtime) setSavedTimes({ manual: runtime.savedAt("manual"), checkpoint: runtime.savedAt("checkpoint") });
  }, [locked]);

  const refreshTimes = (runtime: Runtime) => setSavedTimes({ manual: runtime.savedAt("manual"), checkpoint: runtime.savedAt("checkpoint") });
  const saveGame = () => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const result = runtime.save();
    setSaveMsg(result === "saved" ? es.saved : result === "unsaved" ? es.savedSession : es.saveBlocked);
    refreshTimes(runtime);
  };
  const loadGame = (slot: "manual" | "checkpoint") => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    setSaveMsg(runtime.load(slot) ? es.loaded : es.noSave);
  };
  const when = (t: number | null) => (t ? new Date(t).toLocaleString("es-CR", { dateStyle: "short", timeStyle: "short" }) : null);

  const changeView = (next: ViewSettings) => {
    runtimeRef.current?.setView(next);
    setView(runtimeRef.current?.getView() ?? next);
  };

  return (
    <div className="game-root" ref={rootRef} data-hud={hudOff ? "off" : undefined}>
      {status && (
        <div className="game-status">
          {es.floor} {status.floor} · {status.x.toFixed(1)}, {status.y.toFixed(1)}
        </div>
      )}
      {status && (
        <div className="game-vitals">
          <label className={status.sanity < 0.3 ? "critical" : undefined}>
            {es.sanity}
            <meter min={0} max={100} low={30} optimum={100} value={Math.round(status.sanity * 100)} />
            <span>{Math.ceil(status.sanity * 100)}%</span>
          </label>
          <label className={status.exhausted ? "critical" : undefined}>
            {es.stamina}
            <meter min={0} max={100} low={30} optimum={100} value={Math.round(status.stamina * 100)} />
          </label>
          <label className={status.flashlightOn ? "lit" : undefined}>
            {es.flashlight}
            <meter min={0} max={100} low={15} optimum={100} value={Math.round(status.charge * 100)} />
          </label>
        </div>
      )}
      {locked && tip && <div className={isTouch ? "game-tip game-tip-touch" : "game-tip"}>{(isTouch ? es.touch.tips : es.tips)[tip]}</div>}
      {locked && monitor && (
        <div className="game-monitor" style={{ ["--glitch" as string]: monitor.glitch }} aria-label={monitor.label}>
          <div className="game-monitor-top">
            <span>
              <i className="game-monitor-rec" /> {monitor.label}
            </span>
            <span>{monitor.clock}</span>
          </div>
          <div className="game-monitor-bottom">
            {monitor.index + 1} / {monitor.total} · {isTouch ? es.touch.monitorHelp : es.monitorHelp}
          </div>
        </div>
      )}
      {locked && elevPanel && (
        // The car's button panel (E inside a car): click or tap a button; a click outside it closes it.
        <div className="game-elevator" onClick={() => runtimeRef.current?.closeElevatorPanel()}>
          <div className="game-elevator-plate" role="dialog" aria-label={es.elevatorPanel.title} onClick={(e) => e.stopPropagation()}>
            <div className="game-elevator-display" aria-live="polite">
              {elevPanel.display}
            </div>
            <div className="game-elevator-floors">
              {(["4", "3", "2", "1", "S"] as CarButton[]).map((id) => (
                <PanelButton key={id} id={id} lit={elevPanel.lit === id} onPress={(b) => runtimeRef.current?.pressElevator(b)} />
              ))}
            </div>
            <div className="game-elevator-doors">
              <PanelButton id="open" lit={false} onPress={(b) => runtimeRef.current?.pressElevator(b)} />
              <PanelButton id="close" lit={false} onPress={(b) => runtimeRef.current?.pressElevator(b)} />
            </div>
            <PanelButton id="alarm" lit={false} onPress={(b) => runtimeRef.current?.pressElevator(b)} />
            <p className="game-elevator-help">{isTouch ? es.elevatorPanel.helpTouch : es.elevatorPanel.help}</p>
          </div>
        </div>
      )}
      {locked && isTouch && touchRuntime && <TouchControls runtime={touchRuntime} monitoring={monitor !== null} canInteract={status?.prompt != null} />}
      {isTouch && <div className="touch-portrait">{es.portrait}</div>}
      {locked && note && (
        <div className="game-note" role="dialog" aria-label={note.title}>
          <h2>{note.title}</h2>
          {note.body.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
      {locked && subtitle && <div className="game-subtitle">{subtitle}</div>}
      {locked && status?.prompt && <div className="game-prompt">{notice ?? (isTouch ? es.touch.prompts : es.prompts)[status.prompt]}</div>}
      {locked && !status?.prompt && notice && <div className="game-prompt">{notice}</div>}
      {ended && (
        <div className="game-ending" role="dialog" aria-label={es.endings[ended].title}>
          <div>
            <h1>{es.endings[ended].title}</h1>
            <p>{es.endings[ended].text}</p>
            <button onClick={() => window.location.reload()}>{es.restart}</button>
          </div>
        </div>
      )}
      {(!load.ready || Number.isFinite(hold)) && (
        <div className="game-loading" role="status" aria-live="polite">
          <div>
            {load.error ? (
              <>
                <p>{es.loadError}</p>
                <button onClick={() => window.location.reload()}>{es.reload}</button>
              </>
            ) : (
              <>
                <p>{es.loading}</p>
                <div className="game-loading-bar" aria-hidden="true">
                  <div className="game-loading-fill" style={{ width: `${Math.round((Number.isFinite(hold) ? hold : load.progress) * 100)}%` }} />
                </div>
                <p className="game-loading-percent">{Math.round((Number.isFinite(hold) ? hold : load.progress) * 100)}%</p>
              </>
            )}
          </div>
        </div>
      )}
      {!locked && load.ready && !ended && (
        <div className="game-hint" onClick={() => !reporting && runtimeRef.current?.requestLock()}>
          {reporting ? (
            <BugReport runtime={reporting} onClose={() => setReporting(null)} />
          ) : (
            <div>
              <h1>{started ? es.paused : isTouch ? es.tapToPlay : es.clickToPlay}</h1>
              <p>{started ? es.resume : isTouch ? es.touchControls : es.controls}</p>
              {!started && !isTouch && <p>{es.debugFloors}</p>}
              {!started && !isTouch && <p>{es.debugDoors}</p>}
              {!started && !isTouch && <p>{es.debugSanity}</p>}
              {!started && !isTouch && <p>{es.debugShadow}</p>}
              {!started && !isTouch && <p>{es.debugFaint}</p>}
              {!started && !isTouch && <p>{es.debugGarage}</p>}
              {!started && !isTouch && <p>{es.debugGuard}</p>}
              <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                {started && <button onClick={saveGame}>{es.saveGame}</button>}
                <button disabled={savedTimes.manual === null} onClick={() => loadGame("manual")}>
                  {es.loadGame}
                </button>
                {savedTimes.manual !== null && (
                  <span>
                    {es.savedAt} {when(savedTimes.manual)}
                  </span>
                )}
              </div>
              {savedTimes.checkpoint !== null && (
                <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => loadGame("checkpoint")}>{es.loadCheckpoint}</button>
                  <span>{when(savedTimes.checkpoint)}</span>
                </div>
              )}
              {saveMsg && (
                <p role="status" onClick={(e) => e.stopPropagation()}>
                  {saveMsg}
                </p>
              )}
              <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                <span>{es.quality}</span>
                {QUALITY_LEVELS.map((level) => (
                  <button
                    key={level}
                    className={level === quality ? "on" : undefined}
                    onClick={() => {
                      runtimeRef.current?.setQuality(level);
                      setQuality(level);
                    }}
                  >
                    {es.qualityLevels[level]}
                  </button>
                ))}
              </div>
              <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                <label htmlFor="game-sensitivity">{es.sensitivity}</label>
                <input
                  id="game-sensitivity"
                  type="range"
                  min={SENSITIVITY_MIN}
                  max={SENSITIVITY_MAX}
                  step={SENSITIVITY_STEP}
                  value={view.sensitivity}
                  onChange={(e) => changeView({ ...view, sensitivity: parseFloat(e.target.value) })}
                />
                <span className="game-value">{view.sensitivity.toFixed(1)}</span>
              </div>
              <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                <span>{es.cameraMotion}</span>
                {[true, false].map((motion) => (
                  <button key={String(motion)} className={view.motion === motion ? "on" : undefined} onClick={() => changeView({ ...view, motion })}>
                    {motion ? es.on : es.off}
                  </button>
                ))}
              </div>
              {REPORTS_ON && started && (
                <div className="game-quality" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => setReporting(runtimeRef.current)}>{es.bugReport.open}</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A button of the elevator panel: the floor's number, or the door and alarm signs, lit while it is the car's call. */
const PANEL_GLYPH: Record<CarButton, string> = { "1": "1", "2": "2", "3": "3", "4": "4", S: "S", open: "◀ ▶", close: "▶ ◀", alarm: "🔔\uFE0E" };
function PanelButton({ id, lit, onPress }: { id: CarButton; lit: boolean; onPress: (id: CarButton) => void }) {
  return (
    <button type="button" className={`game-elevator-btn game-elevator-${id === "alarm" ? "alarm" : id === "open" || id === "close" ? "door" : "floor"}${lit ? " lit" : ""}`} aria-label={es.elevatorPanel.buttons[id]} onClick={() => onPress(id)}>
      {PANEL_GLYPH[id]}
    </button>
  );
}
