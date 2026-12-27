import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

const bash = process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "/bin/bash";
describe("verificador de instalação — sem alterações no host", () => {
  function scenario(docker: boolean, install = false) {
    const dir = mkdtempSync(join(tmpdir(), "dmflow-doctor-"));
    const log = join(dir, "actions.log");
    const before = existsSync(".env") ? readFileSync(".env", "utf8") : null;
    const script = (name: string, body: string) => writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    // Isolated PATH prevents accidental use of the real host Docker/package manager.
    for (const utility of ["dirname", "head", "sed", "tr", "df", "tail", "awk"]) script(utility, `exec /usr/bin/${utility} "$@"`);
    script("uname", 'echo Darwin');
    script("brew", 'echo "INSTALL $*" >> "$DOCTOR_TEST_LOG"; exit 0');
    if (docker) script("docker", `echo "$*" >> "$DOCTOR_TEST_LOG"
case "$1 $2" in
  'compose version') echo 'Docker Compose version v2.40.0';;
  'info --format') echo linux;;
  'info ') exit 0;;
  'compose ps') echo 'NAME STATE HEALTH';;
  'ps --filter') echo 'NAMES IMAGE STATUS';;
  '--version ') echo 'Docker version 28.0.0';;
  *) exit 9;;
esac`);
    try {
      const posix = (path: string) => path.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);
      const result = spawnSync(bash, ["--noprofile", "--norc", "-c", 'export PATH="$DOCTOR_TEST_BIN"; source "$1" "$2"', "doctor-test", posix(resolve("scripts/doctor.sh")), install ? "--install" : "--check"], {
        env: { ...process.env, DOCTOR_TEST_BIN: posix(dir), DOCTOR_TEST_LOG: posix(log) }, input: "\n", encoding: "utf8", timeout: 15000,
      });
      expect(existsSync(".env") ? readFileSync(".env", "utf8") : null).toBe(before);
      return { ...result, actions: existsSync(log) ? readFileSync(log, "utf8") : "" };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  it("lista ausência sem chamar gerenciador ou criar configuração", () => {
    const result = scenario(false);
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain("[FALTA] Docker");
    expect(result.actions).toBe("");
  });
  it("confere Docker existente usando somente consultas", () => {
    const result = scenario(true);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("[OK] Docker e Compose acessíveis.");
    expect(result.actions).not.toMatch(/INSTALL|up|pull|build|restart|swarm init/);
  });
  it("não instala quando a autorização é recusada", () => {
    const result = scenario(false, true);
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain("Digite INSTALAR");
    expect(result.actions).toBe("");
  });
});
