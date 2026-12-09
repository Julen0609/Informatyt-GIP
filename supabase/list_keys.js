const fs = require("fs");

const content = fs.readFileSync("types/database.types.ts", "utf8");

const startIdx = content.indexOf("interventions_sur_site: {");
if (startIdx !== -1) {
  console.log(content.substring(startIdx, startIdx + 800));
} else {
  console.log("Not found");
}
