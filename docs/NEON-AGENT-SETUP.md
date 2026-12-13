# Neon agent setup — December 12, 2026

Completed using the official [Neon skill](https://neon.com/.well-known/agent-skills/neon/SKILL.md) and its getting-started instructions.

## Changes made

1. Installed the global Neon CLI, version 9.15.5. Existing Node 24.10.0 already met its requirements.
2. Ran browser-based Neon login. The user completed authorization; the CLI now reports an authenticated DEFAULT OAuth profile. No account credentials were copied into this repository.
3. Installed and enabled the user-level `neon-postgres@plugins-cli` Codex plugin, version 3.1.2. It applies to this project and other Codex projects. The installer registered its marketplace under `~/.agents/plugins/marketplace.json`, cached the plugin under `~/.codex/plugins/cache/plugins-cli/neon-postgres/3.1.2`, and enabled its entry in `~/.codex/config.toml`. Existing plugins remain enabled.
4. Verified all seven bundled skills: neon, neon-postgres, neon-auth, neon-object-storage, neon-functions, neon-ai-gateway and neon-realtime. There was no project-level skills installation. The standalone skills CLI lock reports none because these skills are plugin-managed; a duplicate installation is unnecessary.
5. Verified the plugin MCP definition points to `https://mcp.neon.tech/mcp`. It is installed through the plugin, without adding a second standalone MCP server entry. A new Codex session is required to load it; this session uses the authenticated CLI. MCP connection/authentication itself has not been exercised in this running session.
6. Created the local `.neon` context linking the existing `idgate-shared` project (`autumn-meadow-77570924`) and its `main` branch. Used `--no-env-pull --no-config`: existing environment files and application connection settings were preserved, and no `neon.ts` was generated. The CLI appended `.neon` to `.gitignore`.

This agent setup created no additional database, branch, paid subscription or cloud feature. The previously provisioned free Vercel Marketplace database remains the app storage target. Read-only CLI checks confirmed access and that its compute suspends while idle.

## Verified completion

- CLI installed and authenticated.
- Codex reports the plugin installed and enabled.
- Seven skill files and the MCP definition are present.
- Project context points to the existing database; environment files were not pulled or replaced.

Restart Codex or start a new session to load the installed skills and MCP server.
