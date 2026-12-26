import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import M2Disposal from './M2Disposal.jsx';
import { stopMediaStream } from './media.js';
import { prepareClassifierInput } from './classifierInput.js';
import { classifySimilarityScores, measureFrameQuality } from './vision.js';

const modelId = 'Xenova/clip-vit-base-patch32';
const demoSamples = [
  ['plastic-bottle.svg','Plastic bottle','பிளாஸ்டிக் பாட்டில்','प्लास्टिक बोतल'],
  ['cardboard-box.svg','Cardboard box','அட்டைப் பெட்டி','गत्ते का डिब्बा'],
  ['aluminium-can.svg','Metal can','உலோகக் கேன்','धातु का डिब्बा'],
  ['glass-jar.svg','Glass jar','கண்ணாடி ஜாடி','काँच का जार'],
  ['organic-peel.svg','Organic peel','மக்கும் தோல்','जैविक छिलका'],
  ['mixed-other.svg','Mixed waste','கலப்புக் கழிவு','मिश्रित कचरा']
];
const candidates = [
  ['Plastic', 'a photo of discarded plastic waste, such as a plastic bottle, bag, wrapper, or container'],
  ['Paper and cardboard', 'a photo of discarded paper waste or cardboard packaging'],
  ['Metal', 'a photo of discarded metal waste, such as an aluminium can or metal scrap'],
  ['Glass', 'a photo of discarded glass waste, such as a glass bottle or jar'],
  ['Organic waste', 'a photo of organic food waste, fruit peelings, leaves, or garden waste'],
  ['Other waste', 'a photo of other mixed or unidentifiable household waste']
];
const guidance = {
  Plastic: 'Empty and rinse it. Sort clean plastic into your local plastic recycling stream; check local rules for films and flexible packaging.',
  'Paper and cardboard': 'Keep it dry and clean, flatten boxes, and place it with paper recycling. Greasy or food-soiled paper usually belongs in organics or residual waste.',
  Metal: 'Empty and rinse cans. Put accepted metal packaging in your local metal recycling stream; take larger scrap to an approved collection point.',
  Glass: 'Empty and rinse jars and bottles. Use a glass collection point where available; keep broken glass separate and safely wrapped.',
  'Organic waste': 'Keep it separate for composting or municipal organics collection. Avoid mixing in plastic or other packaging.',
  'Other waste': 'Check your local council’s sorting guide. Keep batteries, electronics, chemicals, and sharp items out of regular household bins.'
};

export default function WasteClassifier({ onClose, onDisposalResult, onViewTree, initialLang='en' }) {
  const lang=initialLang;
  const photoUrlRef=useRef('');
  const videoRef = useRef(null), streamRef = useRef(null), pipeRef = useRef(null), fileRef = useRef(null), requestRef = useRef(0), classifyLockRef = useRef(false);
  const aliveRef = useRef(true);
  const [camera, setCamera] = useState('idle'), [model, setModel] = useState('loading'), [modelError, setModelError] = useState('');
  const [photo, setPhoto] = useState(null), [result, setResult] = useState(null), [busy, setBusy] = useState(false), [cameraError, setCameraError] = useState(''), [manual, setManual] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
        env.allowLocalModels = false;
        const classifier = await pipeline('zero-shot-image-classification', modelId, { dtype: 'q8' });
        if (alive) { pipeRef.current = classifier; setModel('ready'); }
      } catch (e) { if (alive) { setModel('error'); setModelError(e?.message || 'The model could not be loaded. Check your connection and try again.'); } }
    })();
    return () => { alive = false; aliveRef.current=false; requestRef.current++; stopCamera(); if(photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current); };
  }, []);
  useEffect(() => {
    if (camera === 'live' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(e => { setCamera('error'); setCameraError('The camera stream opened but could not play: ' + e.message); stopCamera(); });
    }
  }, [camera]);

  function stopCamera() { stopMediaStream(streamRef.current); streamRef.current = null; }
  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) { setCameraError('Camera access is unavailable in this browser or page context. Use photo upload instead.'); setCamera('error'); return; }
    setCamera('requesting'); setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if(!aliveRef.current){stopMediaStream(stream);return;} streamRef.current = stream; setCamera('live');
    } catch (e) { if(!aliveRef.current)return; setCamera('error'); setCameraError(e?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in browser settings, or upload a photo.' : e?.name === 'NotFoundError' ? 'No camera was found. You can upload a photo instead.' : 'Could not start the camera: ' + (e?.message || 'unknown error')); }
  }
  function setNewPhoto(blob, url) {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current=url.startsWith('blob:')?url:'';
    requestRef.current++; setResult(null); setManual(''); setPhoto({ blob, url }); stopCamera(); setCamera('captured');
  }
  function capture() {
    const video = videoRef.current; if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0); canvas.toBlob(blob => { if (blob) setNewPhoto(blob, URL.createObjectURL(blob)); }, 'image/jpeg', .92);
  }
  function upload(e) { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; if (!file.type.startsWith('image/')) { setCameraError('Choose an image file such as JPEG, PNG, or WebP.'); return; } setCameraError(''); setNewPhoto(file, URL.createObjectURL(file)); }
  async function classify() {
    if (!photo?.url || !pipeRef.current || busy || classifyLockRef.current) return;
    classifyLockRef.current = true;
    const call = ++requestRef.current; setBusy(true); setResult(null); setManual('');
    try {
      if (photo.blob && typeof createImageBitmap === 'function') {
        const bitmap=await createImageBitmap(photo.blob), canvas=document.createElement('canvas'), scale=Math.min(1,160/bitmap.width);
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
        if(!measureFrameQuality(context.getImageData(0,0,canvas.width,canvas.height)).usable){setResult(Object.assign([],{uncertain:true,uncertaintyReason:'poor_lighting'}));return}
      }
      // Transformers.js 3.8.1 ImageInput accepts URL strings, Blob, URL,
      // canvas/OffscreenCanvas, or RawImage. HTMLImageElement is not supported.
      // All sources use this same string path: camera/upload blob URLs and
      // same-origin URLs for the bundled demo illustrations.
      const imageInput = prepareClassifierInput(photo);
      const output = await pipeRef.current(imageInput, candidates.map(([, description]) => description));
      if (call !== requestRef.current) return;
      if (!Array.isArray(output) || output.length === 0) throw new Error('The model returned no category scores. Try another image.');
      const evaluation=classifySimilarityScores(output,candidates);
      setResult(Object.assign(evaluation.ranked,{uncertain:evaluation.confidence==='uncertain',uncertaintyReason:evaluation.reason}));
    } catch (e) { if (call === requestRef.current) setResult({ error: e?.message || 'Classification failed. Try another image.' }); }
    finally { classifyLockRef.current = false; if(aliveRef.current)setBusy(false); }
  }
  const suggestion = manual || (Array.isArray(result) && !result.uncertain ? result[0]?.label : '');
  function startAnotherScan(){ if(photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current); photoUrlRef.current=''; setPhoto(null);setResult(null);setManual('');setCamera('idle');setCameraError(''); }

  return <div className="waste-flow">
    <button className="modal-x" onClick={onClose} aria-label="Close">×</button>
    <span className="section-kicker">THULIR WASTE GUIDE</span><h2>Sort with a little care.</h2><p className="waste-intro">Capture or upload one item. The photo is classified in your browser.</p>
    <div className="demo-mode-banner"><span>{lang==='ta'?'சோதனைப் பயன்முறை':lang==='hi'?'डेवलपमेंट डेमो':'DEVELOPMENT DEMO'}</span><small>{lang==='ta'?'சோதனைத் தொட்டிகள்; உள்ளூர் சுய மதிப்பாய்வு மட்டும் · உற்பத்திப் பதிவு அல்லது பகிர்ந்த கணக்கு இல்லை':lang==='hi'?'डेमो बिन और स्थानीय समीक्षा · उत्पादन रिकॉर्ड या साझा खाता नहीं':'Demo bins and local self-review only · no production records or shared account'}</small></div>
    <div className={'model-status ' + model}><i/>{model==='loading'?'Loading browser model…':model==='ready'?'Browser model ready':'Model unavailable'}<small>{model==='loading'?'CLIP · '+modelId:model==='ready'?'CLIP zero-shot image classification':'Retry after checking your connection'}</small></div>
    {model==='error'&&<div className="inline-error"><strong>Could not load the classifier.</strong><span>{modelError}</span><button onClick={()=>window.location.reload()}>Reload app</button></div>}
    <details className="demo-samples"><summary>{lang==='ta'?'சோதனை மாதிரிப் படங்கள்':lang==='hi'?'डेमो नमूना चित्र':'Demo sample images'}</summary><div className="demo-sample-grid">{demoSamples.map(([file,en,ta,hi])=><button type="button" className="demo-sample" key={file} onClick={()=>setNewPhoto(null,'/demo-waste/'+file)}><img src={'/demo-waste/'+file} alt={lang==='ta'?ta:lang==='hi'?hi:en}/><span>{lang==='ta'?ta:lang==='hi'?hi:en}</span></button>)}</div><p>{lang==='ta'?'மாதிரி படங்கள்; வகை முடிவை மாதிரி கணிப்பு வழங்கும்.':lang==='hi'?'नमूना चित्र; श्रेणी मॉडल अनुमान देता है।':'Original sample illustrations. Category suggestions still come from the image model.'}</p></details>
    <div className="waste-media">
      {!photo ? <>{camera==='live'?<div className="live-frame"><video ref={videoRef} autoPlay playsInline muted/><span className="live-badge"><i/> LIVE</span><div className="viewfinder"><b/><b/><b/><b/></div><button className="capture-btn" onClick={capture} aria-label="Capture photo"/></div>:<div className="media-empty"><Icon name="scan" size={36}/><strong>{camera==='requesting'?'Waiting for camera permission':'Ready when you are'}</strong><span>Camera stays on this device. No photo is uploaded for inference.</span></div>}
      {cameraError&&<div className="inline-error"><span>{cameraError}</span></div>}
      <div className="media-actions">{camera==='live'?<button className="quiet-btn" onClick={()=>{stopCamera();setCamera('idle')}}>Stop camera</button>:<button className="quiet-btn" onClick={startCamera} disabled={camera==='requesting'}>{camera==='requesting'?'Requesting…':'Use camera'}</button>}<span>or</span><button className="quiet-btn" onClick={()=>fileRef.current?.click()}>Upload photo</button><input ref={fileRef} type="file" accept="image/*" onChange={upload} hidden/></div></>:<div className="captured-frame"><img src={photo.url} alt="Selected waste item"/><div className="captured-actions"><button className="quiet-btn" onClick={()=>{requestRef.current++;if(photoUrlRef.current)URL.revokeObjectURL(photoUrlRef.current);photoUrlRef.current='';setResult(null);setPhoto(null);setCamera('idle')}} disabled={busy}>Retake / choose another</button><button className="primary-btn" onClick={classify} disabled={model!=='ready'||busy}>{busy?'Classifying…':result?'Classify again':'Classify item'}</button></div>{busy&&<div className="classification-busy" role="status" aria-live="polite"><span className="scan-spinner"/>Scanning this image locally…</div>}</div>}
    </div>
    {result?.error&&<div className="inline-error"><strong>Classification failed.</strong><span>{result.error}</span></div>}
    {Array.isArray(result)&&<section className="classification-result"><div className="result-heading"><div><span className="section-kicker">{result.uncertain?'UNCERTAIN RESULT':'SUGGESTED CATEGORY'}</span><h3>{suggestion||'Category unclear'}</h3></div><span className="result-leaf">✳</span></div>{result.uncertain&&<p className="inline-error">{result.uncertaintyReason==='poor_lighting'?'The photo is too dark or lacks contrast. Improve lighting and classify again, or choose a category manually.':'The top similarity is too low or too close to another category. Review the item and choose manually.'}</p>}{suggestion&&<p className="guidance">{guidance[suggestion]}</p>}<label className="manual-label">{result.uncertain?'Choose a category manually':'Not quite right? Choose a category'}<select value={manual} onChange={e=>setManual(e.target.value)}><option value="">{result.uncertain?'Choose manually':'Use model suggestion'}</option>{candidates.map(([label])=><option key={label}>{label}</option>)}</select></label>{result.length>0&&<><div className="scores-title"><strong>Model similarity scores</strong><span>Relative ranking · not calibrated confidence</span></div><div className="score-list">{result.map(({label,score})=><div className="score-row" key={label}><span>{label}</span><div><i style={{width:Math.max(0,Math.min(100,score*100))+'%'}}/></div><b>{(score*100).toFixed(1)}%</b></div>)}</div><p className="score-note">Scores compare this image with the six text descriptions. They are similarity outputs, not probabilities that an item is correctly classified. Review the image and follow local disposal rules.</p></>}{suggestion&&<M2Disposal category={suggestion} lang={lang} onDisposalResult={onDisposalResult} onViewTree={onViewTree} onScanAnother={startAnotherScan}/>}</section>}
    <p className="privacy-note">Your image remains in this browser. Model files are fetched from Hugging Face on first use and cached by the browser.</p>
  </div>;
}
