/**
 * The terminal feature's contract: what the terminal's pieces share (where a
 * person is, what commands get, and the styles text prints in), as the
 * terminal host says them. Features reach the rest by name: its collections
 * (`shell`, `output`) and Actions (`shell.set`, `shell.print`).
 */
export * from "../../hosts/terminal/contract.ts";
