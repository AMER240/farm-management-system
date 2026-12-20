// Run against a production build started with npm run start.
import assert from "node:assert/strict";

const base = process.argv[2] ?? "http://localhost:3001";
const response = await fetch(new URL("/ui-kit", base), { redirect: "manual" });
assert.equal(response.status, 404, "Production /ui-kit must return HTTP 404");
