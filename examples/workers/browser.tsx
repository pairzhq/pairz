/** The page's code: the web host alone. `npm run build` bundles it (`pairz bundle`). */
import { web } from "pairz/web";

await web({ root: document.getElementById("app")!, features: [] });
