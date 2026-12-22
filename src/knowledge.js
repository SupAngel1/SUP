// The public build does not bundle the privately maintained aquaculture
// reference library. Keep the same retrieval contract so the assistant can
// still run against the workbench data and its built-in instructions.
export function retrieveAquacultureKnowledge() {
  return { terms: [], entries: [], prompt: '' };
}

export function listAquacultureKnowledge() {
  return [];
}
