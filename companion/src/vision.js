export const VISION_MODEL = 'onnx-community/grounding-dino-tiny-ONNX';
export const VISION_PROMPTS = [
  ['cardboard box.', 'Paper and cardboard'],
  ['paper sheet.', 'Paper and cardboard'],
  ['plastic bottle.', 'Plastic'],
  ['metal can.', 'Metal'],
  ['glass bottle.', 'Glass'],
  ['organic food waste.', 'Organic waste'],
  ['waste bin.', 'bin'],
  ['recycling bin.', 'bin'],
  ['trash can.', 'bin']
];
export const BIN_CATEGORIES = ['Paper and cardboard', 'Plastic', 'Organic waste', 'Metal', 'General waste'];
export const WASTE_CATEGORIES = ['Paper and cardboard', 'Plastic', 'Organic waste', 'Metal', 'Glass'];
export const DETECTION_MIN_SCORE = 0.35;
export const CLASSIFICATION_MIN_SIMILARITY = 0.27;
export const CLASSIFICATION_MIN_MARGIN = 0.045;

export function classifySimilarityScores(output, candidates, { minScore = CLASSIFICATION_MIN_SIMILARITY, minMargin = CLASSIFICATION_MIN_MARGIN } = {}) {
  if (!Array.isArray(output) || !output.length) return { label: null, confidence: 'uncertain', reason: 'no_scores', ranked: [] };
  const ranked = output.map(item => ({ label: candidates.find(candidate => candidate[1] === item.label)?.[0] || item.label, score: Number(item.score) })).filter(item => Number.isFinite(item.score)).sort((a,b)=>b.score-a.score);
  const lead = ranked[0]?.score ?? 0, margin = lead - (ranked[1]?.score ?? 0);
  const uncertain = lead < minScore || margin < minMargin;
  return { label: uncertain ? null : ranked[0].label, confidence: uncertain ? 'uncertain' : 'suggested', reason: lead < minScore ? 'low_similarity' : margin < minMargin ? 'ambiguous' : null, ranked, lead, margin };
}

export function measureFrameQuality(imageData) {
  const data = imageData?.data;
  if (!data?.length) return { usable: false, brightness: 0, contrast: 0 };
  let total=0, squares=0, pixels=0;
  const stride=Math.max(4,Math.floor(data.length/4096/4)*4);
  for(let i=0;i<data.length;i+=stride){const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];total+=y;squares+=y*y;pixels++;}
  const brightness=total/pixels, contrast=Math.sqrt(Math.max(0,squares/pixels-brightness*brightness));
  return { usable: brightness >= 28 && contrast >= 9, brightness, contrast };
}

function intersectionOverUnion(a,b){const x=Math.max(0,Math.min(a.xmax,b.xmax)-Math.max(a.xmin,b.xmin)),y=Math.max(0,Math.min(a.ymax,b.ymax)-Math.max(a.ymin,b.ymin)),area=x*y,areaA=(a.xmax-a.xmin)*(a.ymax-a.ymin),areaB=(b.xmax-b.xmin)*(b.ymax-b.ymin);return area/Math.max(1,areaA+areaB-area)}
export function trackDetections(previous, current, nextTrackId=1) {
  const used=new Set(), tracked=[]; let next=nextTrackId;
  for(const detection of current||[]){let best=-1,bestScore=.15;for(let i=0;i<(previous||[]).length;i++){const old=previous[i];if(used.has(i)||old.isBin!==detection.isBin||(!old.isBin&&old.category!==detection.category))continue;const score=intersectionOverUnion(old.box,detection.box);if(score>bestScore){best=i;bestScore=score}}
    if(best>=0){used.add(best);tracked.push({...detection,trackId:previous[best].trackId,trackingScore:bestScore})}else tracked.push({...detection,trackId:`track-${next++}`,trackingScore:0});
  }
  const lost=(previous||[]).filter((_,i)=>!used.has(i)).map(item=>item.trackId);
  return { detections:tracked, lostTrackIds:lost, nextTrackId:next };
}
export function shouldEmitDisposalEvent(result, recentEvents, now=Date.now(), cooldownMs=90000) {
  if (!result?.signals?.possibleEntryAfterOcclusion || !result.wasteCategory || !result.binCategory || result.signals.confirmed) return false;
  const key=`${result.wasteCategory}|${result.binCategory}`;
  const previous=recentEvents.get(key);
  if(previous!==undefined && now-previous<cooldownMs)return false;
  recentEvents.set(key,now);
  for(const [eventKey,time] of recentEvents)if(now-time>=cooldownMs)recentEvents.delete(eventKey);
  return true;
}
export function normalizeDetections(results, frameWidth, frameHeight) {
  return (Array.isArray(results) ? results : []).flatMap(result => {
    const match = VISION_PROMPTS.find(([prompt]) => prompt.replace(/\.$/, '').toLowerCase() === String(result.label).replace(/\.$/, '').toLowerCase());
    if (!match || !Number.isFinite(result.score) || result.score < DETECTION_MIN_SCORE || !result.box) return [];
    const box = { xmin: Math.max(0, Math.min(frameWidth, result.box.xmin)), ymin: Math.max(0, Math.min(frameHeight, result.box.ymin)), xmax: Math.max(0, Math.min(frameWidth, result.box.xmax)), ymax: Math.max(0, Math.min(frameHeight, result.box.ymax)) };
    if (box.xmax <= box.xmin || box.ymax <= box.ymin) return [];
    return [{ label: result.label, category: match[1], isBin: match[1] === 'bin', score: result.score, box, frameWidth, frameHeight }];
  });
}
export function identifyBinCategory(ocrText) {
  const text = String(ocrText || '').normalize('NFKD').toLowerCase().replace(/[^a-z]+/g, ' ');
  if (!text.trim()) return 'Unknown bin type';
  const matches = [];
  if (/\b(paper|cardboard|carton)\b/.test(text)) matches.push('Paper and cardboard');
  if (/\b(plastic|plastics|pet)\b/.test(text)) matches.push('Plastic');
  if (/\b(organic|compost|food waste|biodegradable)\b/.test(text)) matches.push('Organic waste');
  if (/\b(metal|aluminium|aluminum|steel|tin)\b/.test(text)) matches.push('Metal');
  if (/\b(general|residual|landfill|mixed waste)\b/.test(text)) matches.push('General waste');
  return matches.length === 1 ? matches[0] : 'Unknown bin type';
}
export function compareWasteAndBin(wasteCategory, binCategory) {
  if (!WASTE_CATEGORIES.includes(wasteCategory) || !BIN_CATEGORIES.includes(binCategory)) return { compatible: null, label: 'Unknown bin type' };
  if (binCategory === 'General waste') return { compatible: false, label: 'Use the matching recycling or organics bin when available.' };
  const compatible = wasteCategory === binCategory;
  return { compatible, label: compatible ? 'Correct bin' : 'Please choose a bin for ' + wasteCategory + '.' };
}
function center(box) { return { x: (box.xmin + box.xmax) / 2, y: (box.ymin + box.ymax) / 2 }; }
function opening(bin) { return { xmin: bin.box.xmin + (bin.box.xmax - bin.box.xmin) * .2, xmax: bin.box.xmax - (bin.box.xmax - bin.box.xmin) * .2, ymin: bin.box.ymin, ymax: bin.box.ymin + (bin.box.ymax - bin.box.ymin) * .38 }; }
function nearOpening(waste, bin) { const c = center(waste.box), o = opening(bin); return c.x >= o.xmin && c.x <= o.xmax && c.y >= o.ymin && c.y <= o.ymax; }
function distanceToOpening(waste, bin) { const c = center(waste.box), o = opening(bin), x = Math.max(o.xmin, Math.min(o.xmax, c.x)), y = Math.max(o.ymin, Math.min(o.ymax, c.y)); return Math.hypot(c.x - x, c.y - y); }
export function evaluateAttempt(frames, { attemptId, timestamp = new Date().toISOString(), recorded = false } = {}) {
  const safeFrames = Array.isArray(frames) ? frames : [];
  const wasteSeen = safeFrames.some(frame => frame.wasteDetections?.length);
  const binSeen = safeFrames.some(frame => frame.binDetections?.length);
  const pairs = safeFrames.flatMap(frame => (frame.wasteDetections || []).flatMap(waste => (frame.binDetections || []).map(bin => ({ waste, bin, match: compareWasteAndBin(waste.category, bin.category) }))));
  const compatiblePair = pairs.find(pair => pair.match.compatible === true && pair.waste.trackId && pair.bin.trackId);
  let approached = false, possibleEntry = false, wasteCategory = compatiblePair?.waste.category || pairs[0]?.waste.category || safeFrames.flatMap(f => f.wasteDetections || [])[0]?.category || null;
  let binCategory = compatiblePair?.bin.category || pairs[0]?.bin.category || safeFrames.flatMap(f => f.binDetections || [])[0]?.category || 'Unknown bin type';
  if (compatiblePair) {
    let previousDistance = null, reachedOpening = false, absenceAfterOpening = 0;
    for (const frame of safeFrames) {
      const waste = (frame.wasteDetections || []).find(item => item.trackId === compatiblePair.waste.trackId);
      const bin = (frame.binDetections || []).find(item => item.trackId === compatiblePair.bin.trackId);
      if (waste && bin) {
        const distance = distanceToOpening(waste, bin);
        if (previousDistance !== null && distance < previousDistance - Math.min(bin.frameWidth, bin.frameHeight) * .025) approached = true;
        if (nearOpening(waste, bin)) { approached = true; reachedOpening = true; }
        previousDistance = distance;
        absenceAfterOpening = 0;
      } else if (reachedOpening && !waste) {
        absenceAfterOpening++;
        if (absenceAfterOpening >= 2) possibleEntry = true;
      }
    }
  }
  const hasCompatibility = Boolean(compatiblePair);
  const mismatchPair = !hasCompatibility && pairs.find(pair => pair.match.compatible === false);
  const trackingLost = Boolean(compatiblePair && safeFrames.length && !(safeFrames.at(-1).wasteDetections || []).some(item=>item.trackId===compatiblePair.waste.trackId));
  const status = possibleEntry && recorded ? 'Likely disposal · pending review' : trackingLost ? 'Paused · tracking lost' : 'Unverified';
  return { attemptId: attemptId || null, wasteCategory, binCategory: binSeen && binCategory ? binCategory : 'Unknown bin type', compatible: hasCompatibility ? true : mismatchPair ? false : null, verificationStatus: status, timestamp, signals: { wasteVisible: wasteSeen, binVisible: binSeen, categoryMatched: hasCompatibility, movedTowardOpening: approached, possibleEntryAfterOcclusion: possibleEntry, trackingLost, evidenceCaptured: Boolean(recorded), confirmed: false } };
}
export function detectionsForDisplay(detections) {
  const bins = detections.filter(d => d.isBin || d.category === 'bin');
  const waste = detections.filter(d => !d.isBin && d.category !== 'bin');
  return { wasteDetections: waste, binDetections: bins };
}
