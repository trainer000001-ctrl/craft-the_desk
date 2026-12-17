import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditAllThemes,
  contrastRatio,
  densityProfiles,
  primitiveMotion,
  primitiveSpacing,
  semanticThemes,
} from './index';

test('dark and light semantic themes define identical token key sets', () => {
  const darkKeys = Object.keys(semanticThemes.dark).sort();
  const lightKeys = Object.keys(semanticThemes.light).sort();
  assert.deepEqual(darkKeys, lightKeys);
  assert.ok(darkKeys.length >= 28, 'Expected comprehensive semantic token coverage');
});

test('all audited Dark and Light semantic color pairs satisfy WCAG AA (>= 4.5:1)', () => {
  const report = auditAllThemes();
  const failures = report.filter((entry) => !entry.passes);
  assert.equal(
    failures.length,
    0,
    `Contrast failures detected:\n${failures
      .map(
        (f) =>
          `[${f.theme}] ${f.label} (${f.foregroundHex} on ${f.backgroundHex}): ${f.ratio}:1 < ${f.requiredRatio}:1`
      )
      .join('\n')}`
  );
});

test('contrastRatio matches standard black-on-white 21:1 baseline', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(contrastRatio('#111310', '#111310'), 1);
});

test('spacing scale strictly follows the 4px base grid', () => {
  for (const [key, px] of Object.entries(primitiveSpacing)) {
    assert.equal(px % 4, 0, `Spacing token ${key} (${px}px) must be divisible by 4`);
  }
  assert.equal(primitiveSpacing[0], 0);
  assert.equal(primitiveSpacing[20], 80);
});

test('motion durations adhere to the CRAFT responsive budget (100ms-320ms)', () => {
  const { micro, standard, panel, contextual } = primitiveMotion.durations;
  assert.ok(micro >= 100 && micro <= 140);
  assert.ok(standard >= 140 && standard <= 180);
  assert.ok(panel >= 180 && panel <= 240);
  assert.ok(contextual >= 240 && contextual <= 320);
  assert.ok(micro < standard && standard < panel && panel < contextual);
});

test('density profiles progress strictly from compact to spacious', () => {
  assert.ok(densityProfiles.compact.panelPadding < densityProfiles.comfortable.panelPadding);
  assert.ok(densityProfiles.comfortable.panelPadding < densityProfiles.spacious.panelPadding);
  assert.ok(densityProfiles.compact.controlHeight < densityProfiles.comfortable.controlHeight);
  assert.ok(densityProfiles.comfortable.controlHeight < densityProfiles.spacious.controlHeight);
});
