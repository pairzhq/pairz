/**
 * The computer's tools, by the names agents list them under, each its own
 * file in resources/tools/ (what they share is lib/on.ts), none of them for an
 * agent from outside (chat's `outside: false`: a computer has the space's files
 * and secrets):
 * the terminal (their
 * own shell), background jobs, files, the browser, web search, files between
 * the chat and the computer, previews and publishing. For what tells an agent
 * of its computer (views/context/computer.ts), and tests.
 */
import type { Tool } from "../../chat/contract.ts";
import terminal from "../resources/tools/terminal.ts";
import startJob from "../resources/tools/start_job.ts";
import listJobs from "../resources/tools/list_jobs.ts";
import jobLogs from "../resources/tools/job_logs.ts";
import stopJob from "../resources/tools/stop_job.ts";
import listFiles from "../resources/tools/list_files.ts";
import readFile from "../resources/tools/read_file.ts";
import writeFile from "../resources/tools/write_file.ts";
import editFile from "../resources/tools/edit_file.ts";
import saveFile from "../resources/tools/save_file.ts";
import sendFile from "../resources/tools/send_file.ts";
import browser from "../resources/tools/browser.ts";
import webSearch from "../resources/tools/web_search.ts";
import preview from "../resources/tools/preview.ts";
import publish from "../resources/tools/publish.ts";

export const tools: Record<string, Tool> = {
  terminal,
  start_job: startJob,
  list_jobs: listJobs,
  job_logs: jobLogs,
  stop_job: stopJob,
  list_files: listFiles,
  read_file: readFile,
  write_file: writeFile,
  edit_file: editFile,
  save_file: saveFile,
  send_file: sendFile,
  browser,
  web_search: webSearch,
  preview,
  publish,
};
