# Changelog

[Español](CHANGELOG.md) · **English**

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [SemVer](https://semver.org).

## [0.9.0] - 2026-12-23

### Added

- **Background agents**: shows the agents and processes that are still running, with their description and elapsed time. The hooks do not need to be reinstalled.

## [0.8.0] - 2026-12-22

First public version.

### Added

- **Status light** and **Status**: show whether Claude is working, has finished, is asking you something or had a problem.
- **Approve** and **Deny**: answer Claude Code permissions and show the tool and a summary. Deny can also stop the turn.
- **Always allow**: stops asking during the session. Disabled by default.
- **Switch session** and **Session overview**: control several sessions at once. Switch session also works with a dial.
- **Notice**: blinks when a turn ends or Claude is waiting for you.
- **Mode and model** and **Turn timer** for the active session.
- **Session usage** and **Weekly usage**: percentage used of your plan limits.
- Hook installer, which shows the changes before applying them and saves a backup.
- Works with the Elgato software on Windows and with OpenDeck on Windows and Linux.
- Keys in Spanish and English.

### Security

- The server listens only on `127.0.0.1` and requires a random token.
- If you do not answer in time or something fails, the plugin neither approves nor denies: you decide in the terminal.
- The keys hide the secrets they recognize in commands.

[0.9.0]: https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/tag/0.9.0
[0.8.0]: https://github.com/FranciscoFdez05/Claude-utility-streamdesk/releases/tag/0.8.0
