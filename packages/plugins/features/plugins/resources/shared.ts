// A record lives in its space, or is the whole org's, read in each: those who manage it change it.
export default { pluginInstall: { field: "space", write: "manage", org: true } };
