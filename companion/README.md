# Thulir AR Companion

A separate React and Vite camera companion. It can use the existing Thulir citizen session and reward APIs when served on the same site; it does not contain a second authentication or reward backend.

## Run locally

```sh
npm install
npm run dev
```

The local launch route is `http://localhost:5174/` (the root route; the app has no router). The main website links to this route in development and shows a local availability check first. Vite proxies `/api` to the main backend at `http://localhost:5000`; the browser session cookie is shared because both development origins use the same hostname. On a phone, camera access requires HTTPS. Use an HTTPS development tunnel or deploy a preview build; mobile browsers block camera access on ordinary HTTP origins. To build and serve the production bundle:

```sh
npm run build
npm run preview
```

## Waste classification and camera vision

The Scan flow keeps the existing still-image CLIP classifier (`Xenova/clip-vit-base-patch32`, Transformers.js 3.8.1). It produces image/text similarity scores, which are not calibrated confidence values.

The follow-up live camera prototype uses `onnx-community/grounding-dino-tiny-ONNX` through Transformers.js 3.8.1 (`zero-shot-object-detection`, Q4 quantization). It proposes boxes for cardboard boxes, paper sheets, plastic bottles, metal cans, glass bottles, organic food waste and generic bins. Grounding DINO is open-vocabulary and is not a waste-trained detector. The browser UI shows its raw model score, not a claim of calibrated confidence. First load downloads a large model (about 227 MB for Q4) and needs a network connection; inference then runs in the browser.

English bin labels are read with Tesseract.js 5.1.1. The app does not classify bin type from color. Missing, unreadable or ambiguous text yields “Unknown bin type.” Labels in Tamil and Hindi are not currently recognized.

A camera attempt samples local frames and can record a short silent clip in memory when MediaRecorder is supported. It never uploads camera frames. Temporal movement toward an opening followed by disappearance only creates **Pending review**; disappearance elsewhere remains **Unverified**. The app has no reliable automatic disposal verifier, so it never emits a Verified result and does not award points for this flow. Evidence URLs and camera tracks are cleared when the scanner is closed/unmounted. Avoid filming faces or personal details.

## Demo and manual checks

1. Open Scan, use a sample waste illustration to exercise the existing still-image classifier, and review its suggestions.
2. In the live vision section, allow camera access and put one item plus a plainly labeled bin in frame. Use bright, even light and keep the full bin label visible.
3. Try a cardboard box and PAPER label, then a plastic bottle and PLASTIC label. Try a conflicting label and an unlabelled bin. The model must actually detect objects; no example result is inserted by the app.
4. Move the item toward the visible opening, then separately move it out of the camera view. Stop and inspect the result/clip. These outcomes remain unverified or pending review; neither earns points.
5. Deny camera access, retry, switch among English/Tamil/Hindi, and close the scanner to check camera cleanup.
6. Open the profile via the top-right avatar. Edit a name, save, refresh, then edit and cancel. The name should persist in this browser profile only.

## Profile and integration boundary

The editable companion display name still has a local fallback under `thulir-ar-profile-v1`. When the main Thulir session is available, reward summaries, leaderboard settings and disposal estimates use the existing `/api/rewards` endpoints. The production website must serve the companion at a same-origin path configured with `VITE_AR_COMPANION_URL`; cross-origin launch is intentionally unsupported because there is no separate identity bridge. The launch includes a validated same-host return route to the Thulir rewards page.

Camera detection remains advisory. A likely disposal is submitted only as a pending estimate; the UI does not award points from camera output. Confirmed points and plant stages continue to come from the existing backend reward review flow. If no citizen session is present, the companion labels local-only demo state separately from server-confirmed rewards.

## Tests and limitations

Run `npm test` and `npm run build`. Automated tests cover model-output normalization, label ambiguity, category compatibility, non-verification rules, and local profile persistence. They do not test actual model downloads/inference, OCR accuracy, a physical camera, device permission prompts, or responsive layouts in a real browser. A secure browser on a phone is needed for those checks. Grounding DINO and OCR quality on real local waste/bins has not been validated; multiple objects, poor lighting and unclear labels can produce missed or incorrect suggestions. There is no backend review, account sync, shared ranking, automatic verification, or points awarded from camera attempts.
