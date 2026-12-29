// Bug reports from testers (the pause menu's "Reportar un error"): only in the dev server and in alpha builds.
// A report is sent by email through EmailJS (a static site has no server of its own); the recipient is set in the
// EmailJS template, not here. Until EMAILJS below is filled in, the button opens the tester's mail app instead, to the
// address in NEXT_PUBLIC_REPORT_TO (text only: a mailto link cannot carry the screenshot). Setup: docs/bug-reports.md.

/** Which build this is: "dev" (`npm run dev`), "alpha" (`npm run build:alpha`) or "release" (`npm run build`). */
export const CHANNEL: "dev" | "alpha" | "release" =
  process.env.NODE_ENV === "development" ? "dev" : process.env.NEXT_PUBLIC_CHANNEL === "alpha" ? "alpha" : "release";
/** Version and commit, stamped by next.config.ts. */
export const BUILD = process.env.NEXT_PUBLIC_BUILD ?? "?";
export const REPORTS_ON = CHANNEL !== "release";

/** EmailJS ids (dashboard: Email Services, Email Templates, Account > Public Key). They are meant to be public. */
const EMAILJS = { serviceId: "service_1zsc24t", templateId: "template_3ulp8vm", publicKey: "T9idangkXr4P8ipoD" };
const EMAILJS_URL = "https://api.emailjs.com/api/v1.0/email/send";
/** The mailto fallback's address, from the environment (e.g. .env.local), never committed. */
const REPORT_TO = process.env.NEXT_PUBLIC_REPORT_TO ?? "";

/** EmailJS's free plan takes requests up to 50 KB: the screenshot gets most of it, the text the rest. */
export const SHOT_BYTES = 30_000;
const MESSAGE_CHARS = 4000;
const STATE_CHARS = 8000;
const MAILTO_CHARS = 1800; // longer links fail in some mail apps

/** How a report goes out: by EmailJS (with the screenshot), through the tester's mail app (text only), or not at all. */
export const reportRoute = (): "email" | "mail" | "none" =>
  EMAILJS.serviceId && EMAILJS.templateId && EMAILJS.publicKey ? "email" : REPORT_TO ? "mail" : "none";

// The last errors and warnings the page logged, for the report (installed once, in dev and alpha only).
const LOG_LINES = 15;
const log: string[] = [];
let logging = false;
export function installErrorLog() {
  if (!REPORTS_ON || logging || typeof window === "undefined") return;
  logging = true;
  const push = (kind: string, text: string) => {
    log.push(`${new Date().toISOString().slice(11, 19)} ${kind}: ${text.slice(0, 300)}`);
    if (log.length > LOG_LINES) log.shift();
  };
  window.addEventListener("error", (e) => push("error", `${e.message} (${e.filename?.split("/").pop()}:${e.lineno})`));
  window.addEventListener("unhandledrejection", (e) => push("rejection", String(e.reason)));
  for (const kind of ["error", "warn"] as const) {
    const original = console[kind].bind(console);
    console[kind] = (...args: unknown[]) => {
      push(kind, args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : safeJson(a))).join(" "));
      original(...args);
    };
  }
}
const safeJson = (v: unknown) => {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
};

export interface Report {
  message: string;
  contact: string;
  state: Record<string, unknown>;
  screenshot: string | null;
}

/** Everything the report says besides the tester's words, as readable lines: build, browser, the game's state and the
 *  recent errors. */
function details(state: Record<string, unknown>) {
  const all: Record<string, unknown> = {
    build: `${CHANNEL} ${BUILD}`,
    time: new Date().toISOString(),
    url: window.location.href,
    userAgent: navigator.userAgent,
    screen: `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}`,
    ...state,
  };
  const lines = Object.entries(all).map(([k, v]) => `${k}: ${typeof v === "string" ? v : safeJson(v)}`);
  return ["— Estado del juego —", ...lines, "", "— Últimos errores y avisos —", ...(log.length ? log : ["(ninguno)"])].join("\n").slice(0, STATE_CHARS);
}

/** Sends the report: "sent" by EmailJS, "mail" if it opened the tester's mail app instead, "failed" if it could not. */
export async function sendReport(report: Report): Promise<"sent" | "mail" | "failed"> {
  const message = report.message.trim().slice(0, MESSAGE_CHARS);
  const contact = report.contact.trim().slice(0, 200);
  const state = details(report.state);
  const route = reportRoute();
  if (route === "none") return "failed";
  if (route === "mail") {
    const subject = `[Mallnesia ${CHANNEL} ${BUILD}] ${message.split("\n")[0].slice(0, 60)}`;
    const body = `${message}\n\n${contact ? `De: ${contact}\n\n` : ""}${state}`.slice(0, MAILTO_CHARS);
    window.location.href = `mailto:${REPORT_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    return "mail";
  }
  // `message` carries everything as text, so even EmailJS's default template (which shows only {{message}}) gets the
  // name and the state; `name`, `email` and `title` fill that template's other fields. The rest are for a custom one.
  const from = contact || "(anónimo)";
  const full = `${message}\n\nDe: ${from}\n\n${state}`;
  const send = (screenshot: string) =>
    fetch(EMAILJS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS.serviceId,
        template_id: EMAILJS.templateId,
        user_id: EMAILJS.publicKey,
        template_params: {
          message: full,
          comment: message,
          name: `Mallnesia ${CHANNEL} · ${from}`,
          email: contact.includes("@") ? contact : "",
          title: `Reporte de error (${CHANNEL} ${BUILD})`,
          contact: from,
          channel: CHANNEL,
          build: BUILD,
          state,
          screenshot,
        },
      }),
    }).then(
      (r) => r.ok,
      () => false,
    );
  if (await send(report.screenshot ?? "")) return "sent";
  // Too big, most likely: try once more without the picture.
  if (report.screenshot && (await send(""))) return "sent";
  return "failed";
}
