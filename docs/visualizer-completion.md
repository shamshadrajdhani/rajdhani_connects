# Visualizer acceptance and model setup

Smart selection uses the Apache-2.0 SlimSAM ONNX model via Transformers.js 3.5.2. On first use the browser downloads static runtime and weights from jsDelivr and Hugging Face. The uploaded photo is passed through a dedicated local worker. No inference API is used. If the browser cannot load or run the model, colour selection and four-corner mapping remain available. SlimSAM is point-prompted segmentation rather than a guaranteed semantic classifier. Review edges and protection masks.

Project layout supports 6 existing room presets and up to 12 custom rooms across 3 storeys. Drag placement includes rectangle-envelope collision checks, including for L shapes. Furniture movement applies to the whole room furniture group. This is a visual design estimate, not architectural CAD.

For acceptance: use an authenticated contractor test account on preview, check local photo mask and model download, confirm no photo requests in network log, evaluate varied room photos, save/restore an added room, run admin SKU edits, verify mixed SKU quotation and print-to-PDF, test 3 storeys and 8/12/20 second tours, verify both AR modes on a physical WebXR device, and confirm fallback on unsupported devices. Prices, pack sizes, stock, measurements and openings need confirmation before purchase.

Model: https://huggingface.co/Xenova/slimsam-77-uniform (Apache-2.0).
