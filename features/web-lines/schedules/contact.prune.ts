// What's past goes, every ten minutes (see actions/contact.prune.ts).
export default { every: "10m", call: "contact.prune", input: {} };
