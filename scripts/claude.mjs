// The Claude CLI as a function (`claude auth login` first), for the scripts that
// fill in what a model writes: translations and the searches people type.
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

const MODEL = process.env.I18N_MODEL ?? "claude-sonnet-5-6";
const JOBS = Number(process.env.I18N_JOBS ?? 9);

export const usage = { calls: 0, input: 0, output: 0 };
export const askClaude = (system, prompt) =>
  new Promise((done, fail) => {
    // Run outside the repository, with no tools, settings or plugins: only the text goes in.
    const p = spawn("claude", ["-p", "--model", MODEL, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--effort", "low", "--system-prompt", system, "--output-format", "json"], { cwd: tmpdir(), env: { ...process.env, MAX_THINKING_TOKENS: "0" } });
    let out = "";
    let err = "";
    const timer = setTimeout(() => p.kill(), 8 * 60_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        if (r.is_error) throw new Error(String(r.result).slice(0, 300));
        usage.calls++;
        for (const m of Object.values(r.modelUsage ?? {})) { usage.input += m.inputTokens + m.cacheReadInputTokens + m.cacheCreationInputTokens; usage.output += m.outputTokens; }
        const s = r.result;
        done(JSON.parse(s.slice(s.search(/[{[]/), Math.max(s.lastIndexOf("}"), s.lastIndexOf("]")) + 1)));
      } catch (e) {
        fail(new Error(`${e.message} ${err.slice(0, 200)}`));
      }
    });
    p.stdin.end(prompt);
  });

/** Runs the jobs `JOBS` at a time. A usage limit or a sign-out stops the rest. */
let stopped = "";
export const halted = () => stopped;
export async function pool(jobs) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    while (queue.length && !stopped) await queue.shift()();
  }));
  if (stopped) { console.error(`Stopped: ${stopped}\nRun the command again to go on from here.`); process.exit(2); }
}
export const stopOn = (e) => { if (/usage limit|limit reached|hit your limit|authenticate|not logged in|Invalid model|credit/i.test(e.message)) stopped = e.message; };
