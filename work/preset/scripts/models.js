// Fetches the on-device object detector (MediaPipe EfficientDet-Lite0, ~7 MB)
// once. Photos are never sent anywhere: the model runs in your browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FILE = path.join(ROOT, 'models', 'efficientdet_lite0.tflite');
const URL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

if (fs.existsSync(FILE) && fs.statSync(FILE).size > 1e6) process.exit(0);
fs.mkdirSync(path.dirname(FILE), { recursive: true });
try {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(res.status);
  fs.writeFileSync(FILE, Buffer.from(await res.arrayBuffer()));
  console.log('preset: object detector saved to models/');
} catch (e) {
  console.warn(`preset: couldn't fetch the object detector (${e.message}). Preset still works, with rougher person/place guesses. Run "npm run models" later to retry.`);
}
