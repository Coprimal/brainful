// Vite plugin: serves (dev) and emits (build) the level data the client
// fetches: /data/types/<type>.json and /data/levels/<id>.json. The originals
// stay in levels/, one file per level. In dev, `POST /dev/levels` adds one and
// `POST /dev/verdicts` keeps what the admin says about how hard one is.
import { join, sep } from "node:path";
import type { Plugin } from "vite";
import { utcDay } from "../src/core/day.ts";
import { dataFiles, readLevelFiles, stamp } from "./level-files.ts";
import { publishRoute } from "./publish-level.ts";
import { verdictRoute } from "./verdicts.ts";

/**
 * `played`: the folder whose levels/ the dev server serves, for a blind test.
 * What is written goes under `root` all the same.
 */
export function levelData(root: string, played = root): Plugin {
  return {
    name: "brainful:level-data",

    // Dev shows unstamped levels too, with the number they would get.
    configureServer(server) {
      let files: Map<string, string> | undefined;
      server.watcher.on("all", (_event, path) => {
        if (!path.startsWith(join(played, "levels") + sep)) return;
        files = undefined;
        server.ws.send({ type: "full-reload" });
      });
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").replace(/[?#].*$/, "");
        if (path === "/dev/levels") {
          // Not left to the watcher, which may be later than the next request.
          return void publishRoute(root, req, res, () => {
            files = undefined;
          });
        }
        if (path === "/dev/verdicts") return void verdictRoute(root, req, res);
        if (!path.startsWith("/data/")) return next();
        try {
          files ??= dataFiles(
            stamp(
              readLevelFiles(played).map((l) => l.file),
              utcDay(Date.now()),
            ),
          );
        } catch (e) {
          return next(e);
        }
        const body = files.get(path.slice(1));
        res.statusCode = body === undefined ? 404 : 200;
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-cache");
        res.end(body ?? "null");
      });
    },

    // A build ships stamped levels only: a number is never a guess.
    generateBundle() {
      if (this.environment.name !== "client") return;
      const all = readLevelFiles(root).map((l) => l.file);
      const stamped = all.filter((file) => file.no !== undefined);
      if (stamped.length < all.length) {
        this.warn(
          `${all.length - stamped.length} level(s) left out: run pnpm levels:stamp first`,
        );
      }
      for (const [fileName, source] of dataFiles(
        stamp(stamped, utcDay(Date.now())),
      )) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}
