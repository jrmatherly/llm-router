// A second reporter for build/run-tests.mjs: one line when a file or a test starts and one when it ends,
// so a run that is stopped for running too long can say what had not finished.
export default async function* progress(source) {
  for await (const { data, type } of source) {
    if (type === "test:dequeue" || type === "test:complete") {
      yield `${type === "test:dequeue" ? "start" : "end"}\t${data.file}\t${data.name}\n`;
    }
  }
}
