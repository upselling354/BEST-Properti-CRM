import app from "../server";

// Disable Vercel serverless default bodyParser so Express can parse incoming streams (JSON, raw, urlencoded, multipart) safely
export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

export default function handler(req: any, res: any) {
  try {
    // Reconstruct rewritten URL subpath from Vercel query parameter or headers
    if (req.query?.__path) {
      const subpath = Array.isArray(req.query.__path)
        ? req.query.__path.join("/")
        : req.query.__path;
      delete req.query.__path;
      req.url = `/api/${subpath}`;
    } else {
      const originalPath = (req.headers["x-matched-path"] || req.headers["x-invoke-path"] || req.headers["x-original-url"]) as string;
      if (originalPath && originalPath.startsWith("/api") && (!req.url || req.url === "/" || req.url === "/api" || req.url.startsWith("/api?"))) {
        req.url = originalPath.split("?")[0];
      }
    }

    return app(req, res);
  } catch (err: any) {
    console.error("[Vercel Serverless Function Crash]:", err);
    res.setHeader("Content-Type", "application/json");
    return res.status(500).json({
      error: "Vercel Serverless Execution Error",
      message: err?.message || String(err)
    });
  }
}
