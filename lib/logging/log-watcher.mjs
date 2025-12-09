import http from "http";

const PORT = 3001;

const COLORS = {
  RESET: "\x1b[0m",
  DIM: "\x1b[2m",
  DEBUG: "\x1b[36m", // cyan
  INFO: "\x1b[32m",  // vert
  WARN: "\x1b[33m",  // jaune
  ERROR: "\x1b[31m", // rouge
};

function pickColor(level) {
  switch ((level || "").toUpperCase()) {
    case "DEBUG":
      return COLORS.DEBUG;
    case "INFO":
      return COLORS.INFO;
    case "WARN":
      return COLORS.WARN;
    case "ERROR":
      return COLORS.ERROR;
    default:
      return COLORS.DIM;
  }
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (req.method === "POST" && req.url === "/log/text") {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk.toString();
    });

    req.on("end", () => {
      const levelMatch = body.match(/Level\s*:\s*(DEBUG|INFO|WARN|ERROR)/i);
      const level = levelMatch ? levelMatch[1].toUpperCase() : "DEBUG";
      const color = pickColor(level);

      // On colore tout le bloc lisible
      console.log(`${color}${body.trim()}${COLORS.RESET}`);

      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
      });
      res.end();
    });

    return;
  }

  if (req.method === "POST" && req.url === "/log/json") {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk.toString();
    });

    req.on("end", () => {
      try {
        const parsed = JSON.parse(body);
        const ts = parsed.timestamp || "unknown";
        const ctx = parsed.context || "APP";
        const lvl = (parsed.level || "DEBUG").toUpperCase();
        const msg = parsed.message || "";

        const color = pickColor(lvl);
        const line = `[${ts}] [${ctx}] [${lvl}] ${msg}`;

        console.log(`${color}${line}${COLORS.RESET}`);
      } catch (e) {
        // Si le JSON est foiré, on log brut en gris
        console.log(`${COLORS.DIM}${body.trim()}${COLORS.RESET}`);
      }

      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
      });
      res.end();
    });

    return;
  }

  res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(
    `${COLORS.INFO}[log-watcher] Listening on:\n  - http://localhost:${PORT}/log/text\n  - http://localhost:${PORT}/log/json${COLORS.RESET}`
  );
});
