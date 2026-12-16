// Separate process and ephemeral port: restart checks never stop the development server.
import "dotenv/config";
import { server } from "../src/collaboration";
import { db } from "../src/access";
async function start() {
  server.configuration.port = 0;
  server.configuration.quiet = true;
  if (process.argv.includes("--fail-first")) {
    const original = db.board.upsert.bind(db.board);
    let first = true;
    db.board.upsert = ((args: Parameters<typeof original>[0]) => {
      if (first) {
        first = false;
        throw new Error("Simulated persistence error");
      }
      return original(args);
    }) as typeof original;
  }
  await server.listen();
  process.send?.(server.webSocketURL);
}
void start();
