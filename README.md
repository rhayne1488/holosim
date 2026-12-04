# HoloSim: Virtual Heartbeats

A fan-made sandbox dating and agency-management sim set in the hololive universe, narrated by an AI Game Master.
Unofficial and non-commercial. Talent art belongs to COVER Corp. and loads from hololive's official site; talent
profiles are written from sourced facts (hololive.wiki), never invented by the AI.

**Play:** https://rhayne1488.github.io/holosim/

## Install on your phone

- **Android (Chrome):** open the link, tap ⋮ → *Add to Home screen* / *Install app*.
- **iPhone (Safari):** open the link, tap *Share* → *Add to Home Screen*.

Then open **AI Settings** and paste your own API key (Gemini, OpenAI, Anthropic, or any OpenAI/Anthropic-compatible
endpoint). The key is stored only on your device and sent only to that provider. Saves are kept on each device.

## Develop

```sh
npm install
npm run dev     # local server
npm test        # game-state and AI-client tests
```

Pushing to `main` tests, builds and publishes the site with GitHub Actions.

`src/HoloSim/jsonRepair.js` comes from Open Historia (MIT, see LICENSE).
