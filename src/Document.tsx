import { HydrationScript } from "@solidjs/web";
import type { JSX } from "@solidjs/web";

export default function Document(props: { children: JSX.Element }) {
  return (
    <html lang="en" data-cui-theme="dark" data-cui-palette="obsidian">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <title>Carbon Cockpit</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
