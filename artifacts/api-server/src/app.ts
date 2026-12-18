import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { attachOptionalAuth } from "./lib/auth";

// When bundled, this file ends up at artifacts/api-server/dist/index.mjs,
// so the client build lives two directories up and over at
// artifacts/bayyinah/dist/public.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, "../../bayyinah/dist/public");

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
app.use(attachOptionalAuth);

app.use("/api", router);

// Serve the built frontend (artifacts/bayyinah) from this same server, and
// fall back to index.html for any non-API GET route so client-side routing
// (Wouter) keeps working on a hard refresh or direct link.
app.use(express.static(clientDistDir));

app.get(/^(?!\/api).*/, (req: Request, res: Response, next: NextFunction) => {
  res.sendFile(path.join(clientDistDir, "index.html"), (err) => {
    if (err) next(err);
  });
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  req.log?.error({ err }, "Unhandled API error");
  res.status(500).json({ error: "An unexpected server error occurred" });
});

export default app;
