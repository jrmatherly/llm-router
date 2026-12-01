export function backgroundTestModeEnabled(isPackaged: boolean, env: NodeJS.ProcessEnv): boolean {
  return !isPackaged && env.LLMR_INTERNAL_BACKGROUND_TEST === "1";
}
