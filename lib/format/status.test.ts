import { describe, expect, it } from 'vitest';
import {
  formatHitSentence,
  getClearanceGuidance,
  getStatusPresentation,
} from './status';
import type { RuleHit, ScreenResult } from '@/lib/rules/types';

describe('lib/format/status', () => {
  it('renders a green status as a full sentence naming reason, source, and date without "deforestation-free"', () => {
    const result: ScreenResult = {
      plotId: 'P001',
      status: 'green',
      hits: [],
      checkedAt: '2026-12-13T10:00:00.000Z',
    };

    const presentation = getStatusPresentation(result);
    expect(presentation.status).toBe('green');
    expect(presentation.badgeLabel).toBe('Screened');
    expect(presentation.sentence.toLowerCase()).not.toContain('deforestation-free');
    expect(presentation.sentence).toContain('no deforestation detected');
    expect(presentation.sentence).toContain('Hansen/UMD GLAD');
    expect(presentation.sentence).toContain('13 Dec 2026');
  });

  it('renders a green R2 baseline exemption naming reason, source, and date', () => {
    const result: ScreenResult = {
      plotId: 'P004',
      status: 'green',
      hits: [
        {
          rule: 'R2',
          status: 'green',
          reason: 'no 2020 forest inside the plot, so deforestation after the cutoff is not possible',
          source: 'umd_tree_cover_density_2000',
          version: 'v1.6',
          checkedAt: '2026-12-13T10:00:00.000Z',
        },
      ],
      checkedAt: '2026-12-13T10:00:00.000Z',
    };

    const presentation = getStatusPresentation(result);
    expect(presentation.sentence.toLowerCase()).not.toContain('deforestation-free');
    expect(presentation.sentence).toContain('no 2020 forest inside the plot');
    expect(presentation.sentence).toContain('2000 tree-cover density');
    expect(presentation.sentence).toContain('13 Dec 2026');
  });

  it('renders a red status as a full sentence naming rule, reason, hectares, years, source, and date', () => {
    const result: ScreenResult = {
      plotId: 'P003',
      status: 'red',
      hits: [
        {
          rule: 'R1',
          status: 'red',
          reason: 'tree cover loss after 2020 cutoff',
          source: 'umd_tree_cover_loss',
          version: 'v1.13',
          checkedAt: '2026-12-13T10:00:00.000Z',
          window: '2021-2025',
          hectares: 0.34,
          years: [2022],
        },
      ],
      checkedAt: '2026-12-13T10:00:00.000Z',
    };

    const presentation = getStatusPresentation(result);
    expect(presentation.status).toBe('red');
    expect(presentation.badgeLabel).toBe('Blocked');
    expect(presentation.sentence.toLowerCase()).not.toContain('deforestation-free');
    expect(presentation.sentence).toContain('Blocked (R1)');
    expect(presentation.sentence).toContain('0.34 ha');
    expect(presentation.sentence).toContain('2022');
    expect(presentation.sentence).toContain('Hansen/UMD GLAD v1.13');
    expect(presentation.sentence).toContain('13 Dec 2026');
    expect(presentation.hitsFormatted[0].sentence).toContain('window 2021-2025');
  });

  it('renders a yellow status naming all rules, reasons, sources, and check date', () => {
    const result: ScreenResult = {
      plotId: 'P002',
      status: 'yellow',
      hits: [
        {
          rule: 'R3',
          status: 'yellow',
          reason: 'inside state forest area (class HL); the right to farm must be documented',
          source: 'umd_tree_cover_loss',
          version: 'v1.13',
          checkedAt: '2026-12-13T10:00:00.000Z',
          hectares: 1.2,
        },
        {
          rule: 'R4',
          status: 'yellow',
          reason: 'recent disturbance alert, unconfirmed',
          source: 'gfw_integrated_alerts',
          version: 'latest',
          checkedAt: '2026-12-13T10:00:00.000Z',
          window: '2021-01-01 to 2026-12-12',
        },
      ],
      checkedAt: '2026-12-13T10:00:00.000Z',
    };

    const presentation = getStatusPresentation(result);
    expect(presentation.status).toBe('yellow');
    expect(presentation.badgeLabel).toBe('Review required');
    expect(presentation.sentence.toLowerCase()).not.toContain('deforestation-free');
    expect(presentation.sentence).toContain('R3, R4');
    expect(presentation.sentence).toContain('inside state forest area (class HL)');
    expect(presentation.sentence).toContain('recent disturbance alert, unconfirmed');
    expect(presentation.sentence).toContain('integrated disturbance alerts');
    expect(presentation.sentence).toContain('13 Dec 2026');
    expect(presentation.hitsFormatted).toHaveLength(2);
    expect(presentation.hitsFormatted[0].clearanceGuidance).toContain('right to farm');
    expect(presentation.hitsFormatted[1].clearanceGuidance).toContain('2020 baseline');
  });

  it('formats hit sentences and clearance guidance properly for unavailable sources', () => {
    const hit: RuleHit = {
      rule: 'R1',
      status: 'yellow',
      reason: 'R1 source unavailable: tree cover loss',
      source: 'umd_tree_cover_loss',
      version: 'v1.13',
      checkedAt: '2026-12-13T10:00:00.000Z',
    };

    const sentence = formatHitSentence(hit);
    expect(sentence).toContain('R1');
    expect(sentence).toContain('R1 source unavailable: tree cover loss');
    expect(sentence).toContain('Hansen/UMD GLAD v1.13');
    expect(sentence).toContain('13 Dec 2026');

    const guidance = getClearanceGuidance(hit);
    expect(guidance).toContain('Source unavailable');
    expect(
      getClearanceGuidance({
        ...hit,
        status: 'green',
      })
    ).toBeNull();
  });
});
