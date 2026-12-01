import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// GitHub answers a few release downloads in a hundred with a redirect whose token has already expired, and npm retries
// that dead address for over a minute. An address with a unique query string was never answered stale, and npm ci then
// finds the tarball in its cache by the lockfile's integrity and asks for nothing.
const packages = JSON.parse(readFileSync("package-lock.json", "utf8")).packages;
const assets = new Set(Object.values(packages).map((entry) => entry.resolved).filter((url) => /^https:\/\/github\.com\/.+\/releases\/download\//.test(url ?? "")));
for (const asset of assets) {
  let result;
  for (let attempt = 1; attempt <= 3 && result?.status !== 0; attempt += 1) {
    result = spawnSync("npm", ["cache", "add", "--fetch-retries=0", `${asset}?cb=${Date.now()}-${attempt}`], { stdio: "inherit" });
  }
  if (result.status !== 0) {
    console.error(`npm's cache has no copy of ${asset} after three tries. The last npm ${result.error ? `did not start: ${result.error.message}` : result.signal ? `was ended by ${result.signal}` : `exited with ${result.status}`}.`);
    process.exit(1);
  }
}
console.log(`Added ${assets.size} release asset(s) of package-lock.json to npm's cache.`);
