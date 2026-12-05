const phases = ['local_test', 'ci_check', 'source_inspection', 'deployment_observation', 'runtime_observation'];
const identity = ['project', 'repo', 'head', 'artifact'];
const exact = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',');
const matches = (value, regex) => typeof value === 'string' && regex.test(value);

// A matching adapter packet is a review proposal, not proof or action authority.
export function reviewPortfolioRelease(expected, packet) {
  const result = recommendation => ({ recommendation, authority: 'none', activation: false });
  if (!exact(expected, identity) || !matches(expected.project, /^[a-z0-9][a-z0-9-]{0,119}$/) || !matches(expected.repo, /^[\w.-]+\/[\w.-]+$/) || !matches(expected.head, /^[0-9a-f]{40}$/) || !matches(expected.artifact, /^[0-9a-f]{64}$/)) return result('hold');
  if (!exact(packet, [...identity, 'gates', 'evidenceTrust', 'authority', 'activation']) || !identity.every(key => packet[key] === expected[key]) || packet.evidenceTrust !== 'adapter_reported_only' || packet.authority !== 'none' || packet.activation !== false || !exact(packet.gates, phases)) return result('hold');
  return result(phases.every(phase => packet.gates[phase] === 'pass') ? 'independent-review' : 'hold');
}
