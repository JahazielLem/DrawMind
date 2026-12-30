# Security policy

## Report a vulnerability privately

Use [GitHub private vulnerability reporting](https://github.com/JahazielLem/DrawMind/security/advisories/new) for security issues in DrawMind, including the web editor, API, MCP bridge, Git integration and Docker image. Use public issues for ordinary bugs only.

Include the affected commit or image digest, how you deployed it, what you expected and what happened. Describe the impact and provide minimal reproduction steps using synthetic diagrams and a disposable repository. Remove tokens, remote URLs containing credentials, personal data and private drawings from logs and screenshots.

Please test only on instances and data you control. If you encounter someone else's data, stop and report the circumstances privately. Coordinate disclosure in the advisory so maintainers can prepare a fix and migration guidance.

## Supported versions

Security fixes target the current `main` branch. Include the exact revision in your report even if you use the `latest` image tag. Older snapshots have no separate maintenance branch. Back up the data volume before upgrading.

## Deployment boundaries

- **Network.** The supplied Compose file publishes port 3210 on all host interfaces. For local use, bind it to `127.0.0.1:3210:3210`. For remote access use HTTPS, authenticated access and network restrictions. Setting `PUBLIC_URL` alone does not provide TLS or restrict access.
- **Authentication.** Set a random `DRAWMIND_TOKEN` before starting the service. Without it, the API and MCP accept unauthenticated requests. Health and icon endpoints remain public. The shared token does not isolate users or projects. Use separate instances for separate trust groups.
- **Agents.** Treat MCP access as permission to read and edit diagrams and perform Git operations. Connect only trusted clients. Review the data you send to external AI providers. The built-in generator is optional.
- **Storage and Git.** Restrict access to the data volume, backups and logs. Use repository-specific credentials with minimal permissions. Never mount your entire SSH directory into a shared instance.
- **Exposed credentials.** Revoke compromised Git or AI credentials, replace the instance token, recreate the container and update trusted clients. Keep redacted evidence for your private report.
