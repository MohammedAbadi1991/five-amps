# Proof that the Amplify skill of the Agent Toolkit for AWS was installed

Five Amps was built on 7 December 2026 by a coding agent (Claude Code) that worked from the
`aws-amplify` skill of the Agent Toolkit for AWS. Times are UTC.

## How the skill reached the agent

| Time | What was run | Result |
|---|---|---|
| 08:38 to 08:43 | `aws agent-toolkit search-skills`, `get-skill-metadata` and, for each file, `aws agent-toolkit get-skill-file --skill-name aws-amplify --skill-version v3 --file-path <file>` | All 99 files of the skill, version v3, written to the project's skills folder (`.claude/skills/aws-amplify`), where the agent loads project skills from. |
| 08:47 to 09:58 | The build | The agent read the skill's notes at each Amplify step: the Bedrock integration and row-level security (08:47), the client SDK (09:19), the Node adapter (09:23), response headers (09:34), the 7-day pause of an unused backend (09:48), the production deployment (09:58). |
| 10:29 | `aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code` | The toolkit's own install, into the user's skills folder. The output is below. |

The first step put the skill's files where the agent reads them; it did not use the `add-skill`
command, because that command writes to the home folder, on a drive that was nearly full. The
`add-skill` install was run later the same day. Both are stated here so that nobody has to guess
which one "installed" means.

## Output of the install, as captured at 2026-12-07T10:30:25Z

The home folder is shortened to `~`. Nothing else is changed.

```
$ aws --version
aws-cli/2.43.3 Python/3.14.10 Windows/11 exe/AMD64

$ aws agent-toolkit list-installed-skills   (before)
{
    "skills": []
}

$ aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code
  Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.

$ aws agent-toolkit list-installed-skills   (after)
{
    "skills": [
        {
            "agent": "Claude Code",
            "name": "aws-amplify",
            "path": "~/.claude/skills/aws-amplify/SKILL.md"
        }
    ]
}

$ aws agent-toolkit check-skill-updates
{
    "skills": []
}
```

## The same list, as a picture of the console

Taken on 2026-12-07 at about 16:50 UTC, on the same machine. The `--query` keeps the agent and the
name and leaves the path out, so the picture does not show the home folder.

![A console window: "aws agent-toolkit list-installed-skills" lists the skill aws-amplify for the agent Claude Code](img/skill-proof-terminal.png)

## The skill's files (`aws agent-toolkit get-skill-metadata --skill-name aws-amplify`)

Version v3, 99 files:

`SKILL.md`, `references/access-control.md`, `references/agent-workflows.md`, `references/backend-add.md`, `references/backend-auth-config.md`, `references/backend-auth-data-api.md`, `references/backend-auth-email-templates.md`, `references/backend-auth-grants-rls.md`, `references/backend-auth-keys.md`, `references/backend-auth-policies.md`, `references/backend-auth-signin.md`, `references/backend-auth-signup-email.md`, `references/backend-auth-users.md`, `references/backend-available.md`, `references/backend-database-cloud.md`, `references/backend-database-connect.md`, `references/backend-database-local.md`, `references/backend-database-orm.md`, `references/backend-deploy.md`, `references/backend-endpoint.md`, `references/backend-environments.md`, `references/backend-local-commands.md`, `references/backend-local-dev-server.md`, `references/backend-local-run.md`, `references/backend-local-setup.md`, `references/backend-migrations-applied.md`, `references/backend-migrations-create.md`, `references/backend-migrations-seed-types.md`, `references/backend-overview.md`, `references/backend-page-with-login.md`, `references/backend-postgres-best-practices.md`, `references/backend-remove.md`, `references/backend-sdk-admin.md`, `references/backend-sdk-auth.md`, `references/backend-sdk-client.md`, `references/backend-sdk-server.md`, `references/backend-start.md`, `references/backend-troubleshooting-auth.md`, `references/backend-troubleshooting-commands.md`, `references/backend-troubleshooting-data.md`, `references/backend-troubleshooting-deploy-failures.md`, `references/backend-troubleshooting-deployed.md`, `references/backend-troubleshooting-stack.md`, `references/cli-json-output.md`, `references/command-output.md`, `references/core-app.md`, `references/core-env.md`, `references/core-git.md`, `references/core-routes.md`, `references/core-var.md`, `references/debugging-access-log.md`, `references/debugging-build-runtime.md`, `references/debugging-database-log.md`, `references/debugging-firewall-log.md`, `references/debugging.md`, `references/deployment-ci-cd.md`, `references/deployment-deploy.md`, `references/deployment-rollback.md`, `references/domains.md`, `references/firewall.md`, `references/gen2-ai.md`, `references/gen2-auth-backend.md`, `references/gen2-auth-mobile.md`, `references/gen2-auth-social.md`, `references/gen2-auth-web.md`, `references/gen2-cdk-geo-pubsub.md`, `references/gen2-data-client.md`, `references/gen2-data-relationships.md`, `references/gen2-data-schema.md`, `references/gen2-frontend-config-mobile.md`, `references/gen2-frontend-config.md`, `references/gen2-functions-apis.md`, `references/gen2-functions.md`, `references/gen2-hosting.md`, `references/gen2-sandbox-secrets.md`, `references/gen2-scaffolding.md`, `references/gen2-storage-client.md`, `references/gen2-storage.md`, `references/gen2.md`, `references/getting-started.md`, `references/gradual-deployment.md`, `references/identity-provider.md`, `references/integration-aws.md`, `references/integration-custom.md`, `references/integration-overview.md`, `references/isr-cache.md`, `references/logs-config.md`, `references/logs.md`, `references/metrics.md`, `references/networking-vpc.md`, `references/non-technical-users.md`, `references/pull-request-deployments.md`, `references/troubleshooting-build.md`, `references/troubleshooting-deploy-state.md`, `references/troubleshooting-errors.md`, `references/troubleshooting-git.md`, `references/troubleshooting-runtime.md`, `references/troubleshooting.md`, `references/what-not-to-do.md`
