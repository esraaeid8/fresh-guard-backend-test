const db = require("./database/db");

console.log("Database connected successfully!");

const tables = db.prepare(
  "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
).all();

console.log("Database tables:");
console.log(tables);

db.close();