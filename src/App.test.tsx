import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('应用入口', () => {
  it('显示品牌名', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: '墨光 INKGLOW' })).toBeInTheDocument();
  });
});
