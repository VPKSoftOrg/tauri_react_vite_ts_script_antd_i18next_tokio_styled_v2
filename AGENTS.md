# AGENTS.md

Rules for AI agents working in this repository. Commands, architecture and conventions are in [CLAUDE.md](CLAUDE.md).

## Pull requests

- Changes to `develop` must go through a pull request. Never commit to or push `develop` directly: create a branch from `develop`, push the branch and open a pull request against `develop`.
- A pull request needs one approving review, given after the last push, so leave merging to the user.
- GitHub also requires a successful `Release` deployment before merging. It comes from the manually started "Lint & Test deployment package" workflow (`.github/workflows/main-lint-test-deploy.yml`), run on the pull request's branch.
- Some accounts can bypass these rules, so a direct push may succeed with a "Bypassed rule violations" message. Don't rely on that; bypass only when the user explicitly asks for it.

## React components

Component files follow the layout and rules in [CLAUDE.md](CLAUDE.md#react-components): the props type, the component declared with `let`, `Name = styled(Name)`, then helpers, and named exports last; no default or aliased exports or imports; a required `id` on every component; one prop per line, formatted by Biome. Keep them there, not here: this file is removed from generated apps, and the rules still apply to them.
