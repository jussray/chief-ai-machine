import { describe, it, expect } from 'vitest';
import { PORTFOLIO_PROJECTS_PRICING, publicProjects, canonPrices } from './portfolioProjects.js';

const feed = PORTFOLIO_PROJECTS_PRICING;
const bySlug = (slug) => feed.projects.find((p) => p.slug === slug);

describe('portfolio projects/pricing feed (Chief)', () => {
  it('carries the founder projects with honest price tags', () => {
    expect(feed.schema).toBe('juss/portfolio-projects-pricing@v1');
    expect(feed.projects.length).toBeGreaterThanOrEqual(15);
    const slugs = feed.projects.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const project of feed.projects) {
      expect(project.name.length, project.slug).toBeGreaterThan(0);
      expect(project.gate.length, project.slug).toBeGreaterThan(0);
      for (const price of project.pricing) {
        expect(feed.priceTags, `${project.slug} tag`).toContain(price.tag);
      }
    }
  });

  it('never marks anything sellable in-app', () => {
    for (const project of feed.projects) {
      expect(project.sellableInApp, project.slug).toBe(false);
    }
    expect(feed.servicesSpine.sellableManual).toBe(true);
    expect(feed.servicesSpine.sellableInApp).toBe(false);
    expect(feed.servicesSpine.offers.map((o) => o.amountUsd)).toEqual([49, 149, 399]);
  });

  it('keeps suggested, unapproved, undecided and not-for-sale prices non-live', () => {
    expect(bySlug('chief-ai').pricing.find((p) => p.period === 'month').tag).toBe('SUGGESTED-NEW');
    expect(bySlug('think-tank').pricing[0].tag).toBe('UNAPPROVED');
    const promptos = bySlug('promptos').pricing.find((p) => p.tag === 'UNDECIDED');
    expect(promptos.amountUsd).toBeNull();
    expect(promptos.optionsUsd).toEqual([9, 14, 19]);
    expect(bySlug('truth-weaver').pricing[0].tag).toBe('NOT-FOR-SALE');
    expect(bySlug('truth-weaver').status).toContain('not-for-sale');
    expect(bySlug('juss-protect-me').status).toBe('enrollment-closed');
    expect(bySlug('juss-beautiful-hair').status).toBe('store-not-armed');
    expect(bySlug('founder-control-room').status).toBe('activation-hold');
    expect(bySlug('talk2me').visibility).toBe('private');
  });

  it('separates founder and public views', () => {
    const pub = publicProjects();
    expect(pub.every((p) => p.visibility === 'public')).toBe(true);
    expect(pub.map((p) => p.slug)).not.toContain('talk2me');
    expect(pub.map((p) => p.slug)).not.toContain('jusspay');
    for (const project of pub) {
      for (const price of canonPrices(project)) {
        expect(price.tag).toBe('EXISTING-CANON');
      }
    }
    expect(feed.view.auth).toContain('parity');
  });
});
