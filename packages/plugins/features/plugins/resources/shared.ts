// A record lives in its space: everyone there reads it, and those who manage it install.
export default { pluginInstall: { field: "space", write: "manage" } };
