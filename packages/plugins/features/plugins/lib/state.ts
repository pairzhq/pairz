// Where an install stands, and what it's for, as its record's schema says them (`Infer<typeof STATE>`).
export const STATE = {
  enum: ["installing", "installed", "updating", "removing", "removed"],
} as const;
export const SCOPE = { enum: ["space", "org"] } as const;
