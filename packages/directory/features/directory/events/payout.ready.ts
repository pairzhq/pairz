/** A month began, and there's something to pay partners in it: staff approve it in the console. */
import { defineEvent } from "pairz";

export default defineEvent<{
  // `YYYY-MM`.
  month: string;
  // How many are owed at least the minimum, and what it comes to, in USD.
  partners: number;
  amount: number;
}>({ description: "What a month pays partners is ready for staff to approve" });
