import app from "../../server";

// Disable Vercel serverless default bodyParser so Express can parse incoming streams (JSON, raw, urlencoded, multipart) safely
export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

function sendJsonSafe(res: any, statusCode: number, payload: any) {
  if (!res || res.headersSent || res.writableEnded) return;
  try {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  } catch (writeErr) {
    console.error("[Vercel Serverless] Failed sending JSON fallback:", writeErr);
  }
}

export default function handler(req: any, res: any): Promise<void> {
  return new Promise<void>((resolve) => {
    try {
      // Reconstruct rewritten URL subpath from Vercel query parameter, URL string, or headers
      let targetUrl = req.url || "/api";

      const isGenericApiIndex = (p: string) =>
        p === "/api" || p === "/api/" || p === "/api/index" || p === "/api/index.js" || p === "/api/index.cjs";

      if (req.url && req.url.includes("__path=")) {
        try {
          const urlObj = new URL(req.url, "http://localhost");
          const subpath = urlObj.searchParams.get("__path");
          if (subpath) {
            urlObj.searchParams.delete("__path");
            const rest = urlObj.searchParams.toString();
            targetUrl = `/api/${subpath.replace(/^\/+/, "")}${rest ? `?${rest}` : ""}`;
          }
        } catch {
          // fallback
        }
      } else if (req.query && req.query.__path) {
        const subpath = Array.isArray(req.query.__path)
          ? req.query.__path.join("/")
          : req.query.__path;
        delete req.query.__path;
        targetUrl = `/api/${String(subpath).replace(/^\/+/, "")}`;
      } else if (isGenericApiIndex(targetUrl.split("?")[0])) {
        const headerCandidates = [
          req.headers["x-original-url"],
          req.headers["x-forwarded-uri"],
          req.headers["x-invoke-path"],
          req.headers["x-matched-path"],
          req.headers["x-vercel-matched-path"],
        ]
          .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
          .map((h) => h.trim());

        const originalPath = headerCandidates.find(
          (candidate) => candidate.startsWith("/api/") && !isGenericApiIndex(candidate.split("?")[0])
        );
        if (originalPath) {
          targetUrl = originalPath;
        }
      }

      if (targetUrl === "/api/index.js" || targetUrl === "/api/index.cjs" || targetUrl === "/api/index") {
        targetUrl = "/api";
      }

      req.url = targetUrl;

      // Ensure the serverless lambda does not terminate before Express finishes the response
      res.on("finish", () => resolve());
      res.on("close", () => resolve());
      res.on("error", (err: any) => {
        console.error("[Vercel Serverless Response Stream Error]:", err);
        resolve();
      });

      app(req, res, (err: any) => {
        if (err) {
          console.error("[Vercel Serverless Function Express Error]:", err);
          sendJsonSafe(res, 500, {
            error: "Vercel Serverless Execution Error",
            message: err?.message || String(err),
            path: req.url,
            method: req.method
          });
          resolve();
        } else {
          // Express finished middleware stack without sending headers (e.g. 404 unmatched route)
          if (!res.headersSent) {
            console.warn(`[Vercel Serverless] Unmatched API Route: ${req.method} ${req.url}`);
            sendJsonSafe(res, 404, {
              error: "Endpoint Not Found",
              message: `Endpoint ${req.method} ${req.url} tidak ditemukan di server API.`,
              path: req.url,
              method: req.method,
              availableEndpoints: [
                "GET  /api/health",
                "GET  /api/chat/debug-webhook",
                "GET  /api/webhooks/whatsapp",
                "POST /api/webhooks/whatsapp",
                "POST /api/chat/send",
                "GET  /api/chat/fonnte-config",
                "POST /api/chat/fonnte-config",
                "POST /api/chat/test-connection"
              ]
            });
          }
          resolve();
        }
      });
    } catch (err: any) {
      console.error("[Vercel Serverless Function Crash]:", err);
      sendJsonSafe(res, 500, {
        error: "Vercel Serverless Execution Error",
        message: err?.message || String(err),
        path: req?.url,
        method: req?.method
      });
      resolve();
    }
  });
}
