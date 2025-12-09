const LOG_TEXT_ENDPOINT = "http://localhost:3001/log/text";
const LOG_JSON_ENDPOINT = "http://localhost:3001/log/json";

export type ExternalLogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  // format simple sans séparateur chelou, lisible dans le watcher
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function surroundBlock(content: string): string {
  const bar = "________________ LOG ________________";
  return `${bar}\n${content}\n${"_".repeat(bar.length)}`;
}

function buildHumanReadableBlock(
  timestamp: string,
  context: string,
  level: ExternalLogLevel,
  message: string
): string {
  const lines = [
    `Timestamp : ${timestamp}`,
    `Context   : ${context}`,
    `Level     : ${level}`,
    `Message   : ${message}`,
  ];

  return surroundBlock(lines.join("\n"));
}

function buildJsonPayload(
  timestamp: string,
  context: string,
  level: ExternalLogLevel,
  message: string
): string {
  const json = {
    timestamp,
    context,
    level,
    message,
  };
  return JSON.stringify(json);
}

function sendText(payload: string) {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([payload], { type: "text/plain" });
      const sent = navigator.sendBeacon(LOG_TEXT_ENDPOINT, blob);
      if (sent) {
        return;
      }
    }
  } catch {
    // ignore, on fallback sur fetch
  }

  try {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
      },
      body: payload,
    };
    if (typeof window !== "undefined") {
      init.keepalive = true;
    }
    void fetch(LOG_TEXT_ENDPOINT, init).catch(() => {
      // on se fout des erreurs de log
    });
  } catch {
    // vraiment rien à faire si ça plante
  }
}

function sendJson(payload: string) {
  try {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: payload,
    };
    if (typeof window !== "undefined") {
      init.keepalive = true;
    }
    void fetch(LOG_JSON_ENDPOINT, init).catch(() => {
      // idem, on ignore les erreurs
    });
  } catch {
    // idem
  }
}

export function logToExternal(
  context: string,
  level: ExternalLogLevel,
  message: string
): void {
  if (!message || typeof message !== "string") {
    return;
  }

  const timestamp = formatTimestamp(new Date());
  const normalizedContext =
    context && context.trim().length > 0 ? context.trim().toUpperCase() : "APP";
  const normalizedLevel = level.toUpperCase() as ExternalLogLevel;

  const humanBlock = buildHumanReadableBlock(
    timestamp,
    normalizedContext,
    normalizedLevel,
    message
  );
  const jsonPayload = buildJsonPayload(
    timestamp,
    normalizedContext,
    normalizedLevel,
    message
  );

  // fire-and-forget : bloc lisible + JSON
  sendText(humanBlock);
  sendJson(jsonPayload);
}
