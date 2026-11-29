import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ProfileClientApplyStatus } from "@llmr/core/contracts/app.ts";
import { ProfileView } from "@llmr/ui/pages/home/components/profiles.tsx";
import { profileErrorText } from "@llmr/ui/pages/home/shared/profile-status-notices.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const failed: ProfileClientApplyStatus = { client: "codex", enabled: true, message: "LLMR left config.toml unchanged.", ok: false, path: "/x/config.toml" };

const profilesPage = (applyError: string) => renderToStaticMarkup(<ProfileView addProfile={() => undefined} applyError={applyError} config={appConfigFixture()}
  copyProfileCliCommand={() => undefined} editProfile={() => undefined} openProfileApp={() => undefined}
  profileRuntimeStatus={{ profiles: [] }} recoverGlobalProfile={() => undefined} removeProfile={() => undefined}
  stopProfileApp={() => undefined} updateProfileItem={() => undefined} />);

test("the Profiles page shows the latest apply's failures, and an action's own error in their place", () => {
  assert.match(profilesPage(profileErrorText("", [failed])), /text-destructive">LLMR left config\.toml unchanged\.</);
  const action = profilesPage(profileErrorText("Failed to open.", [failed]));
  assert.match(action, /text-destructive">Failed to open\.</);
  assert.doesNotMatch(action, /LLMR left config\.toml unchanged\./);
  assert.doesNotMatch(profilesPage(profileErrorText("", undefined)), /text-destructive/);
});

test("the Profiles page joins several failures as sentences and leaves one failure's text as it is", () => {
  const bare: ProfileClientApplyStatus = { ...failed, message: "EACCES: permission denied", path: "/y/models.json" };
  assert.equal(profileErrorText("", [bare]), "EACCES: permission denied");
  assert.equal(profileErrorText("", [bare, failed]), "EACCES: permission denied. LLMR left config.toml unchanged.");
  assert.equal(profileErrorText("", [failed, { ...bare, message: "Done? " }]), "LLMR left config.toml unchanged. Done?");
});

test("the Profiles page shows a failure of a disabled profile", () => {
  assert.match(profilesPage(profileErrorText("", [{ ...failed, enabled: false }])), /text-destructive">LLMR left config\.toml unchanged\.</);
});
