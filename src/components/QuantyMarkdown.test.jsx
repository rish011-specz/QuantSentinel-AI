import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import QuantyMarkdown from './QuantyMarkdown.jsx';

describe('QuantyMarkdown', () => {
  it('renders emphasis, lists, and inline code as React elements', () => {
    render(<QuantyMarkdown>{'**Important**\n\n- First point\n- Second point\n\nUse `averageCost`.'}</QuantyMarkdown>);

    expect(screen.getByText('Important').tagName).toBe('STRONG');
    expect(screen.getByText('First point').closest('li')).toBeInTheDocument();
    expect(screen.getByText('averageCost').tagName).toBe('CODE');
  });

  it('renders simple tables and leaves raw HTML inert', () => {
    const { container } = render(
      <QuantyMarkdown>{'| Term | Meaning |\n| --- | --- |\n| Current price | Example value |\n\n<img src=x onerror=alert(1)>'}</QuantyMarkdown>,
    );

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Term' })).toBeInTheDocument();
    expect(screen.getByText('Example value')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });

  it('keeps a partially revealed table response renderable', () => {
    render(
      <QuantyMarkdown>{'| Term | Meaning |\n| --- | --- |\n| Current price | ₹1,234'}</QuantyMarkdown>,
    );

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Term' })).toBeInTheDocument();
    expect(screen.getByText('₹1,234')).toBeInTheDocument();
  });
});
