// The card source the tests evaluate: src/ assembled into one classic script as scripts/build.mjs does.
import { bundle } from "../scripts/bundle.mjs";

export const source = bundle("src/index.js");
