// With the access feature: who manages the spaces that see a skill changes it, and everyone there
// uses it; its files go with it. A name is used once in a space, so changing who sees one looks first.
export default {
  skill: { write: "manage", list: true, seen: "skill.seen" },
  skillFile: { write: "manage", part: "skill" },
};
