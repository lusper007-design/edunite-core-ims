// Fail before QA if the role switcher ever leaks into a production bundle.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

for (const target of ["client", "server"]) {
  const base = fileURLToPath(new URL("../../dist/" + target + "/", import.meta.url));
  const scripts = readdirSync(base, { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.ok(scripts.length, "Run the production build first");
  for (const path of scripts) {
    assert.doesNotMatch(
      readFileSync(join(base, path), "utf8"),
      /Test identity|Local test · synthetic data|Unknown test identity|local-inbox|Outside the local reporting sandbox/,
      "Unexpected local sandbox code in " + path,
    );
  }
  console.log("PASS", target, scripts.length, "scripts checked for local test code");
}
