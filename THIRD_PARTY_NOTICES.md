# Third-party notices

HTML Review bundles the following software in `extension/media/vendor/`:

| Component | Version | License | Files |
|---|---|---|---|
| [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | 6.5.438 | Apache License 2.0 | `vendor/pdfjs/` (`pdf.min.mjs`, `pdf.worker.min.mjs`, `text_layer.css`, `cmaps/`, `standard_fonts/`, `iccs/`, `wasm/`) |

The full license texts ship next to the files: `vendor/pdfjs/LICENSE`, and the image-decoder and font licenses in `vendor/pdfjs/wasm/` and `vendor/pdfjs/standard_fonts/` (`LICENSE_*`).

The launch page (`docs/index.html`, not part of the extension) inlines:

| Component | Version | License | Files |
|---|---|---|---|
| [Hazeglow](https://hazeglow.dev) (core), by Jakub Šalmík | 0.6.1 | MIT | `docs/assets/hazeglow.js` (the license text is in its header and kept in the built page) |

"Claude" and "Claude Code" are trademarks of Anthropic, PBC. This project is independent and not affiliated with or endorsed by Anthropic.
