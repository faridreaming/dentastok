/**
 * `npm start`
 * - Di laptop: build SPA dulu, lalu jalankan server.
 * - Di Railway (ada RAILWAY_ENVIRONMENT): SPA sudah dibuild saat tahap build, jadi langsung
 *   isi database bila masih kosong, lalu jalankan server.
 */
import { spawnSync } from "node:child_process";

const onRailway = !!process.env.RAILWAY_ENVIRONMENT;

function run(cmd) {
  const r = spawnSync(cmd, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (!onRailway) run("npm run build");
if (onRailway) run("npm --workspace server run db:init");
run("npm --workspace server run start");
