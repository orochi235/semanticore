# TODO

- **Two servers on one job both own its chat and picks files.** `src/serve.js` (`serve`) holds the chat in
  memory and writes it whole on every change, so a second `semanticore serve` pointed at the same job
  overwrites the first one's conversation and picks with its own copy. Writes are now atomic and an
  unreadable file is moved aside, but nothing stops two owners. A lock file beside the job (refusing to start,
  or naming the running server's port) would settle it. (filed 2026-11-15 from automated review)
- **The chat agent's lifecycle lives inside the HTTP server.** `src/serve.js` (`serve`) owns file watching,
  rendering, chat history, the `claude -p` subprocesses, streaming, and signal handling in one function. A
  turn has no deadline or output cap, and a proposal from a turn that ran while the job changed on disk looks
  the same as a fresh one. Worth extracting an agent session (cancel, deadline, output limit, and the job
  revision it started from) and keeping the HTTP handler as transport. (filed 2026-11-15 from automated
  review)
