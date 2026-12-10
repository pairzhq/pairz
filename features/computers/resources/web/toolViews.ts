/** The computer tools (lib/tools.ts), by name: the browser loads front-end code only. */
const TOOLS = [
  "terminal",
  "start_job",
  "list_jobs",
  "job_logs",
  "stop_job",
  "list_files",
  "read_file",
  "write_file",
  "edit_file",
  "save_file",
  "send_file",
  "browser",
  "web_search",
];

// Every computer tool's calls show as one View: commands, jobs, files, search, the browser.
export default Object.fromEntries(TOOLS.map((name) => [name, "computer.step"]));
