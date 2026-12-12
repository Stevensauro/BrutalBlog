import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

import connectDB from "./src/db/mongoose.js";
import { backfillPostMissingData } from "./src/db/migration.js";
import { startActivityEmailWorker } from "./src/jobs/activityEmailWorker.js";

import { router as authRoutes } from "./src/routers/auth.js";
import { router as userRoutes } from "./src/routers/user.js";
import { router as postRoutes } from "./src/routers/post.js";
import errorHandler from "./src/routers/error.js";

const app = express();

// The email worker reads MongoDB. Start it only after the existing connection
// succeeds; the web server's current startup behavior stays unchanged.
connectDB().then(startActivityEmailWorker);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static("public"));

app.use("/api/user", userRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/post", postRoutes);

if (process.env.NODE_ENV === "production") {
  // Render builds Vite beside the backend; resolve from this file so the
  // frontend path works regardless of the service's start directory.
  const frontendDist = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../frontend/dist",
  );
  app.use(express.static(frontendDist));

  // Express 5 requires a named wildcard. Give React Router non-API paths
  // (including page refreshes) the SPA entry point, not an API response.
  app.get("/{*splat}", (req, res, next) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) return next();
    return res.sendFile(path.join(frontendDist, "index.html"));
  });
}

app.use(errorHandler);

const port = Number(process.env.PORT) || 3000;
app.listen(port, "0.0.0.0", () => {
  console.log(`Server running on port ${port}`);
});
