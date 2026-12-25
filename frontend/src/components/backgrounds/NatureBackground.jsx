import { useState } from 'react';
import { getRenderableNatureBackground, getSelectedNatureBackground } from '../../config/natureBackgrounds.js';

export default function NatureBackground({ variant = 'cinematic', className = '' }) {
  const [asset] = useState(getSelectedNatureBackground);
  const [failed, setFailed] = useState(false);
  const renderableAsset = getRenderableNatureBackground(asset, failed);
  return (
    <div className={`nature-background nature-background--${variant} ${className}`} aria-hidden="true">
      {renderableAsset && <img className="nature-background-image" src={renderableAsset.src} alt="" decoding="async" fetchPriority={variant === 'cinematic' ? 'high' : 'auto'} style={{ objectPosition: renderableAsset.focalPoint }} onError={() => setFailed(true)} />}
      <span className="nature-background-overlay" />
    </div>
  );
}
