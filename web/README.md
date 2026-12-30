# Web client

React + Vite client of the AI whiteboard agent. Setup and architecture are in the [root README](../README.md).

## Origin

This folder started from the [tldraw agent starter kit](https://github.com/tldraw/tldraw/tree/main/templates/agent), Copyright (c) 2024 tldraw Inc., MIT licensed. The original notice is in [LICENSE.md](LICENSE.md). The starter kit's Cloudflare Worker was replaced by the Python service in [`../backend`](../backend).

The starter kit README explains how to extend the parts that still work the same way: agent modes, actions, prompt parts and custom shapes.

After changing actions or modes, refresh the JSON schemas that the backend puts into the system prompt:

```bash
npm run export-response-schemas
```

## tldraw SDK licence and trademarks

The `tldraw` packages are not MIT licensed. They come under the [tldraw licence](https://github.com/tldraw/tldraw/blob/main/LICENSE.md), which allows development use only; production use needs a licence key from tldraw. The tldraw name and logo are trademarks of tldraw Inc., see the [trademark guidelines](https://github.com/tldraw/tldraw/blob/main/TRADEMARKS.md).
