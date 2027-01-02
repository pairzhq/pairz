// Where an install stands, as its record's schema says it (`Infer<typeof STATE>`).
export const STATE = {
  enum: ["installed", "removed"],
} as const;
// What a plugin an org starts with is for: every space, or its first one.
export const SCOPE = { enum: ["space", "org"] } as const;
