import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
describe('public founder OS registrations',()=>{
 it('keeps private operating methods out of public skills',()=>{
  for(const id of ['superthink','superspeed','makeover']){
   const text=readFileSync(`systems/skills/local-${id}/SKILL.md`,'utf8');
   expect(text).toContain('Public command identifier only');
   expect(text).toContain('executionAllowed: false');
   expect(text).toContain('private founder-controlled source');
   expect(text).not.toMatch(/## Tiers|## Framework|## Invocation prompt/);
  }
 });
});
