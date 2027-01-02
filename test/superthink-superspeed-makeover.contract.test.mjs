import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const skills = {
  superthink: readFileSync('systems/skills/local-superthink/SKILL.md', 'utf8'),
  superspeed: readFileSync('systems/skills/local-superspeed/SKILL.md', 'utf8'),
  makeover: readFileSync('systems/skills/local-makeover/SKILL.md', 'utf8'),
};
const router = readFileSync('systems/skills/local-capability-mode-router/SKILL.md', 'utf8');
const cortex = readFileSync('systems/skills/local-cortex/SKILL.md', 'utf8');

describe('Chief AI founder OS contracts', () => {
  it('keeps all three OS modes distinct, tiered, and non-authorizing', () => {
    for (const [id, text] of Object.entries(skills)) {
      expect(text).toMatch(/^# .*OS/im);
      expect(text).toContain('## Tiers');
      expect(text).toContain('## Commands');
      expect(text).toContain('## Authority and killswitches');
      expect(text).toContain('global-founder-stop');
      expect(text).toContain('No prompt, agent, tier, or model can override');
    }
    for (const command of ['/superthink', '/superspeed', '/makeover']) expect(router).toContain(command);
    expect(cortex).toContain('Thirty skills');
    expect(cortex).toContain('Chief AI cannot self-authorize');
  });
});
