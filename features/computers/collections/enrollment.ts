/**
 * Connection codes: what a person types into their computer to connect it,
 * kept only as a hash, and the space it's connected to (`in`: its first
 * desk). One works once, for minutes: it connects one computer (`computer`),
 * which may come back with it until it's been told its secret (a program
 * restarted in between), and then it's gone.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface EnrollmentFields {
  // Whose computer it connects.
  owner: string;
  expires: string;
  // The space it's connected to.
  in: string;
  // The computer it connected, until that computer has its secret.
  computer?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<EnrollmentFields>({});

export type Enrollment = EnrollmentFields & { _id: string };
