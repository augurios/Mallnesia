"use client";

import { useState } from "react";
import { reportRoute, sendReport, SHOT_BYTES } from "./bug-report";
import type { Runtime } from "@/engine/runtime";
import { es } from "@/strings/es-CR";

/** The pause menu's bug report form (dev and alpha builds). The screenshot and state are taken when it opens, so they
 *  show the moment the tester paused, not the form. */
export default function BugReport({ runtime, onClose }: { runtime: Runtime; onClose: () => void }) {
  const [captured] = useState(() => runtime.report(SHOT_BYTES));
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [withShot, setWithShot] = useState(captured.screenshot !== null);
  const [phase, setPhase] = useState<"editing" | "sending" | "sent" | "mail" | "failed">("editing");
  const route = reportRoute();
  const t = es.bugReport;

  const submit = async () => {
    if (!message.trim() || phase === "sending") return;
    setPhase("sending");
    setPhase(await sendReport({ message, contact, state: captured.state, screenshot: withShot ? captured.screenshot : null }));
  };

  return (
    // Clicks and keys stay in the form: a click on the pause screen resumes, and the game's keys must not see typing.
    <div className="game-report" role="dialog" aria-label={t.title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onKeyUp={(e) => e.stopPropagation()}>
      <h2>{t.title}</h2>
      {phase === "sent" || phase === "mail" ? (
        <>
          <p role="status">{phase === "sent" ? t.sent : t.mailOpened}</p>
          <button onClick={onClose}>{t.close}</button>
        </>
      ) : route === "none" ? (
        <>
          <p>{t.notSetUp}</p>
          <button onClick={onClose}>{t.close}</button>
        </>
      ) : (
        <>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.placeholder} rows={5} maxLength={4000} autoFocus disabled={phase === "sending"} />
          <input type="text" value={contact} onChange={(e) => setContact(e.target.value)} placeholder={t.contact} maxLength={200} disabled={phase === "sending"} />
          {route === "email" && captured.screenshot && (
            <label className="game-report-shot">
              <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} disabled={phase === "sending"} />
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the spot */}
              <img src={captured.screenshot} alt={t.screenshot} />
              <span>{t.screenshot}</span>
            </label>
          )}
          {route === "mail" && captured.screenshot && (
            // A mailto link cannot carry the picture: the tester saves it and attaches it in the mail app.
            <div className="game-report-shot">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the spot */}
              <img src={captured.screenshot} alt={t.screenshot} />
              <a href={captured.screenshot} download="mallnesia-error.jpg">
                {t.download}
              </a>
            </div>
          )}
          <p className="game-report-note">{route === "email" ? t.includes : t.includesMail}</p>
          {phase === "failed" && <p role="alert">{t.failed}</p>}
          <div className="game-report-buttons">
            <button onClick={onClose} disabled={phase === "sending"}>
              {t.cancel}
            </button>
            <button className="on" onClick={submit} disabled={!message.trim() || phase === "sending"}>
              {phase === "sending" ? t.sending : t.send}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
