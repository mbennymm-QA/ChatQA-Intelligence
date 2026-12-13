import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../backend");
const pythonExecutable = resolve(backendRoot, ".venv", "Scripts", "python.exe");

export function runBackendPython(
  args: string[],
  environment: NodeJS.ProcessEnv = process.env,
): string {
  return execFileSync(pythonExecutable, args, {
    cwd: backendRoot,
    env: environment,
    encoding: "utf8",
    timeout: 60_000,
  });
}
