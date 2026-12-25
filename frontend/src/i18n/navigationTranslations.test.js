import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const readLocale = (code) => JSON.parse(readFileSync(fileURLToPath(new URL(`./locales/${code}.json`, import.meta.url)), 'utf8'));

test('navigation shell controls have English, Tamil and Hindi labels', () => {
  const navKeys = ['organizationWorkspace', 'organizationRequests', 'collapseSidebar', 'expandSidebar', 'rewards', 'companion'];
  const locales = ['en', 'ta', 'hi'].map(readLocale);
  for (const key of navKeys) {
    for (const locale of locales) assert.equal(typeof locale.nav[key], 'string', `missing nav.${key}`);
  }
  for (const locale of locales) {
    for (const key of ['exploreThulir', 'steps.subtitle', 'steps.step1Title', 'steps.step1Desc', 'steps.step2Title', 'steps.step2Desc', 'steps.step3Title', 'steps.step3Desc']) {
      const found = key.split('.').reduce((value, part) => value?.[part], locale.landing);
      assert.equal(typeof found, 'string', `missing landing.${key}`);
    }
    for (const key of ['experienceTitle', 'experienceDescription', 'showPassword', 'hidePassword']) {
      assert.equal(typeof locale.auth[key], 'string', `missing auth.${key}`);
    }
  }
});

test('citizen dashboard and guided report labels stay translated in all supported languages', () => {
  const locales = ['en', 'ta', 'hi'].map(readLocale);
  for (const locale of locales) {
    for (const key of ['welcome', 'reportsSubmitted', 'awaitingResolution', 'noReportsTitle', 'growthAndRewards', 'plantProgress', 'quickActions']) {
      assert.equal(typeof locale.citizen?.[key], 'string', `missing citizen.${key}`);
    }
    for (const key of ['guidedEyebrow', 'noPhoto', 'steps.categoryTitle', 'steps.detailsTitle', 'steps.photoTitle', 'steps.locationTitle', 'steps.reviewTitle']) {
      const found = key.split('.').reduce((value, part) => value?.[part], locale.reportForm);
      assert.equal(typeof found, 'string', `missing reportForm.${key}`);
    }
    for (const stage of ['seed', 'sprout', 'young_plant', 'mature_plant', 'bloom']) assert.equal(typeof locale.rewards?.stages?.[stage], 'string', `missing rewards.stages.${stage}`);
    for (const achievement of ['first_step', 'green_start', 'consistent_grower', 'bloom_keeper']) assert.equal(typeof locale.rewards?.achievements?.[achievement], 'string', `missing rewards.achievements.${achievement}`);
    for (const category of ['overflowing_dustbin', 'illegal_dumping', 'recyclable_accumulation', 'organic_accumulation', 'public_littering', 'hazardous_waste']) assert.equal(typeof locale.reportForm?.categoryDescriptions?.[category], 'string', `missing reportForm.categoryDescriptions.${category}`);
  }
});
