/**
 * Remove document bodies that only the Host-side assistant prompt needs.
 * The durable history keeps them, so follow-up questions can still read
 * earlier attachments; browsers and API callers receive metadata only.
 */
export function stripPrivateChatFields(history) {
  if (!Array.isArray(history)) return history;
  return history.map((entry) => {
    if (!entry || !Array.isArray(entry.attachments)) return entry;
    let changed = false;
    const attachments = entry.attachments.map((attachment) => {
      if (!attachment || typeof attachment !== 'object' || !('documentText' in attachment)) return attachment;
      changed = true;
      const { documentText, ...rest } = attachment;
      return rest;
    });
    return changed ? { ...entry, attachments } : entry;
  });
}
