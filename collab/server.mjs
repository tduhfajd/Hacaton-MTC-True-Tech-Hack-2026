import { Hocuspocus } from "@hocuspocus/server";

const port = Number(process.env.PORT || 1234);

const server = new Hocuspocus({
  port,
  name: "wikilive-collab",
  quiet: true,
});

await server.listen();

console.log(`[collab] Hocuspocus listening on ${port}`);
