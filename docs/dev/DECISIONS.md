
### JOB-01 Follow my jobs in the queue

- **A job carries its origin (`user` or `assistant`) in Rust**, set by whoever submits it (`Queue::submit` takes a `JobOrigin`); the interface reads it instead of guessing. `start_job` always submits as `user`; MCP-04 will submit as `assistant`. Where: ARCHITECTURE §5.3.
- **Screen ids and operation ids stay different, joined in one place**: a tool in `catalog.ts` names its engine `operation` (`convert-images` runs `image_convert`), and the Tauri adapter maps both ways. URLs keep readable screen ids; the engine keeps `family_action` ids that are also MCP tool names. Where: `app/ui/src/lib/catalog.ts`.
- **A tool with no operation yet is refused before Rust is called**, with the same `unknown-tool` failed job as before, rather than falling back to the mock, which would pretend to work inside the app. Where: `app/ui/src/lib/api/tauri.ts`.
- **Time left stays computed in the interface** from the job's start and its progress; Rust sends no estimate. Where: `app/ui/src/screens/queue/format.ts`.
- **Open: one interface test is flaky under load.** `assistants.test.tsx` "shows the access and offers Ask first or Full access" timed out once (2.1 s) during `pnpm check` and passed on every rerun; to watch, and to fix if CI (FND-11) shows it again.
