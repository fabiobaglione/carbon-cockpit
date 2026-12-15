export default {
  app: {
    name: "Carbon Cockpit",
    identifier: "dev.carboncockpit.app",
    version: process.env.APP_VERSION,
  },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/bun/index.ts" },
    // Puts the client at app/client, where the generated server looks for it (../client).
    copy: { "app-dist/client": "client" },
    linux: { icon: "icon.png" },
  },
};
