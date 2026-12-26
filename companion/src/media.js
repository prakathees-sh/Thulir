export function stopMediaStream(media) {
  if (!media?.getTracks) return;
  media.getTracks().forEach(track => { if (track.readyState !== 'ended') track.stop(); });
}
export function permissionMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') return 'Camera permission was denied. Allow camera access in browser settings and retry.';
  if (error?.name === 'NotFoundError') return 'No camera was found on this device.';
  if (error?.name === 'NotReadableError') return 'The camera is busy in another app. Close it there and retry.';
  return 'Camera could not start: ' + (error?.message || 'unknown error');
}
