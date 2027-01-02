// A space's members see its computers (their desks there), as they see its conversations; and the
// variables it has, which who manages every space that has one changes.
export default {
  desk: {},
  preview: { field: "space" },
  domain: { field: "space" },
  envVar: { list: true, write: "manage", seen: "env.seen" },
};
