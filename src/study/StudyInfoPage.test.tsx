// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import StudyInfoPage from './StudyInfoPage';

const EXPECTED_DOI_LINKS = [
  'https://doi.org/10.1073/pnas.0506897102',
  'https://doi.org/10.1016/j.neuropsychologia.2003.12.012',
] as const;

describe('StudyInfoPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('verlinkt beide Originalstudien mit offiziellen DOI-Links in neuem Tab', () => {
    render(<StudyInfoPage />);

    const links = screen.getAllByRole('link');
    const hrefs = links.map((link) => link.getAttribute('href'));

    for (const expectedHref of EXPECTED_DOI_LINKS) {
      expect(hrefs).toContain(expectedHref);
      const link = links.find((el) => el.getAttribute('href') === expectedHref)!;
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('zentriert den Inhalt im embedded-Modus horizontal', () => {
    const { container } = render(<StudyInfoPage embedded />);
    const wrapper = container.firstElementChild;

    expect(wrapper?.tagName).toBe('DIV');
    expect(wrapper?.className).toContain('mx-auto');
    expect(wrapper?.className).toContain('max-w-5xl');
  });

  it('behält im Pre-Login-Modus (ohne embedded) das zentrierte Layout bei', () => {
    const { container } = render(<StudyInfoPage />);
    const main = container.querySelector('main');
    const inner = main?.firstElementChild;

    expect(main).not.toBeNull();
    expect(inner?.className).toContain('mx-auto');
    expect(inner?.className).toContain('max-w-5xl');
  });
});
