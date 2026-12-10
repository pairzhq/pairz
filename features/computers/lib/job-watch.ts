/** A job watched for its end (collections/jobWatch.ts): its id, and its timer's. */
export const watchOf = (computer: string, job: string): string => `${computer}:${job}`;
export const watchTimer = (id: string): string => `computer.watch:${id}`;
