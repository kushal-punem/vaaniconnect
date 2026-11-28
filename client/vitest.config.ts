import { defineConfig } from 'vitest/config';

// Unit tests for the pure logic modules (src/logic). Kept in tests/ so `tsc -b` in the build skips them.
export default defineConfig({
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
