# TODO

- **The chat agent's lifecycle lives inside the HTTP server.** `src/serve.js` (`serve`) owns file watching,
  rendering, chat history, the `claude -p` subprocesses, streaming, and signal handling in one function. A
  turn has no deadline or output cap, and a proposal from a turn that ran while the job changed on disk looks
  the same as a fresh one. Worth extracting an agent session (cancel, deadline, output limit, and the job
  revision it started from) and keeping the HTTP handler as transport. (filed 2026-11-15 from automated
  review)
