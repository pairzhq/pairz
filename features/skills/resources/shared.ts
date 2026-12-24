// With the access feature: a space's skills are its managers' to change, everyone's there to use;
// the org's own (`in: "*"`), its owners' and admins', and used in every space.
export default {
  skill: { write: "manage", org: true },
  skillFile: { write: "manage", org: true },
};
