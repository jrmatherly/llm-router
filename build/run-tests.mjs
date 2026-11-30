import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { guardTestNetwork, isolateTestHome, refusalReport, refusedConnections } from "./test-home-env.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const testsOutDir = path.join(projectRoot, ".test-dist");
const testProjects = {
  architecture: { runtime: "node" },
  cli: { runtime: "node" },
  core: { runtime: "node" },
  electron: { runtime: "electron" },
  ui: { runtime: "node" }
};
// The slowest whole suite in CI took 10.4 minutes and the Windows and Intel Mac job stops at 30, where a hung run leaves no log.
const suiteLimitMs = Number(process.env.LLMR_TEST_SUITE_LIMIT_MS) || 15 * 60_000;
const requestedProjects = process.argv.slice(2);
const projects = requestedProjects.length === 0 ? Object.keys(testProjects) : requestedProjects;

for (const project of projects) {
  if (!testProjects[project]) {
    throw new Error(`Unknown test project: ${project}`);
  }
}

for (const project of projects) {
  await runProject(project);
}

async function runProject(project) {
  const testFiles = findCompiledTests(path.join(testsOutDir, project, "test"));
  if (testFiles.length === 0) {
    console.log(`No ${project} tests found.`);
    return;
  }

  const testHome = mkdtempSync(path.join(os.tmpdir(), `llmr-${project}-test-home-`));
  const runtime = testProjects[project].runtime;
  const executable = runtime === "electron" ? (await import("electron")).default : process.execPath;
  const networkLog = path.join(testHome, "network-refused.log");
  const progressLog = path.join(testHome, "test-progress.log");
  const env = guardTestNetwork({
    ...isolateTestHome(testHome, { ...process.env }),
    LLMR_TEST_PORT_CLAIMS: path.join(testHome, "port-claims"),
    ...(runtime === "electron" ? { ELECTRON_RUN_AS_NODE: "1" } : {})
  }, path.join(__dirname, "test-network-guard.mjs"), networkLog);
  delete env.LLMR_TEST_FILE;
  console.log(`\nRunning ${project} tests with ${runtime}...`);

  try {
    await new Promise((resolve, reject) => {
      const child = spawn(executable, [
        "--test",
        "--test-reporter=spec",
        "--test-reporter-destination=stdout",
        `--test-reporter=${pathToFileURL(path.join(__dirname, "test-progress-reporter.mjs"))}`,
        `--test-reporter-destination=${progressLog}`,
        ...testFiles
      ], {
        cwd: projectRoot,
        env,
        stdio: "inherit"
      });
      const watchdog = setTimeout(() => {
        console.log([`${project} tests ran past ${suiteLimitMs / 1000} seconds and are stopped. Not finished:`, ...unfinishedTests(progressLog)].join("\n"));
        // On Windows a kill ends only the runner and reports nothing, so its test files are ended with it.
        if (process.platform === "win32") {
          spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
        } else {
          child.kill("SIGTERM");
        }
        setTimeout(() => child.kill("SIGKILL"), 10_000).unref();
      }, suiteLimitMs);

      child.on("error", reject);
      child.on("exit", (code, signal) => {
        clearTimeout(watchdog);
        const refused = refusedConnections(networkLog);
        if (refused.length > 0) {
          console.log([`${project}: ${refusalReport(refused)}`, ...refused].join("\n"));
          reject(new Error(`${project} tests tried to reach an outside host`));
          return;
        }
        if (signal) {
          reject(new Error(`${project} tests exited from signal ${signal}`));
          return;
        }
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(`${project} tests exited with code ${code ?? 1}`));
      });
    });
  } finally {
    try {
      rmSync(testHome, { force: true, maxRetries: 3, recursive: true });
    } catch (error) {
      // On Windows a handle still open refuses the removal; it must not hide the suite's result.
      console.warn(`could not remove the test home ${testHome} (${error.code})`);
    }
  }
}

function unfinishedTests(progressLog) {
  const running = [];
  for (const line of existsSync(progressLog) ? readFileSync(progressLog, "utf8").split("\n") : []) {
    const [event, file = "", name = ""] = line.split("\t");
    const relative = path.relative(projectRoot, file);
    // A file's own line carries its path as the name.
    const entry = path.basename(name) === path.basename(file) ? relative : `${relative}: ${name}`;
    if (event === "start") {
      running.push(entry);
    } else if (running.includes(entry)) {
      running.splice(running.indexOf(entry), 1);
    }
  }
  return running;
}

function findCompiledTests(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return findCompiledTests(file);
    }
    return entry.isFile() && entry.name.endsWith(".test.js") ? [file] : [];
  }).sort();
}
