// An install says which spaces see it, and so have it: those who manage all of them change it. Its
// parts go with it (plugin.seen).
export default { pluginInstall: { write: "manage", list: true, seen: "plugin.seen" } };
