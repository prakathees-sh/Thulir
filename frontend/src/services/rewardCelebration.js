export const REWARD_CONFIRMATION_SEEN_KEY = 'thulir-reward-confirmation-seen-v1';

export function getNewlyConfirmedReward(rewards, storage) {
  const newest = Array.isArray(rewards?.events)
    ? rewards.events.find((event) => event?.status === 'confirmed' && event.confirmed_at)
    : null;
  if (!newest) return null;
  try {
    const previous = storage.getItem(REWARD_CONFIRMATION_SEEN_KEY);
    storage.setItem(REWARD_CONFIRMATION_SEEN_KEY, String(newest.id));
    return previous && previous !== String(newest.id) ? newest : null;
  } catch {
    return null;
  }
}
