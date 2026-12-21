const runConcurrencyTest = require('./concurrency.test');
const runPersistenceTest = require('./persistence.test');
const runPrivacyTest = require('./privacy.test');
const runExcelTest = require('./excel.test');
const runE2eTest = require('./e2e.test');

async function main() {
  console.log('====================================================');
  console.log('  PUNJABI FAMILY SALON — VERIFICATION TEST SUITE');
  console.log('====================================================');

  await runConcurrencyTest();
  await runPersistenceTest();
  await runPrivacyTest();
  await runExcelTest();
  await runE2eTest();

  console.log('----------------------------------------------------');
  console.log('ALL 5 TEST SUITES PASSED!');
  console.log('====================================================');
}

main().catch((err) => {
  console.error('\nTEST SUITE FAILED:', err);
  process.exit(1);
});
