// On-device object detection (MediaPipe EfficientDet-Lite0, COCO classes).
// Runs in this browser from files on this disk; photos never leave.
// If the model isn't there, analysis falls back to colour heuristics.
let detector = null;
let loading = null;

export const FOOD = new Set(['banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake']);
export const TABLE = new Set(['cup', 'wine glass', 'bowl', 'fork', 'knife', 'spoon', 'dining table', 'bottle']);

export function getDetector() {
  if (detector) return Promise.resolve(detector);
  if (!loading) {
    loading = (async () => {
      try {
        const { FilesetResolver, ObjectDetector } = await import('/vendor/mediapipe/vision_bundle.mjs');
        const files = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm');
        detector = await ObjectDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: '/models/efficientdet_lite0.tflite', delegate: 'CPU' },
          scoreThreshold: 0.3,
          maxResults: 15,
          runningMode: 'IMAGE',
        });
      } catch (e) {
        console.warn('Preset: object detector unavailable, using colour heuristics.', e);
        detector = null;
      }
      return detector;
    })();
  }
  return loading;
}

// -> [{ label, score, area, cx, cy }] with area and centre as fractions of the photo
export async function detect(img) {
  const d = await getDetector();
  if (!d) return null;
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  try {
    return d.detect(img).detections.map(x => {
      const b = x.boundingBox, c = x.categories[0];
      return { label: c.categoryName, score: +c.score.toFixed(2), area: +((b.width * b.height) / (W * H)).toFixed(4), cx: +((b.originX + b.width / 2) / W).toFixed(2), cy: +((b.originY + b.height / 2) / H).toFixed(2) };
    });
  } catch (e) {
    console.warn(e);
    return null;
  }
}
